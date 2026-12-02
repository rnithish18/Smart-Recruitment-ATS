import type { ApplicationStatus, RoleCode } from './enums.js';

export const FINAL_APPLICATION_STATUSES: readonly ApplicationStatus[] = [
  'HIRED',
  'REJECTED',
  'WITHDRAWN',
];

export const ACTIVE_PIPELINE_STATUSES: readonly ApplicationStatus[] = [
  'APPLIED',
  'SCREENING',
  'INTERVIEW',
  'SELECTED',
  'OFFERED',
];

const STAFF_TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  APPLIED: ['SCREENING', 'REJECTED'],
  SCREENING: ['INTERVIEW', 'REJECTED'],
  INTERVIEW: ['SELECTED', 'REJECTED'],
  SELECTED: ['REJECTED'],
  OFFERED: [],
  HIRED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

const CANDIDATE_TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  APPLIED: ['WITHDRAWN'],
  SCREENING: ['WITHDRAWN'],
  INTERVIEW: ['WITHDRAWN'],
  SELECTED: ['WITHDRAWN'],
  OFFERED: [],
  HIRED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

export function getAllowedTransitions(
  current: ApplicationStatus,
  actorRole: RoleCode,
): ApplicationStatus[] {
  if (actorRole === 'CANDIDATE') {
    return [...CANDIDATE_TRANSITIONS[current]];
  }
  if (actorRole === 'HR' || actorRole === 'ADMIN') {
    return [...STAFF_TRANSITIONS[current]];
  }
  return [];
}

export function canTransitionStatus(
  from: ApplicationStatus,
  to: ApplicationStatus,
  actorRole: RoleCode,
): boolean {
  return getAllowedTransitions(from, actorRole).includes(to);
}

export function isSystemOnlyTransition(
  from: ApplicationStatus,
  to: ApplicationStatus,
): boolean {
  return (
    (from === 'SELECTED' && to === 'OFFERED') ||
    (from === 'OFFERED' && (to === 'HIRED' || to === 'WITHDRAWN'))
  );
}
