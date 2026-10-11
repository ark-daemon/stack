import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export type CurrencyCode = 'PHP' | 'USD' | 'USDT';

export const CURRENCY_META: Record<
  CurrencyCode,
  { symbol: string; label: string; badge: string }
> = {
  PHP: { symbol: '₱', label: 'PHP ₱', badge: '₱' },
  USD: { symbol: '$', label: 'USD $', badge: '$' },
  USDT: { symbol: '₮', label: 'USDT ₮', badge: '₮' },
};

export function formatCurrency(
  amount: number,
  currency: CurrencyCode = 'PHP',
  options?: { compact?: boolean; showSign?: boolean }
): string {
  const meta = CURRENCY_META[currency] || CURRENCY_META.PHP;
  const abs = Math.abs(amount);
  const sign =
    amount < 0 ? '-' : options?.showSign && amount > 0 ? '+' : '';

  if (options?.compact && abs >= 1_000_000) {
    return `${sign}${meta.symbol}${(abs / 1_000_000).toFixed(2)}M`;
  }

  const formatted = new Intl.NumberFormat('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);

  return `${sign}${meta.symbol}${formatted}`;
}
