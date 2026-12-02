import { useState } from 'react';
import {
  Badge,
  Button,
  Checkbox,
  DateTimeField,
  Dialog,
  EmptyState,
  ErrorState,
  FileUpload,
  Input,
  Pagination,
  Select,
  SidePanel,
  Skeleton,
  StageBadge,
  Table,
  TableSkeleton,
  Tabs,
  Textarea,
  useToast,
} from '../components/ui';

interface SampleRow {
  id: string;
  name: string;
  role: string;
  days: number;
}

const sampleRows: SampleRow[] = [
  { id: 'APP-1042', name: 'Asha Nair', role: 'Senior Backend Engineer', days: 3 },
  { id: 'APP-1043', name: 'Rohan Mehta', role: 'Frontend Engineer', days: 7 },
];

export function StyleguidePage() {
  const { showToast } = useToast();
  const [selectVal, setSelectVal] = useState('HYBRID');
  const [checked, setChecked] = useState(true);
  const [dateVal, setDateVal] = useState('2026-12-08T11:00');
  const [fileName, setFileName] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-[1200px] space-y-10">
        <header className="border-b border-[var(--color-border)] pb-4">
          <p className="text-[12px] font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
            Development styleguide
          </p>
          <h1 className="mt-1 text-[28px] font-semibold leading-tight text-[var(--color-text)]">
            Smart Recruitment ATS Design System
          </h1>
          <p className="mt-1 text-[14px] text-[var(--color-text-muted)]">
            Tokens, typography, stage badges, and reusable UI components.
          </p>
        </header>

        <section className="space-y-4">
          <h2 className="text-[20px] font-semibold text-[var(--color-text)]">Colour tokens</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
            {[
              ['Canvas', '--color-canvas'],
              ['Surface', '--color-surface'],
              ['Sunken', '--color-sunken'],
              ['Border', '--color-border'],
              ['Text', '--color-text'],
              ['Muted', '--color-text-muted'],
              ['Accent', '--color-accent'],
              ['Accent soft', '--color-accent-soft'],
              ['Success', '--color-success'],
              ['Warning', '--color-warning'],
              ['Danger', '--color-danger'],
              ['Info', '--color-info'],
            ].map(([name, token]) => (
              <div
                key={token}
                className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-3"
              >
                <div
                  className="h-10 w-full rounded-[4px] border border-[var(--color-border)]"
                  style={{ backgroundColor: `var(${token})` }}
                />
                <p className="mt-2 text-[13px] font-medium text-[var(--color-text)]">{name}</p>
                <p className="font-mono-id text-[var(--color-text-muted)]">{token}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-[20px] font-semibold text-[var(--color-text)]">
            Buttons and stage badges
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary">Publish job</Button>
            <Button variant="secondary">Save draft</Button>
            <Button variant="quiet">Cancel</Button>
            <Button variant="danger">Reject candidate</Button>
            <Button variant="primary" loading>
              Save
            </Button>
            <Button variant="secondary" disabled>
              Disabled
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <StageBadge status="APPLIED" />
            <StageBadge status="SCREENING" />
            <StageBadge status="INTERVIEW" />
            <StageBadge status="SELECTED" />
            <StageBadge status="OFFERED" />
            <StageBadge status="HIRED" />
            <StageBadge status="REJECTED" />
            <StageBadge status="WITHDRAWN" />
            <Badge tone="neutral">Simulated, not sent</Badge>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-[20px] font-semibold text-[var(--color-text)]">Form controls</h2>
          <div className="grid max-w-[640px] gap-4">
            <Input
              label="Job title"
              placeholder="Senior Backend Engineer"
              hint="Visible to candidates on the public job board"
            />
            <Input
              label="Email address"
              defaultValue="invalid-email"
              error="Enter a valid email address"
            />
            <Textarea label="Cover note" placeholder="Share relevant experience..." rows={3} />
            <Select
              label="Work mode"
              value={selectVal}
              onValueChange={setSelectVal}
              options={[
                { value: 'ONSITE', label: 'Onsite' },
                { value: 'HYBRID', label: 'Hybrid' },
                { value: 'REMOTE', label: 'Remote' },
              ]}
            />
            <DateTimeField
              label="Interview start (IST)"
              value={dateVal}
              onChange={setDateVal}
              hint="Times are stored in UTC and displayed in your local time zone"
            />
            <Checkbox
              label="Require completed interview feedback before selection"
              checked={checked}
              onCheckedChange={setChecked}
            />
            <FileUpload
              label="Resume"
              fileName={fileName}
              onFileSelect={(f) => setFileName(f.name)}
            />
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-[20px] font-semibold text-[var(--color-text)]">
            Table, pagination, and tabs
          </h2>
          <Tabs
            items={[
              {
                value: 'table',
                label: 'Active applicants',
                content: (
                  <div>
                    <Table
                      data={sampleRows}
                      rowKey={(r) => r.id}
                      sortBy="days"
                      sortDir="asc"
                      onSort={() => undefined}
                      columns={[
                        {
                          key: 'id',
                          header: 'ID',
                          render: (r) => <span className="font-mono-id">{r.id}</span>,
                        },
                        { key: 'name', header: 'Candidate', render: (r) => r.name },
                        { key: 'role', header: 'Job', render: (r) => r.role },
                        {
                          key: 'days',
                          header: 'Days in stage',
                          align: 'right',
                          sortable: true,
                          render: (r) => r.days,
                        },
                      ]}
                    />
                    <Pagination page={page} pageSize={20} total={143} onPageChange={setPage} />
                  </div>
                ),
              },
              {
                value: 'loading',
                label: 'Loading state',
                content: (
                  <div className="space-y-4">
                    <Skeleton className="h-8 w-48" />
                    <TableSkeleton rows={3} />
                  </div>
                ),
              },
              {
                value: 'states',
                label: 'Empty and error states',
                content: (
                  <div className="space-y-4">
                    <EmptyState
                      message="No applications match the selected filters."
                      action={
                        <Button variant="secondary" size="sm">
                          Clear filters
                        </Button>
                      }
                    />
                    <ErrorState
                      message="Could not load applications from the server."
                      onRetry={() => showToast('Retrying request', 'info')}
                    />
                  </div>
                ),
              },
            ]}
          />
        </section>

        <section className="space-y-4">
          <h2 className="text-[20px] font-semibold text-[var(--color-text)]">
            Overlays and feedback
          </h2>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => setDialogOpen(true)}>
              Open confirmation dialog
            </Button>
            <Button variant="secondary" onClick={() => setPanelOpen(true)}>
              Open side panel
            </Button>
            <Button
              variant="secondary"
              onClick={() => showToast('Interview moved to 8 Dec 2026, 11:00 IST')}
            >
              Show toast
            </Button>
          </div>

          <Dialog
            open={dialogOpen}
            onOpenChange={setDialogOpen}
            title="Reject application for Asha Nair"
            description="This action ends the application and sends a rejection notification."
          >
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="quiet" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setDialogOpen(false);
                  showToast('Application rejected');
                }}
              >
                Reject application
              </Button>
            </div>
          </Dialog>

          <SidePanel
            open={panelOpen}
            onOpenChange={setPanelOpen}
            title="Asha Nair"
            subtitle="Senior Backend Engineer · Tidewell Labs"
          >
            <p className="text-[14px] text-[var(--color-text-muted)]">
              Side panels display candidate context without leaving the pipeline view.
            </p>
          </SidePanel>
        </section>
      </div>
    </div>
  );
}
