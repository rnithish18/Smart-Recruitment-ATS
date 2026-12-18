import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import AdmZip from 'adm-zip';
import { describe, expect, it } from 'vitest';
import { extractResumeTextInMemory } from '../src/utils/resumeParser.js';

describe('extractResumeTextInMemory', () => {
  it('extracts text from a PDFKit PDF buffer', async () => {
    const buf = await new Promise<Buffer>((resolve) => {
      const doc = new PDFDocument();
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.text('Asha Tester\nasha@example.com\nEXPERIENCE\nNode.js PostgreSQL');
      doc.end();
    });

    const text = await extractResumeTextInMemory(buf, 'application/pdf');
    expect(text).toContain('asha@example.com');
    expect(text).toContain('Node.js');
  });

  it('extracts text from a seeded PDF buffer if present on disk', async () => {
    const dir = path.resolve(process.cwd(), 'uploads/resumes');
    if (fs.existsSync(dir)) {
      const seedPdf = fs.readdirSync(dir).find((f) => f.startsWith('seed-') && f.endsWith('.pdf'));
      if (seedPdf) {
        const buf = fs.readFileSync(path.join(dir, seedPdf));
        const text = await extractResumeTextInMemory(buf, 'application/pdf');
        expect(text.length).toBeGreaterThan(20);
      }
    }
  });

  it('extracts text from a DOCX buffer', async () => {
    const zip = new AdmZip();
    zip.addFile(
      'word/document.xml',
      Buffer.from('<w:document><w:body><w:p><w:r><w:t>Hello TypeScript</w:t></w:r></w:p></w:body></w:document>'),
    );
    const text = await extractResumeTextInMemory(
      zip.toBuffer(),
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    expect(text).toContain('Hello TypeScript');
  });

  it('returns empty text for a synthetic DOCX zip bomb or traversal entry', async () => {
    const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

    const bombZip = new AdmZip();
    bombZip.addFile(
      'word/document.xml',
      Buffer.from('<w:document><w:body><w:p><w:r><w:t>Hidden</w:t></w:r></w:p></w:body></w:document>'),
    );
    bombZip.addFile('word/bomb.xml', Buffer.alloc(512 * 1024, 0x41));
    expect(await extractResumeTextInMemory(bombZip.toBuffer(), docxMime)).toBe('');

    const traversalZip = new AdmZip();
    traversalZip.addFile(
      'word/document.xml',
      Buffer.from('<w:document><w:body><w:p><w:r><w:t>Hidden</w:t></w:r></w:p></w:body></w:document>'),
    );
    traversalZip.addFile('word/safe_placeholder.xml', Buffer.from('payload'));
    const rawBuf = Buffer.from(traversalZip.toBuffer());
    const fromBytes = Buffer.from('word/safe_placeholder.xml', 'utf8');
    const toBytes = Buffer.from('word/../../../evil001.xml', 'utf8');
    let offset = 0;
    while (true) {
      const idx = rawBuf.indexOf(fromBytes, offset);
      if (idx === -1) break;
      toBytes.copy(rawBuf, idx);
      offset = idx + fromBytes.length;
    }
    expect(await extractResumeTextInMemory(rawBuf, docxMime)).toBe('');
  });
});
