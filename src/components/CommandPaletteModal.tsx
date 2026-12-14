import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  Compass,
  CreditCard,
  Eye,
  EyeOff,
  Globe2,
  Home,
  Landmark,
  LayoutGrid,
  Moon,
  PieChart,
  Plus,
  Repeat,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Tag,
  Target,
  Upload,
  Users,
  Wallet,
  X,
} from './icons';
import {motion} from 'motion/react';
import {AccountLogo} from './AccountLogo';
import {useFinance} from '../context/FinanceContext';
import {formatCurrency, formatShortDate} from '../lib/format';
import {lockPageScroll} from '../lib/scrollLock';
import {useFluidSheet} from '../lib/triggerOrigin';
import {CURRENCIES, type NavTab} from '../types/finance';

interface CommandPaletteModalProps {
  open: boolean;
  instant?: boolean;
  onClose: () => void;
  onNavigate: (tab: NavTab) => void;
  onAddTransaction: () => void;
  onAddAccount: () => void;
  onOpenTrackMore: () => void;
  onOpenCsvImport?: () => void;
  onStartTour?: () => void;
}

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  keywords?: string;
  rightText?: string;
  icon: React.ReactNode;
  customBadge?: React.ReactNode;
  action: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  instant = true,
  onClose,
  onNavigate,
  onAddTransaction,
  onAddAccount,
  onOpenTrackMore,
  onOpenCsvImport,
  onStartTour,
}) => {
  const {
    accounts,
    transactions,
    loans,
    spaces,
    activeSpaceId,
    setActiveSpace,
    currency,
    theme,
    privacyMode,
    toggleTheme,
    togglePrivacyMode,
    updatePreferences,
  } = useFinance();

  const [queryText, setQueryText] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const lastPointerPosRef = useRef<{x: number; y: number} | null>(null);

  const {rendered, isDragging, panelRef, panelStyle, backdropStyle, dragHandlers} = useFluidSheet({
    open,
    onClose,
    fallbackSelector: '[data-trigger="command-palette"]',
    enableDrag: true,
    pushBackCanvas: true,
    instant,
  });

  useEffect(() => {
    if (!open) return;
    setQueryText('');
    setSelectedIndex(0);
    lastPointerPosRef.current = null;
    inputRef.current?.focus();
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = queryText.trim().toLowerCase();
    const list: PaletteItem[] = [];

    const navItems: {tab: NavTab; label: string; subtitle: string; icon: React.ReactNode}[] = [
      {tab: 'overview', label: 'Home', subtitle: 'Net worth, this month & recent activity', icon: <Home className="h-4 w-4" />},
      {tab: 'portfolio', label: 'Net Worth & Portfolio', subtitle: 'Combined net worth, member filter & holdings', icon: <PieChart className="h-4 w-4" />},
      {tab: 'accounts', label: 'Accounts & Pockets', subtitle: 'Banks, e-wallets, shared accounts & pockets', icon: <Wallet className="h-4 w-4" />},
      {tab: 'budget', label: 'Budget & Savings Target', subtitle: 'Monthly category limits & savings goal', icon: <SlidersHorizontal className="h-4 w-4" />},
      {tab: 'goals', label: 'Goals', subtitle: 'Active, completed & archived savings goals', icon: <Target className="h-4 w-4" />},
      {tab: 'transactions', label: 'Transactions', subtitle: 'Day-grouped ledger & monthly cashflow calendar', icon: <ArrowLeftRight className="h-4 w-4" />},
      {tab: 'recurring', label: 'Recurring Bills', subtitle: 'Subscriptions, paychecks & bill calendar', icon: <Repeat className="h-4 w-4" />},
      {tab: 'insights', label: 'Insights & Analytics', subtitle: 'Spending curve, donut, merchants & savings rate', icon: <BarChart3 className="h-4 w-4" />},
      {tab: 'categories', label: 'Categories & Groups', subtitle: 'Organize income and expense category groups', icon: <Tag className="h-4 w-4" />},
      {tab: 'credit_cards', label: 'Credit Cards', subtitle: 'Limits, utilization & statement payoff', icon: <CreditCard className="h-4 w-4" />},
      {tab: 'loans', label: 'Loans & OLA Payoff', subtitle: 'PH lending presets & extra payment planner', icon: <Landmark className="h-4 w-4" />},
      {tab: 'insurance', label: 'Insurance', subtitle: 'Policies, coverage & renewal schedule', icon: <ShieldCheck className="h-4 w-4" />},
      {tab: 'forex', label: 'Forex Positions', subtitle: 'Foreign cash holdings & live FX P&L', icon: <Globe2 className="h-4 w-4" />},
      {tab: 'settings', label: 'Settings & Spaces', subtitle: 'Shared spaces, currency, install & backups', icon: <Settings className="h-4 w-4" />},
    ];

    const actions: PaletteItem[] = [
      {
        id: 'act_tx',
        group: 'Quick Actions',
        label: 'New Entry (Transaction Drawer)',
        subtitle: 'Type naturally like "245 coffee", "145+85 lunch", or "3k transfer…"',
        rightText: 'N',
        icon: <Plus className="h-4 w-4" />,
        action: () => {
          onClose();
          onAddTransaction();
        },
      },
      {
        id: 'act_acc',
        group: 'Quick Actions',
        label: 'Add Account or E-Wallet',
        subtitle: 'GoTyme, Maya, GCash, MariBank, BPI, BDO…',
        icon: <Wallet className="h-4 w-4" />,
        action: () => {
          onClose();
          onAddAccount();
        },
      },
      {
        id: 'act_privacy',
        group: 'Quick Actions',
        label: privacyMode ? 'Show Balances' : 'Hide Balances (Privacy Mode)',
        subtitle: privacyMode ? 'Reveal numbers across stakd' : 'Mask figures as •••••',
        rightText: 'H',
        icon: privacyMode ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />,
        action: () => {
          void togglePrivacyMode();
          onClose();
        },
      },
      {
        id: 'act_theme',
        group: 'Quick Actions',
        label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        subtitle: 'Toggle surface appearance',
        icon: theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />,
        action: () => {
          void toggleTheme();
          onClose();
        },
      },
      {
        id: 'act_track_more',
        group: 'Quick Actions',
        label: 'Configure Track More Modules',
        subtitle: 'Enable Credit Cards, Loans, Insurance or Forex',
        icon: <LayoutGrid className="h-4 w-4" />,
        action: () => {
          onClose();
          onOpenTrackMore();
        },
      },
      ...(onOpenCsvImport
        ? [
            {
              id: 'act_import_csv',
              group: 'Quick Actions',
              label: 'Import CSV Data',
              subtitle: 'Bulk upload from Spendee, Wallet, Monarch, YNAB, or bank CSV',
              keywords: 'import csv upload migrate spendee wallet monarch ynab cashew spreadsheet',
              icon: <Upload className="h-4 w-4" />,
              action: () => {
                onClose();
                onOpenCsvImport();
              },
            },
          ]
        : []),
      ...(onStartTour
        ? [
            {
              id: 'act_guide',
              group: 'Quick Actions',
              label: 'Interactive Button Tour',
              subtitle: 'Spotlight walkthrough that visits every button in stakd',
              keywords: 'demo guide tutorial walkthrough tour help onboarding buttons',
              icon: <Compass className="h-4 w-4" />,
              action: () => {
                onClose();
                onStartTour();
              },
            },
          ]
        : []),
    ];

    for (const a of actions) {
      if (!q || `${a.label} ${a.subtitle ?? ''} ${a.keywords ?? ''}`.toLowerCase().includes(q)) list.push(a);
    }

    if (spaces.length > 1) {
      for (const sp of spaces) {
        if (!q || `${sp.name} space switch`.toLowerCase().includes(q)) {
          list.push({
            id: `space_${sp.id}`,
            group: 'Switch Shared Space',
            label: sp.name,
            subtitle: `${sp.memberIds.length} member${sp.memberIds.length === 1 ? '' : 's'}`,
            rightText: sp.id === activeSpaceId ? 'Active' : undefined,
            icon: <Users className="h-4 w-4" />,
            action: () => {
              void setActiveSpace(sp.id);
              onClose();
            },
          });
        }
      }
    }

    for (const nav of navItems) {
      if (!q || `${nav.label} ${nav.subtitle}`.toLowerCase().includes(q)) {
        list.push({
          id: `nav_${nav.tab}`,
          group: 'Go to View',
          label: nav.label,
          subtitle: nav.subtitle,
          icon: nav.icon,
          action: () => {
            onNavigate(nav.tab);
            onClose();
          },
        });
      }
    }

    const matchedAccounts = accounts
      .filter(
        (acc) =>
          !q ||
          `${acc.name} ${acc.institution} ${acc.currency}`.toLowerCase().includes(q)
      )
      .slice(0, q ? 6 : 3);

    for (const acc of matchedAccounts) {
      list.push({
        id: `acc_${acc.id}`,
        group: 'Accounts',
        label: acc.name,
        subtitle: `${acc.institution || acc.accountType}${acc.scope === 'together' ? ' · Shared' : ''}`,
        rightText: formatCurrency(acc.balance, acc.currency, {masked: privacyMode}),
        icon: <Wallet className="h-4 w-4" />,
        customBadge: (
          <AccountLogo
            name={acc.name}
            institution={acc.institution}
            preset={acc.preset}
            accountType={acc.accountType}
            color={acc.color}
            size="sm"
          />
        ),
        action: () => {
          onNavigate('accounts');
          onClose();
        },
      });
    }

    const matchedLoans = loans
      .filter((loan) => !q || `${loan.name} ${loan.provider}`.toLowerCase().includes(q))
      .slice(0, q ? 4 : 0);

    for (const loan of matchedLoans) {
      list.push({
        id: `loan_${loan.id}`,
        group: 'Loans',
        label: loan.name,
        subtitle: `${loan.provider} · Due day ${loan.dueDay}`,
        rightText: formatCurrency(loan.remainingBalance, loan.currency, {masked: privacyMode}),
        icon: <Landmark className="h-4 w-4" />,
        action: () => {
          onNavigate('loans');
          onClose();
        },
      });
    }

    if (q.length >= 2) {
      const matchedTx = transactions
        .filter((tx) =>
          `${tx.merchant} ${tx.categoryName} ${tx.accountName ?? ''} ${(tx.tags ?? []).join(' ')}`
            .toLowerCase()
            .includes(q)
        )
        .slice(0, 6);

      for (const tx of matchedTx) {
        list.push({
          id: `tx_${tx.id}`,
          group: 'Transactions',
          label: tx.merchant,
          subtitle: `${tx.categoryName} · ${formatShortDate(tx.date)}`,
          rightText: `${tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : ''}${formatCurrency(
            tx.amount,
            tx.currency ?? currency,
            {masked: privacyMode}
          )}`,
          icon: <ArrowRight className="h-4 w-4" />,
          action: () => {
            onNavigate('transactions');
            onClose();
          },
        });
      }
    }

    if (q.length >= 2) {
      const matchedCurrencies = CURRENCIES.filter(
        (c) =>
          c.code.toLowerCase().includes(q) ||
          c.label.toLowerCase().includes(q) ||
          q.includes('currency')
      ).slice(0, 5);

      for (const c of matchedCurrencies) {
        list.push({
          id: `curr_${c.code}`,
          group: 'Switch Display Currency',
          label: `${c.code} · ${c.label}`,
          subtitle: c.code === currency ? 'Current base currency' : 'Convert dashboard display',
          rightText: c.symbol,
          icon: <Globe2 className="h-4 w-4" />,
          action: () => {
            void updatePreferences({currency: c.code});
            onClose();
          },
        });
      }
    }

    return list;
  }, [
    queryText,
    accounts,
    loans,
    transactions,
    spaces,
    activeSpaceId,
    setActiveSpace,
    currency,
    theme,
    privacyMode,
    togglePrivacyMode,
    toggleTheme,
    updatePreferences,
    onNavigate,
    onClose,
    onAddTransaction,
    onAddAccount,
    onOpenTrackMore,
    onStartTour,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [queryText]);

  useEffect(() => {
    if (!open) return;
    const activeEl = itemRefs.current[selectedIndex];
    if (activeEl) {
      activeEl.scrollIntoView({block: 'nearest'});
    }
  }, [open, selectedIndex]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (items.length > 0 ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          items.length > 0 ? (prev - 1 + items.length) % items.length : 0
        );
      } else if (e.key === 'Enter' && items[selectedIndex]) {
        e.preventDefault();
        items[selectedIndex].action();
      }
    };
    const unlock = lockPageScroll();
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      unlock();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, items, selectedIndex, onClose]);

  if (!rendered) return null;

  return (
    <motion.div
      style={backdropStyle}
      className={`fixed inset-0 z-50 flex items-end sm:items-start justify-center glass-backdrop pt-0 sm:pt-24 px-0 sm:px-4 ${
        open ? '' : 'pointer-events-none'
      }`}
      onClick={() => {
        if (open) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Quick search"
    >
      <motion.div
        ref={panelRef}
        style={panelStyle}
        className="w-full sm:max-w-xl max-h-[85dvh] flex flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[var(--surface-elevated)] border border-[#15102A]/[0.075] dark:border-[var(--border-subtle)] glass-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          {...dragHandlers}
          data-sheet-handle
          className={`pt-2.5 pb-1 sm:hidden flex justify-center shrink-0 select-none touch-none sm:touch-auto ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          <div
            className={`h-1.5 w-10 origin-center rounded-full transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
              isDragging
                ? 'scale-x-[1.2] bg-[#9A95B2] dark:bg-[#5B5578]'
                : 'scale-x-100 bg-[#D4D0E5] dark:bg-[#332E4A]'
            }`}
          />
        </div>

        <div className="flex items-center gap-3 border-b border-[#15102A]/[0.06] dark:border-[var(--border-subtle)] bg-[#F8F7FC]/70 dark:bg-[var(--surface-recessed)]/75 focus-within:border-brand-ink/40 transition-colors px-4 py-3 shrink-0">
          <Search className="h-4.5 w-4.5 shrink-0 text-[#4E5D6C] dark:text-[#9AA8B6]" />
          <input
            ref={inputRef}
            type="text"
            enterKeyHint="search"
            autoCorrect="off"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Jump to view, space, or transaction…"
            className="focus-ring-none flex-1 min-w-0 bg-transparent text-base sm:text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C1C21] transition"
            aria-label="Close command palette"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div data-sheet-body className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 pb-[max(1rem,env(safe-area-inset-bottom,0px))] sm:pb-2 sm:max-h-[60dvh]">
          {items.length === 0 ? (
            <div className="py-10 px-4 text-center text-sm text-[#4E5D6C] dark:text-[#9AA8B6] break-words [overflow-wrap:anywhere]">
              No matches for “{queryText}”
            </div>
          ) : (
            items.map((item, idx) => {
              const prevGroup = idx > 0 ? items[idx - 1].group : null;
              const showGroup = item.group !== prevGroup;
              const active = idx === selectedIndex;

              return (
                <React.Fragment key={item.id}>
                  {showGroup && (
                    <p className="px-3 pt-2.5 pb-1 text-[11px] font-semibold text-[#738291] dark:text-[#6E7E8F]">
                      {item.group}
                    </p>
                  )}
                  <button
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    type="button"
                    onPointerMove={(e) => {
                      if (e.pointerType !== 'mouse') return;
                      const prev = lastPointerPosRef.current;
                      if (prev && prev.x === e.clientX && prev.y === e.clientY) return;
                      lastPointerPosRef.current = {x: e.clientX, y: e.clientY};
                      setSelectedIndex(idx);
                    }}
                    onClick={item.action}
                    className={`no-press flex w-full min-h-[48px] items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left ${
                      active
                        ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-[#111820] dark:text-[#F1F5F9]'
                        : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F8F7FC] dark:hover:bg-[#1C1C21]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {item.customBadge ? (
                        item.customBadge
                      ) : (
                        <div
                          className={`icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            active
                              ? 'bg-white dark:bg-[#2B2A4D] text-brand-ink'
                              : 'bg-[#F1F0F6] dark:bg-[#1C1C21] text-[#4E5D6C] dark:text-[#9AA8B6]'
                          }`}
                        >
                          {item.icon}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{item.label}</p>
                        {item.subtitle && (
                          <p className="truncate text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                            {item.subtitle}
                          </p>
                        )}
                      </div>
                    </div>
                    {item.rightText && (
                      <span className="shrink-0 text-xs font-medium tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6]">
                        {item.rightText}
                      </span>
                    )}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="hidden lg:flex items-center justify-between gap-2 border-t border-[#15102A]/[0.06] dark:border-[var(--border-subtle)] bg-[#F8F7FC]/70 dark:bg-[var(--surface-recessed)]/65 px-4 py-2 text-[11px] text-[#738291] dark:text-[#8E89A8] shrink-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-[#E2E0EC] dark:border-white/[0.1] bg-white dark:bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#4A4858] dark:text-[#D5D2E4]">
                ↑↓
              </kbd>
              <span>Navigate</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-[#E2E0EC] dark:border-white/[0.1] bg-white dark:bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#4A4858] dark:text-[#D5D2E4]">
                ↵
              </kbd>
              <span>Select</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-[#E2E0EC] dark:border-white/[0.1] bg-white dark:bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#4A4858] dark:text-[#D5D2E4]">
                N
              </kbd>
              <span>New Entry</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-[#E2E0EC] dark:border-white/[0.1] bg-white dark:bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#4A4858] dark:text-[#D5D2E4]">
                H
              </kbd>
              <span>Privacy</span>
            </span>
          </div>
          <kbd className="rounded border border-[#E2E0EC] dark:border-white/[0.1] bg-white dark:bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[#4A4858] dark:text-[#D5D2E4]">
            ESC
          </kbd>
        </div>
      </motion.div>
    </motion.div>
  );
};
