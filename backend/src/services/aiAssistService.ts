import {
  AI_GENERATED_NOTICE,
  type AiCoverLetterDraftInput,
  type AiCoverLetterDraftResponse,
  type AiJobDescriptionDraftInput,
  type AiJobDescriptionDraftResponse,
  type AiMockInterviewInput,
  type AiMockInterviewResponse,
  type AiResumeSuggestionsInput,
  type AiResumeSuggestionsResponse,
} from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { AiAdapterError, getActiveAiState } from '../assistant/aiAdapter.js';
import { AppError, badRequest, forbidden, notFound } from '../utils/errors.js';

function requireActiveAi() {
  const state = getActiveAiState();
  if (!state.enabled) {
    throw forbidden('AI assistance is disabled while AI_PROVIDER is set to none');
  }
  return state;
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    const parsed = JSON.parse(cleaned) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

async function runAdapterSafely(
  adapter: ReturnType<typeof requireActiveAi>['adapter'],
  systemPrompt: string,
  userPrompt: string,
  maxTokens = 700,
) {
  try {
    return await adapter.generateText({ systemPrompt, userPrompt, maxTokens });
  } catch (err) {
    if (err instanceof AiAdapterError) {
      throw new AppError(err.statusCode, err.code, err.message);
    }
    throw new AppError(502, 'AI_PROVIDER_ERROR', 'Could not complete AI model request');
  }
}

async function loadSafeCandidateCareerSummary(candidateId: string) {
  const [profile, experiences, projects] = await Promise.all([
    prisma.candidateProfile.findUnique({
      where: { userId: candidateId },
      select: {
        headline: true,
        yearsExperience: true,
        skills: true,
      },
    }),
    prisma.candidateExperience.findMany({
      where: { userId: candidateId },
      select: { roleTitle: true, company: true, description: true },
      orderBy: { startDate: 'desc' },
      take: 5,
    }),
    prisma.candidateProject.findMany({
      where: { userId: candidateId },
      select: { title: true, highlights: true, skills: true },
      orderBy: { createdAt: 'desc' },
      take: 4,
    }),
  ]);
  return {
    headline: profile?.headline ?? null,
    yearsExperience: profile?.yearsExperience ?? null,
    skills: profile?.skills ?? [],
    sections: [
      ...experiences.map((e) => ({
        type: 'experience',
        title: e.roleTitle,
        organization: e.company,
        summary: e.description?.slice(0, 180) ?? null,
      })),
      ...projects.map((p) => ({
        type: 'project',
        title: p.title,
        organization: null,
        summary: p.highlights.slice(0, 180),
      })),
    ],
  };
}

export async function generateResumeSuggestions(
  candidateId: string,
  input: AiResumeSuggestionsInput,
): Promise<AiResumeSuggestionsResponse> {
  if (!input.aiConsent) {
    throw badRequest('Explicit user consent is required before using AI');
  }
  const { adapter } = requireActiveAi();
  const career = await loadSafeCandidateCareerSummary(candidateId);

  let jobContext: { title: string; skills: string[]; requirements: string } | null = null;
  if (input.targetJobId) {
    const job = await prisma.job.findFirst({
      where: { id: input.targetJobId, status: 'PUBLISHED' },
      select: { title: true, skills: true, requirements: true },
    });
    if (!job) throw notFound('Job not found');
    jobContext = job;
  }

  const systemPrompt =
    'You are a factual career coach. Return JSON with keys "summary" (string) and "suggestions" (array of 3 to 5 concise actionable resume improvement bullets). Do not invent metrics or fake experience.';
  const userPrompt = JSON.stringify({
    targetRole: input.targetRole,
    focusNotes: input.focusNotes ?? '',
    resumeHighlights: input.resumeHighlights ?? '',
    candidateSkills: career.skills,
    yearsExperience: career.yearsExperience,
    headline: career.headline,
    profileSections: career.sections,
    targetJob: jobContext,
  });

  const completion = await runAdapterSafely(adapter, systemPrompt, userPrompt, 600);
  const parsed = parseJsonObject(completion.text);
  const parsedSuggestions = Array.isArray(parsed?.suggestions)
    ? parsed.suggestions.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, 6)
    : [];
  const lineFallback = completion.text
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*\d.)\s]+/, '').trim())
    .filter((l) => l.length > 8)
    .slice(0, 5);

  return {
    summary:
      typeof parsed?.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : `Targeted resume improvements for ${input.targetRole}.`,
    suggestions: parsedSuggestions.length > 0 ? parsedSuggestions : lineFallback,
    isAiGenerated: true,
    label: 'AI',
    provider: completion.provider,
    disclaimer: AI_GENERATED_NOTICE,
  };
}

export async function generateCoverLetterDraft(
  candidateId: string,
  input: AiCoverLetterDraftInput,
): Promise<AiCoverLetterDraftResponse> {
  if (!input.aiConsent) {
    throw badRequest('Explicit user consent is required before using AI');
  }
  const { adapter } = requireActiveAi();
  const career = await loadSafeCandidateCareerSummary(candidateId);

  let roleTitle = input.targetTitle?.trim() || '';
  let companyName = input.companyName?.trim() || '';
  let jobSkills: string[] = [];

  if (input.jobId) {
    const job = await prisma.job.findFirst({
      where: { id: input.jobId, status: 'PUBLISHED' },
      select: { title: true, skills: true, company: { select: { name: true } } },
    });
    if (!job) throw notFound('Job not found');
    roleTitle = job.title;
    companyName = job.company.name;
    jobSkills = job.skills;
  }

  const systemPrompt =
    'Write a concise, honest cover letter draft (150-240 words, plain text, no placeholder personal contact headers). Ground claims strictly in the provided skills and experience.';
  const userPrompt = JSON.stringify({
    roleTitle,
    companyName: companyName || 'the hiring team',
    tone: input.tone,
    keyPoints: input.keyPoints ?? '',
    candidateHeadline: career.headline,
    candidateSkills: career.skills,
    yearsExperience: career.yearsExperience,
    jobSkills,
  });

  const completion = await runAdapterSafely(adapter, systemPrompt, userPrompt, 700);
  const parsed = parseJsonObject(completion.text);
  const draft =
    typeof parsed?.draft === 'string' && parsed.draft.trim()
      ? parsed.draft.trim()
      : completion.text.trim();

  return {
    draft,
    isAiGenerated: true,
    label: 'AI',
    provider: completion.provider,
    disclaimer: AI_GENERATED_NOTICE,
  };
}

export async function generateMockInterviewQuestions(
  candidateId: string,
  input: AiMockInterviewInput,
): Promise<AiMockInterviewResponse> {
  if (!input.aiConsent) {
    throw badRequest('Explicit user consent is required before using AI');
  }
  const { adapter } = requireActiveAi();
  const career = await loadSafeCandidateCareerSummary(candidateId);

  let roleTitle = input.targetRole?.trim() || '';
  let roleSkills: string[] = [];
  if (input.jobId) {
    const job = await prisma.job.findFirst({
      where: { id: input.jobId, status: 'PUBLISHED' },
      select: { title: true, skills: true },
    });
    if (!job) throw notFound('Job not found');
    roleTitle = job.title;
    roleSkills = job.skills;
  }

  const systemPrompt =
    'Return JSON with key "questions" containing an array of objects { "question": string, "focus": string } for structured interview practice. No personality or emotion scoring.';
  const userPrompt = JSON.stringify({
    roleTitle,
    focusArea: input.focusArea ?? '',
    count: input.count,
    roleSkills,
    candidateSkills: career.skills,
  });

  const completion = await runAdapterSafely(adapter, systemPrompt, userPrompt, 700);
  const parsed = parseJsonObject(completion.text);
  const rawList = Array.isArray(parsed?.questions) ? parsed.questions : [];
  const normalized = rawList
    .map((item) => {
      if (item && typeof item === 'object' && 'question' in item && typeof item.question === 'string') {
        const focus =
          'focus' in item && typeof item.focus === 'string' && item.focus.trim()
            ? item.focus.trim()
            : 'Structured STAR response';
        return { question: item.question.trim(), focus };
      }
      return null;
    })
    .filter((q): q is { question: string; focus: string } => Boolean(q && q.question))
    .slice(0, input.count);

  const fallback =
    normalized.length > 0
      ? normalized
      : completion.text
          .split(/\r?\n/)
          .map((l) => l.replace(/^[-*\d.)\s]+/, '').trim())
          .filter((l) => l.length > 10)
          .slice(0, input.count)
          .map((q) => ({ question: q, focus: input.focusArea || 'Role fundamentals' }));

  return {
    questions: fallback,
    isAiGenerated: true,
    label: 'AI',
    provider: completion.provider,
    disclaimer: AI_GENERATED_NOTICE,
  };
}

export async function generateHrJobDescriptionDraft(
  companyId: string | null,
  input: AiJobDescriptionDraftInput,
): Promise<AiJobDescriptionDraftResponse> {
  if (!companyId) throw forbidden();
  if (!input.aiConsent) {
    throw badRequest('Explicit user consent is required before using AI');
  }
  const { adapter } = requireActiveAi();

  // Explicitly restricted to company & role parameters only — never reads or processes candidate data
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { name: true },
  });
  if (!company) throw forbidden();

  const systemPrompt =
    'Draft a clear, inclusive job description and requirements list from role metadata only. Return JSON with keys "descriptionDraft" (string), "requirementsDraft" (string), and "suggestedSkills" (array of short skill strings). Never evaluate or rank individuals.';
  const userPrompt = JSON.stringify({
    companyName: company.name,
    title: input.title,
    department: input.department,
    location: input.location,
    workMode: input.workMode,
    employmentType: input.employmentType,
    skills: input.skills,
    minExperienceYears: input.minExperienceYears ?? null,
    notes: input.notes ?? '',
  });

  const completion = await runAdapterSafely(adapter, systemPrompt, userPrompt, 800);
  const parsed = parseJsonObject(completion.text);
  const descriptionDraft =
    typeof parsed?.descriptionDraft === 'string' && parsed.descriptionDraft.trim()
      ? parsed.descriptionDraft.trim()
      : completion.text.trim();
  const requirementsDraft =
    typeof parsed?.requirementsDraft === 'string' && parsed.requirementsDraft.trim()
      ? parsed.requirementsDraft.trim()
      : `Experience in ${input.skills.length > 0 ? input.skills.join(', ') : input.department} with clear communication and testing discipline.`;
  const suggestedSkills = Array.isArray(parsed?.suggestedSkills)
    ? parsed.suggestedSkills
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .slice(0, 10)
    : input.skills.slice(0, 10);

  return {
    descriptionDraft,
    requirementsDraft,
    suggestedSkills,
    isAiGenerated: true,
    label: 'AI',
    provider: completion.provider,
    disclaimer: AI_GENERATED_NOTICE,
  };
}
