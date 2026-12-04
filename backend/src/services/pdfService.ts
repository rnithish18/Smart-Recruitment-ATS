import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import type { ResumeBuilderInput } from '@ats/shared';
import type { AnalyticsExportData } from '../utils/xlsx.js';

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

function drawSectionHeading(doc: PDFKit.PDFDocument, heading: string, compact: boolean) {
  doc.moveDown(compact ? 0.55 : 0.85);
  doc
    .font('PlexSemiBold')
    .fontSize(compact ? 11 : 12)
    .fillColor('#111A33')
    .text(heading.toUpperCase());
  const y = doc.y + 2;
  doc
    .moveTo(doc.page.margins.left, y)
    .lineTo(doc.page.width - doc.page.margins.right, y)
    .lineWidth(0.75)
    .strokeColor('#D0D7E6')
    .stroke();
  doc.moveDown(compact ? 0.35 : 0.5);
}

export function generateResumeBuilderPdfBuffer(input: ResumeBuilderInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const compact = input.template === 'compact';
    const doc = new PDFDocument({
      size: 'A4',
      margin: compact ? 40 : 52,
      info: {
        Title: `Resume - ${input.fullName}`,
        Author: input.fullName,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.registerFont('PlexRegular', REGULAR_FONT);
    doc.registerFont('PlexSemiBold', SEMIBOLD_FONT);

    doc.font('PlexSemiBold').fontSize(compact ? 18 : 20).fillColor('#111A33').text(input.fullName);
    doc.font('PlexRegular').fontSize(compact ? 10 : 11).fillColor('#2457D6').text(input.headline);

    const contactParts = [input.email, input.phone ?? null, input.city].filter(Boolean);
    doc
      .font('PlexRegular')
      .fontSize(compact ? 9 : 10)
      .fillColor('#54607F')
      .text(contactParts.join(' · '));

    if (input.links.length > 0) {
      doc
        .font('PlexRegular')
        .fontSize(9)
        .fillColor('#54607F')
        .text(input.links.map((l) => `${l.label}: ${l.url}`).join(' · '));
    }

    drawSectionHeading(doc, 'Summary', compact);
    doc
      .font('PlexRegular')
      .fontSize(compact ? 9.5 : 10.5)
      .fillColor('#111A33')
      .text(input.summary, { lineGap: compact ? 2 : 3 });

    drawSectionHeading(doc, 'Skills', compact);
    doc
      .font('PlexRegular')
      .fontSize(compact ? 9.5 : 10.5)
      .fillColor('#111A33')
      .text(input.skills.join(' · '), { lineGap: 2 });

    if (input.experience.length > 0) {
      drawSectionHeading(doc, 'Experience', compact);
      for (const exp of input.experience) {
        doc
          .font('PlexSemiBold')
          .fontSize(compact ? 10 : 10.5)
          .fillColor('#111A33')
          .text(`${exp.role} — ${exp.company}`, { continued: true });
        doc
          .font('PlexRegular')
          .fontSize(compact ? 9 : 9.5)
          .fillColor('#54607F')
          .text(`  (${exp.duration})`);
        doc
          .font('PlexRegular')
          .fontSize(compact ? 9.5 : 10)
          .fillColor('#111A33')
          .text(exp.highlights, { indent: 8, lineGap: 2 });
        doc.moveDown(compact ? 0.25 : 0.4);
      }
    }

    if (input.education.length > 0) {
      drawSectionHeading(doc, 'Education', compact);
      for (const edu of input.education) {
        doc
          .font('PlexSemiBold')
          .fontSize(compact ? 9.5 : 10.5)
          .fillColor('#111A33')
          .text(`${edu.degree} — ${edu.institution} (${edu.year})`);
      }
    }

    doc.end();
  });
}

function fmtMetricPct(value: number | null): string {
  return value === null ? 'Not enough data' : `${value}%`;
}

function formatIsoDateInZone(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function generateAnalyticsReportPdfBuffer(report: AnalyticsExportData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: {
        Title: `Hiring Analytics Report - ${report.companyName ?? 'Company'}`,
        Author: report.companyName ?? 'Smart Recruitment ATS',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.registerFont('PlexRegular', REGULAR_FONT);
    doc.registerFont('PlexSemiBold', SEMIBOLD_FONT);

    const fromDate = formatIsoDateInZone(report.dateRange.from, report.dateRange.timeZone);
    const toDate = formatIsoDateInZone(report.dateRange.to, report.dateRange.timeZone);

    doc
      .font('PlexSemiBold')
      .fontSize(18)
      .fillColor('#111A33')
      .text(`${report.companyName ?? 'Company'} — Hiring Analytics Report`);
    doc
      .font('PlexRegular')
      .fontSize(10)
      .fillColor('#54607F')
      .text(`Date range: ${fromDate} to ${toDate} (${report.dateRange.timeZone})`);

    drawSectionHeading(doc, 'Key Metrics', true);
    const kpis = [
      `Published jobs: ${report.openings.publishedJobsCount} (${report.openings.totalOpenings} openings)`,
      `Applications submitted in range: ${report.applicationsTotal} (cohort: ${report.cohortTotal})`,
      `Application completion rate: ${fmtMetricPct(report.completionRate.percentage)}`,
      `Median time to hire: ${report.timeToHire.medianDays !== null ? `${report.timeToHire.medianDays} days (n=${report.timeToHire.sampleSize})` : 'Not enough data'}`,
      `Offer acceptance rate: ${fmtMetricPct(report.offers.acceptanceRate.percentage)} (${report.offers.accepted} accepted / ${report.offers.declined} declined / ${report.offers.pending} pending)`,
      `Interview scheduling reliability: ${fmtMetricPct(report.interviews.reliabilityRate.percentage)} (${report.interviews.rescheduleCount} reschedules / ${report.interviews.cancelledCount} cancelled)`,
      `Average interview rating: ${report.interviewRatings.averageRating !== null ? `${report.interviewRatings.averageRating}/5 (n=${report.interviewRatings.ratingCount})` : 'Not enough data'}`,
      `Notification success rate: ${fmtMetricPct(report.notifications.successRate.percentage)} (Simulated: ${report.notifications.simulated})`,
    ];
    for (const line of kpis) {
      doc.font('PlexRegular').fontSize(10).fillColor('#111A33').text(`• ${line}`);
    }

    drawSectionHeading(doc, 'Pipeline Funnel', true);
    for (const step of report.funnel) {
      doc
        .font('PlexRegular')
        .fontSize(10)
        .fillColor('#111A33')
        .text(`${step.stage}: ${step.count} reached (${fmtMetricPct(step.conversion.percentage)})`);
    }

    drawSectionHeading(doc, 'Current Stage Distribution', true);
    for (const st of report.stageBreakdown) {
      doc
        .font('PlexRegular')
        .fontSize(10)
        .fillColor('#111A33')
        .text(`${st.status}: ${st.count} (${fmtMetricPct(st.percentage)})`);
    }

    if (report.topSkills.length > 0) {
      drawSectionHeading(doc, 'Top Applicant Skills', true);
      for (const sk of report.topSkills) {
        doc
          .font('PlexRegular')
          .fontSize(10)
          .fillColor('#111A33')
          .text(`${sk.skill}: ${sk.count} (${fmtMetricPct(sk.percentage)})`);
      }
    }

    if (report.rejectionBreakdown && (report.rejectedTotal ?? 0) > 0) {
      drawSectionHeading(doc, 'Internal Rejection Reason Categories', true);
      for (const rej of report.rejectionBreakdown.filter((r) => r.count > 0)) {
        doc
          .font('PlexRegular')
          .fontSize(10)
          .fillColor('#111A33')
          .text(`${rej.label}: ${rej.count} (${fmtMetricPct(rej.percentage)})`);
      }
    }

    doc.end();
  });
}

export interface ApplicationDetailsPdfPayload {
  applicationId: string;
  candidateName: string;
  candidateEmail: string;
  companyName: string;
  jobTitle: string;
  department: string;
  location: string;
  workMode: string;
  employmentType: string;
  salaryText: string | null;
  currentStageLabel: string;
  submittedAt: string;
  resumeName: string;
  coverNote: string | null;
  history: Array<{ stageLabel: string; changedAt: string }>;
}

export function generateApplicationDetailsPdfBuffer(
  payload: ApplicationDetailsPdfPayload,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 52,
      info: {
        Title: `Application Summary - ${payload.jobTitle}`,
        Author: payload.companyName,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.registerFont('PlexRegular', REGULAR_FONT);
    doc.registerFont('PlexSemiBold', SEMIBOLD_FONT);

    doc.font('PlexSemiBold').fontSize(18).fillColor('#111A33').text(payload.companyName);
    doc
      .font('PlexRegular')
      .fontSize(10)
      .fillColor('#54607F')
      .text(`Application summary · Ref ${payload.applicationId.slice(0, 8).toUpperCase()}`);

    doc.moveDown(0.9);
    doc
      .font('PlexSemiBold')
      .fontSize(15)
      .fillColor('#111A33')
      .text(payload.jobTitle);
    doc
      .font('PlexRegular')
      .fontSize(10.5)
      .fillColor('#54607F')
      .text(
        `${payload.department} · ${payload.location} · ${payload.workMode} · ${payload.employmentType.replace('_', ' ')}`,
      );
    if (payload.salaryText) {
      doc
        .font('PlexRegular')
        .fontSize(10.5)
        .fillColor('#2457D6')
        .text(`Compensation listed: ${payload.salaryText}`);
    }

    drawSectionHeading(doc, 'Candidate & Submission', true);
    doc.font('PlexRegular').fontSize(10.5).fillColor('#111A33');
    doc.text(`Applicant: ${payload.candidateName} (${payload.candidateEmail})`);
    doc.text(`Submitted: ${payload.submittedAt}`);
    doc.text(`Current status: ${payload.currentStageLabel}`);
    doc.text(`Resume attached: ${payload.resumeName}`);

    if (payload.coverNote) {
      drawSectionHeading(doc, 'Cover Note', true);
      doc.font('PlexRegular').fontSize(10).fillColor('#111A33').text(payload.coverNote, {
        lineGap: 3,
      });
    }

    drawSectionHeading(doc, 'Public Stage History', true);
    for (const h of payload.history) {
      doc
        .font('PlexRegular')
        .fontSize(10)
        .fillColor('#111A33')
        .text(`• ${h.stageLabel} — ${h.changedAt}`);
    }

    doc.end();
  });
}

export interface OnboardingCertificatePdfPayload {
  candidateName: string;
  companyName: string;
  jobTitle: string;
  department: string;
  completedAt: string;
  tasksCompleted: number;
  verifiedDocTypes: string[];
}

export function generateOnboardingCertificatePdfBuffer(
  payload: OnboardingCertificatePdfPayload,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 56,
      info: {
        Title: `Onboarding Completion Certificate - ${payload.candidateName}`,
        Author: payload.companyName,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.registerFont('PlexRegular', REGULAR_FONT);
    doc.registerFont('PlexSemiBold', SEMIBOLD_FONT);

    // Decorative border
    doc
      .rect(36, 36, doc.page.width - 72, doc.page.height - 72)
      .lineWidth(1.5)
      .strokeColor('#2457D6')
      .stroke();

    doc.moveDown(1.5);
    doc
      .font('PlexSemiBold')
      .fontSize(13)
      .fillColor('#2457D6')
      .text(payload.companyName.toUpperCase(), { align: 'center' });

    doc.moveDown(0.8);
    doc
      .font('PlexSemiBold')
      .fontSize(24)
      .fillColor('#111A33')
      .text('Certificate of Onboarding Completion', { align: 'center' });

    doc.moveDown(1.4);
    doc
      .font('PlexRegular')
      .fontSize(12)
      .fillColor('#54607F')
      .text('This confirms that', { align: 'center' });

    doc.moveDown(0.5);
    doc
      .font('PlexSemiBold')
      .fontSize(20)
      .fillColor('#111A33')
      .text(payload.candidateName, { align: 'center' });

    doc.moveDown(0.7);
    doc
      .font('PlexRegular')
      .fontSize(12)
      .fillColor('#111A33')
      .text(`has completed all pre-joining onboarding steps for the position of`, {
        align: 'center',
      });
    doc
      .font('PlexSemiBold')
      .fontSize(14)
      .fillColor('#2457D6')
      .text(`${payload.jobTitle} (${payload.department})`, { align: 'center' });

    doc.moveDown(1.5);
    doc
      .font('PlexRegular')
      .fontSize(10.5)
      .fillColor('#54607F')
      .text(`Completed on: ${payload.completedAt}`, { align: 'center' });
    doc.text(`Verified documents: ${payload.verifiedDocTypes.join(', ')}`, { align: 'center' });
    doc.text(`Checklist tasks finished: ${payload.tasksCompleted}`, { align: 'center' });

    doc.moveDown(1.2);
    doc
      .font('PlexRegular')
      .fontSize(9.5)
      .fillColor('#54607F')
      .text('Employee information form verified and approved by Human Resources.', {
        align: 'center',
      });

    doc.end();
  });
}
