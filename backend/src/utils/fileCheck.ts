import path from 'node:path';
import AdmZip from 'adm-zip';
import sharp from 'sharp';

export interface FileCheckResult {
  ok: boolean;
  reason?: string;
  extension?: '.pdf' | '.docx';
}

export const DOCX_ZIP_LIMITS = {
  maxEntries: 250,
  maxTotalUncompressedBytes: 20 * 1024 * 1024,
  maxEntryUncompressedBytes: 20 * 1024 * 1024,
  maxCompressionRatio: 100,
} as const;

export type DocxArchiveCheckResult =
  | { ok: true; documentXml: Buffer }
  | { ok: false; reason: string };

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export type ImageCheckResult =
  | { ok: true; webpBuffer: Buffer }
  | { ok: false; status: 400 | 413 | 415; reason: string };

const PDF_MIME = 'application/pdf';
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function isUnsafeZipEntryPath(name: string): boolean {
  if (!name || name.includes('\0')) return true;
  if (name.startsWith('/') || name.startsWith('\\')) return true;
  if (/^[a-zA-Z]:/.test(name)) return true;
  return name.split(/[/\\]+/).some((segment) => segment === '..');
}

/**
 * Validates that a buffer is a well-formed DOCX ZIP archive within strict
 * entry count, uncompressed byte, compression ratio, and path-safety bounds.
 */
export function validateDocxArchive(buffer: Buffer): DocxArchiveCheckResult {
  const isZip =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04;
  if (!isZip) {
    return { ok: false, reason: 'File content is not a valid DOCX document' };
  }

  let zip: AdmZip;
  let entries: AdmZip.IZipEntry[];
  try {
    zip = new AdmZip(buffer);
    entries = zip.getEntries();
  } catch {
    return { ok: false, reason: 'File content is not a valid DOCX document' };
  }

  if (entries.length === 0 || entries.length > DOCX_ZIP_LIMITS.maxEntries) {
    return {
      ok: false,
      reason: `DOCX archive exceeds maximum allowed entry count (${DOCX_ZIP_LIMITS.maxEntries})`,
    };
  }

  let totalUncompressedBytes = 0;
  let totalCompressedBytes = 0;
  let documentEntry: AdmZip.IZipEntry | undefined;

  for (const entry of entries) {
    const rawName = entry.rawEntryName.toString('utf8');
    if (isUnsafeZipEntryPath(entry.entryName) || isUnsafeZipEntryPath(rawName)) {
      return { ok: false, reason: 'DOCX archive contains unsafe entry path' };
    }

    const posixMode = (entry.header.attr >>> 16) & 0o170000;
    if (posixMode === 0o120000) {
      return { ok: false, reason: 'DOCX archive must not contain symbolic links' };
    }

    const isTemporaryFolder = (entry as unknown as { temporary?: boolean }).temporary === true;
    if (entry.isDirectory || isTemporaryFolder) {
      continue;
    }

    if (entry.header.encrypted) {
      return { ok: false, reason: 'Encrypted DOCX archives are not supported' };
    }

    const uncompressedSize = entry.header.size;
    const compressedSize = entry.header.compressedSize;
    if (compressedSize > buffer.length || uncompressedSize < 0) {
      return { ok: false, reason: 'File content is not a valid DOCX document' };
    }
    if (uncompressedSize > DOCX_ZIP_LIMITS.maxEntryUncompressedBytes) {
      return { ok: false, reason: 'DOCX archive uncompressed content exceeds allowed limit' };
    }
    if (
      uncompressedSize > 0 &&
      (compressedSize === 0 || uncompressedSize / compressedSize > DOCX_ZIP_LIMITS.maxCompressionRatio)
    ) {
      return { ok: false, reason: 'DOCX archive exceeds maximum allowed compression ratio' };
    }

    totalUncompressedBytes += uncompressedSize;
    totalCompressedBytes += compressedSize;
    if (totalUncompressedBytes > DOCX_ZIP_LIMITS.maxTotalUncompressedBytes) {
      return { ok: false, reason: 'DOCX archive uncompressed content exceeds allowed limit' };
    }

    if (entry.entryName === 'word/document.xml') {
      documentEntry = entry;
    }
  }

  if (
    totalUncompressedBytes > 0 &&
    (totalCompressedBytes === 0 ||
      totalUncompressedBytes / totalCompressedBytes > DOCX_ZIP_LIMITS.maxCompressionRatio)
  ) {
    return { ok: false, reason: 'DOCX archive exceeds maximum allowed compression ratio' };
  }

  if (!documentEntry) {
    return { ok: false, reason: 'File content is not a valid DOCX document' };
  }

  try {
    const documentXml = documentEntry.getData();
    if (documentXml.length > DOCX_ZIP_LIMITS.maxEntryUncompressedBytes) {
      return { ok: false, reason: 'DOCX archive uncompressed content exceeds allowed limit' };
    }
    if (
      documentXml.length > 0 &&
      (documentEntry.header.compressedSize === 0 ||
        documentXml.length / documentEntry.header.compressedSize > DOCX_ZIP_LIMITS.maxCompressionRatio)
    ) {
      return { ok: false, reason: 'DOCX archive exceeds maximum allowed compression ratio' };
    }
    return { ok: true, documentXml };
  } catch {
    return { ok: false, reason: 'File content is not a valid DOCX document' };
  }
}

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
    const docxCheck = validateDocxArchive(buffer);
    if (!docxCheck.ok) {
      return { ok: false, reason: docxCheck.reason };
    }
    return { ok: true, extension: '.docx' };
  }

  return { ok: false, reason: 'Only PDF and DOCX resume files are allowed' };
}

function detectImageSignature(buffer: Buffer): 'jpeg' | 'png' | 'webp' | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

export async function validateAndNormalizePhotoBuffer(
  originalName: string,
  mimeType: string,
  buffer: Buffer,
  maxBytes: number = MAX_PHOTO_BYTES,
): Promise<ImageCheckResult> {
  if (buffer.length === 0) {
    return { ok: false, status: 400, reason: 'Uploaded photo is empty' };
  }
  if (buffer.length > maxBytes) {
    return { ok: false, status: 413, reason: 'Profile photo exceeds maximum size of 2 MB' };
  }

  const ext = path.extname(originalName).toLowerCase();
  const normalizedMime = mimeType.toLowerCase();
  const detected = detectImageSignature(buffer);

  if (!detected) {
    return {
      ok: false,
      status: 415,
      reason: 'File content is not a valid JPG, PNG, or WebP image',
    };
  }

  const expectedByFormat: Record<'jpeg' | 'png' | 'webp', { exts: string[]; mimes: string[] }> = {
    jpeg: { exts: ['.jpg', '.jpeg'], mimes: ['image/jpeg', 'image/jpg'] },
    png: { exts: ['.png'], mimes: ['image/png'] },
    webp: { exts: ['.webp'], mimes: ['image/webp'] },
  };
  const expected = expectedByFormat[detected];
  if (!expected.exts.includes(ext) || !expected.mimes.includes(normalizedMime)) {
    return {
      ok: false,
      status: 415,
      reason: 'Image extension or MIME type does not match the file content',
    };
  }

  try {
    // Re-encode to 256x256 square WebP after EXIF auto-orientation, stripping EXIF/GPS/XMP metadata
    const webpBuffer = await sharp(buffer, { limitInputPixels: 25_000_000 })
      .rotate()
      .resize(256, 256, { fit: 'cover', position: 'centre' })
      .webp({ quality: 82 })
      .toBuffer();

    return { ok: true, webpBuffer };
  } catch {
    return {
      ok: false,
      status: 415,
      reason: 'Could not decode image file. Upload a valid JPG, PNG, or WebP photo.',
    };
  }
}

export const MAX_ONBOARDING_DOC_BYTES = 5 * 1024 * 1024;

export type OnboardingDocCheckResult =
  | { ok: true; extension: '.pdf' | '.jpg' | '.png'; mimeType: string }
  | { ok: false; status: 400 | 413 | 415; reason: string };

export function validateOnboardingDocBuffer(
  originalName: string,
  mimeType: string,
  buffer: Buffer,
  maxBytes: number = MAX_ONBOARDING_DOC_BYTES,
): OnboardingDocCheckResult {
  if (buffer.length === 0) {
    return { ok: false, status: 400, reason: 'Uploaded document is empty' };
  }
  if (buffer.length > maxBytes) {
    return {
      ok: false,
      status: 413,
      reason: `Document exceeds maximum size of ${Math.round(maxBytes / (1024 * 1024))} MB`,
    };
  }

  const ext = path.extname(originalName).toLowerCase();
  const normalizedMime = mimeType.toLowerCase();

  if (ext === '.pdf') {
    if (normalizedMime !== PDF_MIME) {
      return { ok: false, status: 415, reason: 'Declared MIME type does not match .pdf extension' };
    }
    if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      return { ok: false, status: 415, reason: 'File content is not a valid PDF document' };
    }
    return { ok: true, extension: '.pdf', mimeType: PDF_MIME };
  }

  const detectedImg = detectImageSignature(buffer);
  if ((ext === '.jpg' || ext === '.jpeg') && detectedImg === 'jpeg') {
    if (normalizedMime !== 'image/jpeg' && normalizedMime !== 'image/jpg') {
      return { ok: false, status: 415, reason: 'Declared MIME type does not match JPEG extension' };
    }
    return { ok: true, extension: '.jpg', mimeType: 'image/jpeg' };
  }

  if (ext === '.png' && detectedImg === 'png') {
    if (normalizedMime !== 'image/png') {
      return { ok: false, status: 415, reason: 'Declared MIME type does not match PNG extension' };
    }
    return { ok: true, extension: '.png', mimeType: 'image/png' };
  }

  return {
    ok: false,
    status: 415,
    reason: 'Upload a valid PDF, JPG, or PNG file (max 5 MB) with matching file signature',
  };
}
