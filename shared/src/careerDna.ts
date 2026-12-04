export type SkillDnaDimension =
  | 'Backend & APIs'
  | 'Frontend & UI'
  | 'Data & SQL'
  | 'Testing & QA'
  | 'Cloud & DevOps'
  | 'Architecture & Leadership';

export const SKILL_DNA_DIMENSIONS: readonly SkillDnaDimension[] = [
  'Backend & APIs',
  'Frontend & UI',
  'Data & SQL',
  'Testing & QA',
  'Cloud & DevOps',
  'Architecture & Leadership',
];

const KEYWORD_GROUPS: Array<{ pattern: RegExp; group: SkillDnaDimension }> = [
  { pattern: /(node|express|java|spring|python|django|fastapi|go|golang|rust|ruby|rails|api|rest|graphql|backend|microservices|prisma|orm)/i, group: 'Backend & APIs' },
  { pattern: /(react|vue|angular|next|vite|html|css|tailwind|typescript|javascript|ui|ux|wcag|accessibility|frontend|dom|redux|router)/i, group: 'Frontend & UI' },
  { pattern: /(sql|postgres|postgresql|mysql|mongodb|redis|pandas|numpy|etl|analytics|warehouse|dbt|powerbi|tableau|excel|data|query)/i, group: 'Data & SQL' },
  { pattern: /(test|qa|playwright|cypress|vitest|jest|selenium|junit|automation|bug|triage|verification|e2e|unit)/i, group: 'Testing & QA' },
  { pattern: /(docker|kubernetes|aws|gcp|azure|ci|cd|github actions|linux|terraform|nginx|cloud|devops|deploy)/i, group: 'Cloud & DevOps' },
  { pattern: /(architecture|system design|security|auth|oauth|mentoring|lead|agile|scrum|operations|logistics|supply|product|roadmap|planning)/i, group: 'Architecture & Leadership' },
];

export interface RoleDnaBenchmark {
  role: string;
  department: string;
  weights: Record<SkillDnaDimension, number>;
}

const ROLE_DNA_BENCHMARKS: readonly RoleDnaBenchmark[] = [
  {
    role: 'Backend Platform Engineer',
    department: 'Engineering',
    weights: {
      'Backend & APIs': 90,
      'Frontend & UI': 30,
      'Data & SQL': 80,
      'Testing & QA': 60,
      'Cloud & DevOps': 70,
      'Architecture & Leadership': 70,
    },
  },
  {
    role: 'Frontend Engineer (React)',
    department: 'Engineering',
    weights: {
      'Backend & APIs': 40,
      'Frontend & UI': 95,
      'Data & SQL': 35,
      'Testing & QA': 70,
      'Cloud & DevOps': 40,
      'Architecture & Leadership': 55,
    },
  },
  {
    role: 'Full-Stack Developer',
    department: 'Engineering',
    weights: {
      'Backend & APIs': 80,
      'Frontend & UI': 80,
      'Data & SQL': 70,
      'Testing & QA': 65,
      'Cloud & DevOps': 55,
      'Architecture & Leadership': 55,
    },
  },
  {
    role: 'QA Automation Engineer',
    department: 'Quality',
    weights: {
      'Backend & APIs': 50,
      'Frontend & UI': 65,
      'Data & SQL': 50,
      'Testing & QA': 95,
      'Cloud & DevOps': 60,
      'Architecture & Leadership': 55,
    },
  },
  {
    role: 'Data & Analytics Engineer',
    department: 'Data',
    weights: {
      'Backend & APIs': 65,
      'Frontend & UI': 25,
      'Data & SQL': 95,
      'Testing & QA': 55,
      'Cloud & DevOps': 60,
      'Architecture & Leadership': 60,
    },
  },
  {
    role: 'Operations & Logistics Analyst',
    department: 'Operations',
    weights: {
      'Backend & APIs': 20,
      'Frontend & UI': 30,
      'Data & SQL': 85,
      'Testing & QA': 45,
      'Cloud & DevOps': 25,
      'Architecture & Leadership': 90,
    },
  },
];

export interface CareerDnaResult {
  hasSkills: boolean;
  dimensions: Array<{
    dimension: SkillDnaDimension;
    score: number;
    benchmark: number;
    matchedSkills: string[];
  }>;
  bestFitRoles: Array<{
    role: string;
    department: string;
    alignmentPercent: number;
    topDimensions: SkillDnaDimension[];
  }>;
  disclaimer: string;
}

export function classifySkillToDimension(skill: string): SkillDnaDimension {
  const trimmed = skill.trim();
  for (const rule of KEYWORD_GROUPS) {
    if (rule.pattern.test(trimmed)) return rule.group;
  }
  return 'Architecture & Leadership';
}

export function buildCareerDnaAnalysis(input: {
  skills: string[];
  yearsExperience?: number | null;
}): CareerDnaResult {
  const cleanSkills = Array.from(
    new Set(input.skills.map((s) => s.trim()).filter(Boolean)),
  );

  const grouped = new Map<SkillDnaDimension, string[]>();
  for (const dim of SKILL_DNA_DIMENSIONS) grouped.set(dim, []);
  for (const skill of cleanSkills) {
    const dim = classifySkillToDimension(skill);
    grouped.get(dim)!.push(skill);
  }

  const expBonus = Math.min(20, Math.max(0, (input.yearsExperience ?? 0) * 3));

  const candidateScores: Record<SkillDnaDimension, number> = {
    'Backend & APIs': 0,
    'Frontend & UI': 0,
    'Data & SQL': 0,
    'Testing & QA': 0,
    'Cloud & DevOps': 0,
    'Architecture & Leadership': 0,
  };

  for (const dim of SKILL_DNA_DIMENSIONS) {
    const count = grouped.get(dim)!.length;
    if (count === 0) {
      candidateScores[dim] = cleanSkills.length > 0 ? Math.min(20, Math.round(expBonus * 0.6)) : 0;
    } else {
      candidateScores[dim] = Math.min(100, 35 + count * 22 + expBonus);
    }
  }

  const bestFitRoles = ROLE_DNA_BENCHMARKS.map((bench) => {
    let weightedSum = 0;
    let maxPossible = 0;
    for (const dim of SKILL_DNA_DIMENSIONS) {
      const target = bench.weights[dim];
      const mine = candidateScores[dim];
      maxPossible += target;
      weightedSum += Math.min(mine, target);
    }
    const alignmentPercent =
      cleanSkills.length === 0 || maxPossible === 0
        ? 0
        : Math.round((weightedSum / maxPossible) * 100);
    const topDimensions = [...SKILL_DNA_DIMENSIONS]
      .sort((a, b) => bench.weights[b] - bench.weights[a])
      .slice(0, 2);

    return {
      role: bench.role,
      department: bench.department,
      alignmentPercent,
      topDimensions,
    };
  })
    .sort((a, b) => b.alignmentPercent - a.alignmentPercent)
    .slice(0, 3);

  const leadBench = ROLE_DNA_BENCHMARKS.find((b) => b.role === bestFitRoles[0]?.role) ?? ROLE_DNA_BENCHMARKS[0]!;

  const dimensions = SKILL_DNA_DIMENSIONS.map((dim) => ({
    dimension: dim,
    score: candidateScores[dim],
    benchmark: leadBench.weights[dim],
    matchedSkills: grouped.get(dim)!,
  }));

  return {
    hasSkills: cleanSkills.length > 0,
    dimensions,
    bestFitRoles,
    disclaimer:
      'Static rule-based grouping from your listed skills and years of experience. Shown only to you for personal planning.',
  };
}
