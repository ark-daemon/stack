import {isSupabaseConfigured, supabase} from './supabase';

export interface PushStatus {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  isIos: boolean;
  isStandalone: boolean;
  needsIosHomeScreen: boolean;
  hasVapidKey: boolean;
  subscribed: boolean;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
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
      reason: 'On iPhone, tap Share → Add to Home Screen first so iOS allows outside-app alerts.',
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
        if (userId && isSupabaseConfigured && supabase && json.endpoint && json.keys?.p256dh && json.keys?.auth) {
          const {error} = await supabase.from('push_subscriptions').upsert(
            {
              user_id: userId,
              endpoint: json.endpoint,
              p256dh: json.keys.p256dh,
              auth: json.keys.auth,
              user_agent: navigator.userAgent.slice(0, 240),
              updated_at: new Date().toISOString(),
            },
            {onConflict: 'endpoint'}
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

export async function disableDevicePushNotifications(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    if (!sub) return;
    const endpoint = sub.endpoint;
    await sub.unsubscribe();
    if (isSupabaseConfigured && supabase && endpoint) {
      await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
    }
  } catch {
    // ignore cleanup failures
  }
}
