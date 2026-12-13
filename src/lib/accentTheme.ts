export const DEFAULT_ACCENT_HEX = '#D5CFFF';
export const LOCAL_ACCENT_KEY = 'stakd_accent_color';

export function normalizeHexColor(input?: string | null): string {
  const raw = (input || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toUpperCase();
  if (/^[0-9a-fA-F]{6}$/.test(raw)) return `#${raw.toUpperCase()}`;
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    const [, r, g, b] = raw;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return DEFAULT_ACCENT_HEX;
}

const LEGACY_CUSTOM_ACCENT_PROPS = [
  '--primary',
  '--primary-hover',
  '--primary-foreground',
  '--brand-ink',
  '--brand-ink-hover',
  '--brand-track',
  '--accent',
  '--accent-foreground',
  '--hero-surface',
  '--hero-border',
  '--ring',
  '--chart-1',
] as const;

export function getInitialAccentColor(): string {
  return DEFAULT_ACCENT_HEX;
}

/**
 * Permanently locks Stakd's global accent to the handcrafted Soft Lilac tokens
 * defined in index.css (clearing any legacy custom accent overrides on :root).
 */
export function applyAccentColorToRoot(_hexInput?: string, _isDark?: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  for (const prop of LEGACY_CUSTOM_ACCENT_PROPS) {
    root.style.removeProperty(prop);
  }
  try {
    window.localStorage.removeItem(LOCAL_ACCENT_KEY);
  } catch {
    // ignore storage errors
  }
}
