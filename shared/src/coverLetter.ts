export interface CoverLetterDraftParams {
  fullName: string;
  city?: string | null;
  headline?: string | null;
  yearsExperience?: number | null;
  skills?: string[];
  job?: {
    title: string;
    companyName: string;
    department?: string;
    skills?: string[];
  } | null;
}

export function buildCoverLetterDraft(params: CoverLetterDraftParams): {
  title: string;
  content: string;
} {
  const candidateSkills = (params.skills ?? []).filter(Boolean);
  const roleTitle = params.job?.title ?? (params.headline || 'open roles on your team');
  const companyName = params.job?.companyName ?? 'your hiring team';
  const years = Math.max(0, params.yearsExperience ?? 0);

  const normalizedCand = new Set(candidateSkills.map((s) => s.trim().toLowerCase()));
  const jobSkills = (params.job?.skills ?? []).filter(Boolean);
  const overlapping = jobSkills.filter((s) => normalizedCand.has(s.trim().toLowerCase()));
  const highlighted =
    overlapping.length > 0
      ? overlapping.slice(0, 5)
      : candidateSkills.slice(0, 5);

  const experiencePhrase =
    years > 0
      ? `${years} year${years === 1 ? '' : 's'} of practical experience`
      : 'hands-on project experience';
  const skillPhrase =
    highlighted.length > 0
      ? `specifically across ${highlighted.join(', ')}`
      : 'across core technical delivery and cross-team execution';
  const locationLine = params.city ? `Based in ${params.city}, I ` : 'I ';

  const lines = [
    `Dear ${companyName} Hiring Team,`,
    '',
    `I am writing to express my interest in the ${roleTitle} position at ${companyName}. With ${experiencePhrase}${params.headline ? ` as a ${params.headline}` : ''}, I bring a structured, dependable approach ${skillPhrase}.`,
    '',
    `${locationLine}enjoy collaborating closely with engineering, product, and operations partners to deliver measurable outcomes, clear documentation, and maintainable systems.`,
    '',
    'Thank you for considering my application. I welcome the opportunity to discuss how my background fits this role.',
    '',
    'Sincerely,',
    params.fullName || 'Candidate',
  ];

  return {
    title: params.job
      ? `${params.job.title} — ${params.job.companyName}`
      : `General cover letter — ${params.fullName || 'Candidate'}`,
    content: lines.join('\n'),
  };
}
