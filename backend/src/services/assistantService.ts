import { Prisma } from '@prisma/client';
import {
  AI_GENERATED_NOTICE,
  type AssistantMessageDto,
  type AssistantPromptInput,
} from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { AiAdapterError, getActiveAiState } from '../assistant/aiAdapter.js';
import { defaultAssistantBrain, parseStoredAssistantActions } from '../assistant/assistantBrain.js';
import { AppError, forbidden } from '../utils/errors.js';

export async function listAssistantMessages(candidateId: string): Promise<AssistantMessageDto[]> {
  const rows = await prisma.assistantMessage.findMany({
    where: { userId: candidateId },
    orderBy: { createdAt: 'asc' },
    take: 80,
  });

  return rows.map((row) => ({
    id: row.id,
    role: row.role,
    content: row.content,
    actions: row.role === 'ASSISTANT' ? parseStoredAssistantActions(row.actionsJson) : [],
    isAiGenerated: row.isAiGenerated,
    aiDisclaimer: row.aiDisclaimer,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function sendAssistantMessage(
  candidateId: string,
  input: AssistantPromptInput,
): Promise<{ userMessage: AssistantMessageDto; assistantMessage: AssistantMessageDto }> {
  // Always compute grounded workspace reply first (also verifies jobId/applicationId ownership -> 404).
  const ruleReply = await defaultAssistantBrain.reply({
    candidateId,
    prompt: input.content,
    jobId: input.jobId,
    applicationId: input.applicationId,
  });

  let finalContent = ruleReply.content;
  let isAiGenerated = false;
  let aiDisclaimer: string | null = null;

  if (input.useAi) {
    if (!input.aiConsent) {
      throw forbidden('Explicit user consent is required to use the AI model');
    }
    const aiState = getActiveAiState();
    if (!aiState.enabled) {
      throw forbidden('AI features are disabled while AI_PROVIDER is set to none');
    }
    try {
      const modelOut = await aiState.adapter.generateText({
        systemPrompt: [
          'You are the Career assistant inside an applicant tracking system.',
          'Answer concisely using ONLY the grounded non-PII workspace summary provided below.',
          'Do not invent statuses, rankings, scores, or external URLs.',
        ].join(' '),
        userPrompt: `Candidate question: ${input.content}\n\nGrounded workspace facts: ${ruleReply.content}`,
        maxTokens: 450,
      });
      finalContent = modelOut.text;
      isAiGenerated = true;
      aiDisclaimer = AI_GENERATED_NOTICE;
    } catch (err) {
      if (err instanceof AiAdapterError) {
        throw new AppError(err.statusCode, err.code, err.message);
      }
      throw new AppError(502, 'AI_PROVIDER_ERROR', 'Could not reach AI model provider');
    }
  }

  const [createdUser, createdReply] = await prisma.$transaction([
    prisma.assistantMessage.create({
      data: {
        userId: candidateId,
        role: 'USER',
        content: input.content,
      },
    }),
    prisma.assistantMessage.create({
      data: {
        userId: candidateId,
        role: 'ASSISTANT',
        content: finalContent,
        actionsJson: ruleReply.actions as unknown as Prisma.InputJsonValue,
        isAiGenerated,
        aiDisclaimer,
      },
    }),
  ]);

  return {
    userMessage: {
      id: createdUser.id,
      role: 'USER',
      content: createdUser.content,
      actions: [],
      isAiGenerated: false,
      aiDisclaimer: null,
      createdAt: createdUser.createdAt.toISOString(),
    },
    assistantMessage: {
      id: createdReply.id,
      role: 'ASSISTANT',
      content: createdReply.content,
      actions: parseStoredAssistantActions(createdReply.actionsJson),
      isAiGenerated: createdReply.isAiGenerated,
      aiDisclaimer: createdReply.aiDisclaimer,
      createdAt: createdReply.createdAt.toISOString(),
    },
  };
}

export async function deleteAllAssistantMessages(candidateId: string): Promise<number> {
  const res = await prisma.assistantMessage.deleteMany({
    where: { userId: candidateId },
  });
  return res.count;
}
