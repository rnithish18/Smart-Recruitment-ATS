export interface SkillSuggestion {
  skill: string;
  suggestion: string;
}

export interface SmartMatchResult {
  score: number;
  matchedSkills: string[];
  missingSkills: string[];
  matchedCount: number;
  totalRequiredSkills: number;
  summaryText: string;
  experienceFit: number;
  experienceNote: string;
  skillSuggestions: SkillSuggestion[];
}

export const SKILL_SUGGESTIONS: Record<string, string> = {
  'node.js': 'Practise: Build a small REST service in Express with structured error handling and async database queries.',
  typescript: 'Practise: Add strict Zod validation and shared request/response types across a sample module.',
  postgresql: 'Practise: Write indexed queries, multi-table joins, and check query plans with EXPLAIN ANALYZE.',
  'rest apis': 'Practise: Design resource routes with clear HTTP status codes, pagination, and input validation.',
  docker: 'Practise: Write a multi-stage Dockerfile and a local Compose file with health checks.',
  react: 'Practise: Build accessible form workflows with TanStack Query state and clean error boundaries.',
  css: 'Practise: Lay out a responsive grid with CSS variables that adapts cleanly at 390px and 1440px.',
  accessibility: 'Practise: Audit a screen with keyboard navigation, visible focus rings, and automated axe checks.',
  'tailwind css': 'Practise: Map design tokens to utility classes with consistent spacing and contrast ratios.',
  playwright: 'Practise: Write end-to-end tests covering authentication, form errors, and role boundaries.',
  'api testing': 'Practise: Add integration tests covering valid flows, bad payloads, and 403/404 permission checks.',
  'ci/cd': 'Practise: Set up a pipeline running lint, type check, unit tests, and build on every pull request.',
  sql: 'Practise: Write aggregation queries using GROUP BY, FILTER, and date-bucket helpers.',
  python: 'Practise: Clean a CSV dataset with repeatable scripts and export summary tables.',
  statistics: 'Practise: Review sample size, median vs. average interpretations, and denominator definitions.',
  reporting: 'Practise: Turn raw operational numbers into clear summary tables with explicit time windows.',
  figma: 'Practise: Build a reusable component set with text styles, colour tokens, and responsive frames.',
  'design systems': 'Practise: Document button, input, and badge states alongside contrast verification.',
  'user research': 'Practise: Run structured task usability sessions and group findings by severity.',
  wcag: 'Practise: Verify 4.5:1 text contrast, 3:1 control borders, and labelled form errors.',
  appsec: 'Practise: Review endpoints for server-side authorization checks and safe file downloads.',
  owasp: 'Practise: Trace how session cookies, CSRF tokens, and input validation mitigate common risks.',
  git: 'Practise: Work cleanly on feature branches with focused commits and clear pull request notes.',
  logistics: 'Practise: Map multi-stop hub handoffs and track on-time dispatch metrics.',
  'fleet planning': 'Practise: Balance vehicle utilisation, route capacity, and maintenance windows.',
  dispatch: 'Practise: Document escalation checklists for delayed routes and handover logs.',
  excel: 'Practise: Build pivot summaries and lookup sheets with clear formula checks.',
  forecasting: 'Practise: Compare weekly volume projections against rolling 30-day actuals.',
  inventory: 'Practise: Calculate reorder points and reconcile bin counts against ledger records.',
  erp: 'Practise: Trace purchase order, goods receipt, and invoice matching workflows.',
  'route optimization': 'Practise: Group regional deliveries by time window and hub proximity.',
  compliance: 'Practise: Review driver documentation, safety checklists, and audit trail logs.',
  freight: 'Practise: Compare carrier transit times, lane costs, and exception rates.',
  'inventory control': 'Practise: Audit cycle count variance causes and shrinkage thresholds.',
  safety: 'Practise: Review warehouse incident reporting steps and shift briefing checklists.',
  'shift planning': 'Practise: Schedule balanced coverage across peak dispatch windows.',
};

export function getSkillSearchPhrase(skill: string): string {
  const clean = skill.trim();
  return `Search: ${clean} documentation and practice exercises`;
}

export function getSkillSuggestion(skill: string): string {
  const normalized = skill.trim().toLowerCase();
  return (
    SKILL_SUGGESTIONS[normalized] ??
    `Practise: Build a small sample task or write concise notes covering ${skill.trim()}.`
  );
}

function uniqueCaseInsensitive(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

/**
 * Computes rule-based Smart Match for candidate views only (80% skill match + 20% experience fit).
 */
export function computeSmartMatch(
  job: { skills: string[]; minExperienceYears?: number | null },
  candidate: { skills: string[]; yearsExperience?: number | null },
): SmartMatchResult {
  const requiredSkills = uniqueCaseInsensitive(job.skills ?? []);
  const candidateSkillSet = new Set(
    (candidate.skills ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean),
  );

  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const skill of requiredSkills) {
    if (candidateSkillSet.has(skill.toLowerCase())) {
      matchedSkills.push(skill);
    } else {
      missingSkills.push(skill);
    }
  }

  const skillScore =
    requiredSkills.length === 0 ? 80 : (matchedSkills.length / requiredSkills.length) * 80;

  let experienceScore = 20;
  let experienceNote = 'No minimum years required';

  if (job.minExperienceYears != null && job.minExperienceYears > 0) {
    if (candidate.yearsExperience == null) {
      experienceScore = 0;
      experienceNote = `Requires ${job.minExperienceYears}+ years; add experience in your profile`;
    } else if (candidate.yearsExperience >= job.minExperienceYears) {
      experienceScore = 20;
      experienceNote = `Meets ${job.minExperienceYears}+ years requirement (${candidate.yearsExperience} yrs)`;
    } else {
      experienceScore = Math.round((candidate.yearsExperience / job.minExperienceYears) * 20);
      experienceNote = `${candidate.yearsExperience} of ${job.minExperienceYears} years required`;
    }
  }

  const totalScore = Math.max(0, Math.min(100, Math.round(skillScore + experienceScore)));

  const summaryText =
    requiredSkills.length > 0
      ? `Matches ${matchedSkills.length} of ${requiredSkills.length} skills`
      : 'Matches experience criteria';

  return {
    score: totalScore,
    matchedSkills,
    missingSkills,
    matchedCount: matchedSkills.length,
    totalRequiredSkills: requiredSkills.length,
    summaryText,
    experienceFit: Math.round((experienceScore / 20) * 100),
    experienceNote,
    skillSuggestions: missingSkills.map((skill) => ({
      skill,
      suggestion: getSkillSuggestion(skill),
    })),
  };
}

export type PracticeMode = 'GENERAL' | 'TECHNICAL' | 'BEHAVIOURAL' | 'RESUME';
export type PracticeDifficulty = 'FOUNDATIONAL' | 'INTERMEDIATE' | 'ADVANCED';

export interface PracticeQuestion {
  id: string;
  category: 'behavioural' | 'role' | 'skill';
  categoryLabel: string;
  mode: PracticeMode;
  difficulty: PracticeDifficulty;
  prompt: string;
  starTip: string;
}

export const BEHAVIOURAL_QUESTIONS: PracticeQuestion[] = [
  {
    id: 'beh-1',
    category: 'behavioural',
    categoryLabel: 'Behavioural',
    mode: 'BEHAVIOURAL',
    difficulty: 'FOUNDATIONAL',
    prompt: 'Describe a time a project requirement changed late in delivery. How did you adjust your plan?',
    starTip: 'STAR tip: Briefly state the Situation and deadline (S), what you owned (T), the trade-off you negotiated or rebuilt (A), and the measured outcome (R).',
  },
  {
    id: 'beh-2',
    category: 'behavioural',
    categoryLabel: 'Behavioural',
    mode: 'BEHAVIOURAL',
    difficulty: 'INTERMEDIATE',
    prompt: 'Tell me about a defect or bottleneck you uncovered before a customer or teammate did.',
    starTip: 'STAR tip: Explain how you detected the issue, steps taken to isolate root cause, and what safeguard prevented recurrence.',
  },
  {
    id: 'beh-3',
    category: 'behavioural',
    categoryLabel: 'Behavioural',
    mode: 'BEHAVIOURAL',
    difficulty: 'ADVANCED',
    prompt: 'Give an example of working with someone whose working style or priorities differed from yours.',
    starTip: 'STAR tip: Focus on shared goals, active listening, clear written agreements, and the final result delivered together.',
  },
];

const DEPARTMENT_ROLE_QUESTIONS: Record<string, PracticeQuestion[]> = {
  engineering: [
    {
      id: 'role-eng-1',
      category: 'role',
      categoryLabel: 'Technical · Engineering',
      mode: 'TECHNICAL',
      difficulty: 'INTERMEDIATE',
      prompt: 'How do you structure validation, error handling, and permission checks across an API request?',
      starTip: 'Tip: Walk from boundary input schema validation through service-layer ownership checks to safe HTTP error responses.',
    },
    {
      id: 'role-eng-2',
      category: 'role',
      categoryLabel: 'Technical · Engineering',
      mode: 'TECHNICAL',
      difficulty: 'ADVANCED',
      prompt: 'Describe a performance or reliability issue you debugged end to end. Which metrics or logs mattered most?',
      starTip: 'STAR tip: Mention how you reproduced the bottleneck, the fix you shipped, and how you verified recovery.',
    },
  ],
  quality: [
    {
      id: 'role-qa-1',
      category: 'role',
      categoryLabel: 'Technical · Quality',
      mode: 'TECHNICAL',
      difficulty: 'INTERMEDIATE',
      prompt: 'How do you decide which user flows need automated browser tests versus fast API tests?',
      starTip: 'Tip: Contrast speed, flakiness risk, and critical security/business invariants.',
    },
    {
      id: 'role-qa-2',
      category: 'role',
      categoryLabel: 'Technical · Quality',
      mode: 'TECHNICAL',
      difficulty: 'ADVANCED',
      prompt: 'Tell me about a tricky intermittent bug you turned into a deterministic test case.',
      starTip: 'STAR tip: Highlight isolation steps, environment factors, and long-term test stability.',
    },
  ],
  design: [
    {
      id: 'role-des-1',
      category: 'role',
      categoryLabel: 'Technical · Design',
      mode: 'TECHNICAL',
      difficulty: 'INTERMEDIATE',
      prompt: 'How do you balance dense operational data with readability and WCAG AA contrast on small screens?',
      starTip: 'Tip: Discuss hierarchy, responsive breakpoints, keyboard focus states, and real content states.',
    },
  ],
  analytics: [
    {
      id: 'role-ana-1',
      category: 'role',
      categoryLabel: 'Technical · Analytics',
      mode: 'TECHNICAL',
      difficulty: 'INTERMEDIATE',
      prompt: 'How do you define clear numerators, denominators, and date boundaries so stakeholders trust a metric?',
      starTip: 'Tip: Explain edge cases like empty cohorts, missing timestamps, and documenting formulas transparently.',
    },
  ],
  operations: [
    {
      id: 'role-ops-1',
      category: 'role',
      categoryLabel: 'Technical · Operations',
      mode: 'TECHNICAL',
      difficulty: 'INTERMEDIATE',
      prompt: 'When two urgent dispatch or fulfilment issues happen at once, how do you triage and communicate status?',
      starTip: 'STAR tip: Explain impact scoring, immediate containment, and concise stakeholder updates.',
    },
  ],
  logistics: [
    {
      id: 'role-log-1',
      category: 'role',
      categoryLabel: 'Technical · Logistics',
      mode: 'TECHNICAL',
      difficulty: 'INTERMEDIATE',
      prompt: 'Walk through how you investigate recurring inventory variance or delayed handover SLAs.',
      starTip: 'STAR tip: Detail data checks, floor observations, process fixes, and measurable improvement.',
    },
  ],
  security: [
    {
      id: 'role-sec-1',
      category: 'role',
      categoryLabel: 'Technical · Security',
      mode: 'TECHNICAL',
      difficulty: 'ADVANCED',
      prompt: 'How do you verify file uploads and multi-tenant authorization so one user cannot access another record?',
      starTip: 'Tip: Cover content signature checks, private storage, and server-side company/owner scoping.',
    },
  ],
};

export function buildPracticeQuestions(
  job?: { title: string; department: string; skills: string[]; companyName?: string } | null,
  options?: { candidateSkills?: string[]; resumeGaps?: string[]; headline?: string | null },
): PracticeQuestion[] {
  const result: PracticeQuestion[] = [...BEHAVIOURAL_QUESTIONS];

  result.push({
    id: 'gen-intro',
    category: 'role',
    categoryLabel: 'General overview',
    mode: 'GENERAL',
    difficulty: 'FOUNDATIONAL',
    prompt: job?.companyName
      ? `In 90 seconds, walk through your background and why ${job.title} in ${job.department} at ${job.companyName} fits your next step.`
      : 'In 90 seconds, summarize your recent background, strongest technical or domain areas, and the role scope you are targeting.',
    starTip: 'Tip: Connect two relevant highlights directly to the day-to-day responsibilities of the role.',
  });

  if (!job) {
    result.push({
      id: 'role-gen-1',
      category: 'role',
      categoryLabel: 'General · Project trade-offs',
      mode: 'GENERAL',
      difficulty: 'INTERMEDIATE',
      prompt: 'Which recent project best shows the work you want to do in your next role, and what trade-offs did you make?',
      starTip: 'STAR tip: Describe constraints, alternatives considered, why you chose your approach, and measurable impact.',
    });
  } else {
    if (job.companyName) {
      result.push({
        id: 'company-ctx-1',
        category: 'role',
        categoryLabel: `${job.companyName} · ${job.department}`,
        mode: 'GENERAL',
        difficulty: 'INTERMEDIATE',
        prompt: `How would your experience in ${job.department} help ${job.companyName} deliver reliable results in the ${job.title} role during your first 90 days?`,
        starTip: 'Tip: Structure your answer into listening/onboarding (first 30d), executing core deliverables (60d), and measurable improvements (90d).',
      });
    }

    const deptKey = job.department.trim().toLowerCase();
    const roleMatches =
      DEPARTMENT_ROLE_QUESTIONS[deptKey] ??
      Object.entries(DEPARTMENT_ROLE_QUESTIONS).find(([k]) =>
        job.title.toLowerCase().includes(k),
      )?.[1] ?? [
        {
          id: 'role-default-1',
          category: 'role' as const,
          categoryLabel: `Technical · ${job.department}`,
          mode: 'TECHNICAL' as const,
          difficulty: 'INTERMEDIATE' as const,
          prompt: `What technical or operational challenge do you expect as a ${job.title} in ${job.department}, and how have you solved a similar problem before?`,
          starTip: 'STAR tip: Connect specific examples from your past work directly to the daily responsibilities of this role.',
        },
      ];

    result.push(...roleMatches);

    const uniqueSkills = uniqueCaseInsensitive(job.skills ?? []).slice(0, 3);
    uniqueSkills.forEach((skill, idx) => {
      result.push({
        id: `skill-${idx + 1}`,
        category: 'skill',
        categoryLabel: `Skill · ${skill}`,
        mode: 'TECHNICAL',
        difficulty: idx === 0 ? 'FOUNDATIONAL' : idx === 1 ? 'INTERMEDIATE' : 'ADVANCED',
        prompt: `How have you applied ${skill} in production or a structured project, and what pitfall did you watch out for?`,
        starTip: `Tip: Give a concrete example involving ${skill} (${getSkillSuggestion(skill).replace(/^Practise:\s*/i, '')}).`,
      });
    });
  }

  // Resume & Profile mode questions
  const profileSkills = uniqueCaseInsensitive(options?.candidateSkills ?? []).slice(0, 2);
  if (options?.headline) {
    result.push({
      id: 'resume-headline',
      category: 'role',
      categoryLabel: 'Resume walkthrough',
      mode: 'RESUME',
      difficulty: 'FOUNDATIONAL',
      prompt: `Your profile headline highlights "${options.headline}". Which specific achievement best backs that positioning up?`,
      starTip: 'STAR tip: Cite the scope, your direct contribution, and one clear verified metric.',
    });
  }
  profileSkills.forEach((skill, idx) => {
    result.push({
      id: `resume-skill-${idx + 1}`,
      category: 'skill',
      categoryLabel: `Resume skill · ${skill}`,
      mode: 'RESUME',
      difficulty: idx === 0 ? 'INTERMEDIATE' : 'ADVANCED',
      prompt: `You listed ${skill} on your profile. Walk through a bug, bottleneck, or design change where ${skill} made the difference.`,
      starTip: 'STAR tip: Avoid generic definitions — describe exact constraints, decisions, and outcomes.',
    });
  });
  for (const gap of (options?.resumeGaps ?? []).slice(0, 2)) {
    result.push({
      id: `resume-gap-${gap.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      category: 'role',
      categoryLabel: 'Resume check readiness',
      mode: 'RESUME',
      difficulty: 'FOUNDATIONAL',
      prompt: `Your automated resume check flagged "${gap}". How would you explain this part of your background clearly in a recruiter screen?`,
      starTip: 'Tip: Prepare a crisp, honest 2-sentence explanation while updating your uploaded resume document.',
    });
  }

  return result;
}
