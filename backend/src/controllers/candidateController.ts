import type { RequestHandler } from 'express';
import {
  MAX_JOB_ALERTS_PER_CANDIDATE,
  analyzeResumeSchema,
  candidateCertificationSchema,
  candidateEducationSchema,
  candidateExperienceSchema,
  candidateProfileSchema,
  candidateProjectSchema,
  coverLetterSchema,
  createApplicationMessageSchema,
  createReferralSchema,
  deleteCandidateAccountSchema,
  jobAlertSchema,
  photoVisibilitySchema,
  reportApplicationMessageSchema,
  resumeBuilderSchema,
  submitApplicationSchema,
  updateJobAlertSchema,
  updateResumeSchema,
  withdrawApplicationSchema,
} from '@ats/shared';
import { env } from '../config/env.js';
import * as candidateAssistService from '../services/candidateAssistService.js';
import * as candidateService from '../services/candidateService.js';
import * as careerService from '../services/careerService.js';
import { readStoredFileBuffer } from '../services/fileStorageService.js';
import * as messageService from '../services/messageService.js';
import * as pipelineService from '../services/pipelineService.js';
import * as referralService from '../services/referralService.js';
import { AppError, badRequest, notFound } from '../utils/errors.js';
import { validateResumeBuffer } from '../utils/fileCheck.js';

export const getProfile: RequestHandler = async (req, res, next) => {
  try {
    const profile = await candidateService.getCandidateProfile(req.currentUser!.id);
    res.json({ profile });
  } catch (err) {
    next(err);
  }
};

export const updateProfile: RequestHandler = async (req, res, next) => {
  try {
    const input = candidateProfileSchema.parse(req.body);
    const profile = await candidateService.updateCandidateProfile(req.currentUser!.id, input);
    res.json({ profile });
  } catch (err) {
    next(err);
  }
};

export const listResumes: RequestHandler = async (req, res, next) => {
  try {
    const resumes = await candidateService.listCandidateResumes(req.currentUser!.id);
    res.json({ data: resumes });
  } catch (err) {
    next(err);
  }
};

export const uploadResume: RequestHandler = async (req, res, next) => {
  try {
    if (!req.file) {
      throw badRequest('Attach a PDF or DOCX resume file');
    }
    const maxBytes = env.MAX_UPLOAD_MB * 1024 * 1024;
    const check = validateResumeBuffer(
      req.file.originalname,
      req.file.mimetype,
      req.file.buffer,
      maxBytes,
    );
    if (!check.ok) {
      if (req.file.buffer.length > maxBytes) {
        throw new AppError(413, 'FILE_TOO_LARGE', check.reason ?? 'File is too large');
      }
      throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', check.reason ?? 'Unsupported file type');
    }

    const label = typeof req.body?.label === 'string' ? req.body.label : undefined;
    const result = await candidateService.saveCandidateResume(req.currentUser!.id, req.file, label);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

export const updateResume: RequestHandler = async (req, res, next) => {
  try {
    const input = updateResumeSchema.parse(req.body);
    const resume = await candidateService.updateCandidateResume(
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json({ resume });
  } catch (err) {
    next(err);
  }
};

export const downloadMyResume: RequestHandler = async (req, res, next) => {
  try {
    const resume = await candidateService.getCandidateResumeRecord(
      req.currentUser!.id,
      String(req.params.id),
    );
    const buffer = await readStoredFileBuffer(resume.storageKey);
    if (!buffer) {
      throw notFound('Resume file not found');
    }

    const wantsInline = req.query.inline === '1' && resume.mimeType === 'application/pdf';
    const safeName = resume.originalName.replace(/"/g, '');
    res.setHeader('Content-Type', resume.mimeType);
    res.setHeader(
      'Content-Disposition',
      `${wantsInline ? 'inline' : 'attachment'}; filename="${safeName}"`,
    );
    if (wantsInline) {
      res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'self'");
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
};

export const deleteResume: RequestHandler = async (req, res, next) => {
  try {
    await candidateService.deleteCandidateResume(req.currentUser!.id, String(req.params.id));
    res.status(204).send();
  } catch (err) {
    next(err);
  }
};

export const startApplication: RequestHandler = async (req, res, next) => {
  try {
    await candidateService.recordApplicationStart(
      req.currentUser!.id,
      String(req.params.jobId),
    );
    res.status(204).send();
  } catch (err) {
    next(err);
  }
};

export const submitApplication: RequestHandler = async (req, res, next) => {
  try {
    const input = submitApplicationSchema.parse(req.body);
    const application = await candidateService.submitCandidateApplication(
      req.currentUser!.id,
      String(req.params.jobId),
      input,
    );
    res.status(201).json({ application });
  } catch (err) {
    next(err);
  }
};

export const listMyApplications: RequestHandler = async (req, res, next) => {
  try {
    const result = await candidateService.listCandidateApplications(req.currentUser!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const getMyApplication: RequestHandler = async (req, res, next) => {
  try {
    const application = await candidateService.getCandidateApplicationDetail(
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json({ application });
  } catch (err) {
    next(err);
  }
};

export const downloadMyApplicationPdf: RequestHandler = async (req, res, next) => {
  try {
    const { filename, pdf } = await candidateService.generateCandidateApplicationPdf(
      req.currentUser!.id,
      String(req.params.id),
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(pdf);
  } catch (err) {
    next(err);
  }
};

export const getRecommendedJobs: RequestHandler = async (req, res, next) => {
  try {
    const limit = Number(req.query.limit ?? 50) || 50;
    const data = await candidateAssistService.getRecommendedJobs(req.currentUser!.id, limit);
    res.json(data);
  } catch (err) {
    next(err);
  }
};

export const getJobMatch: RequestHandler = async (req, res, next) => {
  try {
    const match = await candidateAssistService.getJobMatchForCandidate(
      req.currentUser!.id,
      String(req.params.jobId),
    );
    res.json(match);
  } catch (err) {
    next(err);
  }
};

export const analyzeResume: RequestHandler = async (req, res, next) => {
  try {
    const input = analyzeResumeSchema.parse(req.body ?? {});
    const result = await candidateAssistService.analyzeCandidateResume(
      req.currentUser!.id,
      String(req.params.id),
      input.jobId,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const getMyPhoto: RequestHandler = async (req, res, next) => {
  try {
    const buffer = await candidateService.getCandidatePhotoRecord(req.currentUser!.id);
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
};

export const uploadPhoto: RequestHandler = async (req, res, next) => {
  try {
    if (!req.file) {
      throw badRequest('Attach a JPG, PNG, or WebP profile photo');
    }
    const result = await candidateService.saveCandidatePhoto(req.currentUser!.id, req.file);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

export const deletePhoto: RequestHandler = async (req, res, next) => {
  try {
    await candidateService.deleteCandidatePhoto(req.currentUser!.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
};

export const updatePhotoVisibility: RequestHandler = async (req, res, next) => {
  try {
    const input = photoVisibilitySchema.parse(req.body);
    const profile = await candidateService.updateCandidatePhotoVisibility(
      req.currentUser!.id,
      input.showPhotoToRecruiters,
    );
    res.json({ profile });
  } catch (err) {
    next(err);
  }
};

export const listSavedJobs: RequestHandler = async (req, res, next) => {
  try {
    const data = await candidateService.listSavedJobs(req.currentUser!.id);
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

export const saveJob: RequestHandler = async (req, res, next) => {
  try {
    const result = await candidateService.saveCandidateJob(
      req.currentUser!.id,
      String(req.params.jobId),
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

export const removeSavedJob: RequestHandler = async (req, res, next) => {
  try {
    await candidateService.removeSavedJob(req.currentUser!.id, String(req.params.jobId));
    res.status(204).send();
  } catch (err) {
    next(err);
  }
};

export const exportMyDataJson: RequestHandler = async (req, res, next) => {
  try {
    const data = await candidateService.exportCandidateDataJson(req.currentUser!.id);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="my-ats-data-export.json"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(data);
  } catch (err) {
    next(err);
  }
};

export const deleteMyAccount: RequestHandler = async (req, res, next) => {
  try {
    const input = deleteCandidateAccountSchema.parse(req.body);
    const result = await candidateService.deleteCandidateAccount(
      req.currentUser!.id,
      input.password,
    );
    req.session.destroy(() => {
      res.clearCookie('ats.sid');
      res.json(result);
    });
  } catch (err) {
    next(err);
  }
};

export const listJobAlerts: RequestHandler = async (req, res, next) => {
  try {
    const data = await candidateService.listCandidateJobAlerts(req.currentUser!.id);
    res.json({ data, limit: MAX_JOB_ALERTS_PER_CANDIDATE });
  } catch (err) {
    next(err);
  }
};

export const createJobAlert: RequestHandler = async (req, res, next) => {
  try {
    const input = jobAlertSchema.parse(req.body);
    const alert = await candidateService.createCandidateJobAlert(req.currentUser!.id, input);
    res.status(201).json({ alert });
  } catch (err) {
    next(err);
  }
};

export const updateJobAlert: RequestHandler = async (req, res, next) => {
  try {
    const input = updateJobAlertSchema.parse(req.body);
    const alert = await candidateService.updateCandidateJobAlert(
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json({ alert });
  } catch (err) {
    next(err);
  }
};

export const deleteJobAlert: RequestHandler = async (req, res, next) => {
  try {
    await candidateService.deleteCandidateJobAlert(req.currentUser!.id, String(req.params.id));
    res.status(204).send();
  } catch (err) {
    next(err);
  }
};

export const withdrawMyApplication: RequestHandler = async (req, res, next) => {
  try {
    const input = withdrawApplicationSchema.parse(req.body);
    const application = await pipelineService.transitionApplicationStatus({
      applicationId: String(req.params.id),
      actorId: req.currentUser!.id,
      actorRole: 'CANDIDATE',
      actorCompanyId: null,
      input: {
        toStatus: 'WITHDRAWN',
        version: input.version,
        reason: input.reason,
      },
    });
    res.json({ application });
  } catch (err) {
    next(err);
  }
};

export const getCareerDna: RequestHandler = async (req, res, next) => {
  try {
    const data = await careerService.getCandidateCareerDna(req.currentUser!.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
};

export const getMarketInsights: RequestHandler = async (_req, res, next) => {
  try {
    const data = await careerService.getCandidateJobMarketInsights();
    res.json(data);
  } catch (err) {
    next(err);
  }
};

export const getSkillGaps: RequestHandler = async (req, res, next) => {
  try {
    const data = await careerService.getCandidateSkillGapOverview(req.currentUser!.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
};

export const getPracticeContext: RequestHandler = async (req, res, next) => {
  try {
    const data = await careerService.getCandidatePracticeContext(req.currentUser!.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
};

export const getCareerPath: RequestHandler = async (req, res, next) => {
  try {
    const data = await careerService.getCandidateCareerPath(req.currentUser!.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
};

export const previewCoverLetter: RequestHandler = async (req, res, next) => {
  try {
    const jobId = typeof req.query.jobId === 'string' && req.query.jobId ? req.query.jobId : undefined;
    const draft = await careerService.previewCoverLetterTemplate(req.currentUser!.id, jobId);
    res.json({ draft });
  } catch (err) {
    next(err);
  }
};

export const listCoverLetters: RequestHandler = async (req, res, next) => {
  try {
    const data = await careerService.listCandidateCoverLetters(req.currentUser!.id);
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

export const createCoverLetter: RequestHandler = async (req, res, next) => {
  try {
    const input = coverLetterSchema.parse(req.body);
    const coverLetter = await careerService.createCandidateCoverLetter(req.currentUser!.id, input);
    res.status(201).json({ coverLetter });
  } catch (err) {
    next(err);
  }
};

export const updateCoverLetter: RequestHandler = async (req, res, next) => {
  try {
    const input = coverLetterSchema.parse(req.body);
    const coverLetter = await careerService.updateCandidateCoverLetter(
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json({ coverLetter });
  } catch (err) {
    next(err);
  }
};

export const deleteCoverLetter: RequestHandler = async (req, res, next) => {
  try {
    await careerService.deleteCandidateCoverLetter(req.currentUser!.id, String(req.params.id));
    res.status(204).send();
  } catch (err) {
    next(err);
  }
};

export const downloadBuiltResumePdf: RequestHandler = async (req, res, next) => {
  try {
    const input = resumeBuilderSchema.parse(req.body);
    const pdf = await careerService.generateCandidateBuiltResumePdf(input);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="resume.pdf"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(pdf);
  } catch (err) {
    next(err);
  }
};

export const listMyApplicationMessages: RequestHandler = async (req, res, next) => {
  try {
    const data = await messageService.listMessagesForCandidate(
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

export const postMyApplicationMessage: RequestHandler = async (req, res, next) => {
  try {
    const input = createApplicationMessageSchema.parse(req.body);
    const message = await messageService.postMessageForCandidate(
      req.currentUser!.id,
      String(req.params.id),
      input.body,
    );
    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
};

export const reportMyApplicationMessage: RequestHandler = async (req, res, next) => {
  try {
    const input = reportApplicationMessageSchema.parse(req.body);
    const message = await messageService.reportMessageForCandidate(
      req.currentUser!.id,
      String(req.params.id),
      String(req.params.messageId),
      input.reason,
    );
    res.json({ message });
  } catch (err) {
    next(err);
  }
};

export const createMyEducation: RequestHandler = async (req, res, next) => {
  try {
    const input = candidateEducationSchema.parse(req.body);
    const item = await candidateService.createCandidateEducation(req.currentUser!.id, input);
    res.status(201).json({ education: item });
  } catch (err) {
    next(err);
  }
};

export const updateMyEducation: RequestHandler = async (req, res, next) => {
  try {
    const input = candidateEducationSchema.parse(req.body);
    const item = await candidateService.updateCandidateEducation(
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json({ education: item });
  } catch (err) {
    next(err);
  }
};

export const deleteMyEducation: RequestHandler = async (req, res, next) => {
  try {
    await candidateService.deleteCandidateEducation(req.currentUser!.id, String(req.params.id));
    res.status(204).send();
  } catch (err) {
    next(err);
  }
};

export const createMyExperience: RequestHandler = async (req, res, next) => {
  try {
    const input = candidateExperienceSchema.parse(req.body);
    const item = await candidateService.createCandidateExperience(req.currentUser!.id, input);
    res.status(201).json({ experience: item });
  } catch (err) {
    next(err);
  }
};

export const updateMyExperience: RequestHandler = async (req, res, next) => {
  try {
    const input = candidateExperienceSchema.parse(req.body);
    const item = await candidateService.updateCandidateExperience(
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json({ experience: item });
  } catch (err) {
    next(err);
  }
};

export const deleteMyExperience: RequestHandler = async (req, res, next) => {
  try {
    await candidateService.deleteCandidateExperience(req.currentUser!.id, String(req.params.id));
    res.status(204).send();
  } catch (err) {
    next(err);
  }
};

export const createMyProject: RequestHandler = async (req, res, next) => {
  try {
    const input = candidateProjectSchema.parse(req.body);
    const item = await candidateService.createCandidateProject(req.currentUser!.id, input);
    res.status(201).json({ project: item });
  } catch (err) {
    next(err);
  }
};

export const updateMyProject: RequestHandler = async (req, res, next) => {
  try {
    const input = candidateProjectSchema.parse(req.body);
    const item = await candidateService.updateCandidateProject(
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json({ project: item });
  } catch (err) {
    next(err);
  }
};

export const deleteMyProject: RequestHandler = async (req, res, next) => {
  try {
    await candidateService.deleteCandidateProject(req.currentUser!.id, String(req.params.id));
    res.status(204).send();
  } catch (err) {
    next(err);
  }
};

export const createMyCertification: RequestHandler = async (req, res, next) => {
  try {
    const input = candidateCertificationSchema.parse(req.body);
    const item = await candidateService.createCandidateCertification(req.currentUser!.id, input);
    res.status(201).json({ certification: item });
  } catch (err) {
    next(err);
  }
};

export const updateMyCertification: RequestHandler = async (req, res, next) => {
  try {
    const input = candidateCertificationSchema.parse(req.body);
    const item = await candidateService.updateCandidateCertification(
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json({ certification: item });
  } catch (err) {
    next(err);
  }
};

export const deleteMyCertification: RequestHandler = async (req, res, next) => {
  try {
    await candidateService.deleteCandidateCertification(req.currentUser!.id, String(req.params.id));
    res.status(204).send();
  } catch (err) {
    next(err);
  }
};

export const getCareerRoadmap: RequestHandler = async (req, res, next) => {
  try {
    const roleKey = typeof req.query.roleKey === 'string' && req.query.roleKey ? req.query.roleKey : undefined;
    const data = await careerService.getCandidateCareerRoadmap(req.currentUser!.id, roleKey);
    res.json(data);
  } catch (err) {
    next(err);
  }
};

export const getAchievements: RequestHandler = async (req, res, next) => {
  try {
    const data = await careerService.getCandidateAchievements(req.currentUser!.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
};

export const recordPracticeSession: RequestHandler = async (req, res, next) => {
  try {
    const result = await careerService.recordCandidatePracticeSession(req.currentUser!.id);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

export const listMyReferrals: RequestHandler = async (req, res, next) => {
  try {
    const data = await referralService.listCandidateReferrals(req.currentUser!.id);
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

export const createMyReferral: RequestHandler = async (req, res, next) => {
  try {
    const input = createReferralSchema.parse(req.body);
    const referral = await referralService.createCandidateReferral(req.currentUser!.id, input);
    res.status(201).json({ referral });
  } catch (err) {
    next(err);
  }
};

export const withdrawMyReferral: RequestHandler = async (req, res, next) => {
  try {
    const referral = await referralService.withdrawCandidateReferral(
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json({ referral });
  } catch (err) {
    next(err);
  }
};
