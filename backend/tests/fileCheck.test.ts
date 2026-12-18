import AdmZip from 'adm-zip';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  DOCX_ZIP_LIMITS,
  MAX_PHOTO_BYTES,
  validateAndNormalizePhotoBuffer,
  validateResumeBuffer,
} from '../src/utils/fileCheck.js';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function buildSyntheticDocx(extraEntries: Array<{ name: string; data: Buffer; attr?: number }> = []): Buffer {
  const zip = new AdmZip();
  zip.addFile(
    '[Content_Types].xml',
    Buffer.from(
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>',
      'utf8',
    ),
  );
  zip.addFile(
    'word/document.xml',
    Buffer.from(
      '<w:document><w:body><w:p><w:r><w:t>Resume Candidate Node.js PostgreSQL</w:t></w:r></w:p></w:body></w:document>',
      'utf8',
    ),
  );
  for (const item of extraEntries) {
    zip.addFile(item.name, item.data);
    if (item.attr !== undefined) {
      const added = zip.getEntry(item.name);
      if (added) {
        added.attr = item.attr;
      }
    }
  }
  return zip.toBuffer();
}

function patchZipEntryName(zipBuffer: Buffer, placeholder: string, replacement: string): Buffer {
  const source = Buffer.from(placeholder, 'utf8');
  const target = Buffer.from(replacement, 'utf8');
  if (source.length !== target.length) {
    throw new Error('ZIP entry name replacement must match byte length');
  }
  const patched = Buffer.from(zipBuffer);
  let offset = 0;
  let replacements = 0;
  while (true) {
    const idx = patched.indexOf(source, offset);
    if (idx === -1) break;
    target.copy(patched, idx);
    replacements += 1;
    offset = idx + source.length;
  }
  if (replacements < 2) {
    throw new Error('Expected placeholder name in both local header and central directory');
  }
  return patched;
}

describe('validateResumeBuffer', () => {
  const maxBytes = 5 * 1024 * 1024;

  it('accepts a valid PDF buffer', () => {
    const buf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF', 'utf8');
    const res = validateResumeBuffer('resume.pdf', 'application/pdf', buf, maxBytes);
    expect(res.ok).toBe(true);
    expect(res.extension).toBe('.pdf');
  });

  it('accepts a valid DOCX buffer containing PK header and word/document.xml', () => {
    const buf = buildSyntheticDocx();
    const res = validateResumeBuffer('cv.docx', DOCX_MIME, buf, maxBytes);
    expect(res.ok).toBe(true);
    expect(res.extension).toBe('.docx');
  });

  it('rejects non-ZIP bytes spoofed with PK header and word/document.xml text', () => {
    const buf = Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      Buffer.from('...word/document.xml...'),
    ]);
    const res = validateResumeBuffer('spoofed.docx', DOCX_MIME, buf, maxBytes);
    expect(res.ok).toBe(false);
  });

  it('rejects a renamed executable disguised as PDF', () => {
    const exe = Buffer.from('MZ\x90\x00\x03\x00\x00\x00', 'binary');
    const res = validateResumeBuffer('malware.pdf', 'application/pdf', exe, maxBytes);
    expect(res.ok).toBe(false);
  });

  it('rejects a ZIP disguised as DOCX without word/document.xml', () => {
    const zip = new AdmZip();
    zip.addFile('plain.txt', Buffer.from('not a docx', 'utf8'));
    const res = validateResumeBuffer('fake.docx', DOCX_MIME, zip.toBuffer(), maxBytes);
    expect(res.ok).toBe(false);
  });

  it('rejects oversized files', () => {
    const big = Buffer.alloc(maxBytes + 1, 0x25);
    const res = validateResumeBuffer('big.pdf', 'application/pdf', big, maxBytes);
    expect(res.ok).toBe(false);
  });

  it('rejects a synthetic DOCX zip bomb exceeding compression ratio limit', () => {
    const bombBuf = buildSyntheticDocx([
      { name: 'word/bomb.xml', data: Buffer.alloc(512 * 1024, 0x41) },
    ]);
    expect(bombBuf.length).toBeLessThan(10 * 1024);

    const res = validateResumeBuffer('ratio-bomb.docx', DOCX_MIME, bombBuf, maxBytes);
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('compression ratio');
  });

  it('rejects a synthetic DOCX zip bomb exceeding max total uncompressed size', () => {
    const lowCompressBlock = Buffer.alloc(70 * 1024);
    let seed = 0x12345678;
    for (let i = 0; i < lowCompressBlock.length; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      lowCompressBlock[i] = (seed >>> 24) & 0xff;
    }
    const mediumRatioEntry = Buffer.concat([lowCompressBlock, Buffer.alloc(830 * 1024, 0x42)]);
    const entries = Array.from({ length: 24 }, (_, idx) => ({
      name: `word/chunk-${idx}.xml`,
      data: mediumRatioEntry,
    }));

    const bombBuf = buildSyntheticDocx(entries);
    expect(bombBuf.length).toBeLessThan(maxBytes);

    const res = validateResumeBuffer('size-bomb.docx', DOCX_MIME, bombBuf, maxBytes);
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('uncompressed content exceeds');
  });

  it('rejects a synthetic DOCX archive exceeding max entry count', () => {
    const extra = Array.from({ length: DOCX_ZIP_LIMITS.maxEntries + 5 }, (_, idx) => ({
      name: `word/item-${idx}.xml`,
      data: Buffer.from('<w:t>x</w:t>', 'utf8'),
    }));
    const manyEntriesBuf = buildSyntheticDocx(extra);
    expect(manyEntriesBuf.length).toBeLessThan(maxBytes);

    const res = validateResumeBuffer('many-entries.docx', DOCX_MIME, manyEntriesBuf, maxBytes);
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('entry count');
  });

  it('rejects synthetic DOCX archives with path traversal or absolute entry names', () => {
    const baseTraversal = buildSyntheticDocx([
      { name: 'word/safe_placeholder.xml', data: Buffer.from('evil', 'utf8') },
    ]);
    const traversalBuf = patchZipEntryName(
      baseTraversal,
      'word/safe_placeholder.xml',
      'word/../../../evil001.xml',
    );
    expect(
      new AdmZip(traversalBuf).getEntries().some((entry) => entry.entryName.includes('..')),
    ).toBe(true);

    const traversalRes = validateResumeBuffer('traversal.docx', DOCX_MIME, traversalBuf, maxBytes);
    expect(traversalRes.ok).toBe(false);
    expect(traversalRes.reason).toContain('unsafe entry path');

    const baseAbsolute = buildSyntheticDocx([
      { name: 'word/abs_path_placeholder', data: Buffer.from('evil', 'utf8') },
    ]);
    const absoluteBuf = patchZipEntryName(
      baseAbsolute,
      'word/abs_path_placeholder',
      '/etc/passwd_evil_file.xml',
    );
    const absoluteRes = validateResumeBuffer('absolute.docx', DOCX_MIME, absoluteBuf, maxBytes);
    expect(absoluteRes.ok).toBe(false);
    expect(absoluteRes.reason).toContain('unsafe entry path');
  });

  it('rejects synthetic DOCX archives containing Unix symlink entries', () => {
    const symlinkBuf = buildSyntheticDocx([
      {
        name: 'word/link.xml',
        data: Buffer.from('/etc/passwd', 'utf8'),
        attr: (0o120777 << 16) >>> 0,
      },
    ]);
    const res = validateResumeBuffer('symlink.docx', DOCX_MIME, symlinkBuf, maxBytes);
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('symbolic links');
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
