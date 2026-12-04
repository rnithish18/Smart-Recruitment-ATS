import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { prisma } from '../db/prisma.js';

export const RETRY_DELAYS_MINUTES = [1, 5, 15] as const;

export function getRetryDecision(attemptsAfterFailure: number, now = new Date()): {
  failedPermanently: boolean;
  nextAttemptAt: Date;
} {
  // Initial send = attempt 1. Retries after 1m (attempt 1->2), 5m (attempt 2->3), 15m (attempt 3->4).
  // After the third retry fails (attemptsAfterFailure >= 4), mark FAILED.
  if (attemptsAfterFailure >= 4) {
    return { failedPermanently: true, nextAttemptAt: now };
  }
  const delayMin = RETRY_DELAYS_MINUTES[attemptsAfterFailure - 1] ?? 15;
  return {
    failedPermanently: false,
    nextAttemptAt: new Date(now.getTime() + delayMin * 60 * 1000),
  };
}

let cachedTransport: nodemailer.Transporter | null = null;
function getMailer() {
  if (!cachedTransport) {
    cachedTransport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: false,
      ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } } : {}),
    });
  }
  return cachedTransport;
}

export async function processPendingNotifications(limit = 10): Promise<number> {
  // Short transaction: claim rows with FOR UPDATE SKIP LOCKED and bump next_attempt_at as a lease
  const claimed = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{
        id: string;
        recipient_user_id: string | null;
        event_type: string;
        to_email: string;
        subject: string;
        body: string;
        html_body: string | null;
        attempts: number;
      }>
    >`
      SELECT id, recipient_user_id, event_type, to_email, subject, body, html_body, attempts
      FROM notifications
      WHERE status = 'PENDING' AND next_attempt_at <= NOW()
      ORDER BY next_attempt_at ASC
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    `;

    if (rows.length > 0) {
      const ids = rows.map((r) => r.id);
      await tx.$executeRaw`
        UPDATE notifications
        SET next_attempt_at = NOW() + INTERVAL '5 minutes', updated_at = NOW()
        WHERE id = ANY(${ids}::uuid[])
      `;
    }

    return rows;
  });

  for (const row of claimed) {
    const nextAttempts = row.attempts + 1;
    try {
      if (row.recipient_user_id) {
        const pref = await prisma.userNotificationPreference.findUnique({
          where: {
            userId_eventType: {
              userId: row.recipient_user_id,
              eventType: row.event_type,
            },
          },
          select: { enabled: true },
        });
        if (pref && !pref.enabled) {
          await prisma.notification.update({
            where: { id: row.id },
            data: {
              status: 'SIMULATED',
              attempts: nextAttempts,
              sentAt: null,
              lastError: 'Disabled by user notification preferences',
              providerMessageId: 'suppressed-by-user-pref',
            },
          });
          continue;
        }
      }

      if (env.MAIL_MODE === 'simulated') {
        await prisma.notification.update({
          where: { id: row.id },
          data: {
            status: 'SIMULATED',
            attempts: nextAttempts,
            sentAt: new Date(),
            lastError: null,
            providerMessageId: `sim-${crypto.randomUUID()}`,
          },
        });
      } else {
        const info = await getMailer().sendMail({
          from: env.MAIL_FROM,
          to: row.to_email,
          subject: row.subject,
          text: row.body,
          html: row.html_body ?? undefined,
        });
        await prisma.notification.update({
          where: { id: row.id },
          data: {
            status: 'SENT',
            attempts: nextAttempts,
            sentAt: new Date(),
            lastError: null,
            providerMessageId: info.messageId,
          },
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown email error';
      const decision = getRetryDecision(nextAttempts);
      await prisma.notification.update({
        where: { id: row.id },
        data: {
          status: decision.failedPermanently ? 'FAILED' : 'PENDING',
          attempts: nextAttempts,
          lastError: message.slice(0, 1000),
          nextAttemptAt: decision.nextAttemptAt,
        },
      });
    }
  }

  return claimed.length;
}

export function startNotificationWorker(intervalMs = 10_000): () => void {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await processPendingNotifications();
    } catch (err) {
      logger.error({ err }, 'Notification outbox worker error');
    } finally {
      running = false;
    }
  }, intervalMs);

  return () => clearInterval(timer);
}
