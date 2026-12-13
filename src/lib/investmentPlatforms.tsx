import React, {useState} from 'react';
import {
  Bitcoin,
  Briefcase,
  Building2,
  Car,
  Coins,
  CreditCard,
  Landmark,
  Layers,
  Lock,
  PiggyBank,
  Sparkles,
  TrendingUp,
} from '../components/icons';
import {ASSET_CLASS_META, type AssetClass} from '../types/finance';

export type InvestmentPlatformGroup =
  | 'PH Brokers & Funds'
  | 'Global Brokers'
  | 'Crypto & Custody';

export interface InvestmentPlatform {
  id: string;
  name: string;
  shortName?: string;
  group: InvestmentPlatformGroup;
  logoUrl?: string;
  bg: string;
  fg: string;
  accent?: string;
  monogram: string;
  keywords: string[];
}

export const INVESTMENT_PLATFORMS: InvestmentPlatform[] = [
  // PH Brokers & Funds
  {
    id: 'col',
    name: 'COL Financial',
    group: 'PH Brokers & Funds',
    logoUrl: '/logos/col.webp',
    bg: '#147A50',
    fg: '#FFFFFF',
    monogram: 'COL',
    keywords: ['col', 'col financial', 'pse'],
  },
  {
    id: 'dragonfi',
    name: 'DragonFi',
    group: 'PH Brokers & Funds',
    logoUrl: '/logos/dragonfi.webp',
    bg: '#C82838',
    fg: '#FFFFFF',
    monogram: 'DF',
    keywords: ['dragonfi', 'dragon fi', 'pse'],
  },
  {
    id: 'firstmetrosec',
    name: 'FirstMetroSec',
    group: 'PH Brokers & Funds',
    bg: '#004C97',
    fg: '#FFFFFF',
    accent: '#63B3FF',
    monogram: 'FMS',
    keywords: ['firstmetrosec', 'first metro', 'metrobank', 'fms', 'pse'],
  },
  {
    id: 'bpitrade',
    name: 'BPI Trade',
    group: 'PH Brokers & Funds',
    logoUrl: '/logos/bpi.webp',
    bg: '#9E1B32',
    fg: '#FFFFFF',
    accent: '#E6B84C',
    monogram: 'BPI',
    keywords: ['bpi trade', 'bpitrade', 'bpi', 'pse'],
  },
  {
    id: 'bdosec',
    name: 'BDO Securities',
    group: 'PH Brokers & Funds',
    logoUrl: '/logos/bdo.webp',
    bg: '#0033A0',
    fg: '#FDB913',
    monogram: 'BDO',
    keywords: ['bdo securities', 'bdo sec', 'bdo', 'pse'],
  },
  {
    id: 'aaaequities',
    name: 'AAA Equities',
    group: 'PH Brokers & Funds',
    bg: '#0F2540',
    fg: '#FFFFFF',
    accent: '#38BDF8',
    monogram: 'AAA',
    keywords: ['aaa', 'aaa equities', 'pse'],
  },
  {
    id: 'seedbox',
    name: 'Seedbox',
    group: 'PH Brokers & Funds',
    bg: '#15803D',
    fg: '#FFFFFF',
    accent: '#86EFAC',
    monogram: 'SB',
    keywords: ['seedbox', 'atram', 'uitf', 'mutual fund'],
  },
  {
    id: 'ginvest',
    name: 'GInvest',
    group: 'PH Brokers & Funds',
    logoUrl: '/logos/gcash.webp',
    bg: '#007DFE',
    fg: '#FFFFFF',
    monogram: 'GI',
    keywords: ['ginvest', 'gfunds', 'gcash', 'atram'],
  },
  {
    id: 'mayafunds',
    name: 'Maya Funds',
    group: 'PH Brokers & Funds',
    logoUrl: '/logos/maya.webp',
    bg: '#0B1117',
    fg: '#2FF29E',
    monogram: 'MY',
    keywords: ['maya funds', 'maya', 'seedbox'],
  },
  {
    id: 'atram',
    name: 'ATRAM',
    group: 'PH Brokers & Funds',
    bg: '#1E3A5F',
    fg: '#FFFFFF',
    accent: '#F59E0B',
    monogram: 'AT',
    keywords: ['atram', 'uitf', 'trust', 'funds'],
  },
  {
    id: 'pagibigmp2',
    name: 'Pag-IBIG MP2',
    group: 'PH Brokers & Funds',
    logoUrl: '/logos/pagibig.webp',
    bg: '#004E98',
    fg: '#FDB913',
    monogram: 'MP2',
    keywords: ['pag-ibig', 'pagibig', 'mp2', 'hdmf', 'govt'],
  },

  // Global Brokers
  {
    id: 'gotrade',
    name: 'GoTrade',
    group: 'Global Brokers',
    logoUrl: '/logos/gotrade.webp',
    bg: '#10B981',
    fg: '#FFFFFF',
    monogram: 'GT',
    keywords: ['gotrade', 'go trade', 'us stocks'],
  },
  {
    id: 'ibkr',
    name: 'Interactive Brokers (IBKR)',
    shortName: 'IBKR',
    group: 'Global Brokers',
    logoUrl: '/logos/ibkr.webp',
    bg: '#D81222',
    fg: '#FFFFFF',
    monogram: 'IB',
    keywords: ['ibkr', 'interactive brokers', 'global', 'us stocks'],
  },
  {
    id: 'invesko',
    name: 'Invesko',
    group: 'Global Brokers',
    bg: '#5B4CE2',
    fg: '#FFFFFF',
    accent: '#C4B5FD',
    monogram: 'IV',
    keywords: ['invesko', 'us stocks'],
  },
  {
    id: 'webull',
    name: 'Webull',
    group: 'Global Brokers',
    bg: '#0E5FE6',
    fg: '#FFFFFF',
    accent: '#93C5FD',
    monogram: 'WB',
    keywords: ['webull', 'us stocks'],
  },
  {
    id: 'etoro',
    name: 'eToro',
    group: 'Global Brokers',
    bg: '#13C636',
    fg: '#FFFFFF',
    monogram: 'eT',
    keywords: ['etoro', 'e-toro'],
  },
  {
    id: 'schwab',
    name: 'Charles Schwab',
    group: 'Global Brokers',
    bg: '#00A0DF',
    fg: '#FFFFFF',
    monogram: 'CS',
    keywords: ['charles schwab', 'schwab', 'td ameritrade'],
  },
  {
    id: 'fidelity',
    name: 'Fidelity',
    group: 'Global Brokers',
    bg: '#4B8B3B',
    fg: '#FFFFFF',
    accent: '#D9F99D',
    monogram: 'FID',
    keywords: ['fidelity'],
  },
  {
    id: 'vanguard',
    name: 'Vanguard',
    group: 'Global Brokers',
    bg: '#96151D',
    fg: '#FFFFFF',
    monogram: 'VG',
    keywords: ['vanguard'],
  },
  {
    id: 'robinhood',
    name: 'Robinhood',
    group: 'Global Brokers',
    bg: '#00C805',
    fg: '#111827',
    monogram: 'RH',
    keywords: ['robinhood', 'us stocks'],
  },
  {
    id: 'trading212',
    name: 'Trading 212',
    group: 'Global Brokers',
    bg: '#00A7E1',
    fg: '#FFFFFF',
    monogram: '212',
    keywords: ['trading 212', 'trading212', 't212'],
  },
  {
    id: 'moomoo',
    name: 'Moomoo',
    group: 'Global Brokers',
    bg: '#FF6900',
    fg: '#FFFFFF',
    monogram: 'MM',
    keywords: ['moomoo', 'futu', 'us stocks'],
  },
  {
    id: 'tigerbrokers',
    name: 'Tiger Brokers',
    group: 'Global Brokers',
    bg: '#FFD100',
    fg: '#111827',
    monogram: 'TB',
    keywords: ['tiger brokers', 'tiger', 'singapore'],
  },

  // Crypto & Custody
  {
    id: 'binance',
    name: 'Binance',
    group: 'Crypto & Custody',
    logoUrl: '/logos/binance.webp',
    bg: '#181A20',
    fg: '#F0B90B',
    monogram: 'BN',
    keywords: ['binance', 'bnb', 'crypto'],
  },
  {
    id: 'bybit',
    name: 'Bybit',
    group: 'Crypto & Custody',
    bg: '#17181E',
    fg: '#F7A600',
    monogram: 'BY',
    keywords: ['bybit', 'crypto'],
  },
  {
    id: 'okx',
    name: 'OKX',
    group: 'Crypto & Custody',
    bg: '#111111',
    fg: '#FFFFFF',
    monogram: 'OKX',
    keywords: ['okx', 'okex', 'crypto'],
  },
  {
    id: 'bingx',
    name: 'BingX',
    group: 'Crypto & Custody',
    bg: '#1D5BFF',
    fg: '#FFFFFF',
    accent: '#93C5FD',
    monogram: 'BX',
    keywords: ['bingx', 'bing x', 'crypto', 'perp'],
  },
  {
    id: 'bitget',
    name: 'Bitget',
    group: 'Crypto & Custody',
    bg: '#00C8D7',
    fg: '#091A22',
    monogram: 'BG',
    keywords: ['bitget', 'crypto'],
  },
  {
    id: 'cryptocom',
    name: 'Crypto.com',
    group: 'Crypto & Custody',
    bg: '#002D74',
    fg: '#FFFFFF',
    accent: '#38BDF8',
    monogram: 'CDC',
    keywords: ['crypto.com', 'cro', 'crypto'],
  },
  {
    id: 'kraken',
    name: 'Kraken',
    group: 'Crypto & Custody',
    bg: '#5741D9',
    fg: '#FFFFFF',
    monogram: 'KR',
    keywords: ['kraken', 'crypto'],
  },
  {
    id: 'coinbase',
    name: 'Coinbase',
    group: 'Crypto & Custody',
    logoUrl: '/logos/coinbase.webp',
    bg: '#0052FF',
    fg: '#FFFFFF',
    monogram: 'CB',
    keywords: ['coinbase', 'crypto'],
  },
  {
    id: 'coinsph',
    name: 'Coins.ph',
    group: 'Crypto & Custody',
    logoUrl: '/logos/coinsph.webp',
    bg: '#0052FF',
    fg: '#FFFFFF',
    monogram: 'CPH',
    keywords: ['coins.ph', 'coinsph', 'coins ph', 'crypto'],
  },
  {
    id: 'coinspro',
    name: 'Coins Pro',
    group: 'Crypto & Custody',
    logoUrl: '/logos/coinsph.webp',
    bg: '#003EC7',
    fg: '#FFFFFF',
    accent: '#60A5FA',
    monogram: 'CP',
    keywords: ['coins pro', 'coinspro', 'coins.ph', 'exchange', 'crypto'],
  },
  {
    id: 'pdax',
    name: 'PDAX',
    group: 'Crypto & Custody',
    bg: '#10243E',
    fg: '#38BDF8',
    monogram: 'PDX',
    keywords: ['pdax', 'philippine digital asset exchange', 'crypto', 'bonds'],
  },
  {
    id: 'mayacrypto',
    name: 'Maya Crypto',
    group: 'Crypto & Custody',
    logoUrl: '/logos/maya.webp',
    bg: '#0B1117',
    fg: '#2FF29E',
    monogram: 'MC',
    keywords: ['maya crypto', 'maya', 'crypto'],
  },
  {
    id: 'gcrypto',
    name: 'GCash GCrypto',
    group: 'Crypto & Custody',
    logoUrl: '/logos/gcash.webp',
    bg: '#007DFE',
    fg: '#FFFFFF',
    monogram: 'GC',
    keywords: ['gcrypto', 'gcash gcrypto', 'gcash', 'crypto'],
  },
  {
    id: 'hyperliquid',
    name: 'Hyperliquid',
    group: 'Crypto & Custody',
    bg: '#0D2622',
    fg: '#7CEAD4',
    monogram: 'HL',
    keywords: ['hyperliquid', 'hype', 'perp', 'crypto'],
  },
  {
    id: 'metamask',
    name: 'MetaMask',
    group: 'Crypto & Custody',
    bg: '#F6851B',
    fg: '#FFFFFF',
    accent: '#E2761B',
    monogram: 'MM',
    keywords: ['metamask', 'eth', 'wallet', 'defi'],
  },
  {
    id: 'phantom',
    name: 'Phantom',
    group: 'Crypto & Custody',
    bg: '#AB9FF2',
    fg: '#1D1836',
    monogram: 'PH',
    keywords: ['phantom', 'solana', 'sol', 'wallet'],
  },
  {
    id: 'ledger',
    name: 'Ledger',
    group: 'Crypto & Custody',
    bg: '#171717',
    fg: '#FFFFFF',
    monogram: 'LDG',
    keywords: ['ledger', 'hardware', 'cold wallet'],
  },
  {
    id: 'trezor',
    name: 'Trezor',
    group: 'Crypto & Custody',
    bg: '#0F6148',
    fg: '#FFFFFF',
    monogram: 'TRZ',
    keywords: ['trezor', 'hardware', 'cold wallet'],
  },
  {
    id: 'coldwallet',
    name: 'Cold Wallet',
    group: 'Crypto & Custody',
    bg: '#334155',
    fg: '#F8FAFC',
    monogram: 'CW',
    keywords: ['cold wallet', 'self custody', 'hardware', 'vault'],
  },
];

export function matchInvestmentPlatform(raw?: string | null): InvestmentPlatform | null {
  const clean = (raw ?? '').trim().toLowerCase();
  if (!clean) return null;

  // Prefer exact name or id match first
  for (const p of INVESTMENT_PLATFORMS) {
    if (p.id === clean || p.name.toLowerCase() === clean) return p;
  }
  // Then specific multi-word or distinct keyword matches (longest keyword first to prefer "Maya Crypto" over "Maya")
  let bestMatch: {platform: InvestmentPlatform; len: number} | null = null;
  for (const p of INVESTMENT_PLATFORMS) {
    for (const kw of p.keywords) {
      if (clean.includes(kw)) {
        if (!bestMatch || kw.length > bestMatch.len) {
          bestMatch = {platform: p, len: kw.length};
        }
      }
    }
  }
  return bestMatch?.platform ?? null;
}

export const AssetClassIcon: React.FC<{assetClass: AssetClass; className?: string}> = ({
  assetClass,
  className = 'h-4 w-4',
}) => {
  switch (assetClass) {
    case 'stocks':
      return <TrendingUp className={className} weight="duotone" />;
    case 'etfs':
      return <Layers className={className} weight="duotone" />;
    case 'crypto':
      return <Bitcoin className={className} weight="duotone" />;
    case 'fixed_income':
      return <Landmark className={className} weight="duotone" />;
    case 'govt_savings':
      return <PiggyBank className={className} weight="duotone" />;
    case 'real_estate':
      return <Building2 className={className} weight="duotone" />;
    case 'vehicles':
      return <Car className={className} weight="duotone" />;
    case 'gold':
      return <Coins className={className} weight="duotone" />;
    case 'business':
      return <Briefcase className={className} weight="duotone" />;
    case 'other':
      return <Sparkles className={className} weight="duotone" />;
    case 'cash':
      return <Landmark className={className} weight="duotone" />;
    case 'debt':
      return <CreditCard className={className} weight="duotone" />;
  }
};

function renderPlatformSvg(platform: InvestmentPlatform): React.ReactNode {
  switch (platform.id) {
    case 'okx':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#111111" />
          <rect x="9" y="9" width="7" height="7" rx="1.5" fill="#FFFFFF" />
          <rect x="24" y="9" width="7" height="7" rx="1.5" fill="#FFFFFF" />
          <rect x="16.5" y="16.5" width="7" height="7" rx="1.5" fill="#FFFFFF" />
          <rect x="9" y="24" width="7" height="7" rx="1.5" fill="#FFFFFF" />
          <rect x="24" y="24" width="7" height="7" rx="1.5" fill="#FFFFFF" />
        </svg>
      );
    case 'bybit':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#17181E" />
          <text
            x="20"
            y="24"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="11"
            letterSpacing="-0.3"
          >
            BYB<tspan fill="#F7A600">I</tspan>T
          </text>
        </svg>
      );
    case 'bitget':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#00C8D7" />
          <path
            d="M12 16L19 9L23 13L18 18L28 24L21 31L17 27L22 22L12 16Z"
            fill="#091A22"
          />
        </svg>
      );
    case 'kraken':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#5741D9" />
          <path
            d="M11 26V18C11 13.5 14.8 10.5 20 10.5C25.2 10.5 29 13.5 29 18V26"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M16 26V19.5M20 26V19.5M24 26V19.5"
            stroke="#FFFFFF"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'metamask':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#FFF3E6" />
          <polygon points="10,11 18,16 14,25" fill="#E2761B" />
          <polygon points="30,11 22,16 26,25" fill="#E2761B" />
          <polygon points="14,25 20,29 26,25 22,17 18,17" fill="#F6851B" />
          <polygon points="17,27 20,30 23,27 20,24" fill="#233447" />
        </svg>
      );
    case 'phantom':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#AB9FF2" />
          <path
            d="M12 24.5C12 17.5 16 12 22.5 12C26.5 12 29 14.8 29 18.8C29 24.5 24 28.5 18 28.5C15 28.5 12 27.5 12 24.5Z"
            fill="#FFFFFF"
          />
          <circle cx="20" cy="18.8" r="1.7" fill="#1D1836" />
          <circle cx="24.6" cy="18.8" r="1.7" fill="#1D1836" />
        </svg>
      );
    case 'hyperliquid':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#0D2622" />
          <path
            d="M11 20C11 15 15 13 18.5 16.5C21 19 22.5 22.5 26 20C28.5 18 29 15.5 29 20C29 25 25 27 21.5 23.5C19 21 17.5 17.5 14 20C11.5 22 11 24.5 11 20Z"
            fill="#7CEAD4"
          />
        </svg>
      );
    case 'ledger':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#171717" />
          <path
            d="M11 16V11H16M24 11H29V16M29 24V29H24M16 29H11V24"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="square"
          />
          <path d="M17.5 15V23.5H23" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'trezor':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#0F6148" />
          <path
            d="M16 17V14.5C16 12.3 17.8 10.5 20 10.5C22.2 10.5 24 12.3 24 14.5V17"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M13 17H27V24.5L20 29.5L13 24.5V17Z"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'coldwallet':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#334155" />
          <rect x="12" y="18" width="16" height="11" rx="2.5" fill="none" stroke="#F8FAFC" strokeWidth="2.3" />
          <path d="M15.5 18V14.5C15.5 12 17.5 10.5 20 10.5C22.5 10.5 24.5 12 24.5 14.5V18" fill="none" stroke="#94A3B8" strokeWidth="2.3" strokeLinecap="round" />
        </svg>
      );
    case 'vanguard':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#96151D" />
          <path d="M11 12L20 29L29 12H24.5L20 21.5L15.5 12H11Z" fill="#FFFFFF" />
        </svg>
      );
    case 'etoro':
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill="#13C636" />
          <text
            x="20"
            y="24.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize="12"
            letterSpacing="-0.4"
          >
            eToro
          </text>
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
          <rect width="40" height="40" fill={platform.bg} />
          {platform.accent && (
            <rect x="7" y="29.5" width="26" height="2.4" rx="1.2" fill={platform.accent} />
          )}
          <text
            x="20"
            y={platform.accent ? '23.8' : '24.2'}
            textAnchor="middle"
            fill={platform.fg}
            fontFamily="Lexend, Figtree, sans-serif"
            fontWeight="800"
            fontSize={platform.monogram.length >= 3 ? '10.8' : '13'}
            letterSpacing="0.2"
          >
            {platform.monogram}
          </text>
        </svg>
      );
  }
}

export const PlatformLogo: React.FC<{
  institution?: string;
  assetClass?: AssetClass;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}> = ({institution, assetClass = 'stocks', size = 'md', className = ''}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const platform = matchInvestmentPlatform(institution);
  const meta = ASSET_CLASS_META[assetClass] ?? ASSET_CLASS_META.other;

  const sizeClass =
    size === 'xs'
      ? 'h-6 w-6 rounded-lg'
      : size === 'sm'
        ? 'h-8 w-8 rounded-xl'
        : size === 'lg'
          ? 'h-12 w-12 rounded-2xl'
          : 'h-10 w-10 rounded-2xl';

  const iconSize =
    size === 'xs' ? 'h-3.5 w-3.5' : size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-5 w-5' : 'h-4.5 w-4.5';

  if (platform) {
    const px = size === 'xs' ? 24 : size === 'sm' ? 32 : size === 'lg' ? 44 : 36;
    if (platform.logoUrl && !imgFailed) {
      return (
        <span
          className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#15102A]/[0.07] dark:border-white/[0.1] bg-white ${sizeClass} ${className}`}
        >
          <img
            src={platform.logoUrl}
            alt={platform.name}
            width={px}
            height={px}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        </span>
      );
    }
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#15102A]/[0.07] dark:border-white/[0.1] ${sizeClass} ${className}`}
      >
        {renderPlatformSvg(platform)}
      </span>
    );
  }

  // Custom user-typed broker name -> clean tinted monogram badge
  const trimmed = (institution ?? '').trim();
  if (trimmed) {
    const words = trimmed.split(/\s+/).filter(Boolean);
    const mono =
      words.length >= 2
        ? (words[0][0] + words[1][0]).toUpperCase()
        : trimmed.slice(0, 2).toUpperCase();
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center font-display text-xs font-bold tracking-tight ${meta.softBg} ${meta.softText} ${sizeClass} ${className}`}
      >
        {mono}
      </span>
    );
  }

  // No broker/platform -> soft asset class icon
  return (
    <span
      className={`icon-squircle inline-flex shrink-0 items-center justify-center ${meta.softBg} ${meta.softText} ${sizeClass} ${className}`}
    >
      {assetClass === 'govt_savings' || assetClass === 'fixed_income' ? (
        <Lock className={iconSize} weight="duotone" />
      ) : (
        <AssetClassIcon assetClass={assetClass} className={iconSize} />
      )}
    </span>
  );
};
