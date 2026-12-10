import type { AssistantActionLink } from '@ats/shared';

export interface AssistantReplyRequest {
  candidateId: string;
  prompt: string;
  jobId?: string;
  applicationId?: string;
}

export interface AssistantReplyResult {
  content: string;
  actions: AssistantActionLink[];
}

/**
 * Clean read-only assistant engine interface. Only this deterministic offline engine is wired;
 * no external model or API is connected in this build.
 */
export interface AssistantBrain {
  reply(input: AssistantReplyRequest): Promise<AssistantReplyResult>;
}
