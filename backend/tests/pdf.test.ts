import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { generateOfferPdfBuffer } from '../src/services/pdfService.js';

function extractPdfTextAndCmaps(pdfBuffer: Buffer): string {
  const raw = pdfBuffer.toString('latin1');
  const parts: string[] = [raw];
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamRegex.exec(raw)) !== null) {
    const streamData = match[1];
    if (!streamData) continue;
    const compressed = Buffer.from(streamData, 'latin1');
    try {
      const inflated = zlib.inflateSync(compressed).toString('utf8');
      parts.push(inflated);
    } catch {
      // Not a FlateDecode stream
    }
  }
  return parts.join('\n');
}

describe('Offer PDF generation with IBM Plex Sans', () => {
  it('embeds IBM Plex Sans and preserves ₹ (U+20B9) in the generated PDF', async () => {
    const buf = await generateOfferPdfBuffer({
      companyName: 'Tidewell Labs',
      candidateName: 'Asha Nair',
      jobTitle: 'Senior Backend Engineer',
      offerDate: '2 Dec 2026',
      startDate: '4 Jan 2027',
      formattedSalary: '₹18,00,000',
      letterText: 'Dear Asha Nair, your annual compensation is ₹18,00,000 starting 4 Jan 2027.',
    });

    expect(buf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    const decoded = extractPdfTextAndCmaps(buf);
    // Embedded IBM Plex Sans font and ToUnicode CMap entry for U+20B9 (₹)
    expect(decoded).toContain('IBMPlexSans');
    expect(decoded.toLowerCase()).toContain('20b9');
  });
});
