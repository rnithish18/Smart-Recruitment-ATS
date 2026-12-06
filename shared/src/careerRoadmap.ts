import { CAREER_LADDERS } from './careerPath.js';

export interface CareerRoadmapRoleOption {
  roleKey: string;
  trackId: string;
  trackName: string;
  level: number;
  title: string;
  minYears: number;
  summary: string;
  requiredSkills: string[];
}

export interface CareerRoadmapStep {
  order: number;
  skill: string;
  owned: boolean;
  openJobsCount: number;
  searchPhrase: string;
  actionHint: string;
}

export interface CareerRoadmapResult {
  selectedRoleKey: string;
  selectedRole: CareerRoadmapRoleOption;
  roles: CareerRoadmapRoleOption[];
  coveredSkills: string[];
  missingCount: number;
  totalRequiredCount: number;
  progressPercent: number;
  steps: CareerRoadmapStep[];
  disclaimer: string;
}

export function listCareerRoadmapRoles(): CareerRoadmapRoleOption[] {
  const options: CareerRoadmapRoleOption[] = [];
  for (const track of CAREER_LADDERS) {
    for (const step of track.steps) {
      options.push({
        roleKey: `${track.id}:${step.level}`,
        trackId: track.id,
        trackName: track.name,
        level: step.level,
        title: step.title,
        minYears: step.minYears,
        summary: step.summary,
        requiredSkills: [...step.requiredSkills],
      });
    }
  }
  return options;
}

/**
 * Orders target role skills into an actionable learning roadmap: missing skills first by live open-job demand.
 */
export function buildCareerRoadmap(input: {
  roleKey?: string | null;
  candidateSkills: string[];
  jobSkillDemand: Record<string, number>;
}): CareerRoadmapResult {
  const roles = listCareerRoadmapRoles();
  const normalizedRequested = input.roleKey?.trim() ?? '';
  const selectedRole =
    roles.find((r) => r.roleKey === normalizedRequested) ??
    roles.find((r) => r.trackId === normalizedRequested && r.level === 2) ??
    roles[1] ??
    roles[0]!;

  const candidateLower = input.candidateSkills
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const hasSkillMatch = (requiredSkill: string): boolean => {
    const reqLower = requiredSkill.trim().toLowerCase();
    return candidateLower.some(
      (owned) => owned === reqLower || owned.includes(reqLower) || reqLower.includes(owned),
    );
  };

  const demandLookup = new Map<string, number>();
  for (const [skill, count] of Object.entries(input.jobSkillDemand)) {
    const key = skill.trim().toLowerCase();
    if (key) {
      demandLookup.set(key, (demandLookup.get(key) ?? 0) + count);
    }
  }

  const getDemand = (skill: string): number => {
    const lower = skill.trim().toLowerCase();
    if (demandLookup.has(lower)) return demandLookup.get(lower)!;
    let best = 0;
    for (const [k, count] of demandLookup.entries()) {
      if (k.includes(lower) || lower.includes(k)) {
        best = Math.max(best, count);
      }
    }
    return best;
  };

  const coveredSkills: string[] = [];
  const rawSteps = selectedRole.requiredSkills.map((skill) => {
    const owned = hasSkillMatch(skill);
    if (owned) coveredSkills.push(skill);
    const openJobsCount = getDemand(skill);
    return {
      skill,
      owned,
      openJobsCount,
      searchPhrase: `Search: ${skill} practical examples and exercises`,
      actionHint: owned
        ? 'Already listed on your profile.'
        : openJobsCount > 0
          ? `Requested across ${openJobsCount} open published ${openJobsCount === 1 ? 'role' : 'roles'}.`
          : `Core requirement for ${selectedRole.title}.`,
    };
  });

  // Missing skills ordered first by live job demand descending, then owned skills at the end
  rawSteps.sort((a, b) => {
    if (a.owned !== b.owned) return a.owned ? 1 : -1;
    if (b.openJobsCount !== a.openJobsCount) return b.openJobsCount - a.openJobsCount;
    return a.skill.localeCompare(b.skill);
  });

  const steps: CareerRoadmapStep[] = rawSteps.map((s, idx) => ({
    order: idx + 1,
    ...s,
  }));

  const totalRequiredCount = selectedRole.requiredSkills.length;
  const progressPercent =
    totalRequiredCount > 0 ? Math.round((coveredSkills.length / totalRequiredCount) * 100) : 0;

  return {
    selectedRoleKey: selectedRole.roleKey,
    selectedRole,
    roles,
    coveredSkills,
    missingCount: Math.max(0, totalRequiredCount - coveredSkills.length),
    totalRequiredCount,
    progressPercent,
    steps,
    disclaimer:
      'Rule-based career roadmap ordering missing target-role skills by current open job demand. Add learned skills on your profile to update progress.',
  };
}
