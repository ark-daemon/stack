export type TimePeriod = 'AM' | 'PM';

export interface ParsedTime12h {
  hour12: number;
  minute: number;
  period: TimePeriod;
}

/** Clamps a 12-hour value into the inclusive range [1, 12]. */
export function clampHour12(value: number): number {
  if (!Number.isFinite(value)) return 12;
  const rounded = Math.trunc(value);
  if (rounded < 1) return 1;
  if (rounded > 12) return 12;
  return rounded;
}

/** Clamps a minute value into the inclusive range [0, 59]. */
export function clampMinute(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.trunc(value);
  if (rounded < 0) return 0;
  if (rounded > 59) return 59;
  return rounded;
}

/**
 * Parses a 24-hour `HH:mm` string into 12-hour parts (`hour12`, `minute`, `period`).
 * Gracefully falls back to `12:00 PM` for empty or malformed inputs.
 */
export function parse24hTo12h(hhmm?: string | null): ParsedTime12h {
  if (!hhmm || typeof hhmm !== 'string') {
    return {hour12: 12, minute: 0, period: 'PM'};
  }
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{1,2})$/);
  if (!match) {
    return {hour12: 12, minute: 0, period: 'PM'};
  }
  const rawH = Number(match[1]);
  const rawM = Number(match[2]);
  if (!Number.isFinite(rawH) || !Number.isFinite(rawM)) {
    return {hour12: 12, minute: 0, period: 'PM'};
  }
  const h24 = Math.min(23, Math.max(0, Math.trunc(rawH)));
  const minute = clampMinute(rawM);
  const period: TimePeriod = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return {hour12, minute, period};
}

/**
 * Converts 12-hour parts (`hour12`, `minute`, `period`) into a zero-padded 24-hour `HH:mm` string.
 * Handles midnight (`12:00 AM` -> `00:00`) and noon (`12:00 PM` -> `12:00`) accurately.
 */
export function format12hTo24h(hour12: number, minute: number, period: TimePeriod): string {
  const h12 = clampHour12(hour12);
  const min = clampMinute(minute);
  let h24: number;
  if (period === 'AM') {
    h24 = h12 === 12 ? 0 : h12;
  } else {
    h24 = h12 === 12 ? 12 : h12 + 12;
  }
  return `${String(h24).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** Formats a 24-hour `HH:mm` string as a clean 12-hour label (e.g. `12:35 PM`). */
export function format12hDisplay(hhmm?: string | null): string {
  const {hour12, minute, period} = parse24hTo12h(hhmm);
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
}
