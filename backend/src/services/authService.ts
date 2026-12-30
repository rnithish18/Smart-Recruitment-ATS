import crypto from 'node:crypto';
import argon2 from 'argon2';
import {
  CURRENT_PRIVACY_NOTICE_VERSION,
  normalizeTextScale,
  type AuthUser,
  type ChangePasswordInput,
  type LoginInput,
  type RegisterInput,
  type RoleCode,
  type ThemePreference,
} from '@ats/shared';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { badRequest, conflict, unauthorized } from '../utils/errors.js';

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function toAuthUser(user: {
  id: string;
  email: string;
  fullName: string;
  roleCode: string;
  companyId: string | null;
  mustChangePassword: boolean;
  emailVerifiedAt: Date | null;
  themePreference: string;
  sidebarCollapsed: boolean;
  privacyAcceptedAt: Date | null;
  privacyNoticeVersion: string | null;
  preferredLanguage?: string | null;
  textScale?: string | null;
  reducedMotion?: boolean | null;
  highContrast?: boolean | null;
  company: { name: string } | null;
}): AuthUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.roleCode as RoleCode,
    companyId: user.companyId,
    companyName: user.company?.name ?? null,
    mustChangePassword: user.mustChangePassword,
    emailVerified: Boolean(user.emailVerifiedAt),
    themePreference: (user.themePreference === 'dark' ? 'dark' : 'light') as ThemePreference,
    sidebarCollapsed: user.sidebarCollapsed,
    privacyAcceptedAt: user.privacyAcceptedAt?.toISOString() ?? null,
    privacyNoticeVersion: user.privacyNoticeVersion ?? null,
    preferredLanguage: user.preferredLanguage === 'hi' ? 'hi' : 'en',
    accessibility: {
      textScale: normalizeTextScale(user.textScale),
      reducedMotion: Boolean(user.reducedMotion),
      highContrast: Boolean(user.highContrast),
    },
  };
}

export async function registerCandidate(input: RegisterInput): Promise<AuthUser> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw conflict('An account with this email already exists');
  }

  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
  const created = await prisma.user.create({
    data: {
      email: normalizedEmail,
      passwordHash,
      fullName: input.fullName.trim(),
      roleCode: 'CANDIDATE',
      companyId: null,
      isActive: true,
      mustChangePassword: false,
      emailVerifiedAt: null,
      privacyAcceptedAt: new Date(),
      privacyNoticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
      candidateProfile: {
        create: {},
      },
    },
    include: { company: { select: { name: true } } },
  });

  return toAuthUser(created);
}

export async function authenticateUser(input: LoginInput): Promise<AuthUser> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: { company: { select: { name: true } } },
  });

  if (!user || !user.isActive || user.passwordHash.startsWith('GOOGLE_OAUTH_ONLY_')) {
    throw unauthorized('Invalid email or password');
  }

  const valid = await argon2.verify(user.passwordHash, input.password);
  if (!valid) {
    throw unauthorized('Invalid email or password');
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  return toAuthUser(user);
}

export async function changeUserPassword(
  userId: string,
  input: ChangePasswordInput,
): Promise<AuthUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { company: { select: { name: true } } },
  });
  if (!user || !user.isActive) {
    throw unauthorized();
  }

  const valid = await argon2.verify(user.passwordHash, input.currentPassword);
  if (!valid) {
    throw badRequest('Current password is incorrect', {
      currentPassword: 'Current password is incorrect',
    });
  }

  const passwordHash = await argon2.hash(input.newPassword, { type: argon2.argon2id });
  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash,
      mustChangePassword: false,
    },
    include: { company: { select: { name: true } } },
  });

  return toAuthUser(updated);
}

export async function requestEmailVerification(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, fullName: true, companyId: true, isActive: true, emailVerifiedAt: true },
  });
  if (!user || !user.isActive) throw unauthorized();
  if (user.emailVerifiedAt) {
    return { alreadyVerified: true, simulated: env.MAIL_MODE === 'simulated', statusLabel: 'Already verified' };
  }

  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const verifyUrl = `${env.APP_URL}/verify-email?token=${encodeURIComponent(rawToken)}`;
  const isSimulated = env.MAIL_MODE === 'simulated';

  await prisma.$transaction(async (tx) => {
    await tx.authToken.updateMany({
      where: { userId: user.id, type: 'EMAIL_VERIFY', usedAt: null },
      data: { usedAt: new Date() },
    });

    await tx.authToken.create({
      data: {
        userId: user.id,
        type: 'EMAIL_VERIFY',
        tokenHash,
        expiresAt,
      },
    });

    await tx.notification.create({
      data: {
        companyId: user.companyId,
        recipientUserId: user.id,
        eventType: 'EMAIL_VERIFICATION',
        toEmail: user.email,
        subject: 'Verify your Smart Recruitment ATS email address',
        body: `Hello ${user.fullName},\n\nOpen this single-use verification link (expires in 24 hours): ${verifyUrl}`,
        htmlBody: `<p>Hello ${user.fullName},</p><p>Verify your email address using this single-use link (expires in 24 hours):</p><p><a href="${verifyUrl}">Verify email</a></p>`,
        status: isSimulated ? 'SIMULATED' : 'PENDING',
        sentAt: isSimulated ? new Date() : null,
        attempts: isSimulated ? 1 : 0,
        providerMessageId: isSimulated ? `sim-verify-${crypto.randomUUID()}` : null,
        idempotencyKey: `email-verify-${user.id}-${crypto.randomUUID()}`,
      },
    });
  });

  return {
    alreadyVerified: false,
    simulated: isSimulated,
    statusLabel: isSimulated ? 'Simulated, not sent' : 'Queued',
  };
}

export async function verifyEmailToken(rawToken: string) {
  const tokenHash = hashToken(rawToken.trim());
  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const token = await tx.authToken.findUnique({ where: { tokenHash } });
    if (!token || token.type !== 'EMAIL_VERIFY' || token.usedAt || token.expiresAt <= now) {
      throw badRequest('Verification link is invalid or has expired');
    }

    const claim = await tx.authToken.updateMany({
      where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claim.count === 0) {
      throw badRequest('Verification link has already been used');
    }

    return tx.user.update({
      where: { id: token.userId },
      data: { emailVerifiedAt: now },
      include: { company: { select: { name: true } } },
    });
  });

  return toAuthUser(updated);
}

export async function requestPasswordReset(email: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const isSimulated = env.MAIL_MODE === 'simulated';
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, email: true, fullName: true, companyId: true, isActive: true },
  });

  if (user && user.isActive) {
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
    const resetUrl = `${env.APP_URL}/reset-password?token=${encodeURIComponent(rawToken)}`;

    await prisma.$transaction(async (tx) => {
      await tx.authToken.updateMany({
        where: { userId: user.id, type: 'PASSWORD_RESET', usedAt: null },
        data: { usedAt: new Date() },
      });

      await tx.authToken.create({
        data: {
          userId: user.id,
          type: 'PASSWORD_RESET',
          tokenHash,
          expiresAt,
        },
      });

      await tx.notification.create({
        data: {
          companyId: user.companyId,
          recipientUserId: user.id,
          eventType: 'PASSWORD_RESET',
          toEmail: user.email,
          subject: 'Reset your Smart Recruitment ATS password',
          body: `Hello ${user.fullName},\n\nUse this single-use link within 30 minutes to set a new password: ${resetUrl}`,
          htmlBody: `<p>Hello ${user.fullName},</p><p>Reset your password using this single-use link (expires in 30 minutes):</p><p><a href="${resetUrl}">Reset password</a></p>`,
          status: isSimulated ? 'SIMULATED' : 'PENDING',
          sentAt: isSimulated ? new Date() : null,
          attempts: isSimulated ? 1 : 0,
          providerMessageId: isSimulated ? `sim-reset-${crypto.randomUUID()}` : null,
          idempotencyKey: `pwd-reset-${user.id}-${crypto.randomUUID()}`,
        },
      });
    });
  }

  return {
    message:
      'If an active account matches that email address, a single-use reset link has been prepared.',
    simulated: isSimulated,
    statusLabel: isSimulated ? 'Simulated, not sent' : 'Queued',
  };
}

export async function resetPasswordWithToken(rawToken: string, newPassword: string) {
  const tokenHash = hashToken(rawToken.trim());
  const now = new Date();
  const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });

  await prisma.$transaction(async (tx) => {
    const token = await tx.authToken.findUnique({ where: { tokenHash } });
    if (!token || token.type !== 'PASSWORD_RESET' || token.usedAt || token.expiresAt <= now) {
      throw badRequest('Password reset token is invalid or has expired');
    }

    const claim = await tx.authToken.updateMany({
      where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claim.count === 0) {
      throw badRequest('Password reset token has already been used');
    }

    await tx.user.update({
      where: { id: token.userId },
      data: { passwordHash, mustChangePassword: false },
    });

    await tx.$executeRaw`DELETE FROM sessions WHERE sess::jsonb ->> 'userId' = ${token.userId}`;
  });
}
