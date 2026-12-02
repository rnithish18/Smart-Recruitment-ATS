import { describe, expect, it } from 'vitest';
import { validateResumeBuffer } from '../src/utils/fileCheck.js';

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
