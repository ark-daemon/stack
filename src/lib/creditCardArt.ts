export type CardNetwork = 'visa' | 'mastercard' | 'amex' | 'jcb' | 'none';
export type CardMotif =
  | 'amore-ribbon'
  | 'platinum-arcs'
  | 'ub-chevron'
  | 'bdo-wave'
  | 'amex-frame'
  | 'metro-lattice'
  | 'rcbc-hexagon'
  | 'sb-wave'
  | 'maya-edge'
  | 'hsbc-prism'
  | 'apple-titanium'
  | 'sapphire-prism'
  | 'gold-brushed'
  | 'atome-volt'
  | 'ew-wing'
  | 'wise-mesh'
  | 'stakd-obsidian';

export interface CreditCardArtSpec {
  id: string;
  label: string;
  issuer: string;
  tier?: string;
  network: CardNetwork;
  motif: CardMotif;
  /** CSS background gradient string */
  background: string;
  /** Accent color used inside SVG motif */
  accent: string;
  /** Secondary accent color */
  accent2: string;
  /** Light card faces (e.g. Apple Card, BPI Amore Platinum, Wise) use dark ink */
  ink: 'light' | 'dark';
  chipTone: 'gold' | 'silver' | 'obsidian';
  /** Optional local logo asset under /logos/*.webp */
  logoPath?: string;
  /** Auto-match keywords (all tokens in a matcher entry must appear in issuer+name) */
  matchers: string[][];
}

export const CREDIT_CARD_ART_CATALOG: CreditCardArtSpec[] = [
  // ─── BPI ───
  {
    id: 'bpi-amore-cashback',
    label: 'BPI Amore Cashback',
    issuer: 'BPI',
    tier: 'AMORE CASHBACK',
    network: 'visa',
    motif: 'amore-ribbon',
    background: 'linear-gradient(135deg, #9E1B32 0%, #7B1124 48%, #470814 100%)',
    accent: '#F59E0B',
    accent2: '#FDE68A',
    ink: 'light',
    chipTone: 'gold',
    logoPath: '/logos/bpi.webp',
    matchers: [
      ['bpi', 'amore', 'cashback'],
      ['amore', 'cashback'],
      ['bpi', 'amore'],
    ],
  },
  {
    id: 'bpi-amore-platinum',
    label: 'BPI Amore Platinum',
    issuer: 'BPI',
    tier: 'AMORE PLATINUM',
    network: 'visa',
    motif: 'platinum-arcs',
    background: 'linear-gradient(135deg, #E8E3DA 0%, #CFC7BA 52%, #ABA192 100%)',
    accent: '#8C1D35',
    accent2: '#FFFFFF',
    ink: 'dark',
    chipTone: 'silver',
    logoPath: '/logos/bpi.webp',
    matchers: [
      ['bpi', 'amore', 'platinum'],
      ['amore', 'platinum'],
    ],
  },
  {
    id: 'bpi-signature',
    label: 'BPI Visa Signature',
    issuer: 'BPI',
    tier: 'SIGNATURE',
    network: 'visa',
    motif: 'gold-brushed',
    background: 'linear-gradient(135deg, #222026 0%, #141318 55%, #0A090C 100%)',
    accent: '#D4AF37',
    accent2: '#F6E299',
    ink: 'light',
    chipTone: 'gold',
    logoPath: '/logos/bpi.webp',
    matchers: [['bpi', 'signature']],
  },
  {
    id: 'bpi-gold',
    label: 'BPI Gold Rewards',
    issuer: 'BPI',
    tier: 'GOLD REWARDS',
    network: 'mastercard',
    motif: 'gold-brushed',
    background: 'linear-gradient(135deg, #C9A24B 0%, #9E7828 52%, #6E5015 100%)',
    accent: '#FFF2C2',
    accent2: '#7A1C2E',
    ink: 'light',
    chipTone: 'gold',
    logoPath: '/logos/bpi.webp',
    matchers: [['bpi', 'gold']],
  },
  {
    id: 'bpi-rewards',
    label: 'BPI Rewards Blue',
    issuer: 'BPI',
    tier: 'REWARDS',
    network: 'mastercard',
    motif: 'amore-ribbon',
    background: 'linear-gradient(135deg, #1E3A8A 0%, #172554 55%, #0C1433 100%)',
    accent: '#60A5FA',
    accent2: '#B91C1C',
    ink: 'light',
    chipTone: 'silver',
    logoPath: '/logos/bpi.webp',
    matchers: [['bpi']],
  },

  // ─── UNIONBANK ───
  {
    id: 'ub-rewards-visa',
    label: 'UnionBank Rewards Platinum',
    issuer: 'UnionBank',
    tier: 'REWARDS PLATINUM',
    network: 'visa',
    motif: 'ub-chevron',
    background: 'linear-gradient(135deg, #27252B 0%, #18171B 56%, #0E0D10 100%)',
    accent: '#FF7A00',
    accent2: '#FFB347',
    ink: 'light',
    chipTone: 'silver',
    logoPath: '/logos/unionbank.webp',
    matchers: [
      ['unionbank', 'rewards'],
      ['ub', 'rewards'],
      ['unionbank', 'platinum'],
    ],
  },
  {
    id: 'ub-u-visa',
    label: 'UnionBank U Visa',
    issuer: 'UnionBank',
    tier: 'U PLATINUM',
    network: 'visa',
    motif: 'ub-chevron',
    background: 'linear-gradient(135deg, #F4F4F6 0%, #E2E3E9 55%, #CFD1DC 100%)',
    accent: '#FF6B00',
    accent2: '#1C1B22',
    ink: 'dark',
    chipTone: 'silver',
    logoPath: '/logos/unionbank.webp',
    matchers: [
      ['unionbank', ' u '],
      ['ub', 'u visa'],
      ['u platinum'],
    ],
  },
  {
    id: 'ub-miles-plus',
    label: 'UnionBank Miles+ / Reserve',
    issuer: 'UnionBank',
    tier: 'MILES+ PLATINUM',
    network: 'visa',
    motif: 'ew-wing',
    background: 'linear-gradient(135deg, #0F2544 0%, #0A1930 55%, #060F1E 100%)',
    accent: '#FF8A1F',
    accent2: '#60A5FA',
    ink: 'light',
    chipTone: 'gold',
    logoPath: '/logos/unionbank.webp',
    matchers: [
      ['unionbank', 'miles'],
      ['unionbank', 'reserve'],
      ['unionbank'],
    ],
  },

  // ─── BDO ───
  {
    id: 'bdo-visa-gold',
    label: 'BDO Visa Gold',
    issuer: 'BDO',
    tier: 'GOLD',
    network: 'visa',
    motif: 'bdo-wave',
    background: 'linear-gradient(135deg, #0D3C82 0%, #08285C 52%, #051838 100%)',
    accent: '#F5B82E',
    accent2: '#FDE68A',
    ink: 'light',
    chipTone: 'gold',
    logoPath: '/logos/bdo.webp',
    matchers: [
      ['bdo', 'gold'],
      ['bdo', 'visa'],
    ],
  },
  {
    id: 'bdo-mc-titanium',
    label: 'BDO Titanium / Platinum',
    issuer: 'BDO',
    tier: 'PLATINUM',
    network: 'mastercard',
    motif: 'platinum-arcs',
    background: 'linear-gradient(135deg, #2D3644 0%, #1A212B 54%, #0E1218 100%)',
    accent: '#94A3B8',
    accent2: '#F5B82E',
    ink: 'light',
    chipTone: 'silver',
    logoPath: '/logos/bdo.webp',
    matchers: [
      ['bdo', 'platinum'],
      ['bdo', 'titanium'],
      ['bdo', 'mastercard'],
    ],
  },
  {
    id: 'bdo-amex-cashback',
    label: 'BDO Amex Cashback',
    issuer: 'American Express',
    tier: 'CASHBACK',
    network: 'amex',
    motif: 'amex-frame',
    background: 'linear-gradient(135deg, #0E7490 0%, #075985 52%, #0C4A6E 100%)',
    accent: '#BAE6FD',
    accent2: '#FFFFFF',
    ink: 'light',
    chipTone: 'silver',
    logoPath: '/logos/bdo.webp',
    matchers: [
      ['amex', 'cashback'],
      ['bdo', 'amex'],
      ['american express', 'cashback'],
    ],
  },
  {
    id: 'bdo-amex-platinum',
    label: 'Amex Platinum',
    issuer: 'American Express',
    tier: 'PLATINUM',
    network: 'amex',
    motif: 'amex-frame',
    background: 'linear-gradient(135deg, #DCE1E7 0%, #B8C0CC 52%, #909AA8 100%)',
    accent: '#1E293B',
    accent2: '#FFFFFF',
    ink: 'dark',
    chipTone: 'silver',
    matchers: [
      ['amex', 'platinum'],
      ['american express', 'platinum'],
    ],
  },
  {
    id: 'bdo-jcb-platinum',
    label: 'BDO JCB Platinum',
    issuer: 'BDO',
    tier: 'JCB PLATINUM',
    network: 'jcb',
    motif: 'bdo-wave',
    background: 'linear-gradient(135deg, #163B36 0%, #0E2724 55%, #071614 100%)',
    accent: '#34D399',
    accent2: '#F5B82E',
    ink: 'light',
    chipTone: 'silver',
    logoPath: '/logos/bdo.webp',
    matchers: [['bdo', 'jcb'], ['bdo']],
  },

  // ─── METROBANK ───
  {
    id: 'metrobank-titanium',
    label: 'Metrobank Titanium',
    issuer: 'Metrobank',
    tier: 'TITANIUM',
    network: 'mastercard',
    motif: 'metro-lattice',
    background: 'linear-gradient(135deg, #1D3E8A 0%, #13285C 54%, #0A1738 100%)',
    accent: '#60A5FA',
    accent2: '#93C5FD',
    ink: 'light',
    chipTone: 'silver',
    logoPath: '/logos/metrobank.webp',
    matchers: [
      ['metrobank', 'titanium'],
      ['metrobank', 'rewards'],
    ],
  },
  {
    id: 'metrobank-world',
    label: 'Metrobank World Mastercard',
    issuer: 'Metrobank',
    tier: 'WORLD',
    network: 'mastercard',
    motif: 'metro-lattice',
    background: 'linear-gradient(135deg, #1F222A 0%, #12141A 55%, #08090C 100%)',
    accent: '#CBD5E1',
    accent2: '#3B82F6',
    ink: 'light',
    chipTone: 'silver',
    logoPath: '/logos/metrobank.webp',
    matchers: [
      ['metrobank', 'world'],
      ['metrobank', 'platinum'],
      ['metrobank'],
    ],
  },

  // ─── RCBC ───
  {
    id: 'rcbc-hexagon',
    label: 'RCBC Hexagon Club',
    issuer: 'RCBC',
    tier: 'HEXAGON CLUB',
    network: 'mastercard',
    motif: 'rcbc-hexagon',
    background: 'linear-gradient(135deg, #1E1D21 0%, #111014 55%, #08070A 100%)',
    accent: '#D4AF37',
    accent2: '#F3DC89',
    ink: 'light',
    chipTone: 'gold',
    logoPath: '/logos/rcbc.webp',
    matchers: [['rcbc', 'hexagon'], ['hexagon']],
  },
  {
    id: 'rcbc-black-platinum',
    label: 'RCBC Black / Flex',
    issuer: 'RCBC',
    tier: 'BLACK PLATINUM',
    network: 'mastercard',
    motif: 'rcbc-hexagon',
    background: 'linear-gradient(135deg, #0D4B5A 0%, #09323D 55%, #051D24 100%)',
    accent: '#38BDF8',
    accent2: '#E2E8F0',
    ink: 'light',
    chipTone: 'silver',
    logoPath: '/logos/rcbc.webp',
    matchers: [['rcbc']],
  },

  // ─── SECURITY BANK ───
  {
    id: 'sb-wave',
    label: 'Security Bank Wave',
    issuer: 'Security Bank',
    tier: 'WAVE MASTERCARD',
    network: 'mastercard',
    motif: 'sb-wave',
    background: 'linear-gradient(135deg, #0F5E6E 0%, #0A3F4D 52%, #072833 100%)',
    accent: '#5EEAD4',
    accent2: '#38BDF8',
    ink: 'light',
    chipTone: 'silver',
    logoPath: '/logos/securitybank.webp',
    matchers: [['security', 'wave'], ['wave', 'mastercard']],
  },
  {
    id: 'sb-platinum',
    label: 'Security Bank Platinum',
    issuer: 'Security Bank',
    tier: 'PLATINUM',
    network: 'mastercard',
    motif: 'platinum-arcs',
    background: 'linear-gradient(135deg, #1E293B 0%, #0F172A 55%, #070B14 100%)',
    accent: '#94A3B8',
    accent2: '#38BDF8',
    ink: 'light',
    chipTone: 'silver',
    logoPath: '/logos/securitybank.webp',
    matchers: [['security']],
  },

  // ─── EASTWEST ───
  {
    id: 'ew-jcb-platinum',
    label: 'EastWest JCB / Platinum',
    issuer: 'EastWest',
    tier: 'PLATINUM',
    network: 'jcb',
    motif: 'ew-wing',
    background: 'linear-gradient(135deg, #51256B 0%, #341647 54%, #1C0A28 100%)',
    accent: '#F5B82E',
    accent2: '#C084FC',
    ink: 'light',
    chipTone: 'gold',
    logoPath: '/logos/eastwest.webp',
    matchers: [['eastwest'], ['east west']],
  },

  // ─── DIGITAL & GLOBAL ───
  {
    id: 'maya-black',
    label: 'Maya Black',
    issuer: 'Maya',
    tier: 'BLACK',
    network: 'visa',
    motif: 'maya-edge',
    background: 'linear-gradient(135deg, #1A1D1B 0%, #0F1210 55%, #070807 100%)',
    accent: '#22C55E',
    accent2: '#4ADE80',
    ink: 'light',
    chipTone: 'obsidian',
    logoPath: '/logos/maya.webp',
    matchers: [['maya', 'black']],
  },
  {
    id: 'maya-landers',
    label: 'Maya Landers Cashback',
    issuer: 'Maya',
    tier: 'LANDERS CASHBACK',
    network: 'visa',
    motif: 'maya-edge',
    background: 'linear-gradient(135deg, #0E4429 0%, #082B1A 55%, #04180E 100%)',
    accent: '#84CC16',
    accent2: '#4ADE80',
    ink: 'light',
    chipTone: 'silver',
    logoPath: '/logos/maya.webp',
    matchers: [['maya', 'landers'], ['landers'], ['maya']],
  },
  {
    id: 'atome-card',
    label: 'Atome Card',
    issuer: 'Atome',
    tier: 'ATOME CARD',
    network: 'mastercard',
    motif: 'atome-volt',
    background: 'linear-gradient(135deg, #D9F93B 0%, #BEE826 55%, #95C613 100%)',
    accent: '#14171A',
    accent2: '#FFFFFF',
    ink: 'dark',
    chipTone: 'obsidian',
    logoPath: '/logos/atome.webp',
    matchers: [['atome']],
  },
  {
    id: 'hsbc-live-plus',
    label: 'HSBC Live+ / Red',
    issuer: 'HSBC',
    tier: 'LIVE+',
    network: 'visa',
    motif: 'hsbc-prism',
    background: 'linear-gradient(135deg, #B91C1C 0%, #8C1212 52%, #4A0808 100%)',
    accent: '#FFFFFF',
    accent2: '#FCA5A5',
    ink: 'light',
    chipTone: 'silver',
    matchers: [['hsbc']],
  },
  {
    id: 'apple-card',
    label: 'Apple Card Titanium',
    issuer: 'Apple',
    tier: 'TITANIUM',
    network: 'mastercard',
    motif: 'apple-titanium',
    background: 'linear-gradient(135deg, #FAF9F6 0%, #ECEBE6 52%, #D9D8D2 100%)',
    accent: '#8E8E93',
    accent2: '#FFFFFF',
    ink: 'dark',
    chipTone: 'silver',
    matchers: [['apple card'], ['apple', 'titanium']],
  },
  {
    id: 'chase-sapphire',
    label: 'Chase Sapphire',
    issuer: 'Chase',
    tier: 'SAPPHIRE',
    network: 'visa',
    motif: 'sapphire-prism',
    background: 'linear-gradient(135deg, #1E3A8A 0%, #172554 50%, #091332 100%)',
    accent: '#38BDF8',
    accent2: '#818CF8',
    ink: 'light',
    chipTone: 'silver',
    matchers: [['chase'], ['sapphire']],
  },
  {
    id: 'amex-gold',
    label: 'Amex Gold',
    issuer: 'American Express',
    tier: 'GOLD CARD',
    network: 'amex',
    motif: 'amex-frame',
    background: 'linear-gradient(135deg, #E2BE68 0%, #C49B3E 52%, #9B7523 100%)',
    accent: '#3A2A08',
    accent2: '#FFF6D6',
    ink: 'dark',
    chipTone: 'gold',
    matchers: [['amex', 'gold'], ['american express', 'gold'], ['amex']],
  },
  {
    id: 'wise-card',
    label: 'Wise Card',
    issuer: 'Wise',
    tier: 'MULTI-CURRENCY',
    network: 'visa',
    motif: 'wise-mesh',
    background: 'linear-gradient(135deg, #9FE870 0%, #86DB53 55%, #66C435 100%)',
    accent: '#163300',
    accent2: '#D7F9C2',
    ink: 'dark',
    chipTone: 'silver',
    logoPath: '/logos/wise.webp',
    matchers: [['wise']],
  },
  {
    id: 'stakd-lilac',
    label: 'Stakd Obsidian Lilac',
    issuer: 'Stakd',
    tier: 'SIGNATURE',
    network: 'visa',
    motif: 'stakd-obsidian',
    background: 'linear-gradient(135deg, #322962 0%, #1E1840 54%, #110E24 100%)',
    accent: '#A78BFA',
    accent2: '#E9D5FF',
    ink: 'light',
    chipTone: 'silver',
    matchers: [],
  },
];

export function getCreditCardArtById(artId?: string): CreditCardArtSpec | undefined {
  if (!artId) return undefined;
  return CREDIT_CARD_ART_CATALOG.find((a) => a.id === artId);
}

export function resolveCreditCardArt(params: {
  artId?: string;
  issuer?: string;
  name?: string;
}): CreditCardArtSpec {
  const explicit = getCreditCardArtById(params.artId);
  if (explicit) return explicit;

  const haystack = ` ${(params.issuer || '').toLowerCase()} ${(params.name || '').toLowerCase()} `;
  for (const spec of CREDIT_CARD_ART_CATALOG) {
    for (const tokens of spec.matchers) {
      if (tokens.every((t) => haystack.includes(t))) {
        return spec;
      }
    }
  }
  return CREDIT_CARD_ART_CATALOG[CREDIT_CARD_ART_CATALOG.length - 1];
}

/**
 * Compresses an uploaded card photo/image to ISO ID-1 aspect ratio (640x404)
 * as a lightweight data URL (~25-55 KB) so it syncs cleanly and works offline.
 */
export async function compressCardImageFile(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Invalid image file'));
    image.src = dataUrl;
  });

  const targetW = 640;
  const targetH = 404; // 1.584:1 credit card aspect ratio
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;

  // Center-crop cover fit
  const imgRatio = img.width / Math.max(1, img.height);
  const targetRatio = targetW / targetH;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (imgRatio > targetRatio) {
    sw = img.height * targetRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / targetRatio;
    sy = (img.height - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  // Prefer WebP when supported, fallback to JPEG
  let out = canvas.toDataURL('image/webp', 0.82);
  if (!out.startsWith('data:image/webp') || out.length > 140_000) {
    out = canvas.toDataURL('image/jpeg', 0.8);
  }
  return out;
}
