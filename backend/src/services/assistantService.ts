import { Prisma } from '@prisma/client';
import type { AssistantMessageDto, AssistantPromptInput } from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { defaultAssistantBrain, parseStoredAssistantActions } from '../assistant/assistantBrain.js';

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
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function sendAssistantMessage(
  candidateId: string,
  input: AssistantPromptInput,
): Promise<{ userMessage: AssistantMessageDto; assistantMessage: AssistantMessageDto }> {
  const reply = await defaultAssistantBrain.reply({
    candidateId,
    prompt: input.content,
    jobId: input.jobId,
    applicationId: input.applicationId,
  });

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
        content: reply.content,
        actionsJson: reply.actions as unknown as Prisma.InputJsonValue,
      },
    }),
  ]);

  return {
    userMessage: {
      id: createdUser.id,
      role: 'USER',
      content: createdUser.content,
      actions: [],
      createdAt: createdUser.createdAt.toISOString(),
    },
    assistantMessage: {
      id: createdReply.id,
      role: 'ASSISTANT',
      content: createdReply.content,
      actions: parseStoredAssistantActions(createdReply.actionsJson),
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
