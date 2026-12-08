import React from 'react';
import {getCurrencyPickerItem} from '../lib/currencyMeta';
import type {CurrencyCode} from '../types/finance';

export interface CurrencyFlagProps {
  code: CurrencyCode;
  size?: 'sm' | 'md';
  className?: string;
}

const FLAG_SVG: Partial<Record<CurrencyCode, React.ReactNode>> = {
  PHP: (
    <>
      <rect width="18" height="6.5" fill="#0038A8" />
      <rect y="6.5" width="18" height="6.5" fill="#CE1126" />
      <polygon points="0,0 7.2,6.5 0,13" fill="#FFFFFF" />
      <circle cx="2.6" cy="6.5" r="1.5" fill="#FCD116" />
    </>
  ),
  USD: (
    <>
      <rect width="18" height="13" fill="#FFFFFF" />
      <rect width="18" height="1.5" fill="#B22234" />
      <rect y="2.8" width="18" height="1.5" fill="#B22234" />
      <rect y="5.6" width="18" height="1.5" fill="#B22234" />
      <rect y="8.4" width="18" height="1.5" fill="#B22234" />
      <rect y="11.2" width="18" height="1.8" fill="#B22234" />
      <rect width="8" height="7" fill="#3C3B6E" />
      <circle cx="2" cy="2" r="0.6" fill="#FFFFFF" />
      <circle cx="4" cy="2" r="0.6" fill="#FFFFFF" />
      <circle cx="6" cy="2" r="0.6" fill="#FFFFFF" />
      <circle cx="3" cy="3.8" r="0.6" fill="#FFFFFF" />
      <circle cx="5" cy="3.8" r="0.6" fill="#FFFFFF" />
      <circle cx="2" cy="5.5" r="0.6" fill="#FFFFFF" />
      <circle cx="4" cy="5.5" r="0.6" fill="#FFFFFF" />
      <circle cx="6" cy="5.5" r="0.6" fill="#FFFFFF" />
    </>
  ),
  JPY: (
    <>
      <rect width="18" height="13" fill="#FFFFFF" />
      <circle cx="9" cy="6.5" r="3.4" fill="#BC002D" />
    </>
  ),
  THB: (
    <>
      <rect width="18" height="13" fill="#A51931" />
      <rect y="2.1" width="18" height="8.8" fill="#FFFFFF" />
      <rect y="4.2" width="18" height="4.6" fill="#2D2A4A" />
    </>
  ),
  SGD: (
    <>
      <rect width="18" height="6.5" fill="#EF3340" />
      <rect y="6.5" width="18" height="6.5" fill="#FFFFFF" />
      <circle cx="4.3" cy="3.3" r="1.8" fill="#FFFFFF" />
      <circle cx="5.1" cy="3.3" r="1.5" fill="#EF3340" />
      <circle cx="6.7" cy="2.5" r="0.45" fill="#FFFFFF" />
      <circle cx="7.6" cy="3.3" r="0.45" fill="#FFFFFF" />
      <circle cx="6.7" cy="4.2" r="0.45" fill="#FFFFFF" />
    </>
  ),
  EUR: (
    <>
      <rect width="18" height="13" fill="#003399" />
      <circle cx="9" cy="3.1" r="0.65" fill="#FFCC00" />
      <circle cx="11.6" cy="4.1" r="0.65" fill="#FFCC00" />
      <circle cx="12.5" cy="6.5" r="0.65" fill="#FFCC00" />
      <circle cx="11.6" cy="8.9" r="0.65" fill="#FFCC00" />
      <circle cx="9" cy="9.9" r="0.65" fill="#FFCC00" />
      <circle cx="6.4" cy="8.9" r="0.65" fill="#FFCC00" />
      <circle cx="5.5" cy="6.5" r="0.65" fill="#FFCC00" />
      <circle cx="6.4" cy="4.1" r="0.65" fill="#FFCC00" />
    </>
  ),
  KRW: (
    <>
      <rect width="18" height="13" fill="#FFFFFF" />
      <path d="M9 3.6a2.9 2.9 0 0 1 0 5.8a1.45 1.45 0 0 1 0-2.9a1.45 1.45 0 0 0 0-2.9Z" fill="#CD2E3A" />
      <path d="M9 9.4a2.9 2.9 0 0 1 0-5.8a1.45 1.45 0 0 0 0 2.9a1.45 1.45 0 0 1 0 2.9Z" fill="#0047A0" />
      <line x1="3" y1="3.4" x2="5.1" y2="2" stroke="#111827" strokeWidth="0.9" />
      <line x1="12.9" y1="2" x2="15" y2="3.4" stroke="#111827" strokeWidth="0.9" />
      <line x1="3" y1="9.6" x2="5.1" y2="11" stroke="#111827" strokeWidth="0.9" />
      <line x1="12.9" y1="11" x2="15" y2="9.6" stroke="#111827" strokeWidth="0.9" />
    </>
  ),
  GBP: (
    <>
      <rect width="18" height="13" fill="#012169" />
      <path d="M0 0L18 13M18 0L0 13" stroke="#FFFFFF" strokeWidth="2.4" />
      <path d="M0 0L18 13M18 0L0 13" stroke="#C8102E" strokeWidth="1.1" />
      <path d="M9 0V13M0 6.5H18" stroke="#FFFFFF" strokeWidth="3.6" />
      <path d="M9 0V13M0 6.5H18" stroke="#C8102E" strokeWidth="2" />
    </>
  ),
  HKD: (
    <>
      <rect width="18" height="13" fill="#DE2910" />
      <circle cx="9" cy="6.5" r="2.7" fill="#FFFFFF" />
      <circle cx="9" cy="6.5" r="1" fill="#DE2910" />
    </>
  ),
  TWD: (
    <>
      <rect width="18" height="13" fill="#FE0000" />
      <rect width="9" height="6.8" fill="#000095" />
      <circle cx="4.5" cy="3.4" r="1.8" fill="#FFFFFF" />
    </>
  ),
  VND: (
    <>
      <rect width="18" height="13" fill="#DA251D" />
      <polygon points="9,3 9.9,5.6 12.6,5.6 10.4,7.2 11.2,9.8 9,8.2 6.8,9.8 7.6,7.2 5.4,5.6 8.1,5.6" fill="#FFFF00" />
    </>
  ),
  MYR: (
    <>
      <rect width="18" height="13" fill="#FFFFFF" />
      <rect width="18" height="1.8" fill="#CC0001" />
      <rect y="3.6" width="18" height="1.8" fill="#CC0001" />
      <rect y="7.2" width="18" height="1.8" fill="#CC0001" />
      <rect y="10.8" width="18" height="2.2" fill="#CC0001" />
      <rect width="9" height="7" fill="#010066" />
      <circle cx="4.2" cy="3.5" r="1.9" fill="#FFCC00" />
      <circle cx="5" cy="3.5" r="1.5" fill="#010066" />
    </>
  ),
  IDR: (
    <>
      <rect width="18" height="6.5" fill="#CE1126" />
      <rect y="6.5" width="18" height="6.5" fill="#FFFFFF" />
    </>
  ),
  AUD: (
    <>
      <rect width="18" height="13" fill="#012169" />
      <rect width="8.5" height="6.5" fill="#012169" />
      <path d="M4.25 0V6.5M0 3.25H8.5" stroke="#FFFFFF" strokeWidth="1.8" />
      <path d="M4.25 0V6.5M0 3.25H8.5" stroke="#C8102E" strokeWidth="0.9" />
      <circle cx="4.25" cy="9.8" r="1.1" fill="#FFFFFF" />
      <circle cx="13.5" cy="3.5" r="0.8" fill="#FFFFFF" />
      <circle cx="15" cy="6.4" r="0.8" fill="#FFFFFF" />
      <circle cx="12.5" cy="9.2" r="0.8" fill="#FFFFFF" />
    </>
  ),
  CAD: (
    <>
      <rect width="18" height="13" fill="#FFFFFF" />
      <rect width="4.8" height="13" fill="#FF0000" />
      <rect x="13.2" width="4.8" height="13" fill="#FF0000" />
      <polygon points="9,3.2 10.2,6 12,6.2 10.4,7.6 10.9,9.6 9,8.5 7.1,9.6 7.6,7.6 6,6.2 7.8,6" fill="#FF0000" />
    </>
  ),
  CNY: (
    <>
      <rect width="18" height="13" fill="#DE2910" />
      <polygon points="4.2,2.2 4.8,4 6.6,4 5.1,5.1 5.7,6.8 4.2,5.7 2.7,6.8 3.3,5.1 1.8,4 3.6,4" fill="#FFDE00" />
      <circle cx="8" cy="2.3" r="0.5" fill="#FFDE00" />
      <circle cx="9" cy="3.7" r="0.5" fill="#FFDE00" />
      <circle cx="9" cy="5.4" r="0.5" fill="#FFDE00" />
      <circle cx="8" cy="6.8" r="0.5" fill="#FFDE00" />
    </>
  ),
  CHF: (
    <>
      <rect width="18" height="13" fill="#D52B1E" />
      <rect x="7.6" y="2.8" width="2.8" height="7.4" fill="#FFFFFF" />
      <rect x="5.3" y="5.1" width="7.4" height="2.8" fill="#FFFFFF" />
    </>
  ),
  INR: (
    <>
      <rect width="18" height="4.3" fill="#FF9933" />
      <rect y="4.3" width="18" height="4.4" fill="#FFFFFF" />
      <rect y="8.7" width="18" height="4.3" fill="#138808" />
      <circle cx="9" cy="6.5" r="1.4" fill="none" stroke="#000080" strokeWidth="0.7" />
    </>
  ),
  AED: (
    <>
      <rect x="4.8" width="13.2" height="4.3" fill="#00732F" />
      <rect x="4.8" y="4.3" width="13.2" height="4.4" fill="#FFFFFF" />
      <rect x="4.8" y="8.7" width="13.2" height="4.3" fill="#111827" />
      <rect width="4.8" height="13" fill="#FF0000" />
    </>
  ),
  SAR: (
    <>
      <rect width="18" height="13" fill="#006C35" />
      <rect x="4" y="4.6" width="10" height="1.5" rx="0.75" fill="#FFFFFF" />
      <rect x="5.5" y="7.8" width="7" height="1.1" rx="0.55" fill="#FFFFFF" />
    </>
  ),
  NZD: (
    <>
      <rect width="18" height="13" fill="#012169" />
      <path d="M4.2 0V6.5M0 3.25H8.4" stroke="#FFFFFF" strokeWidth="1.7" />
      <path d="M4.2 0V6.5M0 3.25H8.4" stroke="#C8102E" strokeWidth="0.85" />
      <circle cx="13.5" cy="3.5" r="0.9" fill="#C8102E" stroke="#FFFFFF" strokeWidth="0.35" />
      <circle cx="15" cy="6.5" r="0.9" fill="#C8102E" stroke="#FFFFFF" strokeWidth="0.35" />
      <circle cx="13.5" cy="9.5" r="0.9" fill="#C8102E" stroke="#FFFFFF" strokeWidth="0.35" />
    </>
  ),
  USDT: (
    <>
      <rect width="18" height="13" fill="#26A17B" />
      <rect x="5.5" y="3.3" width="7" height="1.5" fill="#FFFFFF" />
      <rect x="8.2" y="3.8" width="1.6" height="6.2" fill="#FFFFFF" />
      <ellipse cx="9" cy="6.8" rx="4.2" ry="1.1" fill="none" stroke="#FFFFFF" strokeWidth="0.9" />
    </>
  ),
};

export const CurrencyFlag: React.FC<CurrencyFlagProps> = ({
  code,
  size = 'md',
  className = '',
}) => {
  const svgBody = FLAG_SVG[code];
  const dims = size === 'sm' ? 'h-[12px] w-[16px]' : 'h-[13px] w-[18px]';

  if (svgBody) {
    return (
      <svg
        viewBox="0 0 18 13"
        aria-hidden="true"
        className={`shrink-0 rounded-[2.5px] ring-1 ring-inset ring-black/10 dark:ring-white/15 ${dims} ${className}`}
      >
        {svgBody}
      </svg>
    );
  }

  const item = getCurrencyPickerItem(code);
  const symbolText = item.displaySymbol.slice(0, 3);
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-[3px] bg-[#ECEAF7] dark:bg-[#26262E] text-[9px] font-semibold leading-none text-[#4A4668] dark:text-[#CFCFD8] tabular-nums ${
        size === 'sm' ? 'h-[14px] min-w-[16px] px-0.5' : 'h-[15px] min-w-[18px] px-1'
      } ${className}`}
    >
      {symbolText}
    </span>
  );
};
