import React from 'react';
import {getCurrencyPickerItem} from '../lib/currencyMeta';
import type {CurrencyCode} from '../types/finance';

export interface CurrencyDestinationMeta {
  city: string;
  stamp: string;
  skyTintLight: string;
  skyTintDark: string;
  accent: string;
  landmark: 'manila' | 'tokyo' | 'nyc' | 'paris' | 'singapore' | 'seoul' | 'london' | 'sydney' | 'globe';
}

export function getCurrencyDestination(code: CurrencyCode): CurrencyDestinationMeta {
  switch (code) {
    case 'PHP':
      return {
        city: 'Manila',
        stamp: 'MNL',
        skyTintLight: 'from-[#F1EEFF] via-[#F9F7FF] to-white',
        skyTintDark: 'from-[#23203A] via-[#1B1B22] to-[#17171B]',
        accent: '#6355D8',
        landmark: 'manila',
      };
    case 'JPY':
      return {
        city: 'Tokyo',
        stamp: 'TYO',
        skyTintLight: 'from-[#EEF4FF] via-[#FAF6F8] to-white',
        skyTintDark: 'from-[#1D2434] via-[#1B1B22] to-[#17171B]',
        accent: '#D84A5E',
        landmark: 'tokyo',
      };
    case 'USD':
      return {
        city: 'New York',
        stamp: 'NYC',
        skyTintLight: 'from-[#EEF5FF] via-[#F7F9FF] to-white',
        skyTintDark: 'from-[#1B2332] via-[#1B1B22] to-[#17171B]',
        accent: '#2B6CB0',
        landmark: 'nyc',
      };
    case 'EUR':
      return {
        city: 'Paris',
        stamp: 'PAR',
        skyTintLight: 'from-[#F4F0FF] via-[#FAF8FF] to-white',
        skyTintDark: 'from-[#241E36] via-[#1B1B22] to-[#17171B]',
        accent: '#6D56D8',
        landmark: 'paris',
      };
    case 'SGD':
      return {
        city: 'Singapore',
        stamp: 'SIN',
        skyTintLight: 'from-[#ECF8F6] via-[#F7FBFA] to-white',
        skyTintDark: 'from-[#162928] via-[#1B1B22] to-[#17171B]',
        accent: '#1F7A5A',
        landmark: 'singapore',
      };
    case 'KRW':
      return {
        city: 'Seoul',
        stamp: 'SEL',
        skyTintLight: 'from-[#F5F0FF] via-[#FDF7FA] to-white',
        skyTintDark: 'from-[#271F34] via-[#1B1B22] to-[#17171B]',
        accent: '#8B5CF6',
        landmark: 'seoul',
      };
    case 'GBP':
      return {
        city: 'London',
        stamp: 'LON',
        skyTintLight: 'from-[#F0F2FA] via-[#F9F9FC] to-white',
        skyTintDark: 'from-[#202331] via-[#1B1B22] to-[#17171B]',
        accent: '#C84050',
        landmark: 'london',
      };
    case 'AUD':
      return {
        city: 'Sydney',
        stamp: 'SYD',
        skyTintLight: 'from-[#EDF7FA] via-[#F7FBFD] to-white',
        skyTintDark: 'from-[#172830] via-[#1B1B22] to-[#17171B]',
        accent: '#0E86A8',
        landmark: 'sydney',
      };
    default: {
      const item = getCurrencyPickerItem(code);
      return {
        city: item.name,
        stamp: code,
        skyTintLight: 'from-[#F3F1FC] via-[#FAF9FE] to-white',
        skyTintDark: 'from-[#222030] via-[#1B1B22] to-[#17171B]',
        accent: '#6355D8',
        landmark: 'globe',
      };
    }
  }
}

const LandmarkSvg: React.FC<{landmark: CurrencyDestinationMeta['landmark']; accent: string}> = ({
  landmark,
  accent,
}) => {
  switch (landmark) {
    case 'tokyo':
      return (
        <svg viewBox="0 0 120 44" className="h-11 w-[120px] shrink-0" aria-hidden="true">
          {/* Mt. Fuji + snowcap */}
          <path d="M44 40 L76 11 L108 40 Z" fill="currentColor" opacity="0.16" />
          <path d="M68 18 L76 11 L84 18 L79 17 L76 20 L73 17 Z" fill="#FFFFFF" opacity="0.9" />
          {/* Torii gate */}
          <path d="M22 24 H44 M25 28 H41 M28 24 V40 M38 24 V40" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
          {/* Rising sun dot */}
          <circle cx="96" cy="14" r="5" fill={accent} opacity="0.28" />
          {/* Ground line */}
          <line x1="8" y1="40" x2="112" y2="40" stroke="currentColor" strokeOpacity="0.15" strokeWidth="1.2" />
        </svg>
      );
    case 'nyc':
      return (
        <svg viewBox="0 0 120 44" className="h-11 w-[120px] shrink-0" aria-hidden="true">
          {/* Empire State & One WTC */}
          <rect x="24" y="20" width="11" height="20" rx="1" fill="currentColor" opacity="0.14" />
          <rect x="42" y="14" width="13" height="26" rx="1" fill="currentColor" opacity="0.2" />
          <path d="M48.5 6 V14" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.6" strokeLinecap="round" />
          <polygon points="64,40 68,12 76,12 80,40" fill="currentColor" opacity="0.18" />
          <path d="M72 5 V12" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" strokeLinecap="round" />
          <rect x="86" y="24" width="12" height="16" rx="1" fill="currentColor" opacity="0.12" />
          {/* Yellow cab */}
          <rect x="14" y="35.5" width="13" height="4.5" rx="1.8" fill="#EAB308" />
          <circle cx="17" cy="40" r="1.4" fill="currentColor" opacity="0.7" />
          <circle cx="24" cy="40" r="1.4" fill="currentColor" opacity="0.7" />
          <line x1="8" y1="40.5" x2="112" y2="40.5" stroke="currentColor" strokeOpacity="0.15" strokeWidth="1.2" />
        </svg>
      );
    case 'manila':
      return (
        <svg viewBox="0 0 120 44" className="h-11 w-[120px] shrink-0" aria-hidden="true">
          {/* Makati / BGC towers + Rizal Monument obelisk */}
          <rect x="20" y="22" width="10" height="18" rx="1.5" fill="currentColor" opacity="0.12" />
          <rect x="33" y="15" width="11" height="25" rx="1.5" fill="currentColor" opacity="0.18" />
          {/* Obelisk */}
          <polygon points="56,40 58.5,12 61.5,12 64,40" fill={accent} opacity="0.35" />
          <rect x="72" y="18" width="12" height="22" rx="1.5" fill="currentColor" opacity="0.16" />
          <rect x="88" y="25" width="10" height="15" rx="1.5" fill="currentColor" opacity="0.11" />
          {/* Sun rays */}
          <circle cx="96" cy="12" r="4.5" fill="#F59E0B" opacity="0.45" />
          {/* Jeepney silhouette */}
          <rect x="66" y="34.5" width="18" height="5.5" rx="2" fill={accent} opacity="0.85" />
          <circle cx="70" cy="40" r="1.5" fill="currentColor" opacity="0.75" />
          <circle cx="80" cy="40" r="1.5" fill="currentColor" opacity="0.75" />
          <line x1="8" y1="40.5" x2="112" y2="40.5" stroke="currentColor" strokeOpacity="0.15" strokeWidth="1.2" />
        </svg>
      );
    case 'paris':
      return (
        <svg viewBox="0 0 120 44" className="h-11 w-[120px] shrink-0" aria-hidden="true">
          {/* Eiffel Tower */}
          <path
            d="M60 6 L57 20 L48 40 H54 L57 32 H63 L66 40 H72 L63 20 Z"
            fill="currentColor"
            opacity="0.22"
          />
          <path d="M54 24 H66 M56 18 H64" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M24 40 V28 H40 V40 M29 40 V34 A3 3 0 0 1 35 34 V40" fill="currentColor" opacity="0.12" />
          <line x1="12" y1="40" x2="108" y2="40" stroke="currentColor" strokeOpacity="0.15" strokeWidth="1.2" />
        </svg>
      );
    case 'singapore':
      return (
        <svg viewBox="0 0 120 44" className="h-11 w-[120px] shrink-0" aria-hidden="true">
          {/* Marina Bay Sands 3 towers + skybridge */}
          <rect x="34" y="18" width="9" height="22" rx="1.5" fill="currentColor" opacity="0.18" />
          <rect x="52" y="18" width="9" height="22" rx="1.5" fill="currentColor" opacity="0.18" />
          <rect x="70" y="18" width="9" height="22" rx="1.5" fill="currentColor" opacity="0.18" />
          <path d="M26 16 Q56 12 90 15 Q87 19 29 19 Z" fill={accent} opacity="0.6" />
          {/* Supertree */}
          <path d="M98 40 V26 M92 26 Q98 21 104 26" stroke={accent} strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <line x1="12" y1="40" x2="112" y2="40" stroke="currentColor" strokeOpacity="0.15" strokeWidth="1.2" />
        </svg>
      );
    case 'seoul':
      return (
        <svg viewBox="0 0 120 44" className="h-11 w-[120px] shrink-0" aria-hidden="true">
          {/* Namsan hill + N Seoul Tower */}
          <path d="M20 40 Q60 22 104 40 Z" fill="currentColor" opacity="0.14" />
          <line x1="62" y1="10" x2="62" y2="30" stroke="currentColor" strokeOpacity="0.4" strokeWidth="2" />
          <rect x="56" y="14" width="12" height="5" rx="2" fill={accent} opacity="0.7" />
          <line x1="62" y1="5" x2="62" y2="10" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
          <line x1="12" y1="40" x2="110" y2="40" stroke="currentColor" strokeOpacity="0.15" strokeWidth="1.2" />
        </svg>
      );
    case 'london':
      return (
        <svg viewBox="0 0 120 44" className="h-11 w-[120px] shrink-0" aria-hidden="true">
          {/* Big Ben */}
          <rect x="34" y="15" width="10" height="25" fill="currentColor" opacity="0.2" />
          <polygon points="34,15 39,6 44,15" fill="currentColor" opacity="0.28" />
          <circle cx="39" cy="21" r="2.6" fill="#FFFFFF" opacity="0.9" />
          {/* London Eye */}
          <circle cx="78" cy="26" r="12" fill="none" stroke={accent} strokeOpacity="0.45" strokeWidth="1.8" />
          <path d="M72 40 L78 26 L84 40" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.6" fill="none" />
          <line x1="12" y1="40" x2="108" y2="40" stroke="currentColor" strokeOpacity="0.15" strokeWidth="1.2" />
        </svg>
      );
    case 'sydney':
      return (
        <svg viewBox="0 0 120 44" className="h-11 w-[120px] shrink-0" aria-hidden="true">
          {/* Opera House sails */}
          <path d="M24 38 Q32 14 48 38 Z" fill="currentColor" opacity="0.18" />
          <path d="M40 38 Q54 10 72 38 Z" fill={accent} opacity="0.32" />
          <path d="M64 38 Q76 16 92 38 Z" fill="currentColor" opacity="0.16" />
          <line x1="12" y1="39.5" x2="108" y2="39.5" stroke={accent} strokeOpacity="0.3" strokeWidth="1.5" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 120 44" className="h-11 w-[120px] shrink-0" aria-hidden="true">
          <circle cx="84" cy="24" r="14" fill="none" stroke={accent} strokeOpacity="0.35" strokeWidth="1.6" />
          <ellipse cx="84" cy="24" rx="6.5" ry="14" fill="none" stroke={accent} strokeOpacity="0.28" strokeWidth="1.2" />
          <line x1="70" y1="24" x2="98" y2="24" stroke={accent} strokeOpacity="0.28" strokeWidth="1.2" />
          <path d="M20 34 Q42 18 64 32" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeDasharray="3 3" strokeWidth="1.4" />
        </svg>
      );
  }
};

/**
 * Miniature passport-stamp & destination skyline banner inside CurrencyPickerPopover
 * ("changing currency feels like a trip"). Pure inline SVG, zero images or network calls.
 */
export const CurrencySkylineBanner: React.FC<{code: CurrencyCode}> = React.memo(({code}) => {
  const dest = getCurrencyDestination(code);
  const item = getCurrencyPickerItem(code);

  return (
    <div
      key={code}
      data-currency-skyline={code}
      className={`animate-pane-enter relative overflow-hidden rounded-2xl border border-[#ECEBF5] dark:border-white/[0.08] bg-gradient-to-br ${dest.skyTintLight} dark:${dest.skyTintDark} px-3 py-2 flex items-center justify-between gap-2`}
    >
      <div className="min-w-0 z-10">
        <div className="inline-flex items-center gap-1.5">
          <span
            style={{borderColor: `${dest.accent}55`, color: dest.accent}}
            className="inline-flex items-center rounded-full border border-dashed px-1.5 py-0.5 text-[9.5px] font-bold tracking-[0.12em] uppercase leading-none"
          >
            {dest.stamp}
          </span>
          <span className="text-[11px] font-semibold text-[#1E1D26] dark:text-[#F2F1FA] truncate">
            {dest.city}
          </span>
        </div>
        <p className="mt-0.5 text-[10.5px] text-[#6E6C7A] dark:text-[#9B97B0] truncate">
          {item.displaySymbol} · {item.name}
        </p>
      </div>

      <div className="text-[#1E1D26] dark:text-[#E2DCFF] -mr-1 -mb-1 pointer-events-none">
        <LandmarkSvg landmark={dest.landmark} accent={dest.accent} />
      </div>
    </div>
  );
});

CurrencySkylineBanner.displayName = 'CurrencySkylineBanner';
