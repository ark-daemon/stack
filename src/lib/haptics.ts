export type HapticKind = 'selection' | 'impact' | 'success' | 'warning' | 'error';

const LOCAL_HAPTICS_KEY = 'stakd_haptics_enabled';

const HAPTIC_PATTERNS: Record<HapticKind, number | number[]> = {
  selection: 6,
  impact: 10,
  success: [8, 36, 12],
  warning: [12, 30, 10],
  error: [14, 28, 14],
};

let cachedHapticsEnabled: boolean | null = null;
const hapticsListeners = new Set<() => void>();

function readStoredHapticsEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(LOCAL_HAPTICS_KEY);
    return raw !== 'false';
  } catch {
    return true;
  }
}

function notifyHapticsListeners() {
  for (const listener of hapticsListeners) {
    listener();
  }
}

function handleStorageSync(event: StorageEvent) {
  if (event.key !== LOCAL_HAPTICS_KEY) return;
  cachedHapticsEnabled = event.newValue !== 'false';
  notifyHapticsListeners();
}

export function isHapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function getHapticsEnabled(): boolean {
  if (cachedHapticsEnabled === null) {
    cachedHapticsEnabled = readStoredHapticsEnabled();
  }
  return cachedHapticsEnabled;
}

export function setHapticsEnabled(enabled: boolean): void {
  const next = Boolean(enabled);
  cachedHapticsEnabled = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOCAL_HAPTICS_KEY, String(next));
    } catch {
      // Ignore storage quota / private-browsing errors
    }
  }
  notifyHapticsListeners();
}

export function subscribeHapticsEnabled(listener: () => void): () => void {
  if (hapticsListeners.size === 0 && typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorageSync);
  }
  hapticsListeners.add(listener);
  return () => {
    hapticsListeners.delete(listener);
    if (hapticsListeners.size === 0 && typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorageSync);
    }
  };
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Causal, frame-aligned subtle haptic feedback via Web Vibration API.
 * Respects user preference, gracefully no-ops on unsupported platforms, and respects reduced-motion.
 */
export function triggerHaptic(kind: HapticKind = 'selection') {
  if (!getHapticsEnabled()) return;
  if (!isHapticsSupported()) return;
  if (prefersReducedMotion()) return;
  try {
    navigator.vibrate(HAPTIC_PATTERNS[kind]);
  } catch {
    // Ignore browser autoplay / gesture-gate vibration errors
  }
}
