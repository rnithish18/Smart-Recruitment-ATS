import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  MAX_PHOTO_BYTES,
  validateAndNormalizePhotoBuffer,
  validateResumeBuffer,
} from '../src/utils/fileCheck.js';

describe('validateResumeBuffer', () => {
  const maxBytes = 5 * 1024 * 1024;

  it('accepts a valid PDF buffer', () => {
    const buf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF', 'utf8');
    const res = validateResumeBuffer('resume.pdf', 'application/pdf', buf, maxBytes);
    expect(res.ok).toBe(true);
    expect(res.extension).toBe('.pdf');
  });

  it('accepts a valid DOCX buffer containing PK header and word/document.xml', () => {
    const buf = Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      Buffer.from('...word/document.xml...'),
    ]);
    const res = validateResumeBuffer(
      'cv.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buf,
      maxBytes,
    );
    expect(res.ok).toBe(true);
    expect(res.extension).toBe('.docx');
  });

  it('rejects a renamed executable disguised as PDF', () => {
    const exe = Buffer.from('MZ\x90\x00\x03\x00\x00\x00', 'binary');
    const res = validateResumeBuffer('malware.pdf', 'application/pdf', exe, maxBytes);
    expect(res.ok).toBe(false);
  });

  it('rejects a ZIP disguised as DOCX without word/document.xml', () => {
    const zip = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('plain.txt')]);
    const res = validateResumeBuffer(
      'fake.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      zip,
      maxBytes,
    );
    expect(res.ok).toBe(false);
  });

  it('rejects oversized files', () => {
    const big = Buffer.alloc(maxBytes + 1, 0x25);
    const res = validateResumeBuffer('big.pdf', 'application/pdf', big, maxBytes);
    expect(res.ok).toBe(false);
  });
});

describe('validateAndNormalizePhotoBuffer', () => {
  it('strips EXIF metadata and converts rectangular JPEG into a 256x256 WebP', async () => {
    const withExif = await sharp({
      create: {
        width: 400,
        height: 240,
        channels: 3,
        background: { r: 36, g: 87, b: 214 },
      },
    })
      .jpeg()
      .withMetadata({ exif: { IFD0: { Artist: 'PrivateCameraGPS', Copyright: 'HiddenLocation' } } })
      .toBuffer();

    const beforeMeta = await sharp(withExif).metadata();
    expect(beforeMeta.exif).toBeDefined();

    const res = await validateAndNormalizePhotoBuffer('avatar.jpg', 'image/jpeg', withExif);
    expect(res.ok).toBe(true);
    if (res.ok) {
      const afterMeta = await sharp(res.webpBuffer).metadata();
      expect(afterMeta.format).toBe('webp');
      expect(afterMeta.width).toBe(256);
      expect(afterMeta.height).toBe(256);
      expect(afterMeta.exif).toBeUndefined();
      expect(res.webpBuffer.toString('utf8')).not.toContain('PrivateCameraGPS');
    }
  });

  it('rejects renamed executables disguised as JPG, SVG/wrong types, and over-2MB uploads', async () => {
    const exe = Buffer.from('MZ\x90\x00\x03\x00\x00\x00fake-image-payload', 'binary');
    const exeRes = await validateAndNormalizePhotoBuffer('photo.jpg', 'image/jpeg', exe);
    expect(exeRes.ok).toBe(false);
    if (!exeRes.ok) expect(exeRes.status).toBe(415);

    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'utf8');
    const svgRes = await validateAndNormalizePhotoBuffer('photo.svg', 'image/svg+xml', svg);
    expect(svgRes.ok).toBe(false);
    if (!svgRes.ok) expect(svgRes.status).toBe(415);

    const huge = Buffer.alloc(MAX_PHOTO_BYTES + 1, 0x00);
    const bigRes = await validateAndNormalizePhotoBuffer('big.png', 'image/png', huge);
    expect(bigRes.ok).toBe(false);
    if (!bigRes.ok) expect(bigRes.status).toBe(413);
  });
});
