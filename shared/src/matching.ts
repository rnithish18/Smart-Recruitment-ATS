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

export interface PracticeQuestion {
  id: string;
  category: 'behavioural' | 'role' | 'skill';
  categoryLabel: string;
  prompt: string;
  starTip: string;
}

export const BEHAVIOURAL_QUESTIONS: PracticeQuestion[] = [
  {
    id: 'beh-1',
    category: 'behavioural',
    categoryLabel: 'Behavioural',
    prompt: 'Describe a time a project requirement changed late in delivery. How did you adjust your plan?',
    starTip: 'STAR tip: Briefly state the Situation and deadline (S), what you owned (T), the trade-off you negotiated or rebuilt (A), and the measured outcome (R).',
  },
  {
    id: 'beh-2',
    category: 'behavioural',
    categoryLabel: 'Behavioural',
    prompt: 'Tell me about a defect or bottleneck you uncovered before a customer or teammate did.',
    starTip: 'STAR tip: Explain how you detected the issue, steps taken to isolate root cause, and what safeguard prevented recurrence.',
  },
  {
    id: 'beh-3',
    category: 'behavioural',
    categoryLabel: 'Behavioural',
    prompt: 'Give an example of working with someone whose working style or priorities differed from yours.',
    starTip: 'STAR tip: Focus on shared goals, active listening, clear written agreements, and the final result delivered together.',
  },
];

const DEPARTMENT_ROLE_QUESTIONS: Record<string, PracticeQuestion[]> = {
  engineering: [
    {
      id: 'role-eng-1',
      category: 'role',
      categoryLabel: 'Role-based',
      prompt: 'How do you structure validation, error handling, and permission checks across an API request?',
      starTip: 'Tip: Walk from boundary input schema validation through service-layer ownership checks to safe HTTP error responses.',
    },
    {
      id: 'role-eng-2',
      category: 'role',
      categoryLabel: 'Role-based',
      prompt: 'Describe a performance or reliability issue you debugged end to end. Which metrics or logs mattered most?',
      starTip: 'STAR tip: Mention how you reproduced the bottleneck, the fix you shipped, and how you verified recovery.',
    },
  ],
  quality: [
    {
      id: 'role-qa-1',
      category: 'role',
      categoryLabel: 'Role-based',
      prompt: 'How do you decide which user flows need automated browser tests versus fast API tests?',
      starTip: 'Tip: Contrast speed, flakiness risk, and critical security/business invariants.',
    },
    {
      id: 'role-qa-2',
      category: 'role',
      categoryLabel: 'Role-based',
      prompt: 'Tell me about a tricky intermittent bug you turned into a deterministic test case.',
      starTip: 'STAR tip: Highlight isolation steps, environment factors, and long-term test stability.',
    },
  ],
  design: [
    {
      id: 'role-des-1',
      category: 'role',
      categoryLabel: 'Role-based',
      prompt: 'How do you balance dense operational data with readability and WCAG AA contrast on small screens?',
      starTip: 'Tip: Discuss hierarchy, responsive breakpoints, keyboard focus states, and real content states.',
    },
  ],
  analytics: [
    {
      id: 'role-ana-1',
      category: 'role',
      categoryLabel: 'Role-based',
      prompt: 'How do you define clear numerators, denominators, and date boundaries so stakeholders trust a metric?',
      starTip: 'Tip: Explain edge cases like empty cohorts, missing timestamps, and documenting formulas transparently.',
    },
  ],
  operations: [
    {
      id: 'role-ops-1',
      category: 'role',
      categoryLabel: 'Role-based',
      prompt: 'When two urgent dispatch or fulfilment issues happen at once, how do you triage and communicate status?',
      starTip: 'STAR tip: Explain impact scoring, immediate containment, and concise stakeholder updates.',
    },
  ],
  logistics: [
    {
      id: 'role-log-1',
      category: 'role',
      categoryLabel: 'Role-based',
      prompt: 'Walk through how you investigate recurring inventory variance or delayed handover SLAs.',
      starTip: 'STAR tip: Detail data checks, floor observations, process fixes, and measurable improvement.',
    },
  ],
  security: [
    {
      id: 'role-sec-1',
      category: 'role',
      categoryLabel: 'Role-based',
      prompt: 'How do you verify file uploads and multi-tenant authorization so one user cannot access another record?',
      starTip: 'Tip: Cover content signature checks, private storage, and server-side company/owner scoping.',
    },
  ],
};

export function buildPracticeQuestions(
  job?: { title: string; department: string; skills: string[] } | null,
): PracticeQuestion[] {
  const result: PracticeQuestion[] = [...BEHAVIOURAL_QUESTIONS];

  if (!job) {
    result.push({
      id: 'role-gen-1',
      category: 'role',
      categoryLabel: 'Role-based',
      prompt: 'Which recent project best shows the work you want to do in your next role, and what trade-offs did you make?',
      starTip: 'STAR tip: Describe constraints, alternatives considered, why you chose your approach, and measurable impact.',
    });
    return result;
  }

  const deptKey = job.department.trim().toLowerCase();
  const roleMatches =
    DEPARTMENT_ROLE_QUESTIONS[deptKey] ??
    Object.entries(DEPARTMENT_ROLE_QUESTIONS).find(([k]) =>
      job.title.toLowerCase().includes(k),
    )?.[1] ?? [
      {
        id: 'role-default-1',
        category: 'role',
        categoryLabel: 'Role-based',
        prompt: `What appeals to you about working as a ${job.title}, and which problem in ${job.department} have you solved before?`,
        starTip: 'STAR tip: Connect specific examples from your past work directly to the daily responsibilities of this role.',
      },
    ];

  result.push(...roleMatches);

  const uniqueSkills = uniqueCaseInsensitive(job.skills ?? []).slice(0, 3);
  uniqueSkills.forEach((skill, idx) => {
    result.push({
      id: `skill-${idx + 1}`,
      category: 'skill',
      categoryLabel: `Skill: ${skill}`,
      prompt: `How have you applied ${skill} in production or a structured project, and what pitfall did you watch out for?`,
      starTip: `Tip: Give a concrete example involving ${skill} (${getSkillSuggestion(skill).replace(/^Practise:\s*/i, '')}).`,
    });
  });

  return result;
}
