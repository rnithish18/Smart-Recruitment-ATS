import AdmZip from 'adm-zip';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function neutralizeFormula(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

function colRef(indexZero: number): string {
  let n = indexZero + 1;
  let col = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    col = String.fromCharCode(65 + rem) + col;
    n = Math.floor((n - 1) / 26);
  }
  return col;
}

type CellValue = string | number | null | undefined;

function buildSheetXml(rows: CellValue[][]): string {
  const rowsXml = rows
    .map((cells, rIdx) => {
      const rowNum = rIdx + 1;
      const cellsXml = cells
        .map((val, cIdx) => {
          if (val === null || val === undefined || val === '') return '';
          const ref = `${colRef(cIdx)}${rowNum}`;
          if (typeof val === 'number' && Number.isFinite(val)) {
            return `<c r="${ref}"><v>${val}</v></c>`;
          }
          const safe = escapeXml(neutralizeFormula(String(val)));
          return `<c r="${ref}" t="inlineStr"><is><t>${safe}</t></is></c>`;
        })
        .filter(Boolean)
        .join('');
      return `<row r="${rowNum}">${cellsXml}</row>`;
    })
    .join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<sheetData>${rowsXml}</sheetData>` +
    '</worksheet>'
  );
}

export interface AnalyticsExportData {
  companyName?: string;
  dateRange: {
    from: string;
    to: string;
    timeZone: string;
  };
  openings: { publishedJobsCount: number; totalOpenings: number };
  applicationsTotal: number;
  cohortTotal: number;
  rejectedTotal?: number;
  completionRate: { numerator: number; denominator: number; percentage: number | null };
  volumeByWeek: Array<{ weekStart: string; count: number }>;
  funnel: Array<{
    stage: string;
    count: number;
    conversion: { percentage: number | null };
  }>;
  stageBreakdown: Array<{ status: string; count: number; percentage: number | null }>;
  rejectionBreakdown?: Array<{ code: string; label: string; count: number; percentage: number | null }>;
  topSkills: Array<{ skill: string; count: number; percentage: number | null }>;
  timeToHire: { sampleSize: number; medianDays: number | null; averageDays: number | null };
  offers: {
    acceptanceRate: { percentage: number | null };
    accepted: number;
    declined: number;
    pending: number;
  };
  interviews: {
    reliabilityRate: { percentage: number | null };
    cancelledCount: number;
    rescheduleCount: number;
  };
  interviewRatings: { averageRating: number | null; ratingCount: number };
  notifications: {
    successRate: { percentage: number | null };
    sent: number;
    failed: number;
    simulated: number;
    pending: number;
  };
}

function fmtPct(value: number | null): string {
  return value === null ? 'Not enough data' : `${value}%`;
}

function formatIsoInZone(iso: string, timeZone: string): string {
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

export function buildAnalyticsXlsxBuffer(report: AnalyticsExportData): Buffer {
  const fromDate = formatIsoInZone(report.dateRange.from, report.dateRange.timeZone);
  const toDate = formatIsoInZone(report.dateRange.to, report.dateRange.timeZone);

  const summaryRows: CellValue[][] = [
    ['Smart Recruitment ATS — Hiring Analytics Report'],
    ['Company', report.companyName ?? 'Company Workspace'],
    ['Date Range', `${fromDate} to ${toDate} (${report.dateRange.timeZone})`],
    [],
    ['Metric', 'Value', 'Detail'],
    ['Published Jobs', report.openings.publishedJobsCount, `${report.openings.totalOpenings} total openings`],
    ['Applications Submitted (Range)', report.applicationsTotal, `${report.cohortTotal} in cohort`],
    ['Application Completion Rate', fmtPct(report.completionRate.percentage), `${report.completionRate.numerator}/${report.completionRate.denominator}`],
    ['Time to Hire (Median Days)', report.timeToHire.medianDays ?? 'Not enough data', `Sample: ${report.timeToHire.sampleSize}`],
    ['Offer Acceptance Rate', fmtPct(report.offers.acceptanceRate.percentage), `${report.offers.accepted} accepted, ${report.offers.declined} declined, ${report.offers.pending} pending`],
    ['Interview Scheduling Reliability', fmtPct(report.interviews.reliabilityRate.percentage), `${report.interviews.rescheduleCount} reschedules, ${report.interviews.cancelledCount} cancelled`],
    ['Average Interview Rating', report.interviewRatings.averageRating ?? 'Not enough data', `${report.interviewRatings.ratingCount} ratings`],
    ['Notification Delivery Success', fmtPct(report.notifications.successRate.percentage), `Sent: ${report.notifications.sent}, Simulated: ${report.notifications.simulated}, Failed: ${report.notifications.failed}`],
    [],
    ['Top Applicant Skills', 'Applicants', 'Share'],
    ...report.topSkills.map((s) => [s.skill, s.count, fmtPct(s.percentage)]),
  ];

  const pipelineRows: CellValue[][] = [
    ['Hiring Analytics — Pipeline & Rejection Breakdown'],
    ['Date Range', `${fromDate} to ${toDate} (${report.dateRange.timeZone})`],
    [],
    ['Funnel Stage', 'Reached Count', 'Step Conversion'],
    ...report.funnel.map((f) => [f.stage, f.count, fmtPct(f.conversion.percentage)]),
    [],
    ['Current Stage Distribution', 'Count', 'Share'],
    ...report.stageBreakdown.map((s) => [s.status, s.count, fmtPct(s.percentage)]),
    [],
    ['Applications Per Week', 'Submitted Count'],
    ...report.volumeByWeek.map((w) => [w.weekStart, w.count]),
  ];

  if (report.rejectionBreakdown && report.rejectionBreakdown.length > 0) {
    pipelineRows.push([]);
    pipelineRows.push(['Internal Rejection Reason Category', 'Rejected Count', 'Share']);
    for (const r of report.rejectionBreakdown) {
      pipelineRows.push([r.label, r.count, fmtPct(r.percentage)]);
    }
  }

  const zip = new AdmZip();

  zip.addFile(
    '[Content_Types].xml',
    Buffer.from(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '</Types>',
      'utf8',
    ),
  );

  zip.addFile(
    '_rels/.rels',
    Buffer.from(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>',
      'utf8',
    ),
  );

  zip.addFile(
    'xl/workbook.xml',
    Buffer.from(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets>' +
        '<sheet name="Summary" sheetId="1" r:id="rId1"/>' +
        '<sheet name="Funnel and Stages" sheetId="2" r:id="rId2"/>' +
        '</sheets></workbook>',
      'utf8',
    ),
  );

  zip.addFile(
    'xl/_rels/workbook.xml.rels',
    Buffer.from(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>' +
        '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        '</Relationships>',
      'utf8',
    ),
  );

  zip.addFile(
    'xl/styles.xml',
    Buffer.from(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>' +
        '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>' +
        '</styleSheet>',
      'utf8',
    ),
  );

  zip.addFile('xl/worksheets/sheet1.xml', Buffer.from(buildSheetXml(summaryRows), 'utf8'));
  zip.addFile('xl/worksheets/sheet2.xml', Buffer.from(buildSheetXml(pipelineRows), 'utf8'));

  return zip.toBuffer();
}
