import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Briefcase,
  Compass,
  FileText,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { PaginatedResponse, RoleCode } from '@ats/shared';
import { useLanguage } from '../../context/LanguageContext';
import { apiRequest } from '../../lib/api';
import type { PublicJobSummary } from '../../lib/jobs';
import { Badge, Dialog } from '../ui';

export interface QuickNavEntry {
  to: string;
  label: string;
  section: string;
}

export interface QuickActionEntry {
  id: string;
  label: string;
  subtitle: string;
  onSelect: () => void;
}

interface StaffCandidateHit {
  id: string;
  fullName: string;
  headline: string | null;
  latestApplication: { id: string; jobTitle: string } | null;
}

interface StaffApplicationHit {
  id: string;
  jobId: string;
  jobTitle: string;
  candidateName: string;
  status: string;
}

interface StaffJobHit {
  id: string;
  title: string;
  department: string;
  status: string;
}

type PaletteResultKind = 'page' | 'action' | 'job' | 'application' | 'candidate';

interface PaletteResultItem {
  key: string;
  to: string;
  title: string;
  subtitle: string;
  kind: PaletteResultKind;
  onSelect?: () => void;
}

export function QuickSearchDialog({
  open,
  onOpenChange,
  role,
  pages,
  quickActions = [],
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: RoleCode | undefined;
  pages: QuickNavEntry[];
  quickActions?: QuickActionEntry[];
}) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const listboxId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const trimmed = query.trim();
  const isCandidate = role === 'CANDIDATE';
  const isStaff = role === 'HR' || role === 'ADMIN';

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const publicJobsQuery = useQuery({
    queryKey: ['quick-search', 'candidate-jobs', trimmed],
    queryFn: () => {
      const qs = new URLSearchParams({
        ...(trimmed ? { q: trimmed } : {}),
        pageSize: '5',
      }).toString();
      return apiRequest<PaginatedResponse<PublicJobSummary>>(`/api/public/jobs?${qs}`);
    },
    enabled: open && isCandidate,
    staleTime: 15_000,
  });

  const staffApplicationsQuery = useQuery({
    queryKey: ['quick-search', 'staff-applications', trimmed],
    queryFn: () =>
      apiRequest<PaginatedResponse<StaffApplicationHit>>(
        `/api/applications?q=${encodeURIComponent(trimmed)}&includeClosed=true&page=1&pageSize=5`,
      ),
    enabled: open && isStaff && trimmed.length >= 2,
    staleTime: 15_000,
  });

  const staffCandidatesQuery = useQuery({
    queryKey: ['quick-search', 'staff-candidates', trimmed],
    queryFn: () =>
      apiRequest<PaginatedResponse<StaffCandidateHit>>(
        `/api/candidates?q=${encodeURIComponent(trimmed)}&pageSize=4`,
      ),
    enabled: open && isStaff && trimmed.length >= 2,
    staleTime: 15_000,
  });

  const staffJobsQuery = useQuery({
    queryKey: ['quick-search', 'staff-jobs', trimmed],
    queryFn: () =>
      apiRequest<PaginatedResponse<StaffJobHit>>(
        `/api/jobs?q=${encodeURIComponent(trimmed)}&page=1&pageSize=4`,
      ),
    enabled: open && isStaff && trimmed.length >= 2,
    staleTime: 15_000,
  });

  const results = useMemo<PaletteResultItem[]>(() => {
    const qLower = trimmed.toLowerCase();
    const matchedPages: PaletteResultItem[] = pages
      .filter(
        (p) =>
          !qLower ||
          p.label.toLowerCase().includes(qLower) ||
          p.section.toLowerCase().includes(qLower) ||
          p.to.toLowerCase().includes(qLower),
      )
      .slice(0, 6)
      .map((p) => ({
        key: `page-${p.to}`,
        to: p.to,
        title: p.label,
        subtitle: p.section,
        kind: 'page',
      }));

    const matchedActions: PaletteResultItem[] = quickActions
      .filter(
        (a) =>
          !qLower ||
          a.label.toLowerCase().includes(qLower) ||
          a.subtitle.toLowerCase().includes(qLower),
      )
      .map((a) => ({
        key: `action-${a.id}`,
        to: '',
        title: a.label,
        subtitle: a.subtitle,
        kind: 'action',
        onSelect: a.onSelect,
      }));

    const matchedPublicJobs: PaletteResultItem[] = isCandidate
      ? (publicJobsQuery.data?.data ?? []).map((j) => ({
          key: `job-${j.id}`,
          to: `/jobs/${j.slug}`,
          title: j.title,
          subtitle: `${j.companyName} · ${j.location}`,
          kind: 'job',
        }))
      : [];

    const matchedApplications: PaletteResultItem[] = isStaff
      ? (staffApplicationsQuery.data?.data ?? []).map((app) => ({
          key: `app-${app.id}`,
          to: `/hr/applications/${app.id}`,
          title: `${app.candidateName} — ${app.jobTitle}`,
          subtitle: `${t('palette.kindApplication')} · ${app.status}`,
          kind: 'application',
        }))
      : [];

    const matchedCandidates: PaletteResultItem[] = isStaff
      ? (staffCandidatesQuery.data?.data ?? []).map((c) => ({
          key: `cand-${c.id}`,
          to: c.latestApplication ? `/hr/applications/${c.latestApplication.id}` : '/hr/candidates',
          title: c.fullName,
          subtitle: c.headline || c.latestApplication?.jobTitle || t('palette.kindCandidate'),
          kind: 'candidate',
        }))
      : [];

    const matchedStaffJobs: PaletteResultItem[] = isStaff
      ? (staffJobsQuery.data?.data ?? []).map((j) => ({
          key: `staff-job-${j.id}`,
          to: `/hr/jobs/${j.id}`,
          title: j.title,
          subtitle: `${j.department} · ${j.status}`,
          kind: 'job',
        }))
      : [];

    return [
      ...matchedPages,
      ...matchedActions,
      ...matchedApplications,
      ...matchedPublicJobs,
      ...matchedCandidates,
      ...matchedStaffJobs,
    ];
  }, [
    trimmed,
    pages,
    quickActions,
    isCandidate,
    isStaff,
    publicJobsQuery.data,
    staffApplicationsQuery.data,
    staffCandidatesQuery.data,
    staffJobsQuery.data,
    t,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [trimmed, results.length]);

  useEffect(() => {
    if (results.length > 0 && activeIndex >= 0 && activeIndex < results.length) {
      optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, results.length]);

  const selectResult = (item: PaletteResultItem) => {
    onOpenChange(false);
    if (item.onSelect) {
      window.setTimeout(() => item.onSelect?.(), 0);
    } else if (item.to) {
      navigate(item.to);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(results.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = results[activeIndex] ?? results[0];
      if (chosen) selectResult(chosen);
    }
  };

  const isSearchingRecords =
    (isCandidate && publicJobsQuery.isFetching) ||
    (isStaff &&
      trimmed.length >= 2 &&
      (staffApplicationsQuery.isFetching ||
        staffCandidatesQuery.isFetching ||
        staffJobsQuery.isFetching));

  const kindLabel = (kind: PaletteResultKind): string => {
    switch (kind) {
      case 'job':
        return t('palette.kindJob');
      case 'application':
        return t('palette.kindApplication');
      case 'candidate':
        return t('palette.kindCandidate');
      case 'action':
        return t('palette.kindAction');
      default:
        return t('palette.kindPage');
    }
  };

  const activeOptionId = results.length > 0 ? `${listboxId}-opt-${activeIndex}` : undefined;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('palette.title')}
      description={isStaff ? t('palette.descriptionStaff') : t('palette.descriptionCandidate')}
    >
      <div className="space-y-4">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
          />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={results.length > 0}
            aria-controls={results.length > 0 ? listboxId : undefined}
            aria-activedescendant={activeOptionId}
            aria-label={isStaff ? t('palette.staffInputAria') : t('palette.candidateInputAria')}
            placeholder={isStaff ? t('palette.staffPlaceholder') : t('palette.candidatePlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            className="min-h-[44px] w-full rounded-[10px] border border-[var(--color-input-border)] bg-[var(--color-surface)] pl-9 pr-3 text-[14px] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none"
          />
        </div>

        <div role="status" aria-live="polite" className="sr-only">
          {open ? `${results.length} ${t('palette.resultsCountSuffix')}` : ''}
        </div>

        {results.length === 0 ? (
          <p className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-4 py-6 text-center text-[13px] text-[var(--color-text-muted)]">
            {isSearchingRecords ? t('palette.loadingRecords') : t('palette.empty')}
          </p>
        ) : (
          <div
            id={listboxId}
            role="listbox"
            aria-label={t('palette.resultsAria')}
            className="max-h-[300px] overflow-y-auto space-y-1.5"
          >
            {results.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.key}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  id={`${listboxId}-opt-${idx}`}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={selected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => selectResult(item)}
                  className={`flex w-full items-center justify-between gap-3 rounded-[10px] border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--color-primary)] bg-[var(--color-accent-soft)]'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-sunken)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {item.kind === 'job' ? (
                      <Briefcase className="h-4 w-4 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
                    ) : item.kind === 'application' ? (
                      <FileText className="h-4 w-4 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
                    ) : item.kind === 'candidate' ? (
                      <Users className="h-4 w-4 shrink-0 text-[var(--color-violet)]" aria-hidden="true" />
                    ) : item.kind === 'action' ? (
                      <Sparkles className="h-4 w-4 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
                    ) : (
                      <Compass className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-[var(--color-text)]">
                        {item.title}
                      </span>
                      <span className="block truncate text-[12px] text-[var(--color-text-muted)]">
                        {item.subtitle}
                      </span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <Badge tone="neutral">{kindLabel(item.kind)}</Badge>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--color-text-muted)]" aria-hidden="true" />
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <p className="text-[11px] text-[var(--color-text-muted)]">{t('palette.helpHint')}</p>
      </div>
    </Dialog>
  );
}
