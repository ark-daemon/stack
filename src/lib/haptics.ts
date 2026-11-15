type HapticKind = 'commit' | 'snap' | 'error';

const HAPTIC_PATTERNS: Record<HapticKind, number | number[]> = {
  snap: 6,
  commit: 10,
  error: [14, 36, 14],
};

/**
 * Triggers progressive-enhancement haptic feedback on meaningful physical moments
 * (transaction commits, payment logs, gesture snap completions).
 * Silently no-ops on desktop, iOS Safari (no Web Vibration API), or Reduced Motion.
 */
export function triggerHaptic(kind: HapticKind): void {
  try {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(HAPTIC_PATTERNS[kind]);
    }
  } catch {
    // Ignore environments that restrict navigator.vibrate
  }
}
