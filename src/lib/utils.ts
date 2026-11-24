import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export type CurrencyCode = string;

export interface CurrencyMeta {
  code: string;
  name: string;
  symbol: string;
  label: string;
  badge: string;
  decimals: number;
}

export const CURRENCY_META: Record<string, CurrencyMeta> = {
  PHP: { code: 'PHP', name: 'Philippine Peso', symbol: '₱', label: 'PHP ₱', badge: '₱', decimals: 2 },
  SGD: { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', label: 'SGD S$', badge: 'S$', decimals: 2 },
  USD: { code: 'USD', name: 'US Dollar', symbol: '$', label: 'USD $', badge: '$', decimals: 2 },
  USDT: { code: 'USDT', name: 'Tether USD', symbol: '₮', label: 'USDT ₮', badge: '₮', decimals: 2 },
  JPY: { code: 'JPY', name: 'Japanese Yen', symbol: '¥', label: 'JPY ¥', badge: '¥', decimals: 0 },
  EUR: { code: 'EUR', name: 'Euro', symbol: '€', label: 'EUR €', badge: '€', decimals: 2 },
  GBP: { code: 'GBP', name: 'British Pound', symbol: '£', label: 'GBP £', badge: '£', decimals: 2 },
  KRW: { code: 'KRW', name: 'South Korean Won', symbol: '₩', label: 'KRW ₩', badge: '₩', decimals: 0 },
  THB: { code: 'THB', name: 'Thai Baht', symbol: '฿', label: 'THB ฿', badge: '฿', decimals: 2 },
  VND: { code: 'VND', name: 'Vietnamese Dong', symbol: '₫', label: 'VND ₫', badge: '₫', decimals: 0 },
  MYR: { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM', label: 'MYR RM', badge: 'RM', decimals: 2 },
  HKD: { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$', label: 'HKD HK$', badge: 'HK$', decimals: 2 },
  TWD: { code: 'TWD', name: 'New Taiwan Dollar', symbol: 'NT$', label: 'TWD NT$', badge: 'NT$', decimals: 2 },
  AUD: { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', label: 'AUD A$', badge: 'A$', decimals: 2 },
  CAD: { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', label: 'CAD C$', badge: 'C$', decimals: 2 },
  CNY: { code: 'CNY', name: 'Chinese Yuan', symbol: 'CN¥', label: 'CNY ¥', badge: 'CN¥', decimals: 2 },
  IDR: { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp', label: 'IDR Rp', badge: 'Rp', decimals: 0 },
};

export const SUPPORTED_CURRENCIES: readonly CurrencyMeta[] = Object.values(CURRENCY_META);

export function getCurrencyMeta(currency?: CurrencyCode): CurrencyMeta {
  const code = (currency || 'PHP').trim().toUpperCase();
  if (CURRENCY_META[code]) {
    return CURRENCY_META[code];
  }
  return {
    code,
    name: code,
    symbol: `${code} `,
    label: code,
    badge: code,
    decimals: 2,
  };
}

export function formatCurrency(
  amount: number,
  currency: CurrencyCode = 'PHP',
  options?: { compact?: boolean; showSign?: boolean }
): string {
  const meta = getCurrencyMeta(currency);
  const abs = Math.abs(amount);
  const sign =
    amount < 0 ? '-' : options?.showSign && amount > 0 ? '+' : '';

  if (options?.compact && abs >= 1_000_000) {
    return `${sign}${meta.symbol}${(abs / 1_000_000).toFixed(2)}M`;
  }

  const formatted = new Intl.NumberFormat('en-PH', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  }).format(abs);

  return `${sign}${meta.symbol}${formatted}`;
}
