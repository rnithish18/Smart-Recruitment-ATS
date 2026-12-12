import crypto from 'node:crypto';
import type http from 'node:http';
import { Server } from 'socket.io';
import { createApplicationMessageSchema, type AuthUser, type RoleCode } from '@ats/shared';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { prisma } from '../db/prisma.js';
import { postMessageForCandidate, postMessageForStaff } from './messageService.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SOCKET_TOKEN_TTL_SECONDS = 120;
const SOCKET_MESSAGE_WINDOW_MS = 60_000;
const SOCKET_MESSAGE_MAX_PER_WINDOW = 15;

export interface SocketTokenClaims {
  sub: string;
  role: RoleCode;
  companyId: string | null;
  iat: number;
  exp: number;
}

function deriveSocketSigningKey(): Buffer {
  return crypto.createHmac('sha256', env.SESSION_SECRET).update('ats-socket-token-v1').digest();
}

export function issueSocketToken(user: AuthUser): {
  token: string;
  expiresInSeconds: number;
  socketUrl: string;
} {
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + SOCKET_TOKEN_TTL_SECONDS;
  const payload: SocketTokenClaims = {
    sub: user.id,
    role: user.role,
    companyId: user.companyId,
    iat,
    exp,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', deriveSocketSigningKey())
    .update(payloadB64)
    .digest('base64url');

  return {
    token: `${payloadB64}.${sigB64}`,
    expiresInSeconds: SOCKET_TOKEN_TTL_SECONDS,
    socketUrl: env.SOCKET_PUBLIC_URL,
  };
}

export function verifySocketToken(rawToken: string, nowSec = Math.floor(Date.now() / 1000)): SocketTokenClaims | null {
  if (typeof rawToken !== 'string') return null;
  const parts = rawToken.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', deriveSocketSigningKey())
    .update(payloadB64)
    .digest();
  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return null;
  }
  if (actualSig.length !== expectedSig.length || !crypto.timingSafeEqual(actualSig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as SocketTokenClaims;
    if (
      !parsed ||
      typeof parsed.sub !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= nowSec
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

const socketMessageBuckets = new Map<string, number[]>();

export function checkSocketMessageRateLimit(
  userId: string,
  nowMs = Date.now(),
  maxPerWindow = SOCKET_MESSAGE_MAX_PER_WINDOW,
): boolean {
  const cutoff = nowMs - SOCKET_MESSAGE_WINDOW_MS;
  const existing = (socketMessageBuckets.get(userId) ?? []).filter((ts) => ts > cutoff);
  if (existing.length >= maxPerWindow) {
    socketMessageBuckets.set(userId, existing);
    return false;
  }
  existing.push(nowMs);
  socketMessageBuckets.set(userId, existing);
  return true;
}

export function resetSocketRateLimits(): void {
  socketMessageBuckets.clear();
}

export async function canUserAccessApplicationChat(
  user: { id: string; role: RoleCode; companyId: string | null },
  applicationId: string,
): Promise<boolean> {
  if (!UUID_REGEX.test(applicationId)) return false;
  if (user.role === 'CANDIDATE') {
    const app = await prisma.application.findFirst({
      where: { id: applicationId, candidateId: user.id },
      select: { id: true },
    });
    return Boolean(app);
  }
  if ((user.role === 'HR' || user.role === 'ADMIN') && user.companyId) {
    const app = await prisma.application.findFirst({
      where: { id: applicationId, job: { companyId: user.companyId } },
      select: { id: true },
    });
    return Boolean(app);
  }
  return false;
}

function roomName(applicationId: string): string {
  return `application:${applicationId}`;
}

let ioInstance: Server | null = null;

export function attachSocketServer(
  httpServer: http.Server,
  allowedOrigins: string[] = env.ALLOWED_ORIGINS,
): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: false,
    },
    maxHttpBufferSize: 16 * 1024,
  });

  io.use(async (socket, next) => {
    const rawToken =
      typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : '';
    const claims = verifySocketToken(rawToken);
    if (!claims) {
      return next(new Error('UNAUTHORIZED'));
    }

    try {
      const dbUser = await prisma.user.findUnique({
        where: { id: claims.sub },
        select: { id: true, roleCode: true, companyId: true, isActive: true, mustChangePassword: true },
      });
      if (!dbUser || !dbUser.isActive || dbUser.mustChangePassword) {
        return next(new Error('UNAUTHORIZED'));
      }
      socket.data.user = {
        id: dbUser.id,
        role: dbUser.roleCode as RoleCode,
        companyId: dbUser.companyId,
      };
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user as { id: string; role: RoleCode; companyId: string | null };

    socket.on(
      'application:join',
      async (
        payload: { applicationId?: string },
        ack?: (res: { ok: boolean; error?: string }) => void,
      ) => {
        const applicationId = typeof payload?.applicationId === 'string' ? payload.applicationId : '';
        const allowed = await canUserAccessApplicationChat(user, applicationId);
        if (!allowed) {
          ack?.({ ok: false, error: 'Application not found' });
          return;
        }
        await socket.join(roomName(applicationId));
        ack?.({ ok: true });
      },
    );

    socket.on('application:leave', async (payload: { applicationId?: string }) => {
      if (typeof payload?.applicationId === 'string' && UUID_REGEX.test(payload.applicationId)) {
        await socket.leave(roomName(payload.applicationId));
      }
    });

    socket.on(
      'application:send',
      async (
        payload: { applicationId?: string; body?: unknown },
        ack?: (res: { ok: boolean; error?: string; code?: string; message?: unknown }) => void,
      ) => {
        const applicationId = typeof payload?.applicationId === 'string' ? payload.applicationId : '';
        const parsed = createApplicationMessageSchema.safeParse({ body: payload?.body });
        if (!parsed.success) {
          ack?.({
            ok: false,
            code: 'VALIDATION_ERROR',
            error: parsed.error.issues[0]?.message ?? 'Invalid message body',
          });
          return;
        }

        if (!checkSocketMessageRateLimit(user.id)) {
          ack?.({
            ok: false,
            code: 'RATE_LIMITED',
            error: 'Message rate limit reached. Wait a moment before sending another message.',
          });
          return;
        }

        try {
          const message =
            user.role === 'CANDIDATE'
              ? await postMessageForCandidate(user.id, applicationId, parsed.data.body)
              : await postMessageForStaff(user.companyId, user.id, applicationId, parsed.data.body);

          io.to(roomName(applicationId)).emit('application:message', { message });
          ack?.({ ok: true, message });
        } catch (err) {
          logger.warn({ applicationId, userId: user.id }, 'Rejected socket application:send');
          ack?.({
            ok: false,
            error: err instanceof Error ? err.message : 'Could not send message',
          });
        }
      },
    );
  });

  ioInstance = io;
  return io;
}

export function emitApplicationMessage(applicationId: string, message: unknown): void {
  ioInstance?.to(roomName(applicationId)).emit('application:message', { message });
}

export function closeSocketServer(): Promise<void> {
  if (!ioInstance) return Promise.resolve();
  const current = ioInstance;
  ioInstance = null;
  return new Promise((resolve) => {
    current.close(() => resolve());
  });
}
