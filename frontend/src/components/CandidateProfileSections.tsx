import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Award, Briefcase, ExternalLink, FolderGit2, GraduationCap, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Textarea,
  useToast,
} from './ui';
import { ApiClientError, apiRequest } from '../lib/api';

export interface ProfileEducationItem {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy: string | null;
  startYear: number;
  endYear: number | null;
}

export interface ProfileExperienceItem {
  id: string;
  company: string;
  roleTitle: string;
  location: string | null;
  startDate: string;
  endDate: string | null;
  isCurrent: boolean;
  description: string | null;
}

export interface ProfileProjectItem {
  id: string;
  title: string;
  url: string | null;
  highlights: string;
  skills: string[];
}

export interface ProfileCertificationItem {
  id: string;
  name: string;
  issuer: string;
  issuedYear: number;
  credentialId: string | null;
}

export function CandidateProfileSections({
  educations,
  experiences,
  projects,
  certifications,
}: {
  educations: ProfileEducationItem[];
  experiences: ProfileExperienceItem[];
  projects: ProfileProjectItem[];
  certifications: ProfileCertificationItem[];
}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [modalError, setModalError] = useState<string | null>(null);

  // Education dialog state
  const [eduOpen, setEduOpen] = useState(false);
  const [eduEditId, setEduEditId] = useState<string | null>(null);
  const [eduInstitution, setEduInstitution] = useState('');
  const [eduDegree, setEduDegree] = useState('');
  const [eduField, setEduField] = useState('');
  const [eduStartYear, setEduStartYear] = useState('2020');
  const [eduEndYear, setEduEndYear] = useState('');

  // Experience dialog state
  const [expOpen, setExpOpen] = useState(false);
  const [expEditId, setExpEditId] = useState<string | null>(null);
  const [expCompany, setExpCompany] = useState('');
  const [expRole, setExpRole] = useState('');
  const [expLocation, setExpLocation] = useState('');
  const [expStartDate, setExpStartDate] = useState('2023-06');
  const [expEndDate, setExpEndDate] = useState('');
  const [expCurrent, setExpCurrent] = useState(false);
  const [expDesc, setExpDesc] = useState('');

  // Project dialog state
  const [projOpen, setProjOpen] = useState(false);
  const [projEditId, setProjEditId] = useState<string | null>(null);
  const [projTitle, setProjTitle] = useState('');
  const [projUrl, setProjUrl] = useState('');
  const [projHighlights, setProjHighlights] = useState('');
  const [projSkillsText, setProjSkillsText] = useState('');

  // Certification dialog state
  const [certOpen, setCertOpen] = useState(false);
  const [certEditId, setCertEditId] = useState<string | null>(null);
  const [certName, setCertName] = useState('');
  const [certIssuer, setCertIssuer] = useState('');
  const [certYear, setCertYear] = useState(String(new Date().getFullYear()));
  const [certCredId, setCertCredId] = useState('');

  const refreshProfile = async () => {
    await queryClient.invalidateQueries({ queryKey: ['candidate'] });
  };

  const eduSaveMutation = useMutation({
    mutationFn: () => {
      const body = {
        institution: eduInstitution.trim(),
        degree: eduDegree.trim(),
        fieldOfStudy: eduField.trim() || null,
        startYear: Number(eduStartYear),
        endYear: eduEndYear.trim() ? Number(eduEndYear) : null,
      };
      return eduEditId
        ? apiRequest(`/api/me/educations/${eduEditId}`, {
            method: 'PATCH',
            body: JSON.stringify(body),
          })
        : apiRequest('/api/me/educations', {
            method: 'POST',
            body: JSON.stringify(body),
          });
    },
    onSuccess: async () => {
      setModalError(null);
      setEduOpen(false);
      await refreshProfile();
      showToast('Education saved');
    },
    onError: (err) => {
      setModalError(err instanceof ApiClientError ? err.message : 'Could not save education');
    },
  });

  const expSaveMutation = useMutation({
    mutationFn: () => {
      const body = {
        company: expCompany.trim(),
        roleTitle: expRole.trim(),
        location: expLocation.trim() || null,
        startDate: expStartDate.trim(),
        endDate: expCurrent ? null : expEndDate.trim() || null,
        isCurrent: expCurrent,
        description: expDesc.trim() || null,
      };
      return expEditId
        ? apiRequest(`/api/me/experiences/${expEditId}`, {
            method: 'PATCH',
            body: JSON.stringify(body),
          })
        : apiRequest('/api/me/experiences', {
            method: 'POST',
            body: JSON.stringify(body),
          });
    },
    onSuccess: async () => {
      setModalError(null);
      setExpOpen(false);
      await refreshProfile();
      showToast('Work experience saved');
    },
    onError: (err) => {
      setModalError(err instanceof ApiClientError ? err.message : 'Could not save experience');
    },
  });

  const projSaveMutation = useMutation({
    mutationFn: () => {
      const skills = projSkillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const body = {
        title: projTitle.trim(),
        url: projUrl.trim() || null,
        highlights: projHighlights.trim(),
        skills,
      };
      return projEditId
        ? apiRequest(`/api/me/projects/${projEditId}`, {
            method: 'PATCH',
            body: JSON.stringify(body),
          })
        : apiRequest('/api/me/projects', {
            method: 'POST',
            body: JSON.stringify(body),
          });
    },
    onSuccess: async () => {
      setModalError(null);
      setProjOpen(false);
      await refreshProfile();
      showToast('Project saved');
    },
    onError: (err) => {
      setModalError(err instanceof ApiClientError ? err.message : 'Could not save project');
    },
  });

  const certSaveMutation = useMutation({
    mutationFn: () => {
      const body = {
        name: certName.trim(),
        issuer: certIssuer.trim(),
        issuedYear: Number(certYear),
        credentialId: certCredId.trim() || null,
      };
      return certEditId
        ? apiRequest(`/api/me/certifications/${certEditId}`, {
            method: 'PATCH',
            body: JSON.stringify(body),
          })
        : apiRequest('/api/me/certifications', {
            method: 'POST',
            body: JSON.stringify(body),
          });
    },
    onSuccess: async () => {
      setModalError(null);
      setCertOpen(false);
      await refreshProfile();
      showToast('Certification saved');
    },
    onError: (err) => {
      setModalError(err instanceof ApiClientError ? err.message : 'Could not save certification');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: ({ kind, id }: { kind: 'educations' | 'experiences' | 'projects' | 'certifications'; id: string }) =>
      apiRequest<void>(`/api/me/${kind}/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await refreshProfile();
      showToast('Entry removed');
    },
    onError: () => showToast('Could not remove entry', 'error'),
  });

  return (
    <div className="space-y-6">
      {/* Education */}
      <section className="saas-card p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-[var(--color-primary)]" />
            <h2 className="text-[16px] font-semibold text-[var(--color-text)]">Education</h2>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setModalError(null);
              setEduEditId(null);
              setEduInstitution('');
              setEduDegree('');
              setEduField('');
              setEduStartYear('2020');
              setEduEndYear('');
              setEduOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add education
          </Button>
        </div>

        {educations.length === 0 ? (
          <EmptyState illustration="clipboard" message="Add your degree or diploma history." />
        ) : (
          <div className="divide-y divide-[var(--color-border)]">
            {educations.map((e) => (
              <div key={e.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div>
                  <p className="text-[14px] font-semibold text-[var(--color-text)]">
                    {e.degree}
                    {e.fieldOfStudy ? ` — ${e.fieldOfStudy}` : ''}
                  </p>
                  <p className="text-[13px] text-[var(--color-text-muted)]">
                    {e.institution} ·{' '}
                    <span className="tabular-nums">
                      {e.startYear}–{e.endYear ?? 'Present'}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="quiet"
                    size="sm"
                    aria-label={`Edit education ${e.degree}`}
                    onClick={() => {
                      setModalError(null);
                      setEduEditId(e.id);
                      setEduInstitution(e.institution);
                      setEduDegree(e.degree);
                      setEduField(e.fieldOfStudy ?? '');
                      setEduStartYear(String(e.startYear));
                      setEduEndYear(e.endYear != null ? String(e.endYear) : '');
                      setEduOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="quiet"
                    size="sm"
                    aria-label={`Delete education ${e.degree}`}
                    onClick={() => deleteMutation.mutate({ kind: 'educations', id: e.id })}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[var(--color-danger)]" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Work experience */}
      <section className="saas-card p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-[var(--color-primary)]" />
            <h2 className="text-[16px] font-semibold text-[var(--color-text)]">Work experience</h2>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setModalError(null);
              setExpEditId(null);
              setExpCompany('');
              setExpRole('');
              setExpLocation('');
              setExpStartDate('2023-06');
              setExpEndDate('');
              setExpCurrent(false);
              setExpDesc('');
              setExpOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add experience
          </Button>
        </div>

        {experiences.length === 0 ? (
          <EmptyState illustration="clipboard" message="Add internships or past work roles." />
        ) : (
          <div className="divide-y divide-[var(--color-border)]">
            {experiences.map((ex) => (
              <div key={ex.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[14px] font-semibold text-[var(--color-text)]">
                    {ex.roleTitle} · {ex.company}
                  </p>
                  <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                    {ex.startDate} to {ex.isCurrent ? 'Present' : ex.endDate ?? '—'}
                    {ex.location ? ` · ${ex.location}` : ''}
                  </p>
                  {ex.description && (
                    <p className="text-[13px] text-[var(--color-text)] whitespace-pre-line">
                      {ex.description}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="quiet"
                    size="sm"
                    aria-label={`Edit experience ${ex.roleTitle}`}
                    onClick={() => {
                      setModalError(null);
                      setExpEditId(ex.id);
                      setExpCompany(ex.company);
                      setExpRole(ex.roleTitle);
                      setExpLocation(ex.location ?? '');
                      setExpStartDate(ex.startDate);
                      setExpEndDate(ex.endDate ?? '');
                      setExpCurrent(ex.isCurrent);
                      setExpDesc(ex.description ?? '');
                      setExpOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="quiet"
                    size="sm"
                    aria-label={`Delete experience ${ex.roleTitle}`}
                    onClick={() => deleteMutation.mutate({ kind: 'experiences', id: ex.id })}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[var(--color-danger)]" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Projects */}
      <section className="saas-card p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderGit2 className="h-4 w-4 text-[var(--color-primary)]" />
            <h2 className="text-[16px] font-semibold text-[var(--color-text)]">Projects</h2>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setModalError(null);
              setProjEditId(null);
              setProjTitle('');
              setProjUrl('');
              setProjHighlights('');
              setProjSkillsText('');
              setProjOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add project
          </Button>
        </div>

        {projects.length === 0 ? (
          <EmptyState illustration="clipboard" message="Highlight technical or operations projects you led." />
        ) : (
          <div className="divide-y divide-[var(--color-border)]">
            {projects.map((pr) => (
              <div key={pr.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[14px] font-semibold text-[var(--color-text)]">{pr.title}</p>
                    {pr.url && (
                      <a
                        href={pr.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--color-primary)] hover:underline"
                      >
                        Link
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <p className="text-[13px] text-[var(--color-text)] whitespace-pre-line">
                    {pr.highlights}
                  </p>
                  {pr.skills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {pr.skills.map((s) => (
                        <Badge key={s} tone="neutral">
                          {s}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="quiet"
                    size="sm"
                    aria-label={`Edit project ${pr.title}`}
                    onClick={() => {
                      setModalError(null);
                      setProjEditId(pr.id);
                      setProjTitle(pr.title);
                      setProjUrl(pr.url ?? '');
                      setProjHighlights(pr.highlights);
                      setProjSkillsText(pr.skills.join(', '));
                      setProjOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="quiet"
                    size="sm"
                    aria-label={`Delete project ${pr.title}`}
                    onClick={() => deleteMutation.mutate({ kind: 'projects', id: pr.id })}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[var(--color-danger)]" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Certifications */}
      <section className="saas-card p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-[var(--color-primary)]" />
            <h2 className="text-[16px] font-semibold text-[var(--color-text)]">Certifications</h2>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setModalError(null);
              setCertEditId(null);
              setCertName('');
              setCertIssuer('');
              setCertYear(String(new Date().getFullYear()));
              setCertCredId('');
              setCertOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add certification
          </Button>
        </div>

        {certifications.length === 0 ? (
          <EmptyState illustration="clipboard" message="List credentials or professional certificates." />
        ) : (
          <div className="divide-y divide-[var(--color-border)]">
            {certifications.map((c) => (
              <div key={c.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div>
                  <p className="text-[14px] font-semibold text-[var(--color-text)]">{c.name}</p>
                  <p className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                    {c.issuer} · Issued {c.issuedYear}
                    {c.credentialId ? ` · ID: ${c.credentialId}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="quiet"
                    size="sm"
                    aria-label={`Edit certification ${c.name}`}
                    onClick={() => {
                      setModalError(null);
                      setCertEditId(c.id);
                      setCertName(c.name);
                      setCertIssuer(c.issuer);
                      setCertYear(String(c.issuedYear));
                      setCertCredId(c.credentialId ?? '');
                      setCertOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="quiet"
                    size="sm"
                    aria-label={`Delete certification ${c.name}`}
                    onClick={() => deleteMutation.mutate({ kind: 'certifications', id: c.id })}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[var(--color-danger)]" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Education modal */}
      <Dialog
        open={eduOpen}
        onOpenChange={setEduOpen}
        title={eduEditId ? 'Edit education' : 'Add education'}
      >
        <div className="space-y-3">
          {modalError && <ErrorState message={modalError} />}
          <Input label="Institution" value={eduInstitution} onChange={(e) => setEduInstitution(e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Degree" value={eduDegree} onChange={(e) => setEduDegree(e.target.value)} placeholder="e.g. B.Tech" />
            <Input label="Field of study (optional)" value={eduField} onChange={(e) => setEduField(e.target.value)} placeholder="e.g. Computer Science" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Start year" type="number" value={eduStartYear} onChange={(e) => setEduStartYear(e.target.value)} />
            <Input label="End year (optional)" type="number" value={eduEndYear} onChange={(e) => setEduEndYear(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="quiet" onClick={() => setEduOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={eduSaveMutation.isPending} onClick={() => eduSaveMutation.mutate()}>Save</Button>
          </div>
        </div>
      </Dialog>

      {/* Experience modal */}
      <Dialog
        open={expOpen}
        onOpenChange={setExpOpen}
        title={expEditId ? 'Edit work experience' : 'Add work experience'}
      >
        <div className="space-y-3">
          {modalError && <ErrorState message={modalError} />}
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Company" value={expCompany} onChange={(e) => setExpCompany(e.target.value)} />
            <Input label="Role title" value={expRole} onChange={(e) => setExpRole(e.target.value)} />
          </div>
          <Input label="Location (optional)" value={expLocation} onChange={(e) => setExpLocation(e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Start date (YYYY-MM)" value={expStartDate} onChange={(e) => setExpStartDate(e.target.value)} placeholder="2023-06" />
            <Input
              label="End date (YYYY-MM)"
              value={expEndDate}
              disabled={expCurrent}
              onChange={(e) => setExpEndDate(e.target.value)}
              placeholder="2025-02"
            />
          </div>
          <Checkbox label="I currently work here" checked={expCurrent} onCheckedChange={setExpCurrent} />
          <Textarea label="Highlights (optional)" rows={3} value={expDesc} onChange={(e) => setExpDesc(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="quiet" onClick={() => setExpOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={expSaveMutation.isPending} onClick={() => expSaveMutation.mutate()}>Save</Button>
          </div>
        </div>
      </Dialog>

      {/* Project modal */}
      <Dialog
        open={projOpen}
        onOpenChange={setProjOpen}
        title={projEditId ? 'Edit project' : 'Add project'}
      >
        <div className="space-y-3">
          {modalError && <ErrorState message={modalError} />}
          <Input label="Project title" value={projTitle} onChange={(e) => setProjTitle(e.target.value)} />
          <Input label="HTTPS link (optional)" value={projUrl} onChange={(e) => setProjUrl(e.target.value)} placeholder="https://github.com/..." />
          <Textarea label="Summary & outcomes" rows={3} value={projHighlights} onChange={(e) => setProjHighlights(e.target.value)} />
          <Input label="Skills used (comma-separated)" value={projSkillsText} onChange={(e) => setProjSkillsText(e.target.value)} placeholder="TypeScript, PostgreSQL" />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="quiet" onClick={() => setProjOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={projSaveMutation.isPending} onClick={() => projSaveMutation.mutate()}>Save</Button>
          </div>
        </div>
      </Dialog>

      {/* Certification modal */}
      <Dialog
        open={certOpen}
        onOpenChange={setCertOpen}
        title={certEditId ? 'Edit certification' : 'Add certification'}
      >
        <div className="space-y-3">
          {modalError && <ErrorState message={modalError} />}
          <Input label="Certification name" value={certName} onChange={(e) => setCertName(e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Issuing organisation" value={certIssuer} onChange={(e) => setCertIssuer(e.target.value)} />
            <Input label="Issued year" type="number" value={certYear} onChange={(e) => setCertYear(e.target.value)} />
          </div>
          <Input label="Credential ID (optional)" value={certCredId} onChange={(e) => setCertCredId(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="quiet" onClick={() => setCertOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={certSaveMutation.isPending} onClick={() => certSaveMutation.mutate()}>Save</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
