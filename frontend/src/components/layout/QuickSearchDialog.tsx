import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Briefcase, Compass, Search, Sparkles, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { PaginatedResponse, RoleCode } from '@ats/shared';
import { apiRequest } from '../../lib/api';
import type { PublicJobSummary } from '../../lib/jobs';
import { Dialog } from '../ui';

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
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const trimmed = query.trim();

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const jobsQuery = useQuery({
    queryKey: ['quick-search', 'jobs', trimmed],
    queryFn: () => {
      const qs = new URLSearchParams({ ...(trimmed ? { q: trimmed } : {}), pageSize: '5' }).toString();
      return apiRequest<PaginatedResponse<PublicJobSummary>>(`/api/public/jobs?${qs}`);
    },
    enabled: open,
    staleTime: 15_000,
  });

  const isStaff = role === 'HR' || role === 'ADMIN';
  const candidatesQuery = useQuery({
    queryKey: ['quick-search', 'candidates', trimmed],
    queryFn: () =>
      apiRequest<PaginatedResponse<StaffCandidateHit>>(
        `/api/candidates?q=${encodeURIComponent(trimmed)}&pageSize=4`,
      ),
    enabled: open && isStaff && trimmed.length >= 2,
    staleTime: 15_000,
  });

  const results = useMemo(() => {
    const qLower = trimmed.toLowerCase();
    const matchedPages = pages
      .filter(
        (p) =>
          !qLower ||
          p.label.toLowerCase().includes(qLower) ||
          p.section.toLowerCase().includes(qLower),
      )
      .slice(0, 6)
      .map((p) => ({
        key: `page-${p.to}`,
        to: p.to,
        title: p.label,
        subtitle: p.section,
        kind: 'page' as const,
        onSelect: undefined as (() => void) | undefined,
      }));

    const matchedActions = quickActions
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
        kind: 'action' as const,
        onSelect: a.onSelect,
      }));

    const matchedJobs = (jobsQuery.data?.data ?? []).map((j) => ({
      key: `job-${j.id}`,
      to: `/jobs/${j.slug}`,
      title: j.title,
      subtitle: `${j.companyName} · ${j.location}`,
      kind: 'job' as const,
      onSelect: undefined as (() => void) | undefined,
    }));

    const matchedCandidates = (candidatesQuery.data?.data ?? []).map((c) => ({
      key: `cand-${c.id}`,
      to: c.latestApplication ? `/hr/applications/${c.latestApplication.id}` : '/hr/candidates',
      title: c.fullName,
      subtitle: c.headline || c.latestApplication?.jobTitle || 'Applicant',
      kind: 'candidate' as const,
      onSelect: undefined as (() => void) | undefined,
    }));

    return [...matchedPages, ...matchedActions, ...matchedJobs, ...matchedCandidates];
  }, [trimmed, pages, quickActions, jobsQuery.data, candidatesQuery.data]);

  useEffect(() => {
    setActiveIndex(0);
  }, [trimmed, results.length]);

  const selectResult = (item: { to: string; onSelect?: () => void }) => {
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
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = results[activeIndex] ?? results[0];
      if (chosen) selectResult(chosen);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Quick search"
      description="Jump to workspace pages or search open jobs by title, department, or city."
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
            aria-label="Search pages and open jobs"
            placeholder="e.g. Backend Engineer, Saved jobs, Interview practice"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            className="min-h-[44px] w-full rounded-[10px] border border-[var(--color-input-border)] bg-[var(--color-surface)] pl-9 pr-3 text-[14px] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none"
          />
        </div>

        <div
          role="listbox"
          aria-label="Quick search results"
          className="max-h-[300px] overflow-y-auto space-y-1.5"
        >
          {results.length === 0 ? (
            <p className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-4 py-6 text-center text-[13px] text-[var(--color-text-muted)]">
              No matching pages or open jobs found.
            </p>
          ) : (
            results.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => selectResult(item)}
                  className={`flex w-full items-center justify-between gap-3 rounded-[10px] border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--color-primary)] bg-[var(--color-accent-soft)]'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-sunken)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.kind === 'job' ? (
                      <Briefcase className="h-4 w-4 shrink-0 text-[var(--color-primary)]" />
                    ) : item.kind === 'candidate' ? (
                      <Users className="h-4 w-4 shrink-0 text-[var(--color-violet)]" />
                    ) : item.kind === 'action' ? (
                      <Sparkles className="h-4 w-4 shrink-0 text-[var(--color-primary)]" />
                    ) : (
                      <Compass className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-[var(--color-text)]">
                        {item.title}
                      </p>
                      <p className="truncate text-[12px] text-[var(--color-text-muted)]">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)]" />
                </button>
              );
            })
          )}
        </div>

        <p className="text-[11px] text-[var(--color-text-muted)]">
          Use Up/Down arrows to highlight, Enter to open, Escape to close.
        </p>
      </div>
    </Dialog>
  );
}
