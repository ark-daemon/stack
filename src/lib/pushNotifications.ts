import {
  DEFAULT_REMINDER_HOUR,
  DEFAULT_REMINDER_MINUTE,
  detectBrowserTimezone,
  normalizeReminderHour,
  normalizeReminderMinute,
  type ReminderPreference,
} from './reminderSchedule';
import {isSupabaseConfigured, supabase} from './supabase';

const LOCAL_REMINDER_PREF_KEY = 'stakd_daily_reminder_pref_v1';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRealSupabaseUserId(userId?: string): userId is string {
  return Boolean(userId && UUID_PATTERN.test(userId));
}

export interface PushStatus {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  isIos: boolean;
  isStandalone: boolean;
  needsIosHomeScreen: boolean;
  hasVapidKey: boolean;
  subscribed: boolean;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function detectIosStandalone(): {isIos: boolean; isStandalone: boolean} {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {isIos: false, isStandalone: false};
  }
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standaloneNav = (navigator as Navigator & {standalone?: boolean}).standalone === true;
  const standaloneMedia =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  return {isIos, isStandalone: standaloneNav || standaloneMedia};
}

export async function getPushStatus(): Promise<PushStatus> {
  const {isIos, isStandalone} = detectIosStandalone();
  const vapidKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() || '';
  const supported =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator;

  if (!supported) {
    return {
      supported: false,
      permission: 'unsupported',
      isIos,
      isStandalone,
      needsIosHomeScreen: isIos && !isStandalone,
      hasVapidKey: Boolean(vapidKey),
      subscribed: false,
    };
  }

  let subscribed = false;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg && 'pushManager' in reg) {
      const existing = await reg.pushManager.getSubscription();
      subscribed = Boolean(existing);
    }
  } catch {
    // ignore registration lookup errors
  }

  return {
    supported: true,
    permission: Notification.permission,
    isIos,
    isStandalone,
    needsIosHomeScreen: isIos && !isStandalone,
    hasVapidKey: Boolean(vapidKey),
    subscribed,
  };
}

export async function unregisterBrowserPushSubscription(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg || !('pushManager' in reg)) return false;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return false;
    return await sub.unsubscribe();
  } catch {
    return false;
  }
}

export async function sendLocalSystemNotification(
  title: string,
  body: string,
  url = '/'
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: 'stakd-alert',
    data: {url},
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // fallback below
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

export async function sendDailyReminderPreviewNotification(): Promise<boolean> {
  return sendLocalSystemNotification(
    'Quick check-in',
    'Anything to log today? Takes 5 seconds.',
    '/?quick-log=1'
  );
}

export async function enableDevicePushNotifications(userId?: string): Promise<{
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribedToServer: boolean;
  reason?: string;
}> {
  const {isIos, isStandalone} = detectIosStandalone();
  if (isIos && !isStandalone) {
    return {
      ok: false,
      permission: 'unsupported',
      subscribedToServer: false,
      reason: 'Add Stakd to your Home Screen first to turn on iPhone reminders.',
    };
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      ok: false,
      permission: 'unsupported',
      subscribedToServer: false,
      reason: 'This browser does not support system notifications.',
    };
  }

  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();

  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      subscribedToServer: false,
      reason:
        permission === 'denied'
          ? 'Notifications are blocked in your browser or iOS Settings.'
          : 'Notification permission was dismissed.',
    };
  }

  const vapidKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() || '';
  let subscribedToServer = false;

  if (vapidKey && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.ready;
      if ('pushManager' in reg) {
        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapidKey),
          });
        }
        const json = sub.toJSON();
        if (
          isRealSupabaseUserId(userId) &&
          isSupabaseConfigured &&
          supabase &&
          json.endpoint &&
          json.keys?.p256dh &&
          json.keys?.auth
        ) {
          const {error} = await supabase.from('push_subscriptions').upsert(
            {
              user_id: userId,
              endpoint: json.endpoint,
              p256dh: json.keys.p256dh,
              auth: json.keys.auth,
              user_agent: navigator.userAgent.slice(0, 240),
              updated_at: new Date().toISOString(),
            },
            {onConflict: 'user_id,endpoint'}
          );
          if (!error) subscribedToServer = true;
        }
      }
    } catch {
      // keep local OS notification capability enabled even if pushManager fails in dev
    }
  }

  return {
    ok: true,
    permission: 'granted',
    subscribedToServer,
  };
}

export async function disableDevicePushNotifications(userId?: string): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    if (!sub) return;
    const endpoint = sub.endpoint;
    await sub.unsubscribe();
    if (isRealSupabaseUserId(userId) && isSupabaseConfigured && supabase && endpoint) {
      await supabase
        .from('push_subscriptions')
        .delete()
        .eq('user_id', userId)
        .eq('endpoint', endpoint);
    }
  } catch {
    // ignore cleanup failures
  }
}

export function readLocalDailyReminderPref(): ReminderPreference {
  const fallback: ReminderPreference = {
    enabled: false,
    reminderHour: DEFAULT_REMINDER_HOUR,
    reminderMinute: DEFAULT_REMINDER_MINUTE,
    timezone: detectBrowserTimezone(),
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(LOCAL_REMINDER_PREF_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ReminderPreference>;
    return {
      enabled: Boolean(parsed.enabled),
      reminderHour: normalizeReminderHour(parsed.reminderHour ?? DEFAULT_REMINDER_HOUR),
      reminderMinute: normalizeReminderMinute(parsed.reminderMinute ?? DEFAULT_REMINDER_MINUTE),
      timezone:
        typeof parsed.timezone === 'string' && parsed.timezone.trim()
          ? parsed.timezone.trim()
          : detectBrowserTimezone(),
    };
  } catch {
    return fallback;
  }
}

function writeLocalDailyReminderPref(pref: ReminderPreference) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_REMINDER_PREF_KEY, JSON.stringify(pref));
  } catch {
    // ignore storage errors
  }
}

const REMINDER_PREF_CACHE_TTL_MS = 5 * 60 * 1000;

interface CachedReminderPrefEntry {
  pref: ReminderPreference | null;
  cachedAt: number;
}

const reminderPrefCache = new Map<string, CachedReminderPrefEntry>();
const reminderPrefInFlight = new Map<string, Promise<ReminderPreference>>();

export function clearDailyReminderPrefCache(userId?: string): void {
  if (userId === undefined) {
    reminderPrefCache.clear();
    reminderPrefInFlight.clear();
    return;
  }
  const key = userId.trim();
  if (!key) return;
  reminderPrefCache.delete(key);
  reminderPrefInFlight.delete(key);
}

export async function loadDailyReminderPref(userId?: string): Promise<ReminderPreference> {
  const local = readLocalDailyReminderPref();
  if (!isRealSupabaseUserId(userId) || !isSupabaseConfigured || !supabase) {
    return local;
  }

  const cached = reminderPrefCache.get(userId);
  if (cached && Date.now() - cached.cachedAt < REMINDER_PREF_CACHE_TTL_MS) {
    return cached.pref ? {...cached.pref} : local;
  }

  const inFlight = reminderPrefInFlight.get(userId);
  if (inFlight) {
    return inFlight;
  }

  let request: Promise<ReminderPreference> | undefined;
  request = (async (): Promise<ReminderPreference> => {
    try {
      const {data, error} = await supabase
        .from('reminder_preferences')
        .select('enabled, reminder_hour, reminder_minute, timezone, last_reminded_local_date')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) return local;
      if (!data) {
        if (reminderPrefInFlight.get(userId) === request) {
          reminderPrefCache.set(userId, {pref: null, cachedAt: Date.now()});
        }
        return local;
      }
      const resolved: ReminderPreference = {
        enabled: Boolean(data.enabled),
        reminderHour: normalizeReminderHour(data.reminder_hour),
        reminderMinute: normalizeReminderMinute(data.reminder_minute),
        timezone:
          typeof data.timezone === 'string' && data.timezone.trim()
            ? data.timezone.trim()
            : detectBrowserTimezone(),
        lastRemindedLocalDate: data.last_reminded_local_date ?? null,
      };
      writeLocalDailyReminderPref(resolved);
      if (reminderPrefInFlight.get(userId) === request) {
        reminderPrefCache.set(userId, {pref: resolved, cachedAt: Date.now()});
      }
      return resolved;
    } catch {
      return local;
    } finally {
      if (reminderPrefInFlight.get(userId) === request) {
        reminderPrefInFlight.delete(userId);
      }
    }
  })();

  reminderPrefInFlight.set(userId, request);
  return request;
}

export async function saveDailyReminderPref(
  userId: string | undefined,
  pref: ReminderPreference
): Promise<{syncedToServer: boolean; error?: string}> {
  const normalized: ReminderPreference = {
    enabled: Boolean(pref.enabled),
    reminderHour: normalizeReminderHour(pref.reminderHour),
    reminderMinute: normalizeReminderMinute(pref.reminderMinute),
    timezone: pref.timezone?.trim() || detectBrowserTimezone(),
  };
  writeLocalDailyReminderPref(normalized);

  if (!isRealSupabaseUserId(userId) || !isSupabaseConfigured || !supabase) {
    return {syncedToServer: false};
  }

  try {
    const {error} = await supabase.from('reminder_preferences').upsert(
      {
        user_id: userId,
        enabled: normalized.enabled,
        reminder_hour: normalized.reminderHour,
        reminder_minute: normalized.reminderMinute,
        timezone: normalized.timezone,
        updated_at: new Date().toISOString(),
      },
      {onConflict: 'user_id'}
    );
    if (error) {
      clearDailyReminderPrefCache(userId);
      return {syncedToServer: false, error: error.message};
    }
    const existingLastReminded =
      pref.lastRemindedLocalDate !== undefined
        ? pref.lastRemindedLocalDate
        : reminderPrefCache.get(userId)?.pref?.lastRemindedLocalDate;
    const cachedPref: ReminderPreference =
      existingLastReminded !== undefined
        ? {...normalized, lastRemindedLocalDate: existingLastReminded}
        : normalized;
    reminderPrefInFlight.delete(userId);
    reminderPrefCache.set(userId, {pref: cachedPref, cachedAt: Date.now()});
    return {syncedToServer: true};
  } catch {
    clearDailyReminderPrefCache(userId);
    return {syncedToServer: false};
  }
}
