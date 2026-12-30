import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  BarChart3,
  CheckCircle2,
  Compass,
  Download,
  FileText,
  GitBranch,
  Layers,
  Map,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import type {
  CandidateAchievementsResult,
  CareerDnaResult,
  CareerPathResult,
  CareerRoadmapResult,
  PaginatedResponse,
} from '@ats/shared';
import type { MissingConstellationNode } from '../components/SkillConstellation';
import { CandidatePageBanner } from '../components/CandidatePageBanner';
import { CandidateShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Input,
  ProgressBar,
  Select,
  Skeleton,
  Table,
  Tabs,
  Textarea,
  useToast,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { ApiClientError, apiRequest, getCsrfToken } from '../lib/api';

const SkillConstellation = lazy(() => import('../components/SkillConstellation'));

interface JobOption {
  id: string;
  title: string;
  companyName: string;
}

interface CoverLetterRow {
  id: string;
  title: string;
  content: string;
  jobId: string | null;
  jobTitle: string | null;
  companyName: string | null;
  updatedAt: string;
}

interface ProfileSeed {
  fullName: string;
  email: string;
  phone: string;
  city: string;
  headline: string;
  yearsExperience: number;
  skills: string[];
  linkedinUrl: string | null;
  githubUrl: string | null;
  portfolioUrl: string | null;
}

interface MarketInsightsResponse {
  totalOpenJobs: number;
  remoteSharePercent: number | null;
  workModes: { REMOTE: number; HYBRID: number; ONSITE: number };
  departments: Array<{ department: string; jobsCount: number; openingsCount: number }>;
  topSkills: Array<{ skill: string; jobsCount: number; sharePercent: number; searchPhrase: string }>;
}

interface SkillGapsResponse {
  hasSkills: boolean;
  evaluatedOpenJobs: number;
  gaps: Array<{
    skill: string;
    openJobsCount: number;
    sampleRoles: string[];
    suggestion: string;
    searchPhrase: string;
  }>;
}

interface CareerRoadmapApiResponse extends CareerRoadmapResult {
  missingConstellationNodes?: MissingConstellationNode[];
}

export type CareerTab =
  | 'dna'
  | 'roadmap'
  | 'achievements'
  | 'path'
  | 'skill-gap'
  | 'market-insights'
  | 'cover-letters'
  | 'resume-builder';

export function CandidateCareerPage({ initialTab }: { initialTab?: CareerTab }) {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = (searchParams.get('tab') as CareerTab | null) ?? initialTab ?? 'dna';
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  // #19 Career DNA state
  const [dnaTableView, setDnaTableView] = useState(false);

  // Career Roadmap state
  const [selectedRoadmapRoleKey, setSelectedRoadmapRoleKey] = useState<string>('');
  const [newlyUnlockedIds, setNewlyUnlockedIds] = useState<string[]>([]);

  // #20 Career Path state
  const [selectedTrackId, setSelectedTrackId] = useState<string>('');

  // #18 Cover Letter Builder state
  const [clJobId, setClJobId] = useState<string>('NONE');
  const [clEditId, setClEditId] = useState<string | null>(null);
  const [clTitle, setClTitle] = useState('');
  const [clContent, setClContent] = useState('');
  const [clError, setClError] = useState<string | null>(null);

  // #21 Resume Builder state
  const [rbTemplate, setRbTemplate] = useState<'classic' | 'compact'>('classic');
  const [rbFullName, setRbFullName] = useState('');
  const [rbEmail, setRbEmail] = useState('');
  const [rbPhone, setRbPhone] = useState('');
  const [rbCity, setRbCity] = useState('');
  const [rbHeadline, setRbHeadline] = useState('');
  const [rbSummary, setRbSummary] = useState('');
  const [rbSkillsText, setRbSkillsText] = useState('');
  const [rbExp, setRbExp] = useState<
    Array<{ role: string; company: string; duration: string; highlights: string }>
  >([
    {
      role: 'Software Developer',
      company: 'Previous Organization',
      duration: '2023 – Present',
      highlights: 'Built web endpoints, wrote automated tests, and improved page response times.',
    },
  ]);
  const [rbEdu, setRbEdu] = useState<Array<{ degree: string; institution: string; year: string }>>([
    { degree: 'B.Tech in Computer Science', institution: 'State University', year: '2023' },
  ]);
  const [rbDownloading, setRbDownloading] = useState(false);
  const [rbError, setRbError] = useState<string | null>(null);

  const dnaQuery = useQuery({
    queryKey: ['candidate', 'career-dna'],
    queryFn: () => apiRequest<CareerDnaResult>('/api/me/career-dna'),
    enabled: activeTab === 'dna',
  });

  const pathQuery = useQuery({
    queryKey: ['candidate', 'career-path'],
    queryFn: () => apiRequest<CareerPathResult>('/api/me/career-path'),
    enabled: activeTab === 'path',
  });

  const coverLettersQuery = useQuery({
    queryKey: ['candidate', 'cover-letters'],
    queryFn: () => apiRequest<{ data: CoverLetterRow[] }>('/api/me/cover-letters'),
    enabled: activeTab === 'cover-letters',
  });

  const jobsQuery = useQuery({
    queryKey: ['public', 'jobs', 'career-tools-list'],
    queryFn: () => apiRequest<PaginatedResponse<JobOption>>('/api/public/jobs?pageSize=50'),
    enabled: activeTab === 'cover-letters',
  });

  const profileQuery = useQuery({
    queryKey: ['candidate', 'profile'],
    queryFn: () => apiRequest<{ profile: ProfileSeed }>('/api/me/profile'),
    enabled: activeTab === 'resume-builder',
  });

  const skillGapsQuery = useQuery({
    queryKey: ['candidate', 'skill-gaps'],
    queryFn: () => apiRequest<SkillGapsResponse>('/api/me/skill-gaps'),
    enabled: activeTab === 'skill-gap',
  });

  const marketInsightsQuery = useQuery({
    queryKey: ['candidate', 'market-insights'],
    queryFn: () => apiRequest<MarketInsightsResponse>('/api/me/market-insights'),
    enabled: activeTab === 'market-insights',
  });

  const roadmapQuery = useQuery({
    queryKey: ['candidate', 'career-roadmap', selectedRoadmapRoleKey],
    queryFn: () => {
      const qs = selectedRoadmapRoleKey
        ? `?roleKey=${encodeURIComponent(selectedRoadmapRoleKey)}`
        : '';
      return apiRequest<CareerRoadmapApiResponse>(`/api/me/career-roadmap${qs}`);
    },
    enabled: activeTab === 'dna' || activeTab === 'roadmap',
  });

  const achievementsQuery = useQuery({
    queryKey: ['candidate', 'achievements'],
    queryFn: () => apiRequest<CandidateAchievementsResult>('/api/me/achievements'),
    enabled: activeTab === 'achievements',
  });

  useEffect(() => {
    void import('../components/SkillConstellation');
  }, []);

  useEffect(() => {
    const badges = achievementsQuery.data?.badges;
    if (!badges || !user?.id) return;
    const seenKey = `ats:seen-badges:${user.id}`;
    try {
      const earnedIds = badges.filter((b) => b.earned).map((b) => b.id);
      const raw = window.localStorage.getItem(seenKey);
      if (raw) {
        const prevSeen = new Set(JSON.parse(raw) as string[]);
        const fresh = earnedIds.filter((id) => !prevSeen.has(id));
        if (fresh.length > 0) {
          setNewlyUnlockedIds(fresh);
        }
      }
      window.localStorage.setItem(seenKey, JSON.stringify(earnedIds));
    } catch {
      // Storage unavailable in restricted context
    }
  }, [achievementsQuery.data, user?.id]);

  const seenNewlyUnlocked = useMemo(() => new Set(newlyUnlockedIds), [newlyUnlockedIds]);

  useEffect(() => {
    if (pathQuery.data && !selectedTrackId) {
      setSelectedTrackId(pathQuery.data.recommendedTrackId);
    }
  }, [pathQuery.data, selectedTrackId]);

  useEffect(() => {
    const p = profileQuery.data?.profile;
    if (p && !rbFullName) {
      setRbFullName(p.fullName ?? '');
      setRbEmail(p.email ?? '');
      setRbPhone(p.phone ?? '');
      setRbCity(p.city || 'Bengaluru');
      setRbHeadline(p.headline || 'Software Developer');
      setRbSkillsText((p.skills ?? []).join(', '));
      setRbSummary(
        `${p.headline || 'Candidate'} with ${p.yearsExperience ?? 0} year(s) of experience focusing on ${(p.skills ?? []).slice(0, 4).join(', ') || 'software delivery'}.`,
      );
      setRbError(null);
    }
  }, [profileQuery.data, rbFullName]);

  const generateDraftMutation = useMutation({
    mutationFn: () => {
      const qs = clJobId !== 'NONE' ? `?jobId=${encodeURIComponent(clJobId)}` : '';
      return apiRequest<{ draft: { title: string; content: string } }>(
        `/api/me/cover-letters/template${qs}`,
      );
    },
    onSuccess: (res) => {
      setClEditId(null);
      setClError(null);
      setClTitle(res.draft.title);
      setClContent(res.draft.content);
      showToast('Template draft inserted from your profile');
    },
    onError: (err) => {
      setClError(err instanceof ApiClientError ? err.message : 'Could not build draft.');
    },
  });

  const saveCoverLetterMutation = useMutation({
    mutationFn: () => {
      const payload = {
        title: clTitle.trim(),
        content: clContent.trim(),
        jobId: clJobId !== 'NONE' ? clJobId : null,
      };
      if (clEditId) {
        return apiRequest<{ coverLetter: CoverLetterRow }>(`/api/me/cover-letters/${clEditId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiRequest<{ coverLetter: CoverLetterRow }>('/api/me/cover-letters', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async () => {
      setClError(null);
      setClEditId(null);
      await queryClient.invalidateQueries({ queryKey: ['candidate', 'cover-letters'] });
      showToast('Cover letter saved');
    },
    onError: (err) => {
      setClError(err instanceof ApiClientError ? err.message : 'Could not save cover letter.');
    },
  });

  const deleteCoverLetterMutation = useMutation({
    mutationFn: (id: string) => apiRequest<void>(`/api/me/cover-letters/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['candidate', 'cover-letters'] });
      showToast('Cover letter deleted');
    },
  });

  const handleDownloadResumePdf = async (e: React.FormEvent) => {
    e.preventDefault();
    setRbError(null);
    const skills = rbSkillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (skills.length === 0) {
      setRbError('Enter at least one skill before generating your PDF.');
      return;
    }

    setRbDownloading(true);
    try {
      const token = await getCsrfToken();
      const res = await fetch('/api/me/resume-builder/pdf', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': token,
        },
        body: JSON.stringify({
          template: rbTemplate,
          fullName: rbFullName.trim(),
          email: rbEmail.trim(),
          phone: rbPhone.trim() || null,
          city: rbCity.trim(),
          headline: rbHeadline.trim(),
          summary: rbSummary.trim(),
          skills,
          experience: rbExp.filter((item) => item.role.trim() && item.company.trim()),
          education: rbEdu.filter((item) => item.degree.trim() && item.institution.trim()),
          links: [],
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(body?.error?.message ?? 'Could not build resume PDF.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `resume-${rbTemplate}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Resume PDF downloaded');
    } catch (err) {
      setRbError(err instanceof Error ? err.message : 'Could not download resume PDF.');
    } finally {
      setRbDownloading(false);
    }
  };

  const activeTrack =
    pathQuery.data?.tracks.find((t) => t.id === selectedTrackId) ?? pathQuery.data?.tracks[0];

  const handleTabChange = (nextTab: string) => {
    setSearchParams({ tab: nextTab });
  };

  const hubTiles: Array<{
    tab: CareerTab;
    title: string;
    description: string;
    icon: typeof Compass;
    tone: string;
  }> = [
    {
      tab: 'dna',
      title: 'Career DNA & Constellation',
      description: 'Explore your skill constellation and compare against benchmarks.',
      icon: Compass,
      tone: 'bg-[var(--color-info-soft)] text-[var(--color-primary)]',
    },
    {
      tab: 'roadmap',
      title: 'Career roadmap',
      description: 'Target-role skills ordered by open job demand and live progress.',
      icon: Map,
      tone: 'bg-[var(--color-violet-soft)] text-[var(--color-violet)]',
    },
    {
      tab: 'achievements',
      title: 'Achievements',
      description: 'Earn profile, application, and practice readiness badges.',
      icon: Award,
      tone: 'bg-[var(--color-success-soft)] text-[var(--color-success)]',
    },
    {
      tab: 'path',
      title: 'Career path',
      description: 'Review rule-based next role steps from your track.',
      icon: GitBranch,
      tone: 'bg-[var(--color-violet-soft)] text-[var(--color-violet)]',
    },
    {
      tab: 'skill-gap',
      title: 'Skill gap',
      description: 'See missing skills from open jobs and study phrases.',
      icon: Target,
      tone: 'bg-[var(--color-warning-soft)] text-[var(--color-warning)]',
    },
    {
      tab: 'market-insights',
      title: 'Job market insights',
      description: 'Live counts and top skills from open published roles.',
      icon: BarChart3,
      tone: 'bg-[var(--color-success-soft)] text-[var(--color-success)]',
    },
    {
      tab: 'cover-letters',
      title: 'Cover letter builder',
      description: 'Draft and save structured letters from templates.',
      icon: FileText,
      tone: 'bg-[var(--color-info-soft)] text-[var(--color-info)]',
    },
    {
      tab: 'resume-builder',
      title: 'Resume builder',
      description: 'Generate a clean ATS-friendly PDF from your details.',
      icon: Layers,
      tone: 'bg-[var(--color-sunken)] text-[var(--color-text)]',
    },
  ];

  return (
    <CandidateShell title="Career tools" fullWidth>
      <div className="space-y-6">
        <CandidatePageBanner
          icon={<Compass className="h-5 w-5" />}
          title="Rule-based career planning workspace"
          description="Explore your Skill constellation, Career roadmap ordered by open job demand, achievement milestones, cover letters, and resume templates. Hiring teams never view your Career tools outputs."
          rightSlot={
            <Link to="/candidate/practice" className="shrink-0">
              <Button variant="secondary" size="sm">
                Open interview practice
              </Button>
            </Link>
          }
        />

        <section aria-label="Career tools hub" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {hubTiles.map((tile) => {
            const Icon = tile.icon;
            const isSelected = activeTab === tile.tab;
            return (
              <button
                key={tile.tab}
                type="button"
                onClick={() => handleTabChange(tile.tab)}
                className={`saas-card flex min-h-[44px] items-start gap-3 p-4 text-left transition-all ${
                  isSelected
                    ? 'border-[var(--color-primary)] ring-2 ring-[var(--color-primary)]/20'
                    : 'hover:border-[var(--color-primary)]/50'
                }`}
              >
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tile.tone}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold text-[var(--color-text)]">
                    {tile.title}
                  </span>
                  <span className="mt-0.5 block text-[12px] text-[var(--color-text-muted)]">
                    {tile.description}
                  </span>
                </span>
              </button>
            );
          })}
        </section>

        <Tabs
          value={activeTab}
          onValueChange={handleTabChange}
          items={[
            {
              value: 'dna',
              label: 'Career DNA',
              content: (
                <div className="space-y-6">
                  {dnaQuery.isLoading && <Skeleton className="h-72 w-full" />}
                  {dnaQuery.isError && (
                    <ErrorState
                      message="Could not load Career DNA view."
                      onRetry={() => dnaQuery.refetch()}
                    />
                  )}
                  {dnaQuery.data && !dnaQuery.data.hasSkills && (
                    <EmptyState
                      illustration="search"
                      message="Add skills to your profile to map your balanced capability groups across engineering and operations roles."
                      action={
                        <Link
                          to="/candidate/profile#profile-skills"
                          className="inline-flex min-h-[38px] items-center rounded-[10px] px-4 text-[13px] font-medium text-white"
                          style={{ background: 'var(--gradient-brand)' }}
                        >
                          Add skills on profile
                        </Link>
                      }
                    />
                  )}
                  {dnaQuery.data && dnaQuery.data.hasSkills && (
                    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
                      <section className="saas-card p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Compass className="h-4 w-4 text-[var(--color-primary)]" />
                            <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                              Skill group balance
                            </h2>
                          </div>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setDnaTableView((v) => !v)}
                          >
                            {dnaTableView ? 'Chart view' : 'Table view'}
                          </Button>
                        </div>

                        {dnaTableView ? (
                          <Table
                            data={dnaQuery.data.dimensions}
                            rowKey={(r) => r.dimension}
                            columns={[
                              { key: 'dim', header: 'Skill group', render: (r) => r.dimension },
                              {
                                key: 'score',
                                header: 'Your index',
                                align: 'right',
                                render: (r) => `${r.score}/100`,
                              },
                              {
                                key: 'bench',
                                header: 'Role benchmark',
                                align: 'right',
                                render: (r) => `${r.benchmark}/100`,
                              },
                            ]}
                          />
                        ) : (
                          <div aria-hidden="true" className="h-[310px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <RadarChart data={dnaQuery.data.dimensions} accessibilityLayer={false}>
                                <PolarGrid stroke="var(--color-border)" />
                                <PolarAngleAxis
                                  dataKey="dimension"
                                  tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }}
                                />
                                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                                <Radar
                                  name="Your skills"
                                  dataKey="score"
                                  stroke="#2457D6"
                                  fill="#2457D6"
                                  fillOpacity={0.28}
                                  isAnimationActive={false}
                                />
                                <Radar
                                  name="Top role benchmark"
                                  dataKey="benchmark"
                                  stroke="#5B3FD0"
                                  fill="#5B3FD0"
                                  fillOpacity={0.12}
                                  isAnimationActive={false}
                                />
                                <Tooltip />
                              </RadarChart>
                            </ResponsiveContainer>
                          </div>
                        )}
                      </section>

                      <section className="saas-card p-5 space-y-4">
                        <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                          Best-fit static role benchmarks
                        </h2>
                        <div className="space-y-3">
                          {dnaQuery.data.bestFitRoles.map((role) => (
                            <div
                              key={role.role}
                              className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 space-y-1.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="font-semibold text-[var(--color-text)]">{role.role}</p>
                                <Badge tone={role.alignmentPercent >= 70 ? 'success' : 'violet'}>
                                  {role.alignmentPercent}% alignment
                                </Badge>
                              </div>
                              <p className="text-[12px] text-[var(--color-text-muted)]">
                                {role.department} · Strongest areas: {role.topDimensions.join(', ')}
                              </p>
                            </div>
                          ))}
                        </div>
                        <p className="text-[12px] text-[var(--color-text-muted)]">
                          {dnaQuery.data.disclaimer}
                        </p>
                      </section>

                      <section className="saas-card p-5 space-y-4 lg:col-span-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                              Skill constellation
                            </h2>
                            <p className="text-[12px] text-[var(--color-text-muted)]">
                              Lit nodes show skills you list; outlined nodes highlight target-role gaps from your roadmap.
                            </p>
                          </div>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setDnaTableView((v) => !v)}
                          >
                            {dnaTableView ? 'Constellation view' : 'Accessible table view'}
                          </Button>
                        </div>

                        {dnaTableView ? (
                          <Table
                            data={dnaQuery.data.dimensions}
                            rowKey={(r) => r.dimension}
                            columns={[
                              { key: 'dim', header: 'Skill group', render: (r) => r.dimension },
                              {
                                key: 'owned',
                                header: 'Listed skills',
                                render: (r) =>
                                  r.matchedSkills.length > 0 ? r.matchedSkills.join(', ') : 'None yet',
                              },
                              {
                                key: 'missing',
                                header: 'Target gaps',
                                render: (r) => {
                                  const gaps = (roadmapQuery.data?.missingConstellationNodes ?? [])
                                    .filter((m) => m.dimension === r.dimension)
                                    .map((m) => m.skill);
                                  return gaps.length > 0 ? gaps.join(', ') : 'Covered';
                                },
                              },
                            ]}
                          />
                        ) : (
                          <Suspense fallback={<Skeleton className="h-[320px] w-full" />}>
                            <SkillConstellation
                              dimensions={dnaQuery.data.dimensions}
                              missingTargetSkills={roadmapQuery.data?.missingConstellationNodes ?? []}
                            />
                          </Suspense>
                        )}
                      </section>
                    </div>
                  )}
                </div>
              ),
            },
            {
              value: 'roadmap',
              label: 'Career roadmap',
              content: (
                <div className="space-y-5">
                  {roadmapQuery.isLoading && <Skeleton className="h-72 w-full" />}
                  {roadmapQuery.isError && (
                    <ErrorState
                      message="Could not load career roadmap."
                      onRetry={() => roadmapQuery.refetch()}
                    />
                  )}
                  {roadmapQuery.data && (
                    <>
                      <section className="saas-card flex flex-wrap items-end justify-between gap-4 p-5">
                        <div className="w-full max-w-[360px]">
                          <Select
                            label="Target role"
                            value={roadmapQuery.data.selectedRoleKey}
                            onValueChange={(value) => setSelectedRoadmapRoleKey(value)}
                            options={roadmapQuery.data.roles.map((r) => ({
                              value: r.roleKey,
                              label: `${r.title} (${r.trackName} · ${r.minYears}+ yrs)`,
                            }))}
                          />
                        </div>
                        <div className="min-w-[240px] flex-1 space-y-2">
                          <ProgressBar
                            value={roadmapQuery.data.progressPercent}
                            label={`${roadmapQuery.data.coveredSkills.length} of ${roadmapQuery.data.totalRequiredCount} skills listed (${roadmapQuery.data.progressPercent}%)`}
                          />
                          <p className="text-[12px] text-[var(--color-text-muted)]">
                            {roadmapQuery.data.disclaimer}
                          </p>
                        </div>
                      </section>

                      <section className="saas-card p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                            Ordered steps for {roadmapQuery.data.selectedRole.title}
                          </h2>
                          <Link
                            to="/candidate/profile#profile-skills"
                            className="text-[13px] font-medium text-[var(--color-primary)] hover:underline"
                          >
                            Update profile skills
                          </Link>
                        </div>
                        <ol className="space-y-2.5">
                          {roadmapQuery.data.steps.map((step) => (
                            <li
                              key={step.skill}
                              className={`flex flex-wrap items-start justify-between gap-3 rounded-[12px] border p-3.5 ${
                                step.owned
                                  ? 'border-[var(--color-success)]/30 bg-[var(--color-success-soft)]/30'
                                  : 'border-[var(--color-border)] bg-[var(--color-canvas)]'
                              }`}
                            >
                              <div className="space-y-1 min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-[11px] font-semibold text-[var(--color-text)] tabular-nums">
                                    {step.order}
                                  </span>
                                  <span className="font-semibold text-[var(--color-text)]">
                                    {step.skill}
                                  </span>
                                  <Badge tone={step.owned ? 'success' : 'warning'}>
                                    {step.owned ? 'Covered' : 'Missing'}
                                  </Badge>
                                  <Badge tone="outline" className="tabular-nums">
                                    {step.openJobsCount} open {step.openJobsCount === 1 ? 'job' : 'jobs'}
                                  </Badge>
                                </div>
                                <p className="text-[12px] text-[var(--color-text-muted)]">
                                  {step.actionHint}
                                </p>
                                {!step.owned && (
                                  <p className="text-[12px] font-medium text-[var(--color-primary)]">
                                    {step.searchPhrase}
                                  </p>
                                )}
                              </div>
                            </li>
                          ))}
                        </ol>
                      </section>
                    </>
                  )}
                </div>
              ),
            },
            {
              value: 'achievements',
              label: 'Achievements',
              content: (
                <div className="space-y-5">
                  {achievementsQuery.isLoading && <Skeleton className="h-64 w-full" />}
                  {achievementsQuery.isError && (
                    <ErrorState
                      message="Could not load candidate achievements."
                      onRetry={() => achievementsQuery.refetch()}
                    />
                  )}
                  {achievementsQuery.data && (
                    <>
                      <section className="saas-card flex flex-wrap items-center justify-between gap-4 p-5">
                        <div className="flex items-center gap-3">
                          <span className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[var(--color-accent-soft)] text-[var(--color-primary)]">
                            <Award className="h-6 w-6" aria-hidden="true" />
                          </span>
                          <div>
                            <h2 className="text-[17px] font-semibold text-[var(--color-text)]">
                              Level {achievementsQuery.data.levelNumber}:{' '}
                              {achievementsQuery.data.levelTitle}
                            </h2>
                            <p className="text-[13px] text-[var(--color-text-muted)] tabular-nums">
                              {achievementsQuery.data.earnedCount} of{' '}
                              {achievementsQuery.data.totalCount} personal milestone badges unlocked
                            </p>
                          </div>
                        </div>
                        <div className="w-full max-w-[260px]">
                          <ProgressBar
                            value={Math.round(
                              (achievementsQuery.data.earnedCount /
                                Math.max(1, achievementsQuery.data.totalCount)) *
                                100,
                            )}
                            label={`${achievementsQuery.data.earnedCount} / ${achievementsQuery.data.totalCount} badges`}
                          />
                        </div>
                      </section>

                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {achievementsQuery.data.badges.map((badge) => {
                          const isFresh = badge.earned && seenNewlyUnlocked.has(badge.id);
                          return (
                            <div
                              key={badge.id}
                              data-testid={`achievement-badge-${badge.id}`}
                              className={`saas-card p-4 space-y-3 ${
                                badge.earned
                                  ? 'border-[var(--color-success)]/40 bg-[var(--color-success-soft)]/25'
                                  : 'bg-[var(--color-surface)]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  {badge.earned ? (
                                    <CheckCircle2
                                      className="h-5 w-5 shrink-0 text-[var(--color-success)]"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <Award
                                      className="h-5 w-5 shrink-0 text-[var(--color-text-muted)]"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <h3 className="text-[14px] font-semibold text-[var(--color-text)]">
                                    {badge.title}
                                  </h3>
                                </div>
                                {isFresh ? (
                                  <Badge tone="success">
                                    <Sparkles className="mr-1 h-3 w-3" />
                                    New
                                  </Badge>
                                ) : (
                                  <Badge tone={badge.earned ? 'success' : 'neutral'}>
                                    {badge.earned ? 'Earned' : 'Locked'}
                                  </Badge>
                                )}
                              </div>
                              <p className="text-[12px] text-[var(--color-text-muted)]">
                                {badge.description}
                              </p>
                              <ProgressBar
                                value={badge.progressPercent}
                                label={`${badge.current} of ${badge.target}`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              ),
            },
            {
              value: 'path',
              label: 'Smart career path',
              content: (
                <div className="space-y-5">
                  {pathQuery.isLoading && <Skeleton className="h-64 w-full" />}
                  {pathQuery.isError && (
                    <ErrorState
                      message="Could not load career ladder data."
                      onRetry={() => pathQuery.refetch()}
                    />
                  )}
                  {pathQuery.data && activeTrack && (
                    <>
                      <div className="saas-card flex flex-wrap items-end justify-between gap-4 p-4">
                        <div className="w-full max-w-[320px]">
                          <Select
                            label="Career ladder"
                            value={activeTrack.id}
                            onValueChange={setSelectedTrackId}
                            options={pathQuery.data.tracks.map((t) => ({
                              value: t.id,
                              label:
                                t.id === pathQuery.data.recommendedTrackId
                                  ? `${t.name} (Closest fit)`
                                  : t.name,
                            }))}
                          />
                        </div>
                        <p className="text-[12px] text-[var(--color-text-muted)]">
                          {pathQuery.data.disclaimer}
                        </p>
                      </div>

                      {activeTrack.nextStep && (
                        <section className="saas-card border-[var(--color-primary)]/35 bg-[var(--color-accent-soft)]/25 p-5 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <GitBranch className="h-4 w-4 text-[var(--color-primary)]" />
                            <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                              Next step: {activeTrack.nextStep.title}
                            </h2>
                            <Badge tone="accent">
                              Target {activeTrack.nextStep.minYears}+ yrs
                            </Badge>
                          </div>
                          <p className="text-[13px] text-[var(--color-text-muted)]">
                            {activeTrack.nextStep.summary}
                          </p>
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {activeTrack.nextStep.coveredSkills.map((sk) => (
                              <Badge key={sk} tone="success">
                                Covered: {sk}
                              </Badge>
                            ))}
                            {activeTrack.nextStep.missingSkills.map((sk) => (
                              <Badge key={sk} tone="warning">
                                Add skill: {sk}
                              </Badge>
                            ))}
                          </div>
                        </section>
                      )}

                      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                        {activeTrack.steps.map((step) => (
                          <div
                            key={step.title}
                            className={`saas-card p-4 space-y-2.5 ${
                              step.isCurrent
                                ? 'border-[var(--color-success)]'
                                : step.isNext
                                  ? 'border-[var(--color-primary)]'
                                  : ''
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="text-[11px] font-semibold uppercase text-[var(--color-text-muted)]">
                                Level {step.level} · {step.minYears}+ yrs
                              </span>
                              {step.isCurrent && <Badge tone="success">Current</Badge>}
                              {step.isNext && <Badge tone="accent">Next step</Badge>}
                            </div>
                            <h3 className="text-[15px] font-semibold text-[var(--color-text)]">
                              {step.title}
                            </h3>
                            <p className="text-[12px] text-[var(--color-text-muted)]">
                              {step.summary}
                            </p>
                            <div className="flex flex-wrap gap-1 pt-1">
                              {step.requiredSkills.map((sk) => (
                                <Badge
                                  key={sk}
                                  tone={step.coveredSkills.includes(sk) ? 'success' : 'neutral'}
                                >
                                  {sk}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ),
            },
            {
              value: 'skill-gap',
              label: 'Skill gap',
              content: (
                <div className="space-y-6">
                  {skillGapsQuery.isLoading ? (
                    <Skeleton className="h-56 w-full" />
                  ) : skillGapsQuery.error || !skillGapsQuery.data ? (
                    <ErrorState
                      message="Could not calculate skill gaps right now."
                      onRetry={() => void skillGapsQuery.refetch()}
                    />
                  ) : (
                    <>
                      <div className="saas-card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                            Open-role skill gap check
                          </h2>
                          <p className="mt-1 text-[13px] text-[var(--color-text-muted)]">
                            {skillGapsQuery.data.evaluatedOpenJobs === 0
                              ? 'Not enough data: no open published jobs are available right now.'
                              : `Checked against ${skillGapsQuery.data.evaluatedOpenJobs} currently open published ${
                                  skillGapsQuery.data.evaluatedOpenJobs === 1 ? 'job' : 'jobs'
                                }.`}
                          </p>
                        </div>
                        {!skillGapsQuery.data.hasSkills ? (
                          <Link to="/candidate/profile">
                            <Button variant="primary" size="sm">
                              Add skills to profile
                            </Button>
                          </Link>
                        ) : null}
                      </div>

                      {skillGapsQuery.data.evaluatedOpenJobs === 0 ? (
                        <EmptyState
                          illustration="search"
                          message="Not enough data: open published roles are needed to compare required skills."
                        />
                      ) : skillGapsQuery.data.gaps.length === 0 ? (
                        <EmptyState
                          illustration="search"
                          message="No common missing skills found. Your saved profile skills already cover the required skills across current open jobs."
                        />
                      ) : (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          {skillGapsQuery.data.gaps.map((gap) => (
                            <div key={gap.skill} className="saas-card space-y-3 p-5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-[15px] font-semibold text-[var(--color-text)]">
                                  {gap.skill}
                                </h3>
                                <Badge tone="info">
                                  {gap.openJobsCount} open {gap.openJobsCount === 1 ? 'job' : 'jobs'}
                                </Badge>
                              </div>
                              <p className="text-[13px] text-[var(--color-text-muted)]">
                                {gap.suggestion}
                              </p>
                              {gap.sampleRoles.length > 0 ? (
                                <p className="text-[12px] text-[var(--color-text-muted)]">
                                  Seen in: {gap.sampleRoles.join(', ')}
                                </p>
                              ) : null}
                              <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-sunken)] px-3 py-2 text-[12px] font-medium text-[var(--color-text)]">
                                {gap.searchPhrase}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              ),
            },
            {
              value: 'market-insights',
              label: 'Job market insights',
              content: (
                <div className="space-y-6">
                  {marketInsightsQuery.isLoading ? (
                    <Skeleton className="h-56 w-full" />
                  ) : marketInsightsQuery.error || !marketInsightsQuery.data ? (
                    <ErrorState
                      message="Could not load job market insights."
                      onRetry={() => void marketInsightsQuery.refetch()}
                    />
                  ) : marketInsightsQuery.data.totalOpenJobs === 0 ? (
                    <EmptyState
                      illustration="search"
                      message="Not enough data: published open roles are required to show real job market metrics."
                    />
                  ) : (
                    <>
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                        <div className="saas-card p-5">
                          <p className="text-[12px] font-medium text-[var(--color-text-muted)]">
                            Open published jobs
                          </p>
                          <p className="mt-2 text-[28px] font-semibold tabular-nums text-[var(--color-text)]">
                            {marketInsightsQuery.data.totalOpenJobs}
                          </p>
                        </div>
                        <div className="saas-card p-5">
                          <p className="text-[12px] font-medium text-[var(--color-text-muted)]">
                            Remote role share
                          </p>
                          <p className="mt-2 text-[28px] font-semibold tabular-nums text-[var(--color-text)]">
                            {marketInsightsQuery.data.remoteSharePercent !== null
                              ? `${marketInsightsQuery.data.remoteSharePercent}%`
                              : 'Not enough data'}
                          </p>
                        </div>
                        <div className="saas-card p-5">
                          <p className="text-[12px] font-medium text-[var(--color-text-muted)]">
                            Work mode distribution
                          </p>
                          <p className="mt-2 text-[13px] font-medium tabular-nums text-[var(--color-text)]">
                            Remote {marketInsightsQuery.data.workModes.REMOTE} / Hybrid{' '}
                            {marketInsightsQuery.data.workModes.HYBRID} / On-site{' '}
                            {marketInsightsQuery.data.workModes.ONSITE}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <div className="saas-card space-y-4 p-5">
                          <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                            Hiring by department
                          </h2>
                          {marketInsightsQuery.data.departments.length === 0 ? (
                            <p className="text-[13px] text-[var(--color-text-muted)]">Not enough data</p>
                          ) : (
                            <div className="space-y-3">
                              {marketInsightsQuery.data.departments.map((dept) => {
                                const sharePct = Math.round(
                                  (dept.jobsCount / marketInsightsQuery.data.totalOpenJobs) * 100,
                                );
                                return (
                                  <div key={dept.department} className="space-y-1.5">
                                    <div className="flex items-center justify-between text-[13px]">
                                      <span className="font-medium text-[var(--color-text)]">
                                        {dept.department}
                                      </span>
                                      <span className="tabular-nums text-[var(--color-text-muted)]">
                                        {dept.jobsCount} {dept.jobsCount === 1 ? 'job' : 'jobs'} ({dept.openingsCount} openings)
                                      </span>
                                    </div>
                                    <div className="h-2 overflow-hidden rounded-full bg-[var(--color-sunken)]">
                                      <div
                                        className="h-full rounded-full bg-[var(--color-primary)]"
                                        style={{ width: `${Math.max(4, sharePct)}%` }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className="saas-card space-y-4 p-5">
                          <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                            Top requested skills in open roles
                          </h2>
                          {marketInsightsQuery.data.topSkills.length === 0 ? (
                            <p className="text-[13px] text-[var(--color-text-muted)]">Not enough data</p>
                          ) : (
                            <div className="space-y-3">
                              {marketInsightsQuery.data.topSkills.map((item) => (
                                <div
                                  key={item.skill}
                                  className="rounded-[12px] border border-[var(--color-border)] p-3"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[14px] font-medium text-[var(--color-text)]">
                                      {item.skill}
                                    </span>
                                    <span className="text-[12px] tabular-nums text-[var(--color-text-muted)]">
                                      {item.jobsCount} {item.jobsCount === 1 ? 'job' : 'jobs'} ({item.sharePercent}%)
                                    </span>
                                  </div>
                                  <p className="mt-1.5 text-[12px] text-[var(--color-text-muted)]">
                                    {item.searchPhrase}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ),
            },
            {
              value: 'cover-letters',
              label: 'Cover letter builder',
              content: (
                <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
                  <section className="saas-card p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-[var(--color-primary)]" />
                        <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                          Template editor
                        </h2>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        loading={generateDraftMutation.isPending}
                        onClick={() => generateDraftMutation.mutate()}
                      >
                        Generate template draft
                      </Button>
                    </div>

                    {clError && <ErrorState message={clError} />}

                    <Select
                      label="Optional target job"
                      value={clJobId}
                      onValueChange={setClJobId}
                      options={[
                        { value: 'NONE', label: 'General template (no specific job)' },
                        ...(jobsQuery.data?.data.map((j) => ({
                          value: j.id,
                          label: `${j.title} — ${j.companyName}`,
                        })) ?? []),
                      ]}
                    />

                    <Input
                      label="Cover letter title"
                      placeholder="e.g. Platform Engineer — Tidewell Technologies"
                      value={clTitle}
                      onChange={(e) => setClTitle(e.target.value)}
                    />

                    <Textarea
                      label="Letter text"
                      rows={10}
                      maxLength={4000}
                      placeholder="Click 'Generate template draft' to prefill from your profile and target job, or write your own letter."
                      value={clContent}
                      onChange={(e) => setClContent(e.target.value)}
                      hint={`${clContent.length}/4000 characters · Saved text can be loaded directly during job apply.`}
                    />

                    <div className="flex flex-wrap justify-end gap-2">
                      {clEditId && (
                        <Button
                          type="button"
                          variant="quiet"
                          onClick={() => {
                            setClEditId(null);
                            setClTitle('');
                            setClContent('');
                          }}
                        >
                          New letter
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="primary"
                        loading={saveCoverLetterMutation.isPending}
                        disabled={clTitle.trim().length < 2 || clContent.trim().length < 20}
                        onClick={() => saveCoverLetterMutation.mutate()}
                      >
                        {clEditId ? 'Update cover letter' : 'Save cover letter'}
                      </Button>
                    </div>
                  </section>

                  <section className="saas-card p-6 space-y-4">
                    <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                      Saved cover letters ({coverLettersQuery.data?.data.length ?? 0})
                    </h2>
                    {coverLettersQuery.isLoading && <Skeleton className="h-32 w-full" />}
                    {coverLettersQuery.data && coverLettersQuery.data.data.length === 0 && (
                      <EmptyState
                        illustration="clipboard"
                        message="No saved cover letters yet. Generate a template draft on the left and save it for reuse when applying."
                      />
                    )}
                    <div className="space-y-3">
                      {(coverLettersQuery.data?.data ?? []).map((cl) => (
                        <div
                          key={cl.id}
                          className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 space-y-2"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-[var(--color-text)] truncate">
                                {cl.title}
                              </p>
                              <p className="text-[11px] text-[var(--color-text-muted)] tabular-nums">
                                Updated {new Date(cl.updatedAt).toLocaleDateString('en-IN')}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setClEditId(cl.id);
                                  setClJobId(cl.jobId ?? 'NONE');
                                  setClTitle(cl.title);
                                  setClContent(cl.content);
                                }}
                              >
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="quiet"
                                size="sm"
                                onClick={() => deleteCoverLetterMutation.mutate(cl.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                              </Button>
                            </div>
                          </div>
                          <p className="line-clamp-3 text-[12px] text-[var(--color-text-muted)] whitespace-pre-line">
                            {cl.content}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              ),
            },
            {
              value: 'resume-builder',
              label: 'Resume builder',
              content: (
                <form
                  onSubmit={handleDownloadResumePdf}
                  className="saas-card max-w-[820px] p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-[var(--color-primary)]" />
                      <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                        Plain ATS-readable PDF resume builder
                      </h2>
                    </div>
                    <Badge tone="neutral">Embedded IBM Plex Sans</Badge>
                  </div>

                  {rbError && <ErrorState message={rbError} />}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Select
                      label="Template style"
                      value={rbTemplate}
                      onValueChange={(v) => setRbTemplate(v as 'classic' | 'compact')}
                      options={[
                        { value: 'classic', label: 'Classic — standard structured layout' },
                        { value: 'compact', label: 'Compact — tighter single-page fit' },
                      ]}
                    />
                    <Input
                      label="Full name"
                      value={rbFullName}
                      onChange={(e) => setRbFullName(e.target.value)}
                    />
                    <Input
                      label="Email"
                      type="email"
                      value={rbEmail}
                      onChange={(e) => setRbEmail(e.target.value)}
                    />
                    <Input
                      label="City"
                      value={rbCity}
                      onChange={(e) => setRbCity(e.target.value)}
                    />
                    <Input
                      label="Phone (optional)"
                      value={rbPhone}
                      onChange={(e) => setRbPhone(e.target.value)}
                    />
                    <Input
                      label="Headline"
                      value={rbHeadline}
                      onChange={(e) => setRbHeadline(e.target.value)}
                    />
                  </div>

                  <Textarea
                    label="Summary"
                    rows={3}
                    maxLength={1000}
                    value={rbSummary}
                    onChange={(e) => setRbSummary(e.target.value)}
                  />

                  <Input
                    label="Skills (comma-separated)"
                    value={rbSkillsText}
                    onChange={(e) => setRbSkillsText(e.target.value)}
                  />

                  <div className="space-y-3 border-t border-[var(--color-border)] pt-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[14px] font-semibold text-[var(--color-text)]">
                        Experience entries
                      </h3>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={rbExp.length >= 6}
                        onClick={() =>
                          setRbExp((prev) => [
                            ...prev,
                            { role: '', company: '', duration: '', highlights: '' },
                          ])
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add role
                      </Button>
                    </div>
                    {rbExp.map((item, idx) => (
                      <div
                        key={`exp-${idx}`}
                        className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 space-y-3"
                      >
                        <div className="grid gap-3 sm:grid-cols-3">
                          <Input
                            label="Role"
                            value={item.role}
                            onChange={(e) =>
                              setRbExp((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, role: e.target.value } : r)),
                              )
                            }
                          />
                          <Input
                            label="Company"
                            value={item.company}
                            onChange={(e) =>
                              setRbExp((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, company: e.target.value } : r,
                                ),
                              )
                            }
                          />
                          <Input
                            label="Duration"
                            value={item.duration}
                            onChange={(e) =>
                              setRbExp((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, duration: e.target.value } : r,
                                ),
                              )
                            }
                          />
                        </div>
                        <Textarea
                          label="Key outcomes"
                          rows={2}
                          value={item.highlights}
                          onChange={(e) =>
                            setRbExp((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, highlights: e.target.value } : r,
                              ),
                            )
                          }
                        />
                      </div>
                    ))}
                  </div>

                  <div className="space-y-3 border-t border-[var(--color-border)] pt-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[14px] font-semibold text-[var(--color-text)]">
                        Education
                      </h3>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={rbEdu.length >= 4}
                        onClick={() =>
                          setRbEdu((prev) => [
                            ...prev,
                            { degree: '', institution: '', year: '' },
                          ])
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add education
                      </Button>
                    </div>
                    {rbEdu.map((item, idx) => (
                      <div
                        key={`edu-${idx}`}
                        className="grid gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 sm:grid-cols-3"
                      >
                        <Input
                          label="Degree"
                          value={item.degree}
                          onChange={(e) =>
                            setRbEdu((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, degree: e.target.value } : r)),
                            )
                          }
                        />
                        <Input
                          label="Institution"
                          value={item.institution}
                          onChange={(e) =>
                            setRbEdu((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, institution: e.target.value } : r,
                              ),
                            )
                          }
                        />
                        <Input
                          label="Year"
                          value={item.year}
                          onChange={(e) =>
                            setRbEdu((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, year: e.target.value } : r)),
                            )
                          }
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end pt-2">
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={profileQuery.isLoading}
                      loading={rbDownloading}
                      loadingText="Generating PDF..."
                    >
                      <Download className="h-4 w-4" />
                      Download PDF resume
                    </Button>
                  </div>
                </form>
              ),
            },
          ]}
        />
      </div>
    </CandidateShell>
  );
}
