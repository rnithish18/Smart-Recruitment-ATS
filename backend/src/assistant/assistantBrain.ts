import { Prisma } from '@prisma/client';
import {
  sanitizeAssistantActions,
  type AssistantActionLink,
} from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { getRecommendedJobs, getJobMatchForCandidate } from '../services/candidateAssistService.js';
import { getCandidateSkillGapOverview } from '../services/careerService.js';
import { notFound } from '../utils/errors.js';
import type { AssistantBrain, AssistantReplyRequest, AssistantReplyResult } from './types.js';

const STAGE_LABELS: Record<string, string> = {
  APPLIED: 'Submitted — your application is awaiting initial screening.',
  SCREENING: 'Under review — recruiters are reviewing your profile and resume.',
  INTERVIEW: 'Interview — interviews are scheduled or in progress.',
  SELECTED: 'Selected — you have cleared interviews and are shortlisted for an offer decision.',
  OFFERED: 'Offered — a formal offer has been issued and is waiting for your reply.',
  HIRED: 'Hired — offer accepted and pre-joining onboarding unlocked.',
  REJECTED: 'Closed — this application is no longer moving forward.',
  WITHDRAWN: 'Withdrawn — you withdrew from consideration.',
};

function formatSalary(min: number | null, max: number | null, currency: string | null): string {
  if (!min && !max) return 'Not listed';
  const cur = currency || 'INR';
  if (min && max) return `${cur} ${min.toLocaleString('en-IN')} - ${max.toLocaleString('en-IN')}`;
  if (min) return `${cur} ${min.toLocaleString('en-IN')}+`;
  return `Up to ${cur} ${max!.toLocaleString('en-IN')}`;
}

export class DeterministicRuleAssistantBrain implements AssistantBrain {
  async reply(input: AssistantReplyRequest): Promise<AssistantReplyResult> {
    const promptLower = input.prompt.trim().toLowerCase();

    // Verify ownership/visibility if specific references are provided (strict 404 isolation)
    if (input.applicationId) {
      const owned = await prisma.application.findFirst({
        where: { id: input.applicationId, candidateId: input.candidateId },
        select: { id: true },
      });
      if (!owned) throw notFound('Application not found');
    }

    let focusedJob:
      | {
          id: string;
          slug: string;
          title: string;
          department: string;
          location: string;
          workMode: string;
          employmentType: string;
          description: string;
          skills: string[];
          minExperienceYears: number | null;
          salaryMin: number | null;
          salaryMax: number | null;
          salaryCurrency: string | null;
          company: { name: string };
        }
      | null = null;

    if (input.jobId) {
      focusedJob = await prisma.job.findFirst({
        where: { id: input.jobId, status: 'PUBLISHED' },
        include: { company: { select: { name: true } } },
      });
      if (!focusedJob) throw notFound('Job not found');
    }

    // Refuse write/mutation requests cleanly
    if (/\b(apply for me|submit for me|withdraw my|delete my account|change my status|edit my profile|send message for me)\b/.test(promptLower)) {
      return {
        content:
          'I am a read-only Career assistant and cannot submit applications, change statuses, or edit your profile automatically. I can link you straight to the exact page so you can confirm every action yourself.',
        actions: sanitizeAssistantActions([
          { label: 'My applications', to: '/candidate/applications' },
          { label: 'Browse jobs', to: '/jobs' },
          { label: 'My profile', to: '/candidate/profile' },
        ]),
      };
    }

    // 1. Stage meaning explanation ("what does shortlisted/screening/etc mean")
    if (/\b(mean|meaning|definition|stage|what is|explain)\b/.test(promptLower) && /\b(applied|submitted|review|screening|interview|selected|shortlist|offered|hired|rejected|withdrawn)\b/.test(promptLower)) {
      const matchedLines = Object.entries(STAGE_LABELS)
        .filter(([key, desc]) => promptLower.includes(key.toLowerCase()) || promptLower.includes(desc.split(' ')[0]!.toLowerCase()))
        .map(([, desc]) => desc);
      const summary =
        matchedLines.length > 0
          ? matchedLines.join(' ')
          : 'Application stages progress from Submitted -> Under review -> Interview -> Selected -> Offered -> Hired (or Withdrawn / Closed).';
      return {
        content: summary,
        actions: sanitizeAssistantActions([
          { label: 'View my applications', to: '/candidate/applications' },
        ]),
      };
    }

    // 2. Summarize job description from real fields
    if (focusedJob || /\b(summarize|summary|job description|jd|tell me about role|tell me about job)\b/.test(promptLower)) {
      if (!focusedJob) {
        const published = await prisma.job.findMany({
          where: { status: 'PUBLISHED' },
          include: { company: { select: { name: true } } },
          orderBy: { publishedAt: 'desc' },
          take: 25,
        });
        focusedJob =
          published.find((j) => promptLower.includes(j.title.toLowerCase())) ?? published[0] ?? null;
      }
      if (focusedJob) {
        const matchInfo = await getJobMatchForCandidate(input.candidateId, focusedJob.id);
        const skillsLine =
          focusedJob.skills.length > 0 ? focusedJob.skills.join(', ') : 'General skills';
        const snippet = focusedJob.description.replace(/\s+/g, ' ').trim().slice(0, 180);
        return {
          content: `${focusedJob.title} at ${focusedJob.company.name} (${focusedJob.department}, ${focusedJob.location}, ${focusedJob.workMode} · ${focusedJob.employmentType.replace('_', ' ')}). Compensation: ${formatSalary(focusedJob.salaryMin, focusedJob.salaryMax, focusedJob.salaryCurrency)}. Required skills: ${skillsLine}. Smart match: ${matchInfo.match.score}% (${matchInfo.match.summaryText}). Overview: ${snippet}${focusedJob.description.length > 180 ? '...' : ''}`,
          actions: sanitizeAssistantActions([
            { label: `View ${focusedJob.title}`, to: `/jobs/${focusedJob.slug}` },
            { label: 'Prepare for role', to: `/candidate/practice?jobId=${focusedJob.id}` },
          ]),
        };
      }
    }

    // 3. Application status lookup
    if (/\b(status|application|applications|offer|offers|applied|where is my)\b/.test(promptLower)) {
      const [apps, pendingOffers] = await Promise.all([
        prisma.application.findMany({
          where: { candidateId: input.candidateId },
          include: { job: { select: { title: true, company: { select: { name: true } } } } },
          orderBy: { statusChangedAt: 'desc' },
          take: 4,
        }),
        prisma.offer.findMany({
          where: { application: { candidateId: input.candidateId }, status: 'ISSUED' },
          include: { application: { select: { job: { select: { title: true } } } } },
        }),
      ]);

      if (apps.length === 0) {
        return {
          content:
            'You have not submitted any job applications yet. Browse open published roles to apply using your saved profile and resume.',
          actions: sanitizeAssistantActions([
            { label: 'Explore open jobs', to: '/jobs' },
            { label: 'Complete my profile', to: '/candidate/profile' },
          ]),
        };
      }

      const appSummary = apps
        .map(
          (a) =>
            `${a.job.title} at ${a.job.company.name}: ${a.status} (updated ${a.statusChangedAt.toLocaleDateString('en-IN')})`,
        )
        .join('; ');
      const offerNote =
        pendingOffers.length > 0
          ? ` You also have ${pendingOffers.length} pending offer (${pendingOffers[0]!.application.job.title}) waiting for your reply.`
          : '';
      const actions: AssistantActionLink[] = [
        { label: `Open latest (${apps[0]!.job.title})`, to: `/candidate/applications/${apps[0]!.id}` },
        { label: 'All applications', to: '/candidate/applications' },
      ];
      if (pendingOffers[0]) {
        actions.unshift({ label: 'Review offer', to: `/candidate/offers/${pendingOffers[0].id}` });
      }
      return {
        content: `Your recent application statuses: ${appSummary}.${offerNote}`,
        actions: sanitizeAssistantActions(actions),
      };
    }

    // 4. Missing skills / roadmap guidance
    if (/\b(missing|skill|skills|gap|roadmap|learn)\b/.test(promptLower)) {
      const overview = await getCandidateSkillGapOverview(input.candidateId);
      if (!overview.hasSkills) {
        return {
          content:
            'You have not listed skills on your profile yet. Adding 5+ skills unlocks Smart match scoring, Skill gap analysis, and your Career roadmap.',
          actions: sanitizeAssistantActions([
            { label: 'Add skills on profile', to: '/candidate/profile#profile-skills' },
            { label: 'Open Career roadmap', to: '/candidate/career?tab=roadmap' },
          ]),
        };
      }
      if (overview.gaps.length === 0) {
        return {
          content: `Your listed skills cover requirements across all ${overview.evaluatedOpenJobs} currently open jobs. Review your Career roadmap or Achievements next.`,
          actions: sanitizeAssistantActions([
            { label: 'Career roadmap', to: '/candidate/career?tab=roadmap' },
            { label: 'View achievements', to: '/candidate/career?tab=achievements' },
          ]),
        };
      }
      const topGaps = overview.gaps.slice(0, 3);
      const list = topGaps
        .map((g) => `${g.skill} (${g.openJobsCount} open roles · ${g.searchPhrase})`)
        .join('; ');
      return {
        content: `Top missing skills across ${overview.evaluatedOpenJobs} open jobs: ${list}.`,
        actions: sanitizeAssistantActions([
          { label: 'Open Career roadmap', to: '/candidate/career?tab=roadmap' },
          { label: 'Skill gap details', to: '/candidate/career?tab=skill-gap' },
          { label: 'Update skills', to: '/candidate/profile#profile-skills' },
        ]),
      };
    }

    // 5. Recommended Smart match jobs
    if (/\b(match|recommend|recommended|best|job|jobs|role|roles|opening|openings|find)\b/.test(promptLower)) {
      const rec = await getRecommendedJobs(input.candidateId, 3);
      if (rec.data.length === 0) {
        return {
          content: 'There are no open published roles right now. Check back soon or update your job alerts.',
          actions: sanitizeAssistantActions([{ label: 'Browse jobs', to: '/jobs' }]),
        };
      }
      if (!rec.candidateHasSkills) {
        return {
          content: `There are open roles available, starting with ${rec.data[0]!.job.title} at ${rec.data[0]!.job.companyName}. Add skills to your profile to see Smart match percentages.`,
          actions: sanitizeAssistantActions([
            { label: 'Add skills for matching', to: '/candidate/profile#profile-skills' },
            { label: 'Browse open jobs', to: '/jobs' },
          ]),
        };
      }
      const topText = rec.data
        .map(
          (entry) =>
            `${entry.job.title} at ${entry.job.companyName} (${entry.match.score}% · ${entry.match.summaryText})`,
        )
        .join('; ');
      return {
        content: `Your top Smart match openings: ${topText}.`,
        actions: sanitizeAssistantActions([
          ...rec.data.slice(0, 2).map((entry) => ({
            label: entry.job.title,
            to: `/jobs/${entry.job.slug}`,
          })),
          { label: 'Browse all jobs', to: '/jobs' },
        ]),
      };
    }

    // 6. Onboarding next steps
    if (/\b(onboard|onboarding|joining|task|tasks|document|documents|form|certificate)\b/.test(promptLower)) {
      const [tasks, docs, forms] = await Promise.all([
        prisma.onboardingTask.findMany({
          where: { application: { candidateId: input.candidateId }, ownerType: 'CANDIDATE' },
          orderBy: { dueDate: 'asc' },
        }),
        prisma.onboardingDocument.findMany({
          where: { candidateId: input.candidateId },
          select: { status: true, docType: true },
        }),
        prisma.onboardingFormSubmission.findMany({
          where: { candidateId: input.candidateId },
          select: { status: true },
        }),
      ]);

      if (tasks.length === 0 && docs.length === 0 && forms.length === 0) {
        return {
          content:
            'Your pre-joining onboarding checklist unlocks after you accept a formal offer from a hiring team.',
          actions: sanitizeAssistantActions([
            { label: 'My applications', to: '/candidate/applications' },
            { label: 'Onboarding page', to: '/candidate/onboarding' },
          ]),
        };
      }
      const pendingTasks = tasks.filter((t) => t.status === 'PENDING');
      const needsReupload = docs.some((d) => d.status === 'REUPLOAD_REQUESTED');
      const formNeedsChanges = forms.some((f) => f.status === 'CHANGES_REQUESTED');
      const parts: string[] = [];
      if (pendingTasks.length > 0) {
        parts.push(`Next task: ${pendingTasks[0]!.title} (${pendingTasks.length} pending).`);
      } else if (tasks.length > 0) {
        parts.push(`All ${tasks.length} onboarding tasks are complete.`);
      }
      if (needsReupload) parts.push('A document requires re-upload.');
      if (formNeedsChanges) parts.push('Your employee information form has requested changes.');
      if (forms.length === 0) parts.push('Submit your employee information form when ready.');

      return {
        content: parts.join(' '),
        actions: sanitizeAssistantActions([{ label: 'Open onboarding', to: '/candidate/onboarding' }]),
      };
    }

    // 7. Interview prep & practice
    if (/\b(interview|interviews|practice|prepare|prep|star|question|questions)\b/.test(promptLower)) {
      const nextInterview = await prisma.interview.findFirst({
        where: {
          application: { candidateId: input.candidateId },
          status: 'SCHEDULED',
          startsAt: { gte: new Date() },
        },
        include: { application: { select: { jobId: true, job: { select: { title: true } } } } },
        orderBy: { startsAt: 'asc' },
      });

      if (nextInterview) {
        return {
          content: `Your next scheduled interview is ${nextInterview.title} for ${nextInterview.application.job.title} on ${nextInterview.startsAt.toLocaleString('en-IN')} (${nextInterview.timeZone}). Practise structured STAR answers and review your prep checklist before joining.`,
          actions: sanitizeAssistantActions([
            {
              label: `Practise for ${nextInterview.application.job.title}`,
              to: `/candidate/practice?jobId=${nextInterview.application.jobId}`,
            },
            { label: 'My interviews', to: '/candidate/interviews' },
          ]),
        };
      }
      return {
        content:
          'You have no upcoming scheduled interviews right now. Use Interview practice anytime to run STAR answers with the timer and checklist report.',
        actions: sanitizeAssistantActions([
          { label: 'Open interview practice', to: '/candidate/practice' },
          { label: 'My interviews', to: '/candidate/interviews' },
        ]),
      };
    }

    // 8. Navigation shortcuts
    if (/\b(profile|resume|cv|photo|link|saved|bookmark|career|badge|achievement|constellation|open|go to|where)\b/.test(promptLower)) {
      const actions: AssistantActionLink[] = [];
      if (promptLower.includes('saved')) actions.push({ label: 'Saved jobs', to: '/candidate/saved-jobs' });
      if (promptLower.includes('profile') || promptLower.includes('resume') || promptLower.includes('photo') || promptLower.includes('link')) {
        actions.push({ label: 'My profile', to: '/candidate/profile' });
      }
      if (promptLower.includes('badge') || promptLower.includes('achievement')) {
        actions.push({ label: 'Achievements', to: '/candidate/career?tab=achievements' });
      }
      if (promptLower.includes('career') || promptLower.includes('constellation')) {
        actions.push({ label: 'Career tools', to: '/candidate/career' });
      }
      if (actions.length === 0) {
        actions.push(
          { label: 'Browse jobs', to: '/jobs' },
          { label: 'My applications', to: '/candidate/applications' },
          { label: 'Career tools', to: '/candidate/career' },
        );
      }
      return {
        content: 'Here are the direct workspace pages for what you need.',
        actions: sanitizeAssistantActions(actions),
      };
    }

    // Fallback: polite capability summary without guessing or fabricating facts
    return {
      content:
        'I can help look up your application statuses, list top Smart match open jobs, explain missing skills and your Career roadmap, point out your next onboarding step, link you to interview practice, summarize a published job description, explain hiring stages, or open candidate pages. Try one of the suggested prompts below.',
      actions: sanitizeAssistantActions([
        { label: 'Browse jobs', to: '/jobs' },
        { label: 'My applications', to: '/candidate/applications' },
        { label: 'Career tools', to: '/candidate/career' },
      ]),
    };
  }
}

export const defaultAssistantBrain: AssistantBrain = new DeterministicRuleAssistantBrain();

export function parseStoredAssistantActions(raw: Prisma.JsonValue | null): AssistantActionLink[] {
  if (!Array.isArray(raw)) return [];
  const list: AssistantActionLink[] = [];
  for (const item of raw) {
    if (
      item &&
      typeof item === 'object' &&
      'label' in item &&
      'to' in item &&
      typeof item.label === 'string' &&
      typeof item.to === 'string'
    ) {
      list.push({ label: item.label, to: item.to });
    }
  }
  return sanitizeAssistantActions(list);
}
