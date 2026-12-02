import path from 'node:path';

export interface FileCheckResult {
  ok: boolean;
  reason?: string;
  extension?: '.pdf' | '.docx';
}

const PDF_MIME = 'application/pdf';
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export function validateResumeBuffer(
  originalName: string,
  mimeType: string,
  buffer: Buffer,
  maxBytes: number,
): FileCheckResult {
  if (buffer.length === 0) {
    return { ok: false, reason: 'Uploaded file is empty' };
  }
  if (buffer.length > maxBytes) {
    return { ok: false, reason: `File exceeds maximum size of ${Math.round(maxBytes / (1024 * 1024))} MB` };
  }

  const ext = path.extname(originalName).toLowerCase();
  if (ext === '.pdf') {
    if (mimeType !== PDF_MIME) {
      return { ok: false, reason: 'Declared MIME type does not match .pdf extension' };
    }
    // Check %PDF- magic bytes
    if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      return { ok: false, reason: 'File content is not a valid PDF document' };
    }
    return { ok: true, extension: '.pdf' };
  }

  if (ext === '.docx') {
    if (mimeType !== DOCX_MIME) {
      return { ok: false, reason: 'Declared MIME type does not match .docx extension' };
    }
    // Check ZIP magic bytes PK\x03\x04 and presence of word/document.xml
    const isZip =
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      buffer[2] === 0x03 &&
      buffer[3] === 0x04;
    if (!isZip || !buffer.includes(Buffer.from('word/document.xml', 'utf8'))) {
      return { ok: false, reason: 'File content is not a valid DOCX document' };
    }
    return { ok: true, extension: '.docx' };
  }

  return { ok: false, reason: 'Only PDF and DOCX resume files are allowed' };
}
