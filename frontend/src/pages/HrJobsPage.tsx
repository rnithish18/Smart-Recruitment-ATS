import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  JOB_APPROVAL_LABELS,
  type JobApprovalStatus,
  type JobStatus,
  type PaginatedResponse,
} from '@ats/shared';
import { StaffShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  EmptyState,
  ErrorState,
  Pagination,
  Select,
  Table,
  TableSkeleton,
  Textarea,
  useToast,
  type BadgeTone,
} from '../components/ui';
import { useLanguage } from '../context/LanguageContext';
import { ApiClientError, apiRequest } from '../lib/api';

const SAMPLE_JOBS_CSV = [
  'title,department,location,workMode,employmentType,description,requirements,skills,minExperienceYears,salaryMin,salaryMax,salaryCurrency,openingsCount',
  '"Platform Support Engineer","Engineering","Bengaluru","HYBRID","FULL_TIME","Operate core hiring services, automate workflows, and collaborate with product teams.","3+ years building TypeScript web services with PostgreSQL.","TypeScript;PostgreSQL;Node.js",3,1200000,1800000,"INR",2',
].join('\n');

interface CsvPreviewResult {
  totalRows: number;
  validCount: number;
  invalidCount: number;
  rows: Array<{
    rowNumber: number;
    valid: boolean;
    errors: string[];
    rawTitle: string;
  }>;
}

interface StaffJobRow {
  id: string;
  slug: string;
  title: string;
  department: string;
  location: string;
  workMode: string;
  employmentType: string;
  openingsCount: number;
  status: JobStatus;
  approvalStatus?: JobApprovalStatus;
  applicationsCount: number;
  publishedAt: string | null;
  updatedAt: string;
}

const jobStatusTone: Record<JobStatus, BadgeTone> = {
  DRAFT: 'neutral',
  PUBLISHED: 'success',
  CLOSED: 'warning',
  ARCHIVED: 'outline',
};

export function HrJobsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const status = searchParams.get('status') ?? 'ALL';
  const includeArchived = searchParams.get('includeArchived') === 'true';
  const page = Number(searchParams.get('page') ?? 1) || 1;

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'ALL' || value === 'false') next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const queryStr = new URLSearchParams({
    ...(q ? { q } : {}),
    ...(status !== 'ALL' ? { status } : {}),
    ...(includeArchived ? { includeArchived: 'true' } : {}),
    page: String(page),
    pageSize: '20',
  }).toString();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['hr', 'jobs', queryStr],
    queryFn: () => apiRequest<PaginatedResponse<StaffJobRow>>(`/api/jobs?${queryStr}`),
  });

  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { t } = useLanguage();
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [skipInvalid, setSkipInvalid] = useState(false);
  const [previewData, setPreviewData] = useState<CsvPreviewResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const previewMutation = useMutation({
    mutationFn: () =>
      apiRequest<CsvPreviewResult>('/api/jobs/import/preview', {
        method: 'POST',
        body: JSON.stringify({ csvText }),
      }),
    onSuccess: (res) => {
      setPreviewData(res);
      setImportError(null);
    },
    onError: (err) => {
      setImportError(err instanceof ApiClientError ? err.message : 'Could not parse CSV rows.');
    },
  });

  const commitMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ importedCount: number; skippedCount: number }>('/api/jobs/import/commit', {
        method: 'POST',
        body: JSON.stringify({ csvText, skipInvalid }),
      }),
    onSuccess: async (res) => {
      setImportOpen(false);
      setCsvText('');
      setPreviewData(null);
      setSkipInvalid(false);
      setImportError(null);
      await queryClient.invalidateQueries({ queryKey: ['hr', 'jobs'] });
      showToast(`${t('csvImport.importedToast')} (${res.importedCount})`);
    },
    onError: (err) => {
      setImportError(err instanceof ApiClientError ? err.message : t('csvImport.invalidNotice'));
    },
  });

  const handleCsvFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setPreviewData(null);
    setImportError(null);
  };

  const downloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_JOBS_CSV], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sample-jobs-import.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <StaffShell
      title="Jobs"
      fullWidth
      primaryAction={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setImportError(null);
              setImportOpen(true);
            }}
          >
            {t('csvImport.openButton')}
          </Button>
          <Link
            to="/hr/jobs/new"
            className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
            style={{ background: 'var(--gradient-brand)' }}
          >
            Create job
          </Link>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="saas-card flex flex-wrap items-end gap-4 p-4">
          <div className="flex min-w-[220px] flex-1 flex-col gap-1.5">
            <label htmlFor="hr-jobs-q" className="text-[13px] font-medium text-[var(--color-text)]">
              Search jobs
            </label>
            <input
              id="hr-jobs-q"
              type="search"
              placeholder="e.g. Backend Engineer, Bengaluru"
              value={q}
              onChange={(e) => updateParam('q', e.target.value)}
              className="min-h-[44px] sm:min-h-[36px] rounded-[10px] border border-[var(--color-input-border)] bg-[var(--color-surface)] px-3 text-[14px] placeholder:text-[var(--color-text-muted)]"
            />
          </div>

          <div className="w-48">
            <Select
              label="Status"
              value={status}
              onValueChange={(v) => updateParam('status', v)}
              options={[
                { value: 'ALL', label: 'All active statuses' },
                { value: 'DRAFT', label: 'Draft' },
                { value: 'PUBLISHED', label: 'Published' },
                { value: 'CLOSED', label: 'Closed' },
                { value: 'ARCHIVED', label: 'Archived' },
              ]}
            />
          </div>

          <Checkbox
            label="Show archived"
            checked={includeArchived}
            onCheckedChange={(checked) => updateParam('includeArchived', String(checked))}
          />
        </div>

        {isLoading && <TableSkeleton rows={5} />}
        {isError && <ErrorState message="Could not load jobs." onRetry={() => refetch()} />}

        {data && data.data.length === 0 && (
          <EmptyState
            message="No jobs match your filters."
            action={
              <Link
                to="/hr/jobs/new"
                className="inline-flex min-h-[36px] items-center rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
              >
                Create job
              </Link>
            }
          />
        )}

        {data && data.data.length > 0 && (
          <div>
            <Table
              data={data.data}
              rowKey={(r) => r.id}
              onRowClick={(r) => navigate(`/hr/jobs/${r.id}`)}
              columns={[
                {
                  key: 'title',
                  header: 'Title',
                  render: (r) => <span className="font-medium">{r.title}</span>,
                },
                { key: 'department', header: 'Department', render: (r) => r.department },
                { key: 'location', header: 'Location', render: (r) => r.location },
                {
                  key: 'status',
                  header: 'Status',
                  render: (r) => (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={jobStatusTone[r.status]}>{r.status}</Badge>
                      {r.approvalStatus && r.approvalStatus !== 'APPROVED' && (
                        <Badge
                          tone={
                            r.approvalStatus === 'PENDING_REVIEW' ? 'warning' : 'danger'
                          }
                        >
                          {JOB_APPROVAL_LABELS[r.approvalStatus]}
                        </Badge>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'openingsCount',
                  header: 'Openings',
                  align: 'right',
                  render: (r) => r.openingsCount,
                },
                {
                  key: 'applicationsCount',
                  header: 'Applications',
                  align: 'right',
                  render: (r) => r.applicationsCount,
                },
              ]}
            />
            <Pagination
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              onPageChange={(p) => updateParam('page', String(p))}
            />
          </div>
        )}
      </div>

      <Dialog
        open={importOpen}
        onOpenChange={(open) => {
          setImportOpen(open);
          if (!open) {
            setImportError(null);
          }
        }}
        title={t('csvImport.dialogTitle')}
        description={t('csvImport.dialogDesc')}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-[13px] font-medium text-[var(--color-text)]" htmlFor="csv-file-upload">
              {t('csvImport.uploadLabel')}
            </label>
            <Button type="button" variant="quiet" size="sm" onClick={downloadSampleCsv}>
              {t('csvImport.downloadSample')}
            </Button>
          </div>
          <input
            id="csv-file-upload"
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => void handleCsvFileChange(e)}
            className="block w-full text-[13px] text-[var(--color-text-muted)] file:mr-3 file:rounded-[8px] file:border file:border-[var(--color-border)] file:bg-[var(--color-surface)] file:px-3 file:py-1.5 file:text-[13px] file:font-medium file:text-[var(--color-text)]"
          />

          <Textarea
            label={t('csvImport.pasteLabel')}
            rows={5}
            value={csvText}
            onChange={(e) => {
              setCsvText(e.target.value);
              setPreviewData(null);
              setImportError(null);
            }}
            placeholder={SAMPLE_JOBS_CSV}
          />

          {importError && <ErrorState message={importError} />}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={previewMutation.isPending}
              disabled={csvText.trim().length === 0}
              onClick={() => previewMutation.mutate()}
            >
              {t('csvImport.previewBtn')}
            </Button>
            {previewData && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="success">
                  {t('csvImport.validLabel')}: {previewData.validCount}
                </Badge>
                <Badge tone={previewData.invalidCount > 0 ? 'warning' : 'neutral'}>
                  {t('csvImport.invalidLabel')}: {previewData.invalidCount}
                </Badge>
              </div>
            )}
          </div>

          {previewData && (
            <div className="space-y-3">
              <div className="max-h-[220px] overflow-y-auto rounded-[12px] border border-[var(--color-border)]">
                <table className="w-full text-left text-[12px]">
                  <thead className="border-b border-[var(--color-border)] bg-[var(--color-sunken)]">
                    <tr>
                      <th className="px-3 py-2">{t('csvImport.tableRow')}</th>
                      <th className="px-3 py-2">{t('csvImport.tableTitle')}</th>
                      <th className="px-3 py-2">{t('csvImport.tableStatus')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {previewData.rows.map((r) => (
                      <tr key={r.rowNumber}>
                        <td className="px-3 py-2 tabular-nums">{r.rowNumber}</td>
                        <td className="px-3 py-2 font-medium text-[var(--color-text)]">{r.rawTitle}</td>
                        <td className="px-3 py-2">
                          {r.valid ? (
                            <Badge tone="success">{t('csvImport.validBadge')}</Badge>
                          ) : (
                            <div className="space-y-1">
                              <Badge tone="danger">{t('csvImport.invalidBadge')}</Badge>
                              <p className="text-[11px] text-[var(--color-danger)]">
                                {r.errors.join(' · ')}
                              </p>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {previewData.invalidCount > 0 && (
                <Checkbox
                  label={t('csvImport.skipInvalid')}
                  checked={skipInvalid}
                  onCheckedChange={setSkipInvalid}
                />
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="quiet" onClick={() => setImportOpen(false)}>
              {t('chat.cancel')}
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={commitMutation.isPending}
              disabled={
                !previewData ||
                previewData.validCount === 0 ||
                (previewData.invalidCount > 0 && !skipInvalid)
              }
              onClick={() => commitMutation.mutate()}
            >
              {t('csvImport.commitBtn')}
            </Button>
          </div>
        </div>
      </Dialog>
    </StaffShell>
  );
}
