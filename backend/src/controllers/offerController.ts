import type { RequestHandler } from 'express';
import {
  OnboardingDocumentTypeSchema,
  acceptOfferSignatureSchema,
  createOfferSchema,
  createOnboardingTaskSchema,
  declineOfferSchema,
  offerTemplateSchema,
  reviewOnboardingDocumentSchema,
  reviewOnboardingFormSchema,
  submitOnboardingFormSchema,
  updateOfferSchema,
  updateOfferTemplateSchema,
  updateOnboardingTaskSchema,
} from '@ats/shared';
import { env } from '../config/env.js';
import { readStoredFileBuffer } from '../services/fileStorageService.js';
import * as offerService from '../services/offerService.js';
import * as onboardingService from '../services/onboardingService.js';
import { badRequest, notFound } from '../utils/errors.js';

export const listTemplates: RequestHandler = async (req, res, next) => {
  try {
    const result = await offerService.listOfferTemplates(req.currentUser!.companyId);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const createTemplate: RequestHandler = async (req, res, next) => {
  try {
    const input = offerTemplateSchema.parse(req.body);
    const template = await offerService.createOfferTemplate(
      req.currentUser!.companyId,
      req.currentUser!.id,
      input,
    );
    res.status(201).json({ template });
  } catch (err) {
    next(err);
  }
};

export const updateTemplate: RequestHandler = async (req, res, next) => {
  try {
    const input = updateOfferTemplateSchema.parse(req.body);
    const template = await offerService.updateOfferTemplate(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json({ template });
  } catch (err) {
    next(err);
  }
};

export const approveTemplate: RequestHandler = async (req, res, next) => {
  try {
    const template = await offerService.approveOfferTemplate(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json({ template });
  } catch (err) {
    next(err);
  }
};

export const listOffers: RequestHandler = async (req, res, next) => {
  try {
    const result = await offerService.listCompanyOffers(req.currentUser!.companyId);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const createOffer: RequestHandler = async (req, res, next) => {
  try {
    const input = createOfferSchema.parse(req.body);
    const offer = await offerService.createDraftOffer(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.status(201).json({ offer });
  } catch (err) {
    next(err);
  }
};

export const getOffer: RequestHandler = async (req, res, next) => {
  try {
    const offer = await offerService.getCompanyOffer(
      req.currentUser!.companyId,
      String(req.params.id),
    );
    res.json({ offer });
  } catch (err) {
    next(err);
  }
};

export const updateOffer: RequestHandler = async (req, res, next) => {
  try {
    const input = updateOfferSchema.parse(req.body);
    const offer = await offerService.updateDraftOffer(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json({ offer });
  } catch (err) {
    next(err);
  }
};

export const issueOffer: RequestHandler = async (req, res, next) => {
  try {
    const offer = await offerService.issueOffer(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json({ offer });
  } catch (err) {
    next(err);
  }
};

async function sendOfferPdf(
  res: Parameters<RequestHandler>[1],
  pdfKey: string | null,
  offerId: string,
) {
  if (!pdfKey) throw notFound('Offer PDF not generated yet');
  const buffer = await readStoredFileBuffer(pdfKey);
  if (!buffer) throw notFound('Offer PDF file missing');

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="offer-${offerId}.pdf"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(buffer);
}

export const downloadCompanyOfferPdf: RequestHandler = async (req, res, next) => {
  try {
    const offer = await offerService.getCompanyOffer(
      req.currentUser!.companyId,
      String(req.params.id),
    );
    await sendOfferPdf(res, offer.pdfKey, offer.id);
  } catch (err) {
    next(err);
  }
};

export const listMyOffers: RequestHandler = async (req, res, next) => {
  try {
    const data = await offerService.listCandidateOffers(req.currentUser!.id);
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

export const getMyOffer: RequestHandler = async (req, res, next) => {
  try {
    const offer = await offerService.getCandidateOffer(
      req.currentUser!.id,
      String(req.params.id),
    );
    res.json({ offer });
  } catch (err) {
    next(err);
  }
};

export const downloadMyOfferPdf: RequestHandler = async (req, res, next) => {
  try {
    const offer = await offerService.getCandidateOffer(
      req.currentUser!.id,
      String(req.params.id),
    );
    await sendOfferPdf(res, offer.pdfKey, offer.id);
  } catch (err) {
    next(err);
  }
};

export const acceptMyOffer: RequestHandler = async (req, res, next) => {
  try {
    const input = acceptOfferSignatureSchema.parse(req.body);
    const offer = await offerService.acceptCandidateOffer(
      req.currentUser!.id,
      String(req.params.id),
      input,
      {
        ipAddress: req.ip ?? null,
        userAgent: req.get('user-agent') ?? null,
      },
    );
    res.json({ offer });
  } catch (err) {
    next(err);
  }
};

export const declineMyOffer: RequestHandler = async (req, res, next) => {
  try {
    const input = declineOfferSchema.parse(req.body ?? {});
    const offer = await offerService.declineCandidateOffer(
      req.currentUser!.id,
      String(req.params.id),
      input.reason,
    );
    res.json({ offer });
  } catch (err) {
    next(err);
  }
};

// Onboarding handlers
export const listCompanyOnboarding: RequestHandler = async (req, res, next) => {
  try {
    const result = await onboardingService.listCompanyOnboarding(req.currentUser!.companyId);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const listAppOnboardingTasks: RequestHandler = async (req, res, next) => {
  try {
    const result = await onboardingService.listApplicationOnboardingTasks(
      req.currentUser!.companyId,
      String(req.params.id),
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const createAppOnboardingTask: RequestHandler = async (req, res, next) => {
  try {
    const input = createOnboardingTaskSchema.parse(req.body);
    const task = await onboardingService.createOnboardingTask(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.status(201).json({ task });
  } catch (err) {
    next(err);
  }
};

export const updateOnboardingTask: RequestHandler = async (req, res, next) => {
  try {
    const input = updateOnboardingTaskSchema.parse(req.body);
    const task = await onboardingService.updateOnboardingTask(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json({ task });
  } catch (err) {
    next(err);
  }
};

export const listMyOnboarding: RequestHandler = async (req, res, next) => {
  try {
    const result = await onboardingService.listCandidateOnboarding(req.currentUser!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const completeMyOnboardingTask: RequestHandler = async (req, res, next) => {
  try {
    const task = await onboardingService.completeCandidateOnboardingTask(
      req.currentUser!.id,
      String(req.params.taskId),
    );
    res.json({ task });
  } catch (err) {
    next(err);
  }
};

export const uploadMyOnboardingDocument: RequestHandler = async (req, res, next) => {
  try {
    if (!req.file) {
      throw badRequest(`Attach a PDF, JPG, or PNG document (max ${env.MAX_UPLOAD_MB} MB)`);
    }
    const parsedType = OnboardingDocumentTypeSchema.safeParse(req.params.docType);
    if (!parsedType.success) {
      throw badRequest('Invalid document type');
    }
    const document = await onboardingService.uploadCandidateOnboardingDocument(
      req.currentUser!.id,
      String(req.params.applicationId),
      parsedType.data,
      req.file,
    );
    res.status(201).json({ document });
  } catch (err) {
    next(err);
  }
};

export const downloadMyOnboardingDocument: RequestHandler = async (req, res, next) => {
  try {
    const { doc, buffer } = await onboardingService.getCandidateOnboardingDocRecord(
      req.currentUser!.id,
      String(req.params.id),
    );
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${doc.originalName.replace(/"/g, '')}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
};

export const downloadStaffOnboardingDocument: RequestHandler = async (req, res, next) => {
  try {
    const { doc, buffer } = await onboardingService.getStaffOnboardingDocRecord(
      req.currentUser!.companyId,
      String(req.params.id),
    );
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${doc.originalName.replace(/"/g, '')}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
};

export const reviewStaffOnboardingDocument: RequestHandler = async (req, res, next) => {
  try {
    const input = reviewOnboardingDocumentSchema.parse(req.body);
    const document = await onboardingService.reviewOnboardingDocument(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.id),
      input,
    );
    res.json({ document });
  } catch (err) {
    next(err);
  }
};

export const submitMyOnboardingForm: RequestHandler = async (req, res, next) => {
  try {
    const input = submitOnboardingFormSchema.parse(req.body);
    const form = await onboardingService.upsertCandidateOnboardingForm(
      req.currentUser!.id,
      String(req.params.applicationId),
      input,
    );
    res.json({ form });
  } catch (err) {
    next(err);
  }
};

export const reviewStaffOnboardingForm: RequestHandler = async (req, res, next) => {
  try {
    const input = reviewOnboardingFormSchema.parse(req.body);
    const form = await onboardingService.reviewOnboardingForm(
      req.currentUser!.companyId,
      req.currentUser!.id,
      String(req.params.applicationId),
      input,
    );
    res.json({ form });
  } catch (err) {
    next(err);
  }
};

export const downloadMyOnboardingCertificate: RequestHandler = async (req, res, next) => {
  try {
    const { filename, pdf } = await onboardingService.generateCandidateOnboardingCertificatePdf(
      req.currentUser!.id,
      String(req.params.applicationId),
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
