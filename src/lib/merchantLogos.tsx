import React, {useState} from 'react';
import {resolveCatalogMerchant} from './merchantCatalog';
import {CategoryIcon} from '../components/CategoryIcon';
import {
  CATEGORY_COLOR_META,
  type CategoryColor,
  type CategoryIconKey,
} from '../types/finance';
import {getInitials} from './format';

export type MerchantBrandId =
  // Food & Fast Food
  | 'jollibee'
  | 'mcdonalds'
  | 'kfc'
  | 'chowking'
  | 'manginasal'
  | 'greenwich'
  | 'shakeys'
  | 'pizzahut'
  | 'burgerking'
  | 'popeyes'
  | 'bonchon'
  | '24chicken'
  // Coffee
  | 'starbucks'
  | 'pickupcoffee'
  | 'zuscoffee'
  | 'dunkin'
  | 'timhortons'
  | 'boscoffee'
  // Rides & Delivery
  | 'grab'
  | 'grabfood'
  | 'foodpanda'
  | 'angkas'
  | 'moveit'
  | 'joyride'
  | 'indrive'
  | 'lalamove'
  // Fuel
  | 'petron'
  | 'shell'
  | 'caltex'
  | 'unioil'
  | 'cleanfuel'
  // Utilities & Telcos
  | 'meralco'
  | 'maynilad'
  | 'manilawater'
  | 'pldt'
  | 'converge'
  | 'globe'
  | 'smart'
  | 'dito'
  | 'gomo'
  // E-Commerce, Retail & Groceries
  | 'shopee'
  | 'lazada'
  | 'tiktokshop'
  | 'shein'
  | 'uniqlo'
  | 'sm'
  | 'puregold'
  | 'robinsons'
  | 'snr'
  | 'landers'
  | 'dali'
  | 'alfamart'
  | '7eleven'
  | 'lawson'
  | 'unclejohns'
  // Pharmacy
  | 'mercurydrug'
  | 'watsons'
  // Streaming, AI, Tech & Gaming
  | 'netflix'
  | 'spotify'
  | 'youtube'
  | 'disney'
  | 'apple'
  | 'google'
  | 'chatgpt'
  | 'claude'
  | 'vercel'
  | 'supabase'
  | 'steam'
  | 'playstation'
  | 'valorant'
  // Travel
  | 'cebupacific'
  | 'pal'
  | 'airasia'
  | 'agoda'
  | 'airbnb'
  | 'klook'
  // PH Banks & Wallets
  | 'gcash'
  | 'maya'
  | 'gotyme'
  | 'bpi'
  | 'bdo'
  | 'unionbank'
  | 'metrobank'
  | 'seabank'
  | 'maribank'
  | 'amazon'
  | 'ikea'
  | 'nike'
  | 'github'
  | 'figma'
  | 'notion'
  | 'adobe'
  | 'microsoft'
  | 'canva'
  | 'xbox'
  | 'nintendo'
  | 'booking'
  | 'uber'
  | 'wise'
  | 'paypal'
  | 'payoneer'
  | 'stripe'
  | 'deel'
  | 'oona'
  | 'aia'
  | 'inlife'
  | 'sunlife'
  | 'prulife'
  | 'maxicare';

interface StyledBadgeSpec {
  bg: string;
  fg: string;
  accent?: string;
  text: string;
  fontSize?: number;
}

/**
 * Compact styled brand badge metadata for merchants rendered as crisp typographic/geometric vector marks.
 */
const STYLED_BADGE_MAP: Partial<Record<MerchantBrandId, StyledBadgeSpec>> = {
  kfc: {bg: '#C8102E', fg: '#FFFFFF', accent: '#1E1D26', text: 'KFC', fontSize: 12.5},
  chowking: {bg: '#D91E2A', fg: '#FACC15', text: 'CK', fontSize: 14},
  manginasal: {bg: '#15803D', fg: '#FACC15', text: 'MI', fontSize: 13.5},
  greenwich: {bg: '#166534', fg: '#FFFFFF', accent: '#FACC15', text: 'GW', fontSize: 12.5},
  shakeys: {bg: '#B91C1C', fg: '#FDE047', text: "S'", fontSize: 15},
  pizzahut: {bg: '#C8102E', fg: '#FFFFFF', accent: '#FACC15', text: 'PH', fontSize: 13},
  burgerking: {bg: '#F59E0B', fg: '#7C2D12', accent: '#DC2626', text: 'BK', fontSize: 14},
  popeyes: {bg: '#EA580C', fg: '#FFFFFF', text: 'P', fontSize: 17},
  bonchon: {bg: '#991B1B', fg: '#FFFFFF', text: 'BC', fontSize: 13},
  '24chicken': {bg: '#E11D48', fg: '#FEF08A', text: '24', fontSize: 14.5},
  zuscoffee: {bg: '#1D3557', fg: '#FFFFFF', accent: '#60A5FA', text: 'ZUS', fontSize: 11.5},
  dunkin: {bg: '#F97316', fg: '#FFFFFF', accent: '#EC4899', text: 'DD', fontSize: 13.5},
  timhortons: {bg: '#B91C1C', fg: '#FFFFFF', text: 'TH', fontSize: 13},
  boscoffee: {bg: '#78350F', fg: '#FEF3C7', text: "Bo's", fontSize: 11.5},
  grabfood: {bg: '#00B14F', fg: '#FFFFFF', accent: '#DCFCE7', text: 'GF', fontSize: 13.5},
  foodpanda: {bg: '#D70F64', fg: '#FFFFFF', text: 'fp', fontSize: 15},
  moveit: {bg: '#DC2626', fg: '#FFFFFF', text: 'MI', fontSize: 13.5},
  joyride: {bg: '#1D4ED8', fg: '#FFFFFF', accent: '#38BDF8', text: 'JR', fontSize: 13.5},
  indrive: {bg: '#A3E635', fg: '#141224', text: 'inD', fontSize: 11.5},
  lalamove: {bg: '#F97316', fg: '#FFFFFF', text: 'LL', fontSize: 13.5},
  petron: {bg: '#1E3A8A', fg: '#FFFFFF', accent: '#EF4444', text: 'P', fontSize: 16},
  shell: {bg: '#FACC15', fg: '#DC2626', text: 'S', fontSize: 16},
  caltex: {bg: '#DC2626', fg: '#FFFFFF', accent: '#14B8A6', text: '★', fontSize: 17},
  unioil: {bg: '#047857', fg: '#FFFFFF', accent: '#FACC15', text: 'UO', fontSize: 13},
  cleanfuel: {bg: '#0284C7', fg: '#FFFFFF', accent: '#34D399', text: 'CF', fontSize: 13},
  gomo: {bg: '#EC4899', fg: '#FFFFFF', text: 'GOMO', fontSize: 9.5},
  tiktokshop: {bg: '#111827', fg: '#FFFFFF', accent: '#25F4EE', text: 'TT', fontSize: 13.5},
  shein: {bg: '#18181B', fg: '#FFFFFF', text: 'S', fontSize: 16.5},
  uniqlo: {bg: '#E60012', fg: '#FFFFFF', text: 'UQ', fontSize: 13},
  sm: {bg: '#1D4ED8', fg: '#FFFFFF', text: 'SM', fontSize: 14},
  puregold: {bg: '#15803D', fg: '#FDE047', text: 'PG', fontSize: 13.5},
  robinsons: {bg: '#BE123C', fg: '#FFFFFF', text: 'R', fontSize: 16},
  snr: {bg: '#1E3A8A', fg: '#FACC15', text: 'S&R', fontSize: 11.5},
  landers: {bg: '#1F2937', fg: '#FBBF24', text: 'L', fontSize: 16},
  dali: {bg: '#D91E2A', fg: '#FEF08A', text: 'DALI', fontSize: 10},
  alfamart: {bg: '#DC2626', fg: '#FFFFFF', accent: '#FACC15', text: 'Alfa', fontSize: 10.5},
  '7eleven': {bg: '#047857', fg: '#FFFFFF', accent: '#F97316', text: '7·11', fontSize: 11},
  lawson: {bg: '#0284C7', fg: '#FFFFFF', text: 'L', fontSize: 16},
  unclejohns: {bg: '#EA580C', fg: '#FFFFFF', accent: '#1D4ED8', text: 'UJ', fontSize: 13.5},
  vercel: {bg: '#0F111A', fg: '#FFFFFF', text: '▲', fontSize: 15},
  supabase: {bg: '#1C1C1C', fg: '#3ECF8E', text: '⚡', fontSize: 15},
  playstation: {bg: '#003791', fg: '#FFFFFF', text: 'PS', fontSize: 13.5},
  valorant: {bg: '#FF4655', fg: '#FFFFFF', text: 'V', fontSize: 16},
  cebupacific: {bg: '#FACC15', fg: '#0F172A', accent: '#0EA5E9', text: 'CEB', fontSize: 11},
  pal: {bg: '#1E3A8A', fg: '#FFFFFF', accent: '#EF4444', text: 'PAL', fontSize: 11.5},
  airasia: {bg: '#E11D48', fg: '#FFFFFF', text: 'AA', fontSize: 13.5},
  agoda: {bg: '#1E293B', fg: '#FFFFFF', accent: '#38BDF8', text: 'ag', fontSize: 14},
  airbnb: {bg: '#FF385C', fg: '#FFFFFF', text: 'ab', fontSize: 13.5},
  klook: {bg: '#FF5B00', fg: '#FFFFFF', text: 'KL', fontSize: 13},
  gcash: {bg: '#007DFE', fg: '#FFFFFF', text: 'G', fontSize: 16.5},
  maya: {bg: '#111827', fg: '#22C55E', text: 'maya', fontSize: 10},
  gotyme: {bg: '#0F172A', fg: '#2DD4BF', text: 'GT', fontSize: 13.5},
  bpi: {bg: '#991B1B', fg: '#FFFFFF', text: 'BPI', fontSize: 11.5},
  bdo: {bg: '#1D4ED8', fg: '#FACC15', text: 'BDO', fontSize: 11},
  unionbank: {bg: '#EA580C', fg: '#FFFFFF', text: 'UB', fontSize: 13.5},
  metrobank: {bg: '#1E40AF', fg: '#FFFFFF', text: 'MB', fontSize: 13},
  seabank: {bg: '#EA580C', fg: '#FFFFFF', text: 'MB', fontSize: 13.5},
  amazon: {bg: '#131921', fg: '#FFFFFF', accent: '#FF9900', text: 'a', fontSize: 18},
  ikea: {bg: '#0051BA', fg: '#FFDA1A', text: 'IKEA', fontSize: 10.5},
  nike: {bg: '#111111', fg: '#FFFFFF', text: 'NIKE', fontSize: 10},
  github: {bg: '#181717', fg: '#FFFFFF', text: 'GH', fontSize: 13.5},
  figma: {bg: '#1E1E1E', fg: '#FFFFFF', accent: '#A259FF', text: 'Fg', fontSize: 14},
  notion: {bg: '#191919', fg: '#FFFFFF', text: 'N', fontSize: 16.5},
  adobe: {bg: '#FF0000', fg: '#FFFFFF', text: 'A', fontSize: 17},
  microsoft: {bg: '#0078D4', fg: '#FFFFFF', accent: '#50E6FF', text: '365', fontSize: 11.5},
  canva: {bg: '#00C4CC', fg: '#FFFFFF', accent: '#7D2AE8', text: 'C', fontSize: 17},
  xbox: {bg: '#107C10', fg: '#FFFFFF', text: 'XB', fontSize: 13.5},
  nintendo: {bg: '#E60012', fg: '#FFFFFF', text: 'NS', fontSize: 13.5},
  booking: {bg: '#003580', fg: '#FFFFFF', accent: '#009FE3', text: 'B.', fontSize: 15},
  uber: {bg: '#09090B', fg: '#FFFFFF', text: 'Uber', fontSize: 10.5},
  wise: {bg: '#9FE870', fg: '#163300', text: 'W', fontSize: 17},
  paypal: {bg: '#003087', fg: '#FFFFFF', accent: '#009CDE', text: 'PP', fontSize: 13.5},
  payoneer: {bg: '#FF4800', fg: '#FFFFFF', accent: '#FDE047', text: 'PY', fontSize: 13.5},
  stripe: {bg: '#635BFF', fg: '#FFFFFF', text: 'S', fontSize: 17},
  deel: {bg: '#15357A', fg: '#FFFFFF', accent: '#60A5FA', text: 'deel', fontSize: 11},
  oona: {bg: '#E11D48', fg: '#FFFFFF', accent: '#FDA4AF', text: 'oo', fontSize: 15},
  aia: {bg: '#D31145', fg: '#FFFFFF', text: 'AIA', fontSize: 12},
  inlife: {bg: '#004B87', fg: '#FFFFFF', accent: '#FACC15', text: 'InL', fontSize: 12},
  sunlife: {bg: '#FFCB05', fg: '#003946', accent: '#FFFFFF', text: 'SUN', fontSize: 11.5},
  prulife: {bg: '#ED1B2E', fg: '#FFFFFF', text: 'PRU', fontSize: 12},
  maxicare: {bg: '#0055A5', fg: '#FFFFFF', accent: '#7AC143', text: 'MX', fontSize: 13.5},
};

const KNOWN_LOCAL_BRANDS = new Set<string>([
  'meralco',
  'maynilad',
  'manilawater',
  'pldt',
  'converge',
  'globe',
  'smart',
  'dito',
  'jollibee',
  'mcdonalds',
  'grab',
  'angkas',
  'shopee',
  'lazada',
  'netflix',
  'spotify',
  'youtube',
  'apple',
  'google',
  'steam',
  'mercurydrug',
  'watsons',
  'starbucks',
  'pickupcoffee',
  'chatgpt',
  'claude',
  'disney',
  'maribank',
  ...Object.keys(STYLED_BADGE_MAP),
]);

// Session-wide memory cache of CDN logo URLs that failed to load (prevents retries & layout shift)
const failedCdnLogoUrls = new Set<string>();

export interface ResolvedMerchantLogo {
  layer: 'local' | 'cdn' | 'none';
  brandId?: MerchantBrandId;
  cdnUrl?: string;
  domain?: string;
  label?: string;
}

/**
 * Layer 2 optional CDN URL resolver (only active when an env client key is configured).
 */
export function getMerchantCdnLogoUrl(domain?: string): string | null {
  if (!domain) return null;
  const env = (import.meta as unknown as {env?: Record<string, string | undefined>}).env;
  const brandfetchId = env?.VITE_BRANDFETCH_CLIENT_ID?.trim();
  if (brandfetchId) {
    return `https://cdn.brandfetch.io/${encodeURIComponent(domain)}/w/128/h/128/fallback/404/icon?c=${encodeURIComponent(brandfetchId)}`;
  }
  const logoDevKey = env?.VITE_LOGO_DEV_KEY?.trim();
  if (logoDevKey) {
    return `https://img.logo.dev/${encodeURIComponent(domain)}?token=${encodeURIComponent(logoDevKey)}&size=128&format=png`;
  }
  return null;
}

/**
 * Layer 1 check: returns local bundled brand ID if matched in our offline-safe registry.
 */
export function resolveMerchantBrand(text?: string | null): MerchantBrandId | null {
  const entry = resolveCatalogMerchant(text);
  if (entry?.brandId && KNOWN_LOCAL_BRANDS.has(entry.brandId)) {
    return entry.brandId as MerchantBrandId;
  }
  return null;
}

/**
 * Full 3-layer resolver: Layer 1 (local SVG) -> Layer 2 (optional CDN if env key present & not failed) -> Layer 3 ('none').
 */
export function resolveMerchantLogoSpec(text?: string | null): ResolvedMerchantLogo {
  const entry = resolveCatalogMerchant(text);
  if (!entry) return {layer: 'none'};

  if (entry.brandId && KNOWN_LOCAL_BRANDS.has(entry.brandId)) {
    return {
      layer: 'local',
      brandId: entry.brandId as MerchantBrandId,
      domain: entry.domain,
      label: entry.name,
    };
  }

  if (entry.domain) {
    const cdnUrl = getMerchantCdnLogoUrl(entry.domain);
    if (cdnUrl && !failedCdnLogoUrls.has(cdnUrl)) {
      return {
        layer: 'cdn',
        cdnUrl,
        domain: entry.domain,
        label: entry.name,
      };
    }
  }

  return {layer: 'none', domain: entry.domain, label: entry.name};
}

export function hasMerchantLogo(text?: string | null): boolean {
  return resolveMerchantLogoSpec(text).layer !== 'none';
}

export function renderMerchantSvg(brand: MerchantBrandId): React.ReactNode {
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
          <text x="20" y="24" textAnchor="middle" fill="#FFFFFF" fontFamily="Figtree Variable, sans-serif" fontWeight="700" fontSize="11">DITO</text>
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
          <text x="20" y="24.5" textAnchor="middle" fill="#FFFFFF" fontFamily="Figtree Variable, sans-serif" fontWeight="700" fontSize="11.5">Grab</text>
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
          <text x="20" y="25.5" textAnchor="middle" fill="#FFFFFF" fontFamily="Figtree Variable, sans-serif" fontWeight="700" fontSize="10.5">S</text>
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
          <text x="20" y="25.5" textAnchor="middle" fill="#FFFFFF" fontFamily="Figtree Variable, sans-serif" fontWeight="700" fontSize="15">W</text>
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
          <text x="20" y="27.5" textAnchor="middle" fill="#FFFFFF" fontFamily="Figtree Variable, sans-serif" fontWeight="700" fontSize="11">D+</text>
        </svg>
      );
    default: {
      const badge = STYLED_BADGE_MAP[brand];
      if (!badge) return null;
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill={badge.bg} />
          {badge.accent && (
            <rect x="0" y="33.5" width="40" height="6.5" fill={badge.accent} opacity="0.92" />
          )}
          <text
            x="20"
            y={badge.accent ? '23.5' : '25'}
            textAnchor="middle"
            fill={badge.fg}
            fontFamily="Figtree Variable, system-ui, sans-serif"
            fontWeight="700"
            fontSize={badge.fontSize ?? 13}
            letterSpacing="-0.02em"
          >
            {badge.text}
          </text>
        </svg>
      );
    }
  }
}

export interface MerchantLogoProps {
  name?: string | null;
  color?: CategoryColor;
  size?: 'xs' | 'sm' | 'md';
  /** Layer 3 fallback category icon/emoji rendered when no brand logo matches or CDN fails. */
  fallbackIcon?: CategoryIconKey;
  /** Optional custom Layer 3 fallback element. */
  fallbackNode?: React.ReactNode;
  /** When true (and no fallbackIcon/Node), renders initials monogram for unknown merchants. */
  showMonogramFallback?: boolean;
  className?: string;
}

const MERCHANT_SIZE: Record<
  NonNullable<MerchantLogoProps['size']>,
  {box: string; text: string; icon: string; px: number}
> = {
  xs: {box: 'h-6 w-6 rounded-lg', text: 'text-[10px]', icon: 'h-3.5 w-3.5', px: 24},
  sm: {box: 'h-9 w-9 rounded-xl', text: 'text-xs', icon: 'h-4 w-4', px: 36},
  md: {box: 'h-10 w-10 rounded-2xl', text: 'text-xs', icon: 'h-4.5 w-4.5', px: 40},
};

export const MerchantLogo: React.FC<MerchantLogoProps> = ({
  name,
  color = 'indigo',
  size = 'sm',
  fallbackIcon,
  fallbackNode,
  showMonogramFallback = false,
  className = '',
}) => {
  const [cdnFailed, setCdnFailed] = useState(false);
  const spec = resolveMerchantLogoSpec(name);
  const dims = MERCHANT_SIZE[size];

  // Layer 1: Local bundled offline-safe SVG brand emblem (or crisp official MariBank image)
  if (spec.layer === 'local' && spec.brandId) {
    return (
      <span
        data-merchant-brand={spec.brandId}
        data-logo-layer="local"
        className={`icon-squircle relative inline-flex shrink-0 items-center justify-center overflow-hidden select-none ring-1 ring-inset ring-[#15102A]/[0.08] dark:ring-white/[0.16] ${dims.box} ${className}`}
      >
        {spec.brandId === 'maribank' ? (
          <img
            src="/logos/maribank.webp"
            alt=""
            width={dims.px}
            height={dims.px}
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            draggable={false}
            className="h-full w-full object-cover"
          />
        ) : (
          renderMerchantSvg(spec.brandId)
        )}
      </span>
    );
  }

  // Layer 2: Optional Live Logo CDN fallback (only when env key configured + not failed in session)
  if (spec.layer === 'cdn' && spec.cdnUrl && !cdnFailed && !failedCdnLogoUrls.has(spec.cdnUrl)) {
    const cdnUrl = spec.cdnUrl;
    return (
      <span
        data-merchant-domain={spec.domain}
        data-logo-layer="cdn"
        className={`icon-squircle relative inline-flex shrink-0 items-center justify-center overflow-hidden select-none bg-white dark:bg-[#1E1B30] ring-1 ring-inset ring-[#15102A]/[0.08] dark:ring-white/[0.12] ${dims.box} ${className}`}
      >
        <img
          src={cdnUrl}
          alt={spec.label ?? name ?? ''}
          width={dims.px}
          height={dims.px}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain p-0.5"
          onError={() => {
            failedCdnLogoUrls.add(cdnUrl);
            setCdnFailed(true);
          }}
        />
      </span>
    );
  }

  // Layer 3: Category Emoji / Icon Fallback
  if (fallbackNode) return <>{fallbackNode}</>;

  if (fallbackIcon) {
    const tone = CATEGORY_COLOR_META[color] ?? CATEGORY_COLOR_META.indigo;
    return (
      <span
        data-logo-layer="category"
        className={`icon-squircle inline-flex shrink-0 items-center justify-center select-none ${dims.box} ${tone.bg} ${tone.text} ${className}`}
      >
        <CategoryIcon icon={fallbackIcon} className={dims.icon} />
      </span>
    );
  }

  if (!showMonogramFallback || !name?.trim()) return null;

  const tone = CATEGORY_COLOR_META[color] ?? CATEGORY_COLOR_META.indigo;
  return (
    <span
      data-logo-layer="monogram"
      className={`icon-squircle inline-flex shrink-0 items-center justify-center font-semibold uppercase tracking-tight select-none ${dims.box} ${dims.text} ${tone.bg} ${tone.text} ${className}`}
    >
      {getInitials(name)}
    </span>
  );
};
