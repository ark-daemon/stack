export const DEFAULT_REMINDER_HOUR = 20;
export const DEFAULT_REMINDER_MINUTE = 0;
export const DEFAULT_REMINDER_TIMEZONE = 'Asia/Manila';

export type ReminderFrequency = 1 | 2 | 3;

export const DEFAULT_REMINDER_SLOTS_BY_FREQ: Record<ReminderFrequency, {hour: number; minute: 0 | 30}[]> = {
  1: [{hour: 20, minute: 0}],
  2: [{hour: 12, minute: 30}, {hour: 20, minute: 0}],
  3: [{hour: 12, minute: 30}, {hour: 18, minute: 0}, {hour: 20, minute: 0}],
};

export interface ReminderPreference {
  enabled: boolean;
  reminderHour: number; // 0..23
  reminderMinute: 0 | 30;
  /** Optional multi-time daily slots (up to 3). When omitted, falls back to [reminderHour:reminderMinute]. */
  reminderSlots?: {hour: number; minute: 0 | 30}[];
  timezone: string;
  lastRemindedLocalDate?: string | null;
}

export interface LocalDateTimeParts {
  localDate: string; // YYYY-MM-DD
  hour: number; // 0..23
  minute: number; // 0..59
}

export interface ReminderTxLike {
  date?: string | null;
  isReconciliation?: boolean | null;
  isBalanceAdjustment?: boolean | null;
}

export type ReminderDecisionAction =
  | 'send'
  | 'skip_disabled'
  | 'skip_outside_slot'
  | 'skip_already_reminded'
  | 'skip_already_logged';

export interface ReminderDecision {
  action: ReminderDecisionAction;
  localDate: string;
  localHour: number;
  localMinute: number;
}

export function normalizeReminderHour(hour: number): number {
  if (!Number.isFinite(hour)) return DEFAULT_REMINDER_HOUR;
  return Math.max(0, Math.min(23, Math.floor(hour)));
}

export function normalizeReminderMinute(minute: number): 0 | 30 {
  return minute >= 30 ? 30 : 0;
}

export function normalizeReminderSlots(
  pref: Pick<ReminderPreference, 'reminderHour' | 'reminderMinute' | 'reminderSlots'>
): {hour: number; minute: 0 | 30}[] {
  if (Array.isArray(pref.reminderSlots) && pref.reminderSlots.length > 0) {
    return pref.reminderSlots.slice(0, 3).map((s) => ({
      hour: normalizeReminderHour(s.hour),
      minute: normalizeReminderMinute(s.minute),
    }));
  }
  return [
    {
      hour: normalizeReminderHour(pref.reminderHour),
      minute: normalizeReminderMinute(pref.reminderMinute),
    },
  ];
}

export function formatReminderTime(hour: number, minute: number): string {
  const h = normalizeReminderHour(hour);
  const m = normalizeReminderMinute(minute);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function toReminderSlotValue(hour: number, minute: number): string {
  const h = normalizeReminderHour(hour);
  const m = normalizeReminderMinute(minute);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseReminderSlotValue(slot: string): {hour: number; minute: 0 | 30} {
  const match = /^(\d{1,2}):(\d{2})$/.exec(slot.trim());
  if (!match) {
    return {hour: DEFAULT_REMINDER_HOUR, minute: DEFAULT_REMINDER_MINUTE};
  }
  return {
    hour: normalizeReminderHour(Number(match[1])),
    minute: normalizeReminderMinute(Number(match[2])),
  };
}

export const REMINDER_TIME_OPTIONS: {value: string; label: string}[] = Array.from(
  {length: 48},
  (_, idx) => {
    const hour = Math.floor(idx / 2);
    const minute: 0 | 30 = idx % 2 === 0 ? 0 : 30;
    return {
      value: toReminderSlotValue(hour, minute),
      label: formatReminderTime(hour, minute),
    };
  }
);

export function detectBrowserTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && typeof tz === 'string' && tz.trim().length > 0) {
      return tz.trim();
    }
  } catch {
    // ignore Intl fallback errors
  }
  return DEFAULT_REMINDER_TIMEZONE;
}

/**
 * Resolves a UTC timestamp into the user's local calendar date (YYYY-MM-DD),
 * 24-hour clock hour (0..23), and minute (0..59) for an IANA timezone.
 */
export function getLocalDateTimeParts(now: Date, timeZone: string): LocalDateTimeParts {
  const resolveWithTz = (tz: string): LocalDateTimeParts => {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const year = get('year');
    const month = get('month');
    const day = get('day');
    const rawHour = Number(get('hour'));
    const rawMinute = Number(get('minute'));
    return {
      localDate: `${year}-${month}-${day}`,
      hour: Number.isFinite(rawHour) ? rawHour % 24 : 0,
      minute: Number.isFinite(rawMinute) ? rawMinute : 0,
    };
  };

  try {
    return resolveWithTz(timeZone || DEFAULT_REMINDER_TIMEZONE);
  } catch {
    return resolveWithTz(DEFAULT_REMINDER_TIMEZONE);
  }
}

/**
 * Matches a 30-minute cron window starting at (targetHour, targetMinute).
 * Example: target 20:00 matches 20:00..20:29; target 20:30 matches 20:30..20:59.
 */
export function isWithinReminderSlot(
  localHour: number,
  localMinute: number,
  targetHour: number,
  targetMinute: number
): boolean {
  const normHour = normalizeReminderHour(targetHour);
  const normMin = normalizeReminderMinute(targetMinute);
  if (localHour !== normHour) return false;
  if (normMin === 0) return localMinute >= 0 && localMinute < 30;
  return localMinute >= 30 && localMinute < 60;
}

/**
 * Returns true if the transaction counts as a real user-logged entry on `localDate`.
 * Quiet Balance Adjustments / reconciliations do NOT suppress the daily check-in reminder.
 */
export function isRealLoggedTransactionForDate(
  tx: ReminderTxLike,
  localDate: string
): boolean {
  if (!tx || tx.date !== localDate) return false;
  if (tx.isReconciliation || tx.isBalanceAdjustment) return false;
  return true;
}

/**
 * Pure decision function shared by unit tests and the scheduled Edge Function.
 */
export function evaluateDailyReminderDecision(params: {
  pref: ReminderPreference;
  now: Date;
  transactionsToday: ReminderTxLike[];
}): ReminderDecision {
  const {pref, now, transactionsToday} = params;
  const {localDate, hour: localHour, minute: localMinute} = getLocalDateTimeParts(
    now,
    pref.timezone || DEFAULT_REMINDER_TIMEZONE
  );

  if (!pref.enabled) {
    return {action: 'skip_disabled', localDate, localHour, localMinute};
  }

  const slots = normalizeReminderSlots(pref);
  const matchesAnySlot = slots.some((slot) =>
    isWithinReminderSlot(localHour, localMinute, slot.hour, slot.minute)
  );
  if (!matchesAnySlot) {
    return {action: 'skip_outside_slot', localDate, localHour, localMinute};
  }

  if (pref.lastRemindedLocalDate === localDate) {
    return {action: 'skip_already_reminded', localDate, localHour, localMinute};
  }

  const hasLoggedToday = transactionsToday.some((tx) =>
    isRealLoggedTransactionForDate(tx, localDate)
  );
  if (hasLoggedToday) {
    return {action: 'skip_already_logged', localDate, localHour, localMinute};
  }

  return {action: 'send', localDate, localHour, localMinute};
}
