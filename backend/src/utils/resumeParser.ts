import AdmZip from 'adm-zip';
import { extractText } from 'unpdf';

function decodeXmlEntities(xmlText: string): string {
  return xmlText
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function extractDocxXmlText(xml: string): string {
  const withBreaks = xml
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:br\b[^>]*\/>/g, '\n')
    .replace(/<\/w:tc>/g, ' ')
    .replace(/<w:tab\b[^>]*\/>/g, ' ');
  const stripped = withBreaks.replace(/<[^>]+>/g, '');
  return decodeXmlEntities(stripped)
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

/**
 * Extracts readable text purely in memory from a validated PDF or DOCX resume buffer.
 * Callers must never log or persist the returned string.
 */
export async function extractResumeTextInMemory(
  buffer: Buffer,
  mimeType: string,
): Promise<string> {
  if (mimeType === 'application/pdf') {
    try {
      const { text } = await extractText(new Uint8Array(buffer), { mergePages: true });
      return (typeof text === 'string' ? text : '').trim();
    } catch {
      return '';
    }
  }

  if (
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    try {
      const zip = new AdmZip(buffer);
      const entry = zip.getEntry('word/document.xml');
      if (!entry) return '';
      const xml = entry.getData().toString('utf8');
      return extractDocxXmlText(xml);
    } catch {
      return '';
    }
  }

  return '';
}
