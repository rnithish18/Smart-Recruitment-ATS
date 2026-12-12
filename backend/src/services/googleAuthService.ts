import crypto from 'node:crypto';
import { CURRENT_PRIVACY_NOTICE_VERSION, type AuthUser } from '@ats/shared';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { badRequest, conflict, forbidden, unauthorized } from '../utils/errors.js';
import { toAuthUser } from './authService.js';

export interface GoogleUserProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

export function isGoogleAuthConfigured(): boolean {
  return env.GOOGLE_AUTH_ENABLED;
}

export function buildGoogleAuthRequest(): {
  authorizeUrl: string;
  state: string;
  codeVerifier: string;
} {
  if (!env.GOOGLE_AUTH_ENABLED) {
    throw forbidden('Google sign-in is not configured');
  }
  const state = crypto.randomBytes(24).toString('base64url');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');

  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: env.GOOGLE_CALLBACK_URL,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });

  return {
    authorizeUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    state,
    codeVerifier,
  };
}

export async function exchangeGoogleCodeForProfile(
  code: string,
  codeVerifier: string,
  fetchFn: typeof fetch = fetch,
): Promise<GoogleUserProfile> {
  const tokenRes = await fetchFn('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: env.GOOGLE_CALLBACK_URL,
      code,
      code_verifier: codeVerifier,
    }).toString(),
  });

  if (!tokenRes.ok) {
    throw badRequest('Google sign-in authorization failed');
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw badRequest('Google sign-in did not return an access token');
  }

  const infoRes = await fetchFn('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!infoRes.ok) {
    throw badRequest('Could not read Google account profile');
  }

  const info = (await infoRes.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  if (!info.sub || !info.email) {
    throw badRequest('Google profile is missing required email information');
  }

  return {
    sub: info.sub,
    email: info.email.trim().toLowerCase(),
    emailVerified: info.email_verified === true,
    name: (info.name || info.email.split('@')[0] || 'Candidate').trim().slice(0, 120),
  };
}

export async function linkOrCreateGoogleUser(profile: GoogleUserProfile): Promise<AuthUser> {
  if (!profile.emailVerified) {
    throw forbidden('Google account email address must be verified');
  }

  const normalizedEmail = profile.email.trim().toLowerCase();
  const bySub = await prisma.user.findUnique({
    where: { googleSub: profile.sub },
    include: { company: { select: { name: true } } },
  });

  if (bySub) {
    if (!bySub.isActive) {
      throw unauthorized('Account is inactive');
    }
    const updated = await prisma.user.update({
      where: { id: bySub.id },
      data: {
        lastLoginAt: new Date(),
        emailVerifiedAt: bySub.emailVerifiedAt ?? new Date(),
      },
      include: { company: { select: { name: true } } },
    });
    return toAuthUser(updated);
  }

  // Link to an existing account ONLY by verified email
  const byEmail = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: { company: { select: { name: true } } },
  });

  if (byEmail) {
    if (!byEmail.isActive) {
      throw unauthorized('Account is inactive');
    }
    if (byEmail.googleSub && byEmail.googleSub !== profile.sub) {
      throw conflict('Email is already linked to a different Google account');
    }
    const linked = await prisma.user.update({
      where: { id: byEmail.id },
      data: {
        googleSub: profile.sub,
        emailVerifiedAt: byEmail.emailVerifiedAt ?? new Date(),
        lastLoginAt: new Date(),
      },
      include: { company: { select: { name: true } } },
    });
    return toAuthUser(linked);
  }

  const created = await prisma.user.create({
    data: {
      email: normalizedEmail,
      passwordHash: `GOOGLE_OAUTH_ONLY_${crypto.randomBytes(24).toString('hex')}`,
      fullName: profile.name,
      roleCode: 'CANDIDATE',
      companyId: null,
      isActive: true,
      mustChangePassword: false,
      emailVerifiedAt: new Date(),
      googleSub: profile.sub,
      privacyAcceptedAt: new Date(),
      privacyNoticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
      preferredLanguage: 'en',
      lastLoginAt: new Date(),
      candidateProfile: { create: {} },
    },
    include: { company: { select: { name: true } } },
  });

  return toAuthUser(created);
}
