import React from 'react';
import {CATEGORY_COLOR_META, type CategoryColor} from '../types/finance';
import {getInitials} from '../lib/format';

export type MerchantBrandId =
  | 'meralco'
  | 'maynilad'
  | 'manilawater'
  | 'pldt'
  | 'converge'
  | 'globe'
  | 'smart'
  | 'dito'
  | 'jollibee'
  | 'mcdonalds'
  | 'grab'
  | 'angkas'
  | 'shopee'
  | 'lazada'
  | 'netflix'
  | 'spotify'
  | 'youtube'
  | 'apple'
  | 'google'
  | 'steam'
  | 'mercurydrug'
  | 'watsons'
  | 'starbucks'
  | 'pickupcoffee'
  | 'chatgpt'
  | 'claude'
  | 'disney';

interface MerchantBrandSpec {
  id: MerchantBrandId;
  label: string;
  patterns: RegExp[];
  bg: string;
  fg: string;
  badgeText?: string;
  subText?: string;
}

const MERCHANT_BRANDS: MerchantBrandSpec[] = [
  {
    id: 'meralco',
    label: 'Meralco',
    patterns: [/\bmeralco\b/],
    bg: '#F97316',
    fg: '#FFFFFF',
  },
  {
    id: 'maynilad',
    label: 'Maynilad',
    patterns: [/\bmaynilad\b/],
    bg: '#0284C7',
    fg: '#FFFFFF',
  },
  {
    id: 'manilawater',
    label: 'Manila Water',
    patterns: [/\bmanila\s*water\b/],
    bg: '#0EA5E9',
    fg: '#FFFFFF',
  },
  {
    id: 'pldt',
    label: 'PLDT',
    patterns: [/\bpldt\b/],
    bg: '#E11D48',
    fg: '#FFFFFF',
    badgeText: 'PLDT',
  },
  {
    id: 'converge',
    label: 'Converge',
    patterns: [/\bconverge\b/],
    bg: '#0F766E',
    fg: '#FFFFFF',
  },
  {
    id: 'globe',
    label: 'Globe',
    patterns: [/\bglobe\b/, /\bgomo\b/],
    bg: '#1D4ED8',
    fg: '#FFFFFF',
  },
  {
    id: 'smart',
    label: 'Smart',
    patterns: [/\bsmart\b(?!\s*watch)/, /\btnt\b/],
    bg: '#15803D',
    fg: '#FFFFFF',
  },
  {
    id: 'dito',
    label: 'DITO',
    patterns: [/\bdito\b/],
    bg: '#DC2626',
    fg: '#FFFFFF',
    badgeText: 'DITO',
  },
  {
    id: 'jollibee',
    label: 'Jollibee',
    patterns: [/\bjollibee\b/, /\bjb\b/],
    bg: '#E11D48',
    fg: '#FFFFFF',
  },
  {
    id: 'mcdonalds',
    label: "McDonald's",
    patterns: [/\bmcdo\b/, /\bmcdonald'?s?\b/],
    bg: '#DC2626',
    fg: '#FACC15',
  },
  {
    id: 'grab',
    label: 'Grab',
    patterns: [/\bgrab\b/, /\bgrabfood\b/, /\bgrabcar\b/, /\bgrabmart\b/],
    bg: '#00B14F',
    fg: '#FFFFFF',
    badgeText: 'Grab',
  },
  {
    id: 'angkas',
    label: 'Angkas',
    patterns: [/\bangkas\b/, /\bmove\s?it\b/, /\bjoyride\b/],
    bg: '#0EA5E9',
    fg: '#FFFFFF',
  },
  {
    id: 'shopee',
    label: 'Shopee',
    patterns: [/\bshopee\b/],
    bg: '#EE4D2D',
    fg: '#FFFFFF',
  },
  {
    id: 'lazada',
    label: 'Lazada',
    patterns: [/\blazada\b/],
    bg: '#0F146D',
    fg: '#FF6B9D',
  },
  {
    id: 'netflix',
    label: 'Netflix',
    patterns: [/\bnetflix\b/],
    bg: '#141414',
    fg: '#E50914',
  },
  {
    id: 'spotify',
    label: 'Spotify',
    patterns: [/\bspotify\b/],
    bg: '#1DB954',
    fg: '#121212',
  },
  {
    id: 'youtube',
    label: 'YouTube',
    patterns: [/\byoutube\b/, /\byt\s*premium\b/],
    bg: '#FF0000',
    fg: '#FFFFFF',
  },
  {
    id: 'apple',
    label: 'Apple',
    patterns: [/\bapple\b/, /\bicloud\b/, /\bapp\s*store\b/],
    bg: '#1F1F2B',
    fg: '#FFFFFF',
  },
  {
    id: 'google',
    label: 'Google',
    patterns: [/\bgoogle\b/, /\bgoogle\s*one\b/, /\bplay\s*store\b/],
    bg: '#FFFFFF',
    fg: '#4285F4',
  },
  {
    id: 'steam',
    label: 'Steam',
    patterns: [/\bsteam\b/],
    bg: '#1B2838',
    fg: '#66C0F4',
  },
  {
    id: 'mercurydrug',
    label: 'Mercury Drug',
    patterns: [/\bmercury\b/, /\bmercury\s*drug\b/],
    bg: '#E11D48',
    fg: '#FFFFFF',
  },
  {
    id: 'watsons',
    label: 'Watsons',
    patterns: [/\bwatsons\b/],
    bg: '#009E9B',
    fg: '#FFFFFF',
  },
  {
    id: 'starbucks',
    label: 'Starbucks',
    patterns: [/\bstarbucks\b/, /\bsbux\b/],
    bg: '#00704A',
    fg: '#FFFFFF',
  },
  {
    id: 'pickupcoffee',
    label: 'Pickup Coffee',
    patterns: [/\bpickup\s*coffee\b/, /\bpickup\b/],
    bg: '#16A34A',
    fg: '#FFFFFF',
  },
  {
    id: 'chatgpt',
    label: 'OpenAI / ChatGPT',
    patterns: [/\bchatgpt\b/, /\bopenai\b/],
    bg: '#111827',
    fg: '#10B981',
  },
  {
    id: 'claude',
    label: 'Claude',
    patterns: [/\bclaude\b/, /\banthropic\b/],
    bg: '#D97757',
    fg: '#FFFFFF',
  },
  {
    id: 'disney',
    label: 'Disney+',
    patterns: [/\bdisney\+?\b/],
    bg: '#0C2D6B',
    fg: '#FFFFFF',
  },
];

export function resolveMerchantBrand(text?: string | null): MerchantBrandId | null {
  const clean = (text ?? '').trim().toLowerCase();
  if (!clean) return null;
  for (const spec of MERCHANT_BRANDS) {
    if (spec.patterns.some((re) => re.test(clean))) {
      return spec.id;
    }
  }
  return null;
}

function renderMerchantSvg(brand: MerchantBrandId): React.ReactNode {
  switch (brand) {
    case 'meralco':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#F97316" />
          <path d="M22.5 8L12 22h7.5l-2 10L28 18h-7.5l2-10z" fill="#FFFFFF" />
        </svg>
      );
    case 'maynilad':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#0284C7" />
          <path d="M20 9c-4.5 6.3-8 10.5-8 14.5a8 8 0 0 0 16 0c0-4-3.5-8.2-8-14.5z" fill="#FFFFFF" />
          <path d="M16.5 23.5c.6 1.9 2.1 3.1 4.2 3.2" stroke="#0284C7" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        </svg>
      );
    case 'manilawater':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#0369A1" />
          <path d="M9 22c3-3 5.5-3 8.5 0s5.5 3 8.5 0 5-3 5-3" stroke="#7DD3FC" strokeWidth="3" strokeLinecap="round" fill="none" />
          <path d="M9 15.5c3-3 5.5-3 8.5 0s5.5 3 8.5 0 5-3 5-3" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" fill="none" />
          <path d="M9 28.5c3-3 5.5-3 8.5 0s5.5 3 8.5 0 5-3 5-3" stroke="#38BDF8" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        </svg>
      );
    case 'pldt':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#E11D48" />
          <polygon points="20,9 30,27 10,27" fill="none" stroke="#FFFFFF" strokeWidth="2.8" strokeLinejoin="round" />
          <circle cx="20" cy="21" r="2.6" fill="#FFFFFF" />
        </svg>
      );
    case 'converge':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#0F766E" />
          <path d="M26 14.5A8.5 8.5 0 1 0 26 25.5" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" fill="none" />
          <circle cx="27" cy="20" r="2.8" fill="#5EEAD4" />
        </svg>
      );
    case 'globe':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#1D4ED8" />
          <circle cx="20" cy="20" r="9.5" fill="none" stroke="#FFFFFF" strokeWidth="2.4" />
          <ellipse cx="20" cy="20" rx="4.5" ry="9.5" fill="none" stroke="#93C5FD" strokeWidth="1.9" />
          <line x1="10.5" y1="20" x2="29.5" y2="20" stroke="#93C5FD" strokeWidth="1.9" />
        </svg>
      );
    case 'smart':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#15803D" />
          <path d="M12 24.5a11 11 0 0 1 16 0" stroke="#86EFAC" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          <path d="M15.5 21a6.5 6.5 0 0 1 9 0" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          <circle cx="20" cy="27.5" r="2.5" fill="#FDE047" />
        </svg>
      );
    case 'dito':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#DC2626" />
          <text x="20" y="24" textAnchor="middle" fill="#FFFFFF" fontFamily="Lexend, Figtree, sans-serif" fontWeight="800" fontSize="11">DITO</text>
        </svg>
      );
    case 'jollibee':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#E11D48" />
          <circle cx="20" cy="22" r="9" fill="#FFFFFF" />
          <path d="M15 14c1.5-3 8.5-3 10 0" stroke="#FACC15" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          <circle cx="17" cy="20.5" r="1.4" fill="#141224" />
          <circle cx="23" cy="20.5" r="1.4" fill="#141224" />
          <path d="M16.5 24.5c1.8 2 5.2 2 7 0" stroke="#E11D48" strokeWidth="2" strokeLinecap="round" fill="none" />
        </svg>
      );
    case 'mcdonalds':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#DA291C" />
          <path d="M10.5 29V16.5c0-4.2 4.5-4.2 4.5 0V24m0-7.5c0-4.2 4.5-4.2 4.5 0V29m0-12.5c0-4.2 4.5-4.2 4.5 0V24" stroke="#FFC72C" strokeWidth="3.2" strokeLinecap="round" fill="none" transform="translate(2.5 0)" />
        </svg>
      );
    case 'grab':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#00B14F" />
          <text x="20" y="24.5" textAnchor="middle" fill="#FFFFFF" fontFamily="Lexend, Figtree, sans-serif" fontWeight="800" fontSize="11.5">Grab</text>
        </svg>
      );
    case 'angkas':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#0284C7" />
          <path d="M13 28l7-17 7 17m-11.5-5.5h9" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
    case 'shopee':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#EE4D2D" />
          <rect x="11" y="14" width="18" height="16" rx="3" fill="none" stroke="#FFFFFF" strokeWidth="2.4" />
          <path d="M16 14v-1.5a4 4 0 0 1 8 0V14" fill="none" stroke="#FFFFFF" strokeWidth="2.2" />
          <text x="20" y="25.5" textAnchor="middle" fill="#FFFFFF" fontFamily="Lexend, sans-serif" fontWeight="800" fontSize="10.5">S</text>
        </svg>
      );
    case 'lazada':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#0F146D" />
          <path d="M20 29l-8.5-7a5.5 5.5 0 0 1 8.5-6.8A5.5 5.5 0 0 1 28.5 22L20 29z" fill="#FF6B9D" />
        </svg>
      );
    case 'netflix':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#141414" />
          <path d="M13 30V10h4l6 12.5V10h4v20h-4l-6-12.5V30h-4z" fill="#E50914" />
        </svg>
      );
    case 'spotify':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#1DB954" />
          <path d="M11 16.5c5.8-1.6 12.6-1.2 18 1.4" stroke="#111111" strokeWidth="2.8" strokeLinecap="round" fill="none" />
          <path d="M12.5 21.5c4.8-1.2 10.3-.9 14.8 1.2" stroke="#111111" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <path d="M14.2 26c3.7-.9 8-.6 11.5.9" stroke="#111111" strokeWidth="2.1" strokeLinecap="round" fill="none" />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#FF0000" />
          <polygon points="16.5,13 28,20 16.5,27" fill="#FFFFFF" />
        </svg>
      );
    case 'apple':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#1F1F2B" />
          <path d="M24.2 20.6c0-2.5 2-3.7 2.1-3.8-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-2-.9-3.2-.8-1.7 0-3.2 1-4 2.5-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3.1 2.4 1.2 0 1.7-.8 3.2-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.7-1-2.7-3.9z" fill="#FFFFFF" />
          <path d="M21.8 13.4c.7-.8 1.1-2 1-3.1-1 0-2.1.7-2.8 1.5-.6.7-1.1 1.9-1 3 1.1.1 2.2-.5 2.8-1.4z" fill="#FFFFFF" />
        </svg>
      );
    case 'google':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#FFFFFF" />
          <path d="M29.6 20.2c0-.7-.1-1.4-.2-2H20v3.9h5.4c-.2 1.2-.9 2.3-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.4z" fill="#4285F4" />
          <path d="M20 30c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.9-1.8-5.7-4.2H11v2.6C12.6 27.8 16 30 20 30z" fill="#34A853" />
          <path d="M14.3 21.9c-.2-.6-.3-1.2-.3-1.9s.1-1.3.3-1.9v-2.6H11c-.7 1.4-1.1 2.9-1.1 4.5s.4 3.1 1.1 4.5l3.3-2.6z" fill="#FBBC05" />
          <path d="M20 13.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9C25 10.9 22.7 10 20 10c-4 0-7.4 2.2-9 5.5l3.3 2.6c.8-2.4 3.1-4.2 5.7-4.2z" fill="#EA4335" />
        </svg>
      );
    case 'steam':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#1B2838" />
          <circle cx="24.5" cy="16" r="5" fill="none" stroke="#66C0F4" strokeWidth="2.5" />
          <circle cx="24.5" cy="16" r="2" fill="#FFFFFF" />
          <circle cx="15" cy="25.5" r="3.4" fill="none" stroke="#66C0F4" strokeWidth="2.2" />
          <line x1="17.5" y1="23" x2="21.5" y2="19.5" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    case 'mercurydrug':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#E11D48" />
          <rect x="17" y="10" width="6" height="20" rx="1.5" fill="#FFFFFF" />
          <rect x="10" y="17" width="20" height="6" rx="1.5" fill="#FFFFFF" />
        </svg>
      );
    case 'watsons':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#009E9B" />
          <text x="20" y="25.5" textAnchor="middle" fill="#FFFFFF" fontFamily="Lexend, Figtree, sans-serif" fontWeight="800" fontSize="15">W</text>
        </svg>
      );
    case 'starbucks':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#00704A" />
          <circle cx="20" cy="20" r="9.5" fill="none" stroke="#FFFFFF" strokeWidth="2.2" />
          <polygon points="20,12 22.3,17.2 28,17.7 23.6,21.3 25,26.8 20,23.8 15,26.8 16.4,21.3 12,17.7 17.7,17.2" fill="#FFFFFF" />
        </svg>
      );
    case 'pickupcoffee':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#16A34A" />
          <path d="M13 15h11v9a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5v-9z" fill="#FFFFFF" />
          <path d="M24 17h2.5a2.5 2.5 0 0 1 0 5H24" fill="none" stroke="#FFFFFF" strokeWidth="2.2" />
        </svg>
      );
    case 'chatgpt':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#111827" />
          <circle cx="20" cy="20" r="8.5" fill="none" stroke="#10B981" strokeWidth="2.6" />
          <circle cx="20" cy="20" r="3.2" fill="#10B981" />
        </svg>
      );
    case 'claude':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#D97757" />
          <path d="M20 10v20M10 20h20M13 13l14 14M27 13L13 27" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'disney':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#0C2D6B" />
          <path d="M12 22c3-5.5 13-6 17-1.5" stroke="#60A5FA" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <text x="20" y="27.5" textAnchor="middle" fill="#FFFFFF" fontFamily="Lexend, sans-serif" fontWeight="800" fontSize="11">D+</text>
        </svg>
      );
  }
}

export interface MerchantLogoProps {
  name?: string | null;
  color?: CategoryColor;
  size?: 'xs' | 'sm' | 'md';
  /** When false, returns null for unrecognized merchants so callers can keep a category icon/emoji. */
  showMonogramFallback?: boolean;
  className?: string;
}

const MERCHANT_SIZE: Record<NonNullable<MerchantLogoProps['size']>, {box: string; text: string}> = {
  xs: {box: 'h-6 w-6 rounded-lg', text: 'text-[10px]'},
  sm: {box: 'h-9 w-9 rounded-xl', text: 'text-xs'},
  md: {box: 'h-10 w-10 rounded-2xl', text: 'text-xs'},
};

export const MerchantLogo: React.FC<MerchantLogoProps> = ({
  name,
  color = 'indigo',
  size = 'sm',
  showMonogramFallback = false,
  className = '',
}) => {
  const brand = resolveMerchantBrand(name);
  const dims = MERCHANT_SIZE[size];

  if (brand) {
    return (
      <span
        data-merchant-brand={brand}
        className={`icon-squircle relative inline-flex shrink-0 items-center justify-center overflow-hidden select-none ring-1 ring-inset ring-[#15102A]/[0.08] dark:ring-white/[0.12] ${dims.box} ${className}`}
      >
        {renderMerchantSvg(brand)}
      </span>
    );
  }

  if (!showMonogramFallback || !name?.trim()) return null;

  const tone = CATEGORY_COLOR_META[color] ?? CATEGORY_COLOR_META.indigo;
  return (
    <span
      className={`icon-squircle inline-flex shrink-0 items-center justify-center font-bold uppercase tracking-tight select-none ${dims.box} ${dims.text} ${tone.bg} ${tone.text} ${className}`}
    >
      {getInitials(name)}
    </span>
  );
};
