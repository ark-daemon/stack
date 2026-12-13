import React from 'react';
import {formatCurrency} from '../lib/format';
import type {CurrencyCode} from '../types/finance';

const TRAILING_CENTS_RE = /^(.+?)(\.\d{1,2})$/;
const MONEY_PARTS_RE =
  /^([+−-])?\s*(US\$|CA\$|A\$|S\$|HK\$|NT\$|NZ\$|MX\$|R\$|RM\s?|Rp\s?|₱|\$|€|£|¥|₩|฿|₫|₹|₺|₪|₦|₴|₽|[A-Z]{3}\s)?(.*)$/;

export interface MoneyParts {
  sign: string;
  symbol: string;
  whole: string;
  fraction: string | null;
}

/**
 * Splits a formatted currency string into its whole portion and trailing decimal cents
 * (e.g. "₱245,486.00" -> { whole: "₱245,486", fraction: ".00" }).
 * Skips masked strings ("••••") and compact suffixes ("₱1.2M", "₱858K").
 */
export function splitMoneyCents(text: string): {whole: string; fraction: string | null} {
  if (!text || text.includes('•')) {
    return {whole: text, fraction: null};
  }
  const match = TRAILING_CENTS_RE.exec(text);
  if (!match) {
    return {whole: text, fraction: null};
  }
  return {whole: match[1], fraction: match[2]};
}

/**
 * Splits a formatted currency string into optical typographic segments:
 * sign (+ / − / -), currency symbol (₱, $, US$, etc.), whole amount, and trailing decimal cents.
 */
export function splitMoneyParts(text: string): MoneyParts {
  if (!text) return {sign: '', symbol: '', whole: '', fraction: null};
  if (text.includes('•')) {
    const maskedMatch = /^([+−-])?\s*(₱|\$|€|£|¥)?(.*)$/.exec(text);
    return {
      sign: maskedMatch?.[1] ?? '',
      symbol: maskedMatch?.[2] ?? '',
      whole: maskedMatch?.[3] ?? text,
      fraction: null,
    };
  }

  const m = MONEY_PARTS_RE.exec(text);
  const sign = m?.[1] ?? '';
  const symbol = (m?.[2] ?? '').trimEnd();
  const rest = m?.[3] ?? text;
  const {whole, fraction} = splitMoneyCents(rest);

  return {sign, symbol, whole, fraction};
}

export interface MoneyTextProps {
  value: string;
  muteCents?: boolean;
  className?: string;
}

/**
 * Unified currency display component across Stakd:
 * - Renders tabular Figtree numerals
 * - Optically balances the currency symbol (₱, $, etc.) at weight 400, 75% opacity, 0.92em
 * - Mutes trailing decimal cents (".00") at 48% opacity so whole amounts scan effortlessly
 */
export const MoneyText: React.FC<MoneyTextProps> = React.memo(
  ({value, muteCents = true, className = ''}) => {
    const {sign, symbol, whole, fraction} = splitMoneyParts(value);
    const displaySign = sign === '-' ? '−' : sign;
    return (
      <span className={`tabular-nums ${className}`}>
        {displaySign && <span className="money-sign">{displaySign}</span>}
        {symbol && <span className="money-symbol">{symbol}</span>}
        {whole}
        {fraction && (muteCents ? <span className="money-cents">{fraction}</span> : fraction)}
      </span>
    );
  }
);

export interface CurrencyAmountProps {
  amount: number;
  currency: CurrencyCode;
  compact?: boolean;
  signed?: boolean;
  whole?: boolean;
  masked?: boolean;
  prefix?: string;
  suffix?: string;
  muteCents?: boolean;
  className?: string;
}

/**
 * Formats and renders a numeric amount through `<MoneyText>` so every page shares
 * identical symbol optical weight, tabular alignment, and faded decimal cents.
 */
export const CurrencyAmount: React.FC<CurrencyAmountProps> = React.memo(
  ({
    amount,
    currency,
    compact,
    signed,
    whole,
    masked,
    prefix = '',
    suffix = '',
    muteCents = true,
    className = '',
  }) => {
    const formatted = formatCurrency(amount, currency, {compact, signed, whole, masked});
    if (!prefix && !suffix) {
      return <MoneyText value={formatted} muteCents={muteCents} className={className} />;
    }
    return (
      <span className={`tabular-nums ${className}`}>
        {prefix && <MoneyText value={`${prefix}${formatted}`} muteCents={muteCents} />}
        {!prefix && <MoneyText value={formatted} muteCents={muteCents} />}
        {suffix}
      </span>
    );
  }
);
