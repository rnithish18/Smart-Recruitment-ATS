import argon2 from 'argon2';
import type { AuthUser, ChangePasswordInput, LoginInput, RegisterInput, RoleCode } from '@ats/shared';
import { prisma } from '../db/prisma.js';
import { badRequest, conflict, unauthorized } from '../utils/errors.js';

function toAuthUser(user: {
  id: string;
  email: string;
  fullName: string;
  roleCode: string;
  companyId: string | null;
  mustChangePassword: boolean;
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

  if (!user || !user.isActive) {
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
