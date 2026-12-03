import { useState } from 'react';
import { Briefcase, Calendar, CheckCircle2, FileText } from 'lucide-react';
import {
  Badge,
  Button,
  Checkbox,
  CompanyTile,
  CompletionRing,
  DateTimeField,
  Dialog,
  EmptyState,
  ErrorState,
  FileUpload,
  GreetingIllustration,
  Input,
  LaptopChecklistIllustration,
  Pagination,
  PersonAvatar,
  ProfileLinksBar,
  ProgressBar,
  Select,
  SidePanel,
  Skeleton,
  StageBadge,
  StatTile,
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
        <header
          className="rounded-[16px] border border-[var(--color-border)] p-6"
          style={{ background: 'var(--gradient-header-wash)' }}
        >
          <p className="text-[12px] font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
            Development styleguide
          </p>
          <h1 className="mt-1 text-[30px] font-semibold leading-tight text-[var(--color-text)]">
            Smart Recruitment ATS Design System
          </h1>
          <p className="mt-1 text-[14px] text-[var(--color-text-muted)]">
            Tokens, typography, tinted stat tiles, initials avatars, pill badges, and reusable UI components.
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
              ['Primary', '--color-primary'],
              ['Violet', '--color-violet'],
              ['Success', '--color-success'],
              ['Warning', '--color-warning'],
              ['Danger', '--color-danger'],
              ['Info', '--color-info'],
            ].map(([name, token]) => (
              <div key={token} className="saas-card p-3">
                <div
                  className="h-10 w-full rounded-[10px] border border-[var(--color-border)]"
                  style={{ backgroundColor: `var(${token})` }}
                />
                <p className="mt-2 text-[13px] font-medium text-[var(--color-text)]">{name}</p>
                <p className="font-mono-id text-[var(--color-text-muted)]">{token}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="saas-card p-4">
              <div
                className="h-12 w-full rounded-[10px]"
                style={{ background: 'var(--gradient-brand)' }}
              />
              <p className="mt-2 text-[13px] font-medium text-[var(--color-text)]">Brand gradient</p>
              <p className="font-mono-id text-[12px] text-[var(--color-text-muted)]">
                --gradient-brand
              </p>
            </div>
            <div className="saas-card p-4">
              <div
                className="h-12 w-full rounded-[10px]"
                style={{ background: 'var(--gradient-sidebar)' }}
              />
              <p className="mt-2 text-[13px] font-medium text-[var(--color-text)]">Sidebar gradient</p>
              <p className="font-mono-id text-[12px] text-[var(--color-text-muted)]">
                --gradient-sidebar
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-[20px] font-semibold text-[var(--color-text)]">
            Tinted stat tiles, avatars, and progress
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile
              label="Open jobs"
              value={10}
              sublabel="Published roles"
              tone="blue"
              icon={<Briefcase className="h-5 w-5" />}
            />
            <StatTile
              label="Hired"
              value={6}
              sublabel="Completed offers"
              tone="green"
              icon={<CheckCircle2 className="h-5 w-5" />}
            />
            <StatTile
              label="Applications"
              value={61}
              sublabel="Active pipeline"
              tone="violet"
              icon={<FileText className="h-5 w-5" />}
            />
            <StatTile
              label="Interviews this week"
              value={9}
              sublabel="Scheduled slots"
              tone="amber"
              icon={<Calendar className="h-5 w-5" />}
            />
          </div>
          <div className="saas-card flex flex-wrap items-center justify-between gap-6 p-5">
            <div className="flex items-center gap-3">
              <PersonAvatar name="Asha Nair" size="lg" />
              <PersonAvatar name="Rohan Mehta" size="md" />
              <PersonAvatar name="Kavya Sharma" size="sm" />
              <CompanyTile name="Tidewell Labs" size="md" />
              <CompanyTile name="Northstar Health" size="sm" />
            </div>
            <div className="w-full max-w-[320px]">
              <ProgressBar value={75} label="Onboarding progress" />
            </div>
            <CompletionRing percent={75} label="Profile strength" />
          </div>
          <div className="saas-card flex flex-wrap items-center justify-between gap-6 p-5">
            <ProfileLinksBar
              links={{
                linkedinUrl: 'https://linkedin.com/in/asha-nair',
                githubUrl: 'https://github.com/asha-nair',
                portfolioUrl: 'https://ashanair.dev',
              }}
            />
            <div className="flex items-center gap-4">
              <GreetingIllustration />
              <div className="rounded-[12px] p-2" style={{ background: 'var(--gradient-brand)' }}>
                <LaptopChecklistIllustration />
              </div>
            </div>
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
              placeholder="e.g. Senior Backend Engineer"
              hint="Visible to candidates on the public job board"
            />
            <Input
              label="Email address"
              defaultValue="invalid-email"
              error="Enter a valid email address"
            />
            <Textarea label="Cover note" placeholder="e.g. Built distributed APIs and PostgreSQL migrations" rows={3} />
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
                    <div className="grid gap-4 md:grid-cols-3">
                      <EmptyState
                        illustration="calendar"
                        message="No interviews scheduled yet."
                        action={
                          <Button variant="secondary" size="sm">
                            View my applications
                          </Button>
                        }
                      />
                      <EmptyState
                        illustration="search"
                        message="No open jobs match your search filters."
                        action={
                          <Button variant="secondary" size="sm">
                            Clear filters
                          </Button>
                        }
                      />
                      <EmptyState
                        illustration="clipboard"
                        message="No onboarding items assigned yet."
                      />
                      <EmptyState
                        illustration="bookmark"
                        message="No saved jobs yet."
                      />
                    </div>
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
