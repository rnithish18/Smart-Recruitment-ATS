import type { LanguageCode } from '@ats/shared';
import { TZDate } from '@date-fns/tz';

export const BASE_TIME_ZONES = [
  'Asia/Kolkata',
  'UTC',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Asia/Singapore',
  'Asia/Dubai',
  'Australia/Sydney',
] as const;

export function detectViewerTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  } catch {
    return 'Asia/Kolkata';
  }
}

export function buildTimeZoneOptions(): { value: string; label: string }[] {
  const detected = detectViewerTimeZone();
  const seen = new Set<string>();
  const list: string[] = [];
  for (const tz of [detected, ...BASE_TIME_ZONES]) {
    if (!seen.has(tz)) {
      seen.add(tz);
      list.push(tz);
    }
  }
  return list.map((tz) => ({ value: tz, label: tz }));
}

export function zonedLocalInputToUtcIso(localDateTime: string, timeZone: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(localDateTime.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  try {
    const zoned = new TZDate(year, month - 1, day, hour, minute, 0, timeZone);
    const utcDate = new Date(zoned.getTime());
    if (Number.isNaN(utcDate.getTime())) return null;
    return utcDate.toISOString();
  } catch {
    return null;
  }
}

export function addMinutesToIso(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
}

export function defaultDateTimeInputForZone(daysAhead: number, hour: number, timeZone: string): string {
  const targetUtc = new Date(Date.now() + daysAhead * 86_400_000);
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(targetUtc);
    const y = parts.find((p) => p.type === 'year')?.value ?? '2027';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}T${String(hour).padStart(2, '0')}:00`;
  } catch {
    const fallback = new Date(targetUtc);
    fallback.setUTCHours(hour, 0, 0, 0);
    return fallback.toISOString().slice(0, 16);
  }
}

export function formatSlotInterval(
  startsAtIso: string,
  endsAtIso: string,
  timeZone: string,
  lang: LanguageCode,
): string {
  const locale = lang === 'hi' ? 'hi-IN' : 'en-GB';
  const start = new Date(startsAtIso);
  const end = new Date(endsAtIso);
  try {
    const datePart = new Intl.DateTimeFormat(locale, {
      timeZone,
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(start);
    const startPart = new Intl.DateTimeFormat(locale, {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(start);
    const endPart = new Intl.DateTimeFormat(locale, {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZoneName: 'short',
    }).format(end);
    return `${datePart}, ${startPart} – ${endPart} (${timeZone})`;
  } catch {
    return `${start.toISOString()} – ${end.toISOString()} (${timeZone})`;
  }
}

export function formatDateTimeWithZone(
  iso: string,
  timeZone: string,
  lang: LanguageCode,
): string {
  const locale = lang === 'hi' ? 'hi-IN' : 'en-GB';
  const dt = new Date(iso);
  try {
    const formatted = new Intl.DateTimeFormat(locale, {
      timeZone,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZoneName: 'short',
    }).format(dt);
    return `${formatted} (${timeZone})`;
  } catch {
    return `${dt.toISOString()} (${timeZone})`;
  }
}
