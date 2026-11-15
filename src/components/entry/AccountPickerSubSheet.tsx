import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Search, Users, Wallet, X } from 'lucide-react';
import { type Account } from '../../db';
import { cn, formatCurrency } from '../../lib/utils';

interface AccountPickerSubSheetProps {
  isOpen: boolean;
  title?: string;
  accounts: Account[];
  selectedAccountId: string;
  excludeAccountId?: string;
  onSelect: (accountId: string) => void;
  onClose: () => void;
}

export const AccountPickerSubSheet: React.FC<AccountPickerSubSheetProps> = ({
  isOpen,
  title = 'Accounts',
  accounts,
  selectedAccountId,
  excludeAccountId,
  onSelect,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (isOpen) {
      setSearch('');
    }
  }, [isOpen]);

  const { sharedAccounts, personalAccounts } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const visible = accounts.filter((acc) => {
      if (excludeAccountId && acc.id === excludeAccountId) return false;
      if (q && !acc.name.toLowerCase().includes(q)) return false;
      return true;
    });

    return {
      sharedAccounts: visible.filter((a) => Boolean(a.isShared)),
      personalAccounts: visible.filter((a) => !a.isShared),
    };
  }, [accounts, excludeAccountId, search]);

  if (!isOpen) return null;

  const renderAccountRow = (acc: Account) => {
    const active = acc.id === selectedAccountId;
    return (
      <button
        key={acc.id}
        type="button"
        onClick={() => {
          onSelect(acc.id);
          onClose();
        }}
        className={cn(
          'w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-left touch-manipulation transition-transform duration-140 active:scale-[0.98]',
          active
            ? 'bg-[#007AFF]/12 dark:bg-[#0A84FF]/16 border-[#007AFF]/40'
            : 'bg-[var(--bg-elevated)]/70 hover:bg-[var(--bg-elevated)] border-[var(--border-subtle)]/70'
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="size-7 rounded-lg flex items-center justify-center shrink-0 text-white shadow-2xs"
            style={{
              background:
                acc.accentColor || (acc.isShared ? '#007AFF' : '#6366F1'),
            }}
          >
            {acc.isShared ? (
              <Users className="size-3.5" />
            ) : (
              <Wallet className="size-3.5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
              {acc.isPocket ? `↳ ${acc.name}` : acc.name}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
              {formatCurrency(acc.balance, acc.currency)}
            </div>
          </div>
        </div>

        {active && (
          <span className="size-5 rounded-full bg-[#007AFF] dark:bg-[#0A84FF] text-white flex items-center justify-center shrink-0">
            <Check className="size-3 stroke-[2.75]" />
          </span>
        )}
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 emil-modal-backdrop"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[82dvh] flex flex-col rounded-t-[28px] sm:rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl emil-sub-sheet overflow-hidden"
      >
        {/* Top Handle & Header */}
        <div className="px-5 pt-3 pb-3 border-b border-[var(--border-subtle)]/70 shrink-0">
          <div className="w-10 h-1 rounded-full bg-neutral-400/40 dark:bg-white/25 mx-auto mb-3 sm:hidden" />
          <div className="relative flex items-center justify-center min-h-[40px]">
            <button
              type="button"
              aria-label="Close account picker"
              onClick={onClose}
              className="absolute left-0 size-10 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] touch-manipulation active:scale-[0.95]"
            >
              <X className="size-4.5" />
            </button>
            <h3 className="font-headline text-base font-bold text-[var(--text-primary)]">
              {title}
            </h3>
          </div>
        </div>

        {/* Grouped Accounts Scroll List */}
        <div className="flex-1 overflow-y-auto sheet-content px-5 py-3 space-y-4">
          {sharedAccounts.length > 0 && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() =>
                  setCollapsed((p) => ({ ...p, shared: !p.shared }))
                }
                className="w-full flex items-center justify-between text-[11px] font-semibold tracking-wider text-[var(--text-muted)] px-1 py-1 touch-manipulation"
              >
                <span>SHARED</span>
                {collapsed.shared && !search.trim() ? (
                  <ChevronDown className="size-3.5" />
                ) : (
                  <ChevronUp className="size-3.5" />
                )}
              </button>
              {(!collapsed.shared || search.trim()) && (
                <div className="space-y-1.5">
                  {sharedAccounts.map(renderAccountRow)}
                </div>
              )}
            </div>
          )}

          {personalAccounts.length > 0 && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() =>
                  setCollapsed((p) => ({ ...p, personal: !p.personal }))
                }
                className="w-full flex items-center justify-between text-[11px] font-semibold tracking-wider text-[var(--text-muted)] px-1 py-1 touch-manipulation"
              >
                <span>MY ACCOUNTS</span>
                {collapsed.personal && !search.trim() ? (
                  <ChevronDown className="size-3.5" />
                ) : (
                  <ChevronUp className="size-3.5" />
                )}
              </button>
              {(!collapsed.personal || search.trim()) && (
                <div className="space-y-1.5">
                  {personalAccounts.map(renderAccountRow)}
                </div>
              )}
            </div>
          )}

          {sharedAccounts.length === 0 && personalAccounts.length === 0 && (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">
              No matching accounts found.
            </div>
          )}
        </div>

        {/* Thumb-Zone Bottom Search */}
        <div className="px-5 pt-2.5 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-[var(--border-subtle)]/70 bg-[var(--bg-surface)] shrink-0">
          <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] focus-within:border-[#007AFF] dark:focus-within:border-[#0A84FF]">
            <Search className="size-4 text-[var(--text-muted)] shrink-0" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search accounts"
              className="w-full min-w-0 bg-transparent text-[16px] sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
