import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUpRight,
  Landmark,
  Moon,
  Plus,
  Search,
  Sun,
  Wallet,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import {
  type Account,
  type CurrencyCode,
  type OlaLoan,
  type Transaction,
} from '../db';
import { convertCurrency } from '../services/fx';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Input } from './ui/input';
import { cn, formatCurrency } from '../lib/utils';

export interface CommandPaletteNavTarget {
  id: string;
  label: string;
  shortcut?: string;
}

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  transactions: Transaction[];
  accounts: Account[];
  loans: OlaLoan[];
  displayCurrency: CurrencyCode;
  usdToPhp: number;
  isDarkMode: boolean;
  navItems: CommandPaletteNavTarget[];
  onNavigate: (viewId: string) => void;
  onNewTransaction: (mode: 'quick' | 'expense' | 'income' | 'transfer') => void;
  onSelectAccount: (accountId: string) => void;
  onToggleTheme: () => void;
  onSwitchCurrency: (currency: CurrencyCode) => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  transactions,
  accounts,
  loans,
  displayCurrency,
  usdToPhp,
  isDarkMode,
  navItems,
  onNavigate,
  onNewTransaction,
  onSelectAccount,
  onToggleTheme,
  onSwitchCurrency,
}) => {
  if (!isOpen) return null;

  return (
    <CommandPaletteModalInner
      isOpen={isOpen}
      onClose={onClose}
      transactions={transactions}
      accounts={accounts}
      loans={loans}
      displayCurrency={displayCurrency}
      usdToPhp={usdToPhp}
      isDarkMode={isDarkMode}
      navItems={navItems}
      onNavigate={onNavigate}
      onNewTransaction={onNewTransaction}
      onSelectAccount={onSelectAccount}
      onToggleTheme={onToggleTheme}
      onSwitchCurrency={onSwitchCurrency}
    />
  );
};

const CommandPaletteModalInner: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  transactions,
  accounts,
  loans,
  displayCurrency,
  usdToPhp,
  isDarkMode,
  navItems,
  onNavigate,
  onNewTransaction,
  onSelectAccount,
  onToggleTheme,
  onSwitchCurrency,
}) => {
  const [query, setQuery] = useState('');

  const accountMap = useMemo(() => {
    const map = new Map<string, Account>();
    accounts.forEach((a) => map.set(a.id, a));
    return map;
  }, [accounts]);

  const trimmed = query.trim().toLowerCase();

  const matchingTx = useMemo(() => {
    const source = trimmed
      ? transactions.filter((tx) => {
          const accName =
            accountMap.get(tx.sourceAccountId)?.name.toLowerCase() ?? '';
          return (
            tx.note?.toLowerCase().includes(trimmed) ||
            tx.category.toLowerCase().includes(trimmed) ||
            accName.includes(trimmed) ||
            tx.tags?.some((t) => t.toLowerCase().includes(trimmed))
          );
        })
      : transactions;
    return source.slice(0, 4);
  }, [transactions, trimmed, accountMap]);

  const matchingAccounts = useMemo(() => {
    const top = accounts.filter((a) => !a.isPocket);
    const list = trimmed
      ? top.filter(
          (a) =>
            a.name.toLowerCase().includes(trimmed) ||
            a.type.toLowerCase().includes(trimmed)
        )
      : top;
    return list.slice(0, 4);
  }, [accounts, trimmed]);

  const matchingLoans = useMemo(() => {
    const active = loans.filter((l) => l.status === 'active');
    const list = trimmed
      ? active.filter(
          (l) =>
            l.appName.toLowerCase().includes(trimmed) ||
            l.loanLabel?.toLowerCase().includes(trimmed)
        )
      : active;
    return list.slice(0, 2);
  }, [loans, trimmed]);

  const matchingNavs = useMemo(() => {
    if (!trimmed) return navItems.slice(0, 5);
    return navItems.filter((n) => n.label.toLowerCase().includes(trimmed));
  }, [navItems, trimmed]);

  const nextCurrency: CurrencyCode =
    displayCurrency === 'PHP' ? 'USD' : displayCurrency === 'USD' ? 'USDT' : 'PHP';

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-2xl p-0 gap-0 overflow-hidden rounded-2xl bg-card border-border shadow-2xl">
        <DialogHeader className="sr-only">
          <DialogTitle>Command Palette and Quick Search</DialogTitle>
          <DialogDescription>
            Search transactions, accounts, loans, or jump directly to any
            section.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2.5 px-4 pr-12 py-3 border-b border-border">
          <Search className="size-4 text-muted-foreground shrink-0" />
          <Input
            type="search"
            autoFocus
            aria-label="Search transactions, accounts, and commands"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search transactions, banks, OLA loans, or views..."
            className="border-0 bg-transparent shadow-none focus-visible:ring-0 px-0 text-sm"
          />
          <kbd className="hidden sm:inline-flex px-2 py-0.5 rounded-md bg-muted text-muted-foreground font-mono text-[11px] font-semibold border border-border">
            ⌘K
          </kbd>
        </div>

        {/* Quick Actions Strip */}
        <div className="px-4 py-2.5 bg-muted/40 border-b border-border flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="xs"
            onClick={() => {
              onClose();
              onNewTransaction('quick');
            }}
            className="rounded-full gap-1 font-semibold"
          >
            <Plus className="size-3.5" />
            <span>Record Transaction</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => {
              onClose();
              onNewTransaction('transfer');
            }}
            className="rounded-full gap-1 bg-card"
          >
            <ArrowRightLeft className="size-3" />
            <span>Transfer</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => {
              onSwitchCurrency(nextCurrency);
            }}
            className="rounded-full gap-1 bg-card"
          >
            <span>Switch to {nextCurrency}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={onToggleTheme}
            className="rounded-full gap-1 bg-card"
          >
            {isDarkMode ? (
              <Sun className="size-3 text-amber-400" />
            ) : (
              <Moon className="size-3 text-primary" />
            )}
            <span>{isDarkMode ? 'Light Theme' : 'Dark Theme'}</span>
          </Button>
        </div>

        <div className="max-h-[60dvh] overflow-y-auto p-4 space-y-5">
          {/* Matching Transactions */}
          {matchingTx.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-1">
                <span>Matching Transactions</span>
                <span>{matchingTx.length} shown</span>
              </div>
              <div className="space-y-1.5">
                {matchingTx.map((tx) => {
                  const src = accountMap.get(tx.sourceAccountId);
                  const valDisp = convertCurrency(
                    tx.amount,
                    tx.currency,
                    displayCurrency,
                    usdToPhp
                  );
                  return (
                    <Button
                      key={tx.id}
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        onNavigate('transactions');
                        onClose();
                      }}
                      className="w-full h-auto py-2.5 px-3 rounded-xl justify-between gap-3 bg-muted/40 hover:bg-accent/60 text-left font-normal"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={cn(
                            'size-8 rounded-lg flex items-center justify-center shrink-0',
                            tx.type === 'income'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : tx.type === 'transfer'
                              ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                              : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          )}
                        >
                          {tx.type === 'income' ? (
                            <ArrowDownLeft className="size-4" />
                          ) : tx.type === 'transfer' ? (
                            <ArrowRightLeft className="size-4" />
                          ) : (
                            <ArrowUpRight className="size-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-foreground truncate">
                            {tx.note || tx.category}
                          </div>
                          <div className="text-xs text-muted-foreground truncate">
                            {src?.name || tx.sourceAccountId} · {tx.category} ·{' '}
                            {format(parseISO(tx.date), 'MMM d')}
                          </div>
                        </div>
                      </div>
                      <span
                        className={cn(
                          'text-sm font-bold tabular-nums shrink-0',
                          tx.type === 'income'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : tx.type === 'transfer'
                            ? 'text-sky-600 dark:text-sky-400'
                            : 'text-rose-600 dark:text-rose-400'
                        )}
                      >
                        {tx.type === 'income'
                          ? '+'
                          : tx.type === 'expense'
                          ? '-'
                          : ''}
                        {formatCurrency(valDisp, displayCurrency)}
                      </span>
                    </Button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Institutions & Active OLAs */}
          {(matchingAccounts.length > 0 || matchingLoans.length > 0) && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-1">
                <span>Institutions &amp; Debts</span>
                <span>Click to filter ledger</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchingAccounts.map((acc) => (
                  <Button
                    key={acc.id}
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      onSelectAccount(acc.id);
                      onNavigate('transactions');
                      onClose();
                    }}
                    className="h-auto p-3 rounded-xl bg-muted/50 hover:bg-muted border border-border justify-between gap-2 text-left font-normal"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="size-8 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0"
                        style={{
                          backgroundColor: acc.accentColor || '#9A5B0C',
                        }}
                      >
                        <Wallet className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-foreground truncate">
                          {acc.name}
                        </div>
                        <div className="text-[11px] text-muted-foreground capitalize">
                          {acc.type}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-bold tabular-nums text-foreground shrink-0">
                      {formatCurrency(
                        convertCurrency(
                          acc.balance,
                          acc.currency,
                          displayCurrency,
                          usdToPhp
                        ),
                        displayCurrency
                      )}
                    </span>
                  </Button>
                ))}

                {matchingLoans.map((loan) => {
                  const remaining =
                    Math.max(0, loan.totalInstallments - loan.paidInstallments) *
                    loan.installmentAmount;
                  return (
                    <Button
                      key={loan.id}
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        onNavigate('recurring');
                        onClose();
                      }}
                      className="h-auto p-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/15 border border-rose-500/25 justify-between gap-2 text-left font-normal"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="size-8 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0">
                          <Landmark className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-foreground truncate">
                            {loan.appName}
                          </div>
                          <div className="text-[11px] text-rose-600 dark:text-rose-400">
                            {loan.totalInstallments - loan.paidInstallments}{' '}
                            installments left
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-bold tabular-nums text-rose-600 dark:text-rose-400 shrink-0">
                        {formatCurrency(
                          convertCurrency(
                            remaining,
                            'PHP',
                            displayCurrency,
                            usdToPhp
                          ),
                          displayCurrency
                        )}
                      </span>
                    </Button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Navigation Jumps */}
          {matchingNavs.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-1">
                Navigation Jumps
              </div>
              <div className="space-y-1">
                {matchingNavs.map((nav) => (
                  <Button
                    key={nav.id}
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      onNavigate(nav.id);
                      onClose();
                    }}
                    className="w-full h-9 px-3 rounded-xl justify-between text-xs font-medium hover:bg-muted"
                  >
                    <span className="flex items-center gap-2">
                      <ArrowRight className="size-3.5 text-primary" />
                      <span>Go to {nav.label}</span>
                    </span>
                    <Badge variant="secondary" className="text-[10px]">
                      Jump
                    </Badge>
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
