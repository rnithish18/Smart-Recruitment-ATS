import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FONTS_DIR = path.resolve(__dirname, '../../assets/fonts');
const REGULAR_FONT = path.join(FONTS_DIR, 'IBMPlexSans-Regular.woff');
const SEMIBOLD_FONT = path.join(FONTS_DIR, 'IBMPlexSans-SemiBold.woff');

export interface OfferPdfPayload {
  companyName: string;
  candidateName: string;
  jobTitle: string;
  offerDate: string;
  startDate: string;
  formattedSalary: string;
  letterText: string;
}

export function generateOfferPdfBuffer(payload: OfferPdfPayload): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 56,
      info: {
        Title: `Offer Letter - ${payload.candidateName}`,
        Author: payload.companyName,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.registerFont('PlexRegular', REGULAR_FONT);
    doc.registerFont('PlexSemiBold', SEMIBOLD_FONT);

    doc.font('PlexSemiBold').fontSize(18).fillColor('#17202A').text(payload.companyName);
    doc.moveDown(0.3);
    doc
      .font('PlexRegular')
      .fontSize(10)
      .fillColor('#55616D')
      .text(`Offer Letter · Issued ${payload.offerDate}`);

    doc.moveDown(1.2);
    doc
      .font('PlexSemiBold')
      .fontSize(14)
      .fillColor('#17202A')
      .text(`${payload.jobTitle} — ${payload.candidateName}`);
    doc.moveDown(0.4);
    doc
      .font('PlexRegular')
      .fontSize(11)
      .fillColor('#17202A')
      .text(`Compensation: ${payload.formattedSalary}  |  Start date: ${payload.startDate}`);

    doc.moveDown(1.2);
    doc.font('PlexRegular').fontSize(11).fillColor('#17202A').text(payload.letterText, {
      lineGap: 4,
    });

    doc.end();
  });
}
