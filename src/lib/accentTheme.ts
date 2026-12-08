export interface AccentPreset {
  id: string;
  label: string;
  hex: string;
}

export const DEFAULT_ACCENT_HEX = '#D5CFFF';
const LEGACY_DEFAULT_ACCENT_HEXES = new Set(['#E5E0FC', '#D6D6FF']);

export const ACCENT_PRESETS: AccentPreset[] = [
  {id: 'lilac', label: 'Soft Lilac', hex: '#D5CFFF'},
  {id: 'sky', label: 'Sky Mist', hex: '#CBE4FF'},
  {id: 'mint', label: 'Sage Mint', hex: '#C6EFE0'},
  {id: 'peach', label: 'Warm Peach', hex: '#FDE0C6'},
  {id: 'rose', label: 'Blush Rose', hex: '#FAD6E4'},
  {id: 'slate', label: 'Cloud Slate', hex: '#DCE1F0'},
];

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

export function hexToRgb(hex: string): [number, number, number] {
  const clean = normalizeHexColor(hex).slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

export interface HsvColor {
  /** Hue in [0, 360] */
  h: number;
  /** Saturation in [0, 1] */
  s: number;
  /** Value / brightness in [0, 1] */
  v: number;
}

export function hexToHsv(hex: string): HsvColor {
  const [r255, g255, b255] = hexToRgb(hex);
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let h = 0;
  if (delta > 0) {
    if (max === r) h = 60 * (((g - b) / delta) % 6);
    else if (max === g) h = 60 * ((b - r) / delta + 2);
    else h = 60 * ((r - g) / delta + 4);
  }
  if (h < 0) h += 360;

  const s = max === 0 ? 0 : delta / max;
  const v = max;
  return {h, s, v};
}

export function hsvToHex(h: number, s: number, v: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const val = Math.max(0, Math.min(1, v));
  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

function mixHex(a: string, b: string, weightB: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex(ar + (br - ar) * w, ag + (bg - ag) * w, ab + (bb - ab) * w);
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

/**
 * Picks WCAG-accessible foreground ink (#18181F dark ink vs #FFFFFF light ink)
 * for any arbitrary background fill color.
 */
export function pickReadableForeground(bgHex: string, darkInk = '#18181F', lightInk = '#FFFFFF'): string {
  return contrastRatio(bgHex, darkInk) >= contrastRatio(bgHex, lightInk) ? darkInk : lightInk;
}

/**
 * Gently nudges a button fill if a mid-tone color sits in the low-contrast valley between
 * black and white so primary buttons always achieve >= 4.5:1 WCAG AA legibility.
 */
function ensureButtonFillContrast(
  bgHex: string,
  darkInk = '#18181F',
  lightInk = '#FFFFFF',
  minContrast = 4.55
): {bg: string; fg: string} {
  const darkC = contrastRatio(bgHex, darkInk);
  const lightC = contrastRatio(bgHex, lightInk);
  if (Math.max(darkC, lightC) >= minContrast) {
    return {bg: bgHex, fg: darkC >= lightC ? darkInk : lightInk};
  }
  const preferDarkText = darkC >= lightC;
  const fg = preferDarkText ? darkInk : lightInk;
  const nudgeTarget = preferDarkText ? '#FFFFFF' : '#0E0D14';
  for (let step = 1; step <= 14; step++) {
    const candidate = mixHex(bgHex, nudgeTarget, step / 20);
    if (contrastRatio(candidate, fg) >= minContrast) {
      return {bg: candidate, fg};
    }
  }
  return {bg: bgHex, fg};
}

/**
 * Adjusts an accent hex so text rendered in it achieves at least minContrast on the target surface.
 */
function ensureContrastOnSurface(
  hex: string,
  surfaceHex: string,
  direction: 'darken' | 'lighten',
  minContrast = 4.6
): string {
  if (contrastRatio(hex, surfaceHex) >= minContrast) return hex;
  const target = direction === 'darken' ? '#14131D' : '#F4F4F8';
  let candidate = hex;
  for (let step = 1; step <= 14; step++) {
    candidate = mixHex(hex, target, step / 15);
    if (contrastRatio(candidate, surfaceHex) >= minContrast) return candidate;
  }
  return target;
}

export interface ComputedAccentPalette {
  primary: string;
  primaryHover: string;
  primaryForeground: string;
  brandInk: string;
  brandInkHover: string;
  brandTrack: string;
  accent: string;
  accentForeground: string;
  heroSurface: string;
  heroBorder: string;
  ring: string;
  chart1: string;
}

export function computeAccentPalette(hexInput: string, isDark: boolean): ComputedAccentPalette {
  const hex = normalizeHexColor(hexInput);
  const lum = relativeLuminance(hex);
  const isLightSwatch = lum > 0.42;

  if (isDark) {
    // Grounded, calm dark accents sitting cleanly over #0B0B0D / #141417 / #1B1B20
    const rawPrimary = isLightSwatch
      ? mixHex(hex, '#FFFFFF', 0.04)
      : lum < 0.08
        ? mixHex(hex, '#FFFFFF', 0.56)
        : mixHex(hex, '#FFFFFF', 0.34);
    const {bg: primary, fg: primaryForeground} = ensureButtonFillContrast(rawPrimary, '#141417', '#FFFFFF');
    const primaryHover = mixHex(primary, '#FFFFFF', 0.12);
    const brandInk = ensureContrastOnSurface(primary, '#141417', 'lighten', 4.8);
    const brandInkHover = mixHex(brandInk, '#FFFFFF', 0.18);
    const accent = mixHex(hex, '#141417', 0.82);
    const accentForeground = ensureContrastOnSurface(brandInk, accent, 'lighten', 4.6);
    const heroSurface = mixHex(primary, '#141417', 0.89);
    const heroBorder = mixHex(primary, '#26262C', 0.72);

    return {
      primary,
      primaryHover,
      primaryForeground,
      brandInk,
      brandInkHover,
      brandTrack: primary,
      accent,
      accentForeground,
      heroSurface,
      heroBorder,
      ring: primary,
      chart1: brandInk,
    };
  }

  // Light Mode: calm matte fills on #F8F8FC / #FFFFFF
  const {bg: primary, fg: primaryForeground} = ensureButtonFillContrast(hex, '#1E1D26', '#FFFFFF');
  const primaryHover = isLightSwatch ? mixHex(primary, '#1E1D26', 0.08) : mixHex(primary, '#000000', 0.12);
  const brandInk = ensureContrastOnSurface(
    isLightSwatch ? mixHex(hex, '#1E1B33', 0.55) : hex,
    '#FFFFFF',
    'darken',
    4.6
  );
  const brandInkHover = mixHex(brandInk, '#000000', 0.16);
  const brandTrack = isLightSwatch ? mixHex(hex, '#2A254B', 0.42) : hex;
  const accent = isLightSwatch ? mixHex(hex, '#FFFFFF', 0.45) : mixHex(hex, '#FFFFFF', 0.86);
  const accentForeground = ensureContrastOnSurface(brandInk, accent, 'darken', 4.6);
  const heroTop = isLightSwatch ? mixHex(hex, '#FFFFFF', 0.28) : mixHex(hex, '#FFFFFF', 0.8);
  const heroBottom = isLightSwatch ? mixHex(hex, '#FFFFFF', 0.12) : mixHex(hex, '#FFFFFF', 0.72);
  const heroBorder = isLightSwatch ? mixHex(hex, '#1E1D26', 0.08) : mixHex(hex, '#FFFFFF', 0.56);

  return {
    primary,
    primaryHover,
    primaryForeground,
    brandInk,
    brandInkHover,
    brandTrack,
    accent,
    accentForeground,
    heroSurface: `linear-gradient(180deg, ${heroTop} 0%, ${heroBottom} 100%)`,
    heroBorder,
    ring: brandTrack,
    chart1: brandTrack,
  };
}

export function getInitialAccentColor(): string {
  if (typeof window === 'undefined') return DEFAULT_ACCENT_HEX;
  try {
    const saved = window.localStorage.getItem(LOCAL_ACCENT_KEY);
    return saved ? normalizeHexColor(saved) : DEFAULT_ACCENT_HEX;
  } catch {
    return DEFAULT_ACCENT_HEX;
  }
}

export function applyAccentColorToRoot(hexInput: string | undefined, isDark: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const hex = normalizeHexColor(hexInput);

  if (hex === DEFAULT_ACCENT_HEX || LEGACY_DEFAULT_ACCENT_HEXES.has(hex)) {
    const props = [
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
    ];
    for (const p of props) root.style.removeProperty(p);
    return;
  }

  const p = computeAccentPalette(hex, isDark);
  root.style.setProperty('--primary', p.primary);
  root.style.setProperty('--primary-hover', p.primaryHover);
  root.style.setProperty('--primary-foreground', p.primaryForeground);
  root.style.setProperty('--brand-ink', p.brandInk);
  root.style.setProperty('--brand-ink-hover', p.brandInkHover);
  root.style.setProperty('--brand-track', p.brandTrack);
  root.style.setProperty('--accent', p.accent);
  root.style.setProperty('--accent-foreground', p.accentForeground);
  root.style.setProperty('--hero-surface', p.heroSurface);
  root.style.setProperty('--hero-border', p.heroBorder);
  root.style.setProperty('--ring', p.ring);
  root.style.setProperty('--chart-1', p.chart1);
}
