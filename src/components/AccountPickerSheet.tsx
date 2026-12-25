import React, {useEffect, useMemo, useState} from 'react';
import {Check, Search, X} from './icons';
import {AccountLogo} from './AccountLogo';
import {SheetModal} from './SheetModal';
import {formatCurrency} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import type {QuickEntryAccountOption} from '../lib/quickEntry';
import type {AccountType, CurrencyCode} from '../types/finance';

const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  bank: 'Debit',
  ewallet: 'E-Wallet',
  cash: 'Cash',
  stored_value: 'Stored Value',
  crypto: 'Crypto',
  stocks: 'Brokerage',
};

interface AccountPickerSheetProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  options: QuickEntryAccountOption[];
  selectedId?: string | null;
  excludeId?: string | null;
  balanceById: Map<string, {balance: number; currency: CurrencyCode; isCreditCard: boolean}>;
  privacyMode: boolean;
  onSelect: (optionId: string) => void;
  onClose: () => void;
}

export const AccountPickerSheet: React.FC<AccountPickerSheetProps> = ({
  open,
  title = 'Select account',
  subtitle,
  options,
  selectedId,
  excludeId,
  balanceById,
  privacyMode,
  onSelect,
  onClose,
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const baseOptions = useMemo(
    () => (excludeId ? options.filter((o) => o.id !== excludeId) : options),
    [options, excludeId]
  );

  const visibleOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return baseOptions;
    return baseOptions.filter((o) =>
      `${o.name} ${o.institution ?? ''} ${o.currency} ${ACCOUNT_TYPE_LABEL[o.accountType] ?? ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [baseOptions, query]);

  const grouped = useMemo(() => {
    const personal = visibleOptions.filter((a) => !a.isCreditCard && a.scope !== 'together');
    const shared = visibleOptions.filter((a) => !a.isCreditCard && a.scope === 'together');
    const cards = visibleOptions.filter((a) => a.isCreditCard);
    const sections: {key: string; label: string; items: QuickEntryAccountOption[]}[] = [];
    if (personal.length > 0) sections.push({key: 'personal', label: 'Wallets', items: personal});
    if (shared.length > 0) sections.push({key: 'shared', label: 'Shared Wallets', items: shared});
    if (cards.length > 0) sections.push({key: 'cards', label: 'Credit Cards', items: cards});
    return sections;
  }, [visibleOptions]);

  const showSectionHeaders = grouped.length > 1;
  const showBottomSearch = baseOptions.length >= 6;

  return (
    <SheetModal
      open={open}
      title={title}
      subtitle={subtitle}
      zIndexClass="z-[60]"
      hideHeaderDivider
      maxWidthClass="sm:max-w-[460px] md:max-w-[460px] md:mx-auto"
      onClose={onClose}
      footer={
        <div className="space-y-2.5">
          {showBottomSearch && (
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#738291] dark:text-[#8E8F94]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search accounts…"
                aria-label="Search accounts"
                enterKeyHint="search"
                autoCorrect="off"
                className="w-full h-11 rounded-full border border-[#E2E0EC] dark:border-white/[0.09] bg-[#F8F7FC] dark:bg-[var(--surface-input)] pl-10 pr-9 text-sm text-[#111820] dark:text-[#F2F2F3] placeholder:text-[#738291] dark:placeholder:text-[#8E8F94] outline-none focus:border-brand-ink transition"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear account search"
                  className="absolute right-2.5 flex h-7 w-7 items-center justify-center rounded-full text-[#738291] hover:text-[#111820] dark:hover:text-[#F2F2F3]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              onClose();
            }}
            className="w-full min-h-[44px] rounded-full border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-sm font-semibold text-[#4E5D6C] dark:text-[#B3B3B8] hover:text-[#111820] dark:hover:text-[#F2F2F3] transition-colors"
          >
            Cancel
          </button>
        </div>
      }
    >
      <div data-account-picker-sheet className="space-y-4">
        {grouped.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#738291] dark:text-[#8E8F94]">
            {query.trim() ? `No accounts match "${query}".` : 'No active wallets available.'}
          </p>
        ) : (
          grouped.map((section) => (
            <div key={section.key} className="space-y-2">
              {showSectionHeaders && (
                <p className="px-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8E8F94]">
                  {section.label}
                </p>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                {section.items.map((opt) => {
                  const selected = opt.id === selectedId;
                  const info = balanceById.get(opt.id);
                  const metaLabel = opt.isCreditCard
                    ? `Credit · ${opt.currency}`
                    : `${ACCOUNT_TYPE_LABEL[opt.accountType] ?? 'Wallet'} · ${opt.currency}`;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-account-picker-card={opt.id}
                      aria-pressed={selected}
                      onClick={() => {
                        triggerHaptic('selection');
                        onSelect(opt.id);
                        onClose();
                      }}
                      className={`relative flex flex-col justify-between gap-2.5 rounded-2xl border p-3 text-left transition-colors ${
                        selected
                          ? 'border-brand-ink bg-accent/55 dark:bg-[#23203A] ring-1 ring-brand-ink/25'
                          : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#232426] hover:border-brand-ink/45'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <AccountLogo
                          name={opt.name}
                          institution={opt.institution}
                          preset={opt.preset}
                          accountType={opt.accountType}
                          isCreditCard={opt.isCreditCard}
                          color={opt.color}
                          size="sm"
                        />
                        {selected && (
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                            <Check className="h-3 w-3" weight="bold" />
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 space-y-0.5">
                        <p className="truncate text-xs font-semibold text-[#111820] dark:text-[#F2F2F3]">
                          {opt.name}
                        </p>
                        {info && (
                          <p className="truncate text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F2F2F3]">
                            {formatCurrency(info.balance, info.currency, {masked: privacyMode})}
                          </p>
                        )}
                        <p className="truncate text-[10px] font-medium text-[#738291] dark:text-[#8E8F94]">
                          {metaLabel}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </SheetModal>
  );
};
