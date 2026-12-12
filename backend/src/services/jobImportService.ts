import crypto from 'node:crypto';
import { createJobSchema, type CreateJobInput } from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { badRequest, forbidden } from '../utils/errors.js';

const MAX_IMPORT_ROWS = 100;

const SUPPORTED_HEADERS = new Set([
  'title',
  'department',
  'location',
  'workmode',
  'employmenttype',
  'description',
  'requirements',
  'skills',
  'minexperienceyears',
  'salarymin',
  'salarymax',
  'salarycurrency',
  'openingsCount'.toLowerCase(),
]);

export function parseCsvMatrix(rawCsv: string): string[][] {
  const input = rawCsv.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (input[i + 1] === '\n') i += 1;
      row.push(field.trim());
      field = '';
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
    } else if (ch === '\n') {
      row.push(field.trim());
      field = '';
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }

  if (inQuotes) {
    throw badRequest('CSV contains an unclosed quoted field');
  }

  row.push(field.trim());
  if (row.some((cell) => cell !== '')) rows.push(row);
  return rows;
}

export interface CsvImportPreviewRow {
  rowNumber: number;
  valid: boolean;
  errors: string[];
  rawTitle: string;
  data: CreateJobInput | null;
}

function normalizeHeader(header: string): string {
  return header.trim().replace(/[\s_-]+/g, '').toLowerCase();
}

function parseOptionalInt(raw: string | undefined): number | null | undefined {
  if (raw === undefined || raw.trim() === '') return undefined;
  const num = Number(raw.trim());
  return num;
}

function parseSkillsList(raw: string | undefined): string[] {
  if (!raw || !raw.trim()) return [];
  const separator = raw.includes(';') ? ';' : ',';
  return raw
    .split(separator)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20);
}

export function previewJobCsvImport(csvText: string): {
  totalRows: number;
  validCount: number;
  invalidCount: number;
  rows: CsvImportPreviewRow[];
} {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    throw badRequest('CSV must include a header row and at least one job row');
  }

  const rawHeaders = matrix[0]!.map(normalizeHeader);
  const unknownHeaders = rawHeaders.filter((h) => h && !SUPPORTED_HEADERS.has(h));
  if (unknownHeaders.length > 0) {
    throw badRequest(`Unsupported CSV columns: ${unknownHeaders.join(', ')}`);
  }

  const dataRows = matrix.slice(1);
  if (dataRows.length > MAX_IMPORT_ROWS) {
    throw badRequest(`CSV import supports at most ${MAX_IMPORT_ROWS} rows per batch`);
  }

  const previewRows: CsvImportPreviewRow[] = dataRows.map((cells, index) => {
    const record: Record<string, string> = {};
    for (let c = 0; c < rawHeaders.length; c += 1) {
      const key = rawHeaders[c];
      if (key) {
        record[key] = cells[c] ?? '';
      }
    }

    const candidatePayload = {
      title: record.title ?? '',
      department: record.department ?? '',
      location: record.location ?? '',
      workMode: (record.workmode ?? '').toUpperCase(),
      employmentType: (record.employmenttype ?? '').toUpperCase(),
      description: record.description ?? '',
      requirements: record.requirements ?? '',
      skills: parseSkillsList(record.skills),
      minExperienceYears: parseOptionalInt(record.minexperienceyears),
      salaryMin: parseOptionalInt(record.salarymin),
      salaryMax: parseOptionalInt(record.salarymax),
      salaryCurrency: record.salarycurrency ? record.salarycurrency.toUpperCase() : undefined,
      openingsCount: record.openingscount ? Number(record.openingscount) : 1,
    };

    const parsed = createJobSchema.safeParse(candidatePayload);
    if (!parsed.success) {
      const errors = parsed.error.issues.map((iss) => {
        const pathStr = iss.path.length > 0 ? `${iss.path.join('.')}: ` : '';
        return `${pathStr}${iss.message}`;
      });
      return {
        rowNumber: index + 2,
        valid: false,
        errors,
        rawTitle: record.title || `Row ${index + 2}`,
        data: null,
      };
    }

    return {
      rowNumber: index + 2,
      valid: true,
      errors: [],
      rawTitle: parsed.data.title,
      data: parsed.data,
    };
  });

  const validCount = previewRows.filter((r) => r.valid).length;
  return {
    totalRows: previewRows.length,
    validCount,
    invalidCount: previewRows.length - validCount,
    rows: previewRows,
  };
}

function makeSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${base || 'job'}-${crypto.randomBytes(3).toString('hex')}`;
}

export async function commitJobCsvImport(
  companyId: string | null,
  actorId: string,
  csvText: string,
  skipInvalid: boolean,
) {
  if (!companyId) throw forbidden();

  const preview = previewJobCsvImport(csvText);
  if (!skipInvalid && preview.invalidCount > 0) {
    throw badRequest(
      `CSV contains ${preview.invalidCount} invalid row(s). Fix errors or skip invalid rows.`,
    );
  }

  const validRows = preview.rows.filter((r): r is CsvImportPreviewRow & { data: CreateJobInput } => r.valid && r.data !== null);
  if (validRows.length === 0) {
    throw badRequest('No valid job rows available to import');
  }

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { verificationStatus: true },
  });
  const approvalStatus = company?.verificationStatus === 'VERIFIED' ? 'APPROVED' : 'PENDING_REVIEW';

  const createdJobs = await prisma.$transaction(async (tx) => {
    const created: Array<{ id: string; slug: string; title: string; status: string }> = [];
    for (const row of validRows) {
      const input = row.data;
      const job = await tx.job.create({
        data: {
          companyId,
          createdBy: actorId,
          slug: makeSlug(input.title),
          title: input.title,
          department: input.department,
          location: input.location,
          workMode: input.workMode,
          employmentType: input.employmentType,
          description: input.description,
          requirements: input.requirements,
          skills: input.skills ?? [],
          minExperienceYears: input.minExperienceYears ?? null,
          salaryMin: input.salaryMin ?? null,
          salaryMax: input.salaryMax ?? null,
          salaryCurrency: input.salaryCurrency ? input.salaryCurrency.toUpperCase() : null,
          openingsCount: input.openingsCount ?? 1,
          status: 'DRAFT',
          approvalStatus,
        },
        select: { id: true, slug: true, title: true, status: true },
      });
      created.push(job);
    }

    await tx.activityLog.create({
      data: {
        companyId,
        actorId,
        action: 'JOBS_CSV_IMPORTED',
        entityType: 'job',
        entityId: created[0]!.id,
        details: {
          importedCount: created.length,
          skippedCount: preview.invalidCount,
        },
      },
    });

    return created;
  });

  return {
    importedCount: createdJobs.length,
    skippedCount: preview.invalidCount,
    jobs: createdJobs,
  };
}
