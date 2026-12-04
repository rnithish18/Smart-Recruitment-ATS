export interface CareerStep {
  level: number;
  title: string;
  minYears: number;
  requiredSkills: string[];
  summary: string;
}

export interface CareerTrack {
  id: string;
  name: string;
  steps: CareerStep[];
}

export const CAREER_LADDERS: readonly CareerTrack[] = [
  {
    id: 'software-engineering',
    name: 'Software Engineering',
    steps: [
      {
        level: 1,
        title: 'Junior Software Developer',
        minYears: 0,
        requiredSkills: ['TypeScript', 'JavaScript', 'Git', 'SQL'],
        summary: 'Ship well-tested features inside an existing codebase and learn code review standards.',
      },
      {
        level: 2,
        title: 'Software Engineer (Backend / Full-Stack)',
        minYears: 2,
        requiredSkills: ['TypeScript', 'Node.js', 'React', 'PostgreSQL', 'REST APIs'],
        summary: 'Own end-to-end APIs, database migrations, authentication, and responsive UI modules.',
      },
      {
        level: 3,
        title: 'Senior Software Engineer',
        minYears: 5,
        requiredSkills: ['TypeScript', 'PostgreSQL', 'Docker', 'System Design', 'Security'],
        summary: 'Lead architecture trade-offs, performance tuning, observability, and mentoring peers.',
      },
      {
        level: 4,
        title: 'Staff / Technical Lead',
        minYears: 8,
        requiredSkills: ['System Design', 'Cloud', 'Security', 'Mentoring', 'Architecture'],
        summary: 'Align multi-team technical strategy, reliability benchmarks, and cross-functional planning.',
      },
    ],
  },
  {
    id: 'quality-reliability',
    name: 'Quality & Test Automation',
    steps: [
      {
        level: 1,
        title: 'QA Analyst',
        minYears: 0,
        requiredSkills: ['Testing', 'SQL', 'API Testing'],
        summary: 'Design reproducible test cases, verify releases, and file structured defect reports.',
      },
      {
        level: 2,
        title: 'QA Automation Engineer',
        minYears: 2,
        requiredSkills: ['Playwright', 'TypeScript', 'Vitest', 'REST APIs'],
        summary: 'Build reliable browser and API automation suites integrated into CI workflows.',
      },
      {
        level: 3,
        title: 'Senior Quality Engineer',
        minYears: 5,
        requiredSkills: ['Playwright', 'CI/CD', 'Accessibility', 'Security Testing', 'Docker'],
        summary: 'Establish quality gates, WCAG compliance checks, load baselines, and release readiness.',
      },
    ],
  },
  {
    id: 'data-analytics',
    name: 'Data & Business Analytics',
    steps: [
      {
        level: 1,
        title: 'Junior Data Analyst',
        minYears: 0,
        requiredSkills: ['SQL', 'Excel', 'Reporting'],
        summary: 'Write accurate cohort queries and prepare weekly metric summaries.',
      },
      {
        level: 2,
        title: 'Analytics Engineer',
        minYears: 2,
        requiredSkills: ['PostgreSQL', 'Python', 'Data Modeling', 'Visualization'],
        summary: 'Build verified metric tables, timezone-aware reports, and anomaly checks.',
      },
      {
        level: 3,
        title: 'Senior Data Engineer',
        minYears: 5,
        requiredSkills: ['PostgreSQL', 'Python', 'ETL', 'Docker', 'Architecture'],
        summary: 'Design resilient pipelines, lineage standards, and company-wide warehouse governance.',
      },
    ],
  },
  {
    id: 'operations-delivery',
    name: 'Operations & Delivery',
    steps: [
      {
        level: 1,
        title: 'Operations Coordinator',
        minYears: 0,
        requiredSkills: ['Operations', 'Excel', 'Coordination'],
        summary: 'Manage day-to-day scheduling, partner follow-ups, and clean checklist tracking.',
      },
      {
        level: 2,
        title: 'Operations Analyst',
        minYears: 2,
        requiredSkills: ['Operations', 'SQL', 'Process Design', 'Reporting'],
        summary: 'Measure throughput, identify SLA bottlenecks, and standardize handoff workflows.',
      },
      {
        level: 3,
        title: 'Operations Lead',
        minYears: 5,
        requiredSkills: ['Operations', 'Planning', 'Vendor Management', 'Leadership'],
        summary: 'Lead multi-site execution, capacity planning, and continuous service improvements.',
      },
    ],
  },
];

export interface EvaluatedCareerTrack {
  id: string;
  name: string;
  trackMatchScore: number;
  currentStepIndex: number;
  nextStep: {
    title: string;
    minYears: number;
    coveredSkills: string[];
    missingSkills: string[];
    summary: string;
  } | null;
  steps: Array<
    CareerStep & {
      coveredSkills: string[];
      missingSkills: string[];
      isCurrent: boolean;
      isNext: boolean;
    }
  >;
}

export interface CareerPathResult {
  recommendedTrackId: string;
  yearsExperience: number;
  tracks: EvaluatedCareerTrack[];
  disclaimer: string;
}

export function buildCareerPathRecommendation(input: {
  headline?: string | null;
  skills: string[];
  yearsExperience?: number | null;
}): CareerPathResult {
  const normalizedSkills = new Set(input.skills.map((s) => s.trim().toLowerCase()).filter(Boolean));
  const years = Math.max(0, input.yearsExperience ?? 0);
  const headlineLower = (input.headline ?? '').toLowerCase();

  const evaluated: EvaluatedCareerTrack[] = CAREER_LADDERS.map((track) => {
    const stepsWithCoverage = track.steps.map((step) => {
      const coveredSkills = step.requiredSkills.filter((req) => {
        const lower = req.toLowerCase();
        if (normalizedSkills.has(lower)) return true;
        for (const s of normalizedSkills) {
          if (s.includes(lower) || lower.includes(s)) return true;
        }
        return false;
      });
      const missingSkills = step.requiredSkills.filter((req) => !coveredSkills.includes(req));
      return {
        ...step,
        coveredSkills,
        missingSkills,
      };
    });

    // Find highest achieved step using years + at least 1 covered skill (or level 1 fallback)
    let currentIdx = 0;
    for (let i = 0; i < stepsWithCoverage.length; i++) {
      const st = stepsWithCoverage[i]!;
      if (years >= st.minYears && (i === 0 || st.coveredSkills.length >= Math.min(2, st.requiredSkills.length))) {
        currentIdx = i;
      }
    }

    const nextIdx = currentIdx + 1 < stepsWithCoverage.length ? currentIdx + 1 : -1;
    const nextStepRaw = nextIdx >= 0 ? stepsWithCoverage[nextIdx]! : null;

    const totalCovered = new Set(stepsWithCoverage.flatMap((s) => s.coveredSkills)).size;
    const headlineBoost =
      (track.id === 'quality-reliability' && /qa|quality|test/.test(headlineLower)) ||
      (track.id === 'data-analytics' && /data|analytics|sql/.test(headlineLower)) ||
      (track.id === 'operations-delivery' && /ops|operations|logistics|product/.test(headlineLower)) ||
      (track.id === 'software-engineering' && /engineer|developer|software|backend|frontend|stack/.test(headlineLower))
        ? 30
        : 0;

    return {
      id: track.id,
      name: track.name,
      trackMatchScore: totalCovered * 10 + headlineBoost,
      currentStepIndex: currentIdx,
      nextStep: nextStepRaw
        ? {
            title: nextStepRaw.title,
            minYears: nextStepRaw.minYears,
            coveredSkills: nextStepRaw.coveredSkills,
            missingSkills: nextStepRaw.missingSkills,
            summary: nextStepRaw.summary,
          }
        : null,
      steps: stepsWithCoverage.map((st, idx) => ({
        ...st,
        isCurrent: idx === currentIdx,
        isNext: idx === nextIdx,
      })),
    };
  });

  const sorted = [...evaluated].sort((a, b) => b.trackMatchScore - a.trackMatchScore);

  return {
    recommendedTrackId: sorted[0]!.id,
    yearsExperience: years,
    tracks: sorted,
    disclaimer:
      'Static career ladders evaluated from your profile skills, headline, and experience. Shown only to you.',
  };
}
