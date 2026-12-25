import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Check, ChevronDown, Search, X} from './icons';
import {CurrencyFlag} from './CurrencyFlag';
import {CurrencySkylineBanner} from './CurrencySkyline';
import {FloatingPopover} from './FloatingPopover';
import {
  buildQuickPickCurrencies,
  getCurrencyPickerItem,
  getRecentCurrencies,
  recordRecentCurrency,
  searchCurrencies,
} from '../lib/currencyMeta';
import {triggerHaptic} from '../lib/haptics';
import {DOLLAR_CURRENCIES, type CurrencyCode} from '../types/finance';

export interface CurrencyPickerPopoverProps {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  value: CurrencyCode;
  onChange: (code: CurrencyCode) => void;
  onClose: () => void;
  align?: 'left' | 'right' | 'match';
  showDollarDisambiguation?: boolean;
}

export const CurrencyPickerPopover: React.FC<CurrencyPickerPopoverProps> = ({
  open,
  anchorRef,
  value,
  onChange,
  onClose,
  align = 'right',
  showDollarDisambiguation = false,
}) => {
  const [query, setQuery] = useState('');
  const [hoveredCode, setHoveredCode] = useState<CurrencyCode | null>(null);
  const [recentCodes, setRecentCodes] = useState<CurrencyCode[]>(() => getRecentCurrencies());
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setHoveredCode(null);
    setRecentCodes(getRecentCurrencies());
    const t = window.setTimeout(() => {
      // Auto-focus search on desktop/fine pointer without forcing mobile keyboard jump
      if (window.matchMedia('(pointer: fine)').matches) {
        searchRef.current?.focus();
      }
    }, 35);
    return () => window.clearTimeout(t);
  }, [open]);

  const quickPickCodes = useMemo(
    () => buildQuickPickCurrencies(recentCodes, value),
    [recentCodes, value]
  );

  const filteredItems = useMemo(() => searchCurrencies(query), [query]);
  const previewCode: CurrencyCode = hoveredCode ?? filteredItems[0]?.code ?? value;
  const activeBannerCode: CurrencyCode = hoveredCode ?? value;

  const handleSelect = (code: CurrencyCode) => {
    triggerHaptic('selection');
    setRecentCodes(recordRecentCurrency(code));
    onChange(code);
    onClose();
  };

  return (
    <FloatingPopover
      open={open}
      anchorRef={anchorRef}
      onClose={onClose}
      align={align}
      minWidth={286}
      maxWidth={344}
      className="p-2.5 flex flex-col-reverse sm:flex-col gap-2"
    >
      {/* Multi-field instant search (bottom on mobile, top on desktop) */}
      <div className="shrink-0 flex items-center gap-2 rounded-full border border-[#ECEBF5] dark:border-white/[0.08] bg-[#F8F8FC] dark:bg-[var(--surface-input)] px-3 py-2 sm:py-1.5 focus-within:border-brand-ink">
        <Search className="h-3.5 w-3.5 shrink-0 text-[#6E6C7A] dark:text-[#9B97B0]" />
        <input
          ref={searchRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search currency, country, or code..."
          aria-label="Search currency, country, or code"
          enterKeyHint="search"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          className="focus-ring-none w-full bg-transparent text-[13px] sm:text-xs text-[#1E1D26] dark:text-[#F2F1FA] placeholder:text-[#6E6C7A] dark:placeholder:text-[#8A86A0] focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear currency search"
            className="text-[#6E6C7A] hover:text-[#1E1D26] dark:hover:text-white shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div
        className="flex flex-col gap-2 min-h-0 flex-1"
        onMouseLeave={() => setHoveredCode(null)}
      >
        {/* Destination Passport Skyline Header */}
        <CurrencySkylineBanner code={query.trim() ? previewCode : activeBannerCode} />
        {/* Ambiguous $ dollar currency banner when user typed bare $ */}
        {showDollarDisambiguation && !query.trim() && (
          <div className="space-y-1">
            <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-[#6E6C7A] dark:text-[#9B97B0]">
              Dollar Currencies
            </p>
            <div className="mobile-h-scroll flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {DOLLAR_CURRENCIES.map((code) => {
                const active = value === code;
                return (
                  <button
                    key={`amb_${code}`}
                    type="button"
                    onClick={() => handleSelect(code)}
                    className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold tabular-nums transition ${
                      active
                        ? 'border-brand-ink bg-primary text-primary-foreground'
                        : 'border-[#ECEBF5] dark:border-white/[0.08] bg-[#F8F8FC] dark:bg-[var(--surface-card)] text-[#1E1D26] dark:text-[#F4F4F6] hover:border-brand-ink/45'
                    }`}
                  >
                    <CurrencyFlag code={code} size="sm" />
                    <span>{code}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Popular / Recent single compact quick-pick row */}
        {!query.trim() && (
          <div className="space-y-1">
            <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-[#6E6C7A] dark:text-[#9B97B0]">
              Popular &amp; Recent
            </p>
            <div className="mobile-h-scroll flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {quickPickCodes.map((code) => {
                const item = getCurrencyPickerItem(code);
                const active = value === code;
                return (
                  <button
                    key={`qp_${code}`}
                    type="button"
                    onMouseEnter={() => setHoveredCode(code)}
                    onFocus={() => setHoveredCode(code)}
                    onClick={() => handleSelect(code)}
                    title={`${item.code} · ${item.name}`}
                    className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold tabular-nums transition ${
                      active
                        ? 'border-brand-ink bg-accent text-brand-ink'
                        : 'border-[#ECEBF5] dark:border-white/[0.08] bg-[#F8F8FC] dark:bg-[var(--surface-card)] text-[#1E1D26] dark:text-[#F4F4F6] hover:border-brand-ink/45'
                    }`}
                  >
                    <CurrencyFlag code={item.code} size="sm" />
                    <span>{item.code}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Full-name scrollable currency list */}
        <div
          role="listbox"
          aria-label="Currencies"
          className="flex-1 min-h-0 max-h-[min(210px,calc(var(--popover-max-h,300px)-146px))] overflow-y-auto overscroll-contain space-y-0.5 pr-0.5"
        >
          {filteredItems.length === 0 ? (
            <p className="py-5 text-center text-xs text-[#6E6C7A] dark:text-[#9B97B0]">
              No currencies match "{query}".
            </p>
          ) : (
            filteredItems.map((item) => {
              const active = value === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseEnter={() => setHoveredCode(item.code)}
                  onFocus={() => setHoveredCode(item.code)}
                  onClick={() => handleSelect(item.code)}
                  className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                    active
                      ? 'bg-accent text-brand-ink'
                      : 'text-[#1E1D26] dark:text-[#F2F1FA] hover:bg-[#F8F8FC] dark:hover:bg-[#2A2B2E]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <CurrencyFlag code={item.code} size="md" />
                    <span className="min-w-0 truncate text-xs">
                      <span className="font-semibold tabular-nums">{item.code}</span>
                      <span className="mx-1 opacity-45">·</span>
                      <span
                        className={
                          active
                            ? 'font-medium text-brand-ink'
                            : 'font-normal text-[#6E6C7A] dark:text-[#9B97B0]'
                        }
                      >
                        {item.name}
                      </span>
                    </span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-xs tabular-nums font-medium ${
                        active ? 'text-brand-ink' : 'text-[#6E6C7A] dark:text-[#9B97B0]'
                      }`}
                    >
                      {item.displaySymbol}
                    </span>
                    {active && <Check className="h-3.5 w-3.5 text-brand-ink shrink-0" />}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </FloatingPopover>
  );
};

export interface CurrencyPickerProps {
  value: CurrencyCode;
  onChange: (code: CurrencyCode) => void;
  disabled?: boolean;
  compactTrigger?: boolean;
  align?: 'left' | 'right' | 'match';
  ariaLabel?: string;
  className?: string;
}

export const CurrencyPicker: React.FC<CurrencyPickerProps> = ({
  value,
  onChange,
  disabled = false,
  compactTrigger = false,
  align = 'right',
  ariaLabel = 'Currency',
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const selected = getCurrencyPickerItem(value);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          triggerHaptic('selection');
          setOpen((v) => !v);
        }}
        className={`w-full min-h-[46px] flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left text-sm transition disabled:opacity-60 ${
          open
            ? 'border-brand-ink bg-white dark:bg-[var(--surface-card)] ring-2 ring-brand-ink/20'
            : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] hover:border-brand-ink/40'
        } ${className}`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <CurrencyFlag code={selected.code} size="md" />
          {compactTrigger ? (
            <span className="font-semibold tabular-nums text-[#1E1D26] dark:text-[#F2F1FA] truncate">
              {selected.code}
            </span>
          ) : (
            <span className="truncate text-xs sm:text-sm text-[#1E1D26] dark:text-[#F2F1FA]">
              <span className="font-semibold tabular-nums">{selected.code}</span>
              <span className="mx-1 opacity-45">·</span>
              <span className="text-[#6E6C7A] dark:text-[#9B97B0]">{selected.name}</span>
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#6E6C7A] dark:text-[#9B97B0] transition-transform duration-150 ease-[var(--ease-out)] ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      <CurrencyPickerPopover
        open={open}
        anchorRef={btnRef}
        value={value}
        onChange={onChange}
        onClose={() => setOpen(false)}
        align={align}
      />
    </>
  );
};
