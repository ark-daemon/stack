import React from 'react';

const TRAILING_CENTS_RE = /^(.+?)(\.\d{1,2})$/;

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

export interface MoneyTextProps {
  value: string;
  muteCents?: boolean;
  className?: string;
}

/**
 * Renders formatted currency text in Figtree tabular numerals with de-emphasized decimal cents
 * (46% opacity) so whole amounts scan cleanly across hero cards, wallets, and transaction rows.
 */
export const MoneyText: React.FC<MoneyTextProps> = ({
  value,
  muteCents = true,
  className = '',
}) => {
  if (!muteCents) {
    return <span className={`tabular-nums ${className}`}>{value}</span>;
  }
  const {whole, fraction} = splitMoneyCents(value);
  return (
    <span className={`tabular-nums ${className}`}>
      {whole}
      {fraction && <span className="money-cents">{fraction}</span>}
    </span>
  );
};
