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

function hexToRgb(hex: string): [number, number, number] {
  const clean = normalizeHexColor(hex).slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

function mixHex(a: string, b: string, weightB: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex(ar + (br - ar) * w, ag + (bg - ag) * w, ab + (bb - ab) * w);
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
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
    // Restore crisp handcrafted default Soft Lilac tokens cleanly
    const props = [
      '--primary',
      '--primary-hover',
      '--primary-foreground',
      '--brand-ink',
      '--brand-ink-hover',
      '--brand-track',
      '--accent',
      '--accent-foreground',
      '--ring',
      '--chart-1',
    ];
    for (const p of props) root.style.removeProperty(p);
    return;
  }

  const lum = relativeLuminance(hex);
  const isLightSwatch = lum > 0.42;

  if (isDark) {
    const darkPrimary = isLightSwatch ? mixHex(hex, '#FFFFFF', 0.08) : mixHex(hex, '#FFFFFF', 0.58);
    const darkHover = mixHex(darkPrimary, '#FFFFFF', 0.14);
    const darkInk = isLightSwatch ? mixHex(hex, '#FFFFFF', 0.18) : mixHex(hex, '#FFFFFF', 0.65);
    const darkSoftBg = mixHex(hex, '#14121F', 0.8);

    root.style.setProperty('--primary', darkPrimary);
    root.style.setProperty('--primary-hover', darkHover);
    root.style.setProperty('--primary-foreground', '#1E1F30');
    root.style.setProperty('--brand-ink', darkInk);
    root.style.setProperty('--brand-ink-hover', mixHex(darkInk, '#FFFFFF', 0.2));
    root.style.setProperty('--brand-track', darkPrimary);
    root.style.setProperty('--accent', darkSoftBg);
    root.style.setProperty('--accent-foreground', darkInk);
    root.style.setProperty('--ring', darkPrimary);
    root.style.setProperty('--chart-1', darkPrimary);
  } else {
    const primary = hex;
    const primaryHover = isLightSwatch ? mixHex(hex, '#1F1F2B', 0.08) : mixHex(hex, '#000000', 0.12);
    const primaryFg = isLightSwatch ? '#252638' : '#FFFFFF';
    const brandInk = isLightSwatch ? mixHex(hex, '#1E1B33', 0.6) : mixHex(hex, '#141224', 0.25);
    const brandTrack = isLightSwatch ? mixHex(hex, '#2A254B', 0.44) : hex;
    const softAccent = isLightSwatch ? mixHex(hex, '#FFFFFF', 0.4) : mixHex(hex, '#FFFFFF', 0.84);

    root.style.setProperty('--primary', primary);
    root.style.setProperty('--primary-hover', primaryHover);
    root.style.setProperty('--primary-foreground', primaryFg);
    root.style.setProperty('--brand-ink', brandInk);
    root.style.setProperty('--brand-ink-hover', mixHex(brandInk, '#000000', 0.18));
    root.style.setProperty('--brand-track', brandTrack);
    root.style.setProperty('--accent', softAccent);
    root.style.setProperty('--accent-foreground', brandInk);
    root.style.setProperty('--ring', brandTrack);
    root.style.setProperty('--chart-1', brandTrack);
  }
}
