import React, {useMemo} from 'react';
import {ChartPieSlice} from '@phosphor-icons/react';
import {
  Banknote,
  BarChart3,
  ChevronRight,
  CreditCard,
  Landmark,
  Moon,
  Repeat,
  Settings,
  ShieldCheck,
  Sun,
  Tag,
  Target,
  Trash2,
  TrendingUp,
  type AppIcon,
} from '../components/icons';
import {
  useFinanceAuth,
  useFinanceLedger,
  useFinanceUI,
} from '../context/FinanceContext';
import {countDueRecurringItems} from '../lib/recurring';
import type {NavTab, TrackModuleKey} from '../types/finance';

interface MoreHubViewProps {
  activeModules: TrackModuleKey[];
  onNavigate: (tab: NavTab) => void;
  onPrefetchTab: (tab: NavTab) => void;
  onOpenTrackMore: () => void;
  onToggleTheme: () => void;
}

interface PrimaryCardItem {
  key: string;
  tab: NavTab;
  title: string;
  subtitle: string;
  icon: AppIcon;
  iconColorClass: string;
  badgeCount?: number;
  badgeTone?: 'alert' | 'neutral';
}

interface GridCardItem {
  key: string;
  tab?: NavTab;
  label: string;
  icon: AppIcon;
  iconColorClass: string;
  badgeCount?: number;
  onPress?: () => void;
}

export const MoreHubView: React.FC<MoreHubViewProps> = ({
  activeModules,
  onNavigate,
  onPrefetchTab,
  onOpenTrackMore,
  onToggleTheme,
}) => {
  const {profile} = useFinanceAuth();
  const {theme} = useFinanceUI();
  const {
    recurringItems,
    receivables,
    deletedTransactions,
  } = useFinanceLedger();

  const dueCount = useMemo(
    () => countDueRecurringItems(recurringItems, profile?.paydaySchedule),
    [recurringItems, profile?.paydaySchedule]
  );

  const openReceivablesCount = useMemo(
    () => receivables.filter((r) => r.status === 'open').length,
    [receivables]
  );

  const primaryCards = useMemo<PrimaryCardItem[]>(
    () => [
      {
        key: 'budget',
        tab: 'budget',
        title: 'Budgets',
        subtitle: 'Monthly spending limits by category',
        icon: ChartPieSlice,
        iconColorClass: 'text-[#7C5CE6] dark:text-[#B9A4FF]',
      },
      {
        key: 'goals',
        tab: 'goals',
        title: 'Goals',
        subtitle: 'Savings targets and milestones',
        icon: Target,
        iconColorClass: 'text-[#149A6E] dark:text-[#4AD7A4]',
      },
      {
        key: 'recurring',
        tab: 'recurring',
        title: 'Bills & Routines',
        subtitle: 'Upcoming bills and 1-tap routines',
        icon: Repeat,
        iconColorClass: 'text-[#D98218] dark:text-[#F4B459]',
        badgeCount: dueCount > 0 ? dueCount : undefined,
        badgeTone: 'alert',
      },
      {
        key: 'receivables',
        tab: 'receivables',
        title: 'To Collect',
        subtitle: 'Split bills and money you lent',
        icon: Banknote,
        iconColorClass: 'text-[#0F8F8B] dark:text-[#4CD4CE]',
        badgeCount: openReceivablesCount > 0 ? openReceivablesCount : undefined,
        badgeTone: 'neutral',
      },
      {
        key: 'insights',
        tab: 'insights',
        title: 'Stats',
        subtitle: 'Trends, top categories, and cashflow',
        icon: BarChart3,
        iconColorClass: 'text-[#267AD8] dark:text-[#66AEFF]',
      },
    ],
    [dueCount, openReceivablesCount]
  );

  const moduleCards = useMemo<GridCardItem[]>(() => {
    const items: GridCardItem[] = [];
    if (activeModules.includes('investments')) {
      items.push({
        key: 'investments',
        tab: 'investments',
        label: 'Portfolio',
        icon: TrendingUp,
        iconColorClass: 'text-[#4F63E7] dark:text-[#8FA0FF]',
      });
    }
    if (activeModules.includes('credit_cards')) {
      items.push({
        key: 'credit_cards',
        tab: 'credit_cards',
        label: 'Credit Cards',
        icon: CreditCard,
        iconColorClass: 'text-[#8664E8] dark:text-[#C0AEFF]',
      });
    }
    if (activeModules.includes('loans')) {
      items.push({
        key: 'loans',
        tab: 'loans',
        label: 'Loans',
        icon: Landmark,
        iconColorClass: 'text-[#D9604C] dark:text-[#F2917E]',
      });
    }
    if (activeModules.includes('insurance')) {
      items.push({
        key: 'insurance',
        tab: 'insurance',
        label: 'Insurance',
        icon: ShieldCheck,
        iconColorClass: 'text-[#149A8A] dark:text-[#52D6C5]',
      });
    }
    return items;
  }, [activeModules]);

  const utilityCards = useMemo<GridCardItem[]>(
    () => [
      {
        key: 'categories',
        tab: 'categories',
        label: 'Categories',
        icon: Tag,
        iconColorClass: 'text-[#7B68C8] dark:text-[#B6A7F5]',
      },
      {
        key: 'settings',
        tab: 'settings',
        label: 'Settings',
        icon: Settings,
        iconColorClass: 'text-[#5A6978] dark:text-[#9EA6B2]',
      },
      {
        key: 'recently_deleted',
        label: 'Recently Deleted',
        icon: Trash2,
        iconColorClass: 'text-[#6E7D8C] dark:text-[#98A4B3]',
        badgeCount: deletedTransactions.length > 0 ? deletedTransactions.length : undefined,
        onPress: () => {
          try {
            window.sessionStorage.setItem('stakd_open_settings_section', 'data');
          } catch {
            // ignore storage errors
          }
          onNavigate('settings');
        },
      },
    ],
    [deletedTransactions.length, onNavigate]
  );

  const renderGridCard = (item: GridCardItem, spanFull = false) => {
    const Icon = item.icon;
    return (
      <button
        key={item.key}
        type="button"
        aria-label={item.label}
        data-more-tool={item.key}
        data-more-card={item.tab === 'categories' ? 'categories' : undefined}
        onPointerDown={() => {
          if (item.tab) onPrefetchTab(item.tab);
        }}
        onClick={() => {
          if (item.onPress) {
            item.onPress();
          } else if (item.tab) {
            onNavigate(item.tab);
          }
        }}
        className={`surface-card min-h-[44px] !rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.07] px-3 py-2 flex items-center gap-2 text-left min-w-0 transition-[transform,background-color] duration-150 hover:bg-[#FAF9FE] dark:hover:bg-[var(--surface-elevated)] ${
          spanFull ? 'col-span-2' : ''
        }`}
      >
        <Icon
          weight="duotone"
          className={`h-[19px] w-[19px] shrink-0 ${item.iconColorClass}`}
        />
        <span className="min-w-0 flex-1 truncate text-xs font-semibold leading-tight text-[#111820] dark:text-[#F2F2F3]">
          {item.label}
        </span>
        {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
          <span className="inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-accent px-1.5 text-[10px] font-bold tabular-nums text-brand-ink dark:bg-[#9B87F5]/25 dark:text-[#D6CBFF]">
            {item.badgeCount}
          </span>
        )}
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#98A4B0] dark:text-[#6E7078]" />
      </button>
    );
  };

  return (
    <div data-more-hub-view className="space-y-3 max-w-3xl mx-auto">
      {/* Compact Header + Single Clean Theme Toggle */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-[22px] font-bold tracking-tight leading-tight text-[#111820] dark:text-[#F2F2F3]">
            More
          </h1>
          <p className="mt-0.5 text-xs text-[#6B7888] dark:text-[#8E8F94]">
            Plan your budgets, goals, and more.
          </p>
        </div>
        <button
          type="button"
          data-more-theme-toggle
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] text-[#4E5D6C] dark:text-[#C5C5CE] hover:bg-[#F7F6FC] dark:hover:bg-[var(--surface-elevated)] transition-[transform,background-color] duration-150"
        >
          {theme === 'dark' ? (
            <Sun weight="duotone" className="h-[18px] w-[18px] text-[#F4B459]" />
          ) : (
            <Moon weight="duotone" className="h-[18px] w-[18px] text-[#7C5CE6]" />
          )}
        </button>
      </div>

      {/* Top Section: 5 Compact Floating Primary Cards */}
      <section aria-label="Planning and stats">
        <div data-more-primary-list className="space-y-1.5">
          {primaryCards.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                data-more-card={item.key}
                onPointerDown={() => onPrefetchTab(item.tab)}
                onClick={() => onNavigate(item.tab)}
                className="surface-card flex w-full items-center gap-3 !rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.07] px-3.5 py-2.5 text-left transition-[transform,background-color] duration-150 hover:bg-[#FAF9FE] dark:hover:bg-[var(--surface-elevated)]"
              >
                <Icon
                  weight="duotone"
                  className={`h-5 w-5 shrink-0 ${item.iconColorClass}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold leading-tight text-[#111820] dark:text-[#F2F2F3]">
                    {item.title}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] leading-snug text-[#6B7888] dark:text-[#8E8F94]">
                    {item.subtitle}
                  </span>
                </span>
                {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                  <span
                    className={`inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full px-1.5 text-[10px] font-bold tabular-nums leading-none ${
                      item.badgeTone === 'alert'
                        ? 'bg-[#DC3545] text-white'
                        : 'bg-accent text-brand-ink dark:bg-[#9B87F5]/25 dark:text-[#D6CBFF]'
                    }`}
                  >
                    {item.badgeCount}
                  </span>
                )}
                <ChevronRight className="h-4 w-4 shrink-0 text-[#98A4B0] dark:text-[#6E7078]" />
              </button>
            );
          })}
        </div>
      </section>

      {/* Optional Tracking Modules Section with Single Manage Button */}
      <section aria-label="Tracking modules" className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#738291] dark:text-[#8E8F94]">
            Tracking
          </p>
          <button
            type="button"
            data-more-manage-modules
            onClick={onOpenTrackMore}
            className="text-xs font-semibold text-brand-ink hover:underline"
          >
            Manage
          </button>
        </div>
        {moduleCards.length > 0 ? (
          <div data-more-modules-grid className="grid grid-cols-2 gap-1.5">
            {moduleCards.map((item, idx) =>
              renderGridCard(
                item,
                moduleCards.length % 2 === 1 && idx === moduleCards.length - 1
              )
            )}
          </div>
        ) : (
          <button
            type="button"
            data-more-tool="track_more"
            onClick={onOpenTrackMore}
            className="surface-card w-full min-h-[44px] !rounded-2xl border border-dashed border-[#D2CFE0] dark:border-white/[0.12] px-3.5 py-2 flex items-center justify-between gap-2 text-left text-xs font-medium text-[#6B7888] dark:text-[#9A9AA3] hover:border-brand-ink/40 transition-colors"
          >
            <span>Turn on Portfolio, Credit Cards, Loans, or Insurance</span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-brand-ink" />
          </button>
        )}
      </section>

      {/* Bottom Section: Compact Utility Grid (no duplicate Track More tile) */}
      <section aria-label="Tools and settings" className="space-y-1.5">
        <p className="px-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#738291] dark:text-[#8E8F94]">
          Tools
        </p>
        <div data-more-tools-grid className="grid grid-cols-2 gap-1.5">
          {utilityCards.map((item, idx) =>
            renderGridCard(item, idx === utilityCards.length - 1 && utilityCards.length % 2 === 1)
          )}
        </div>
      </section>
    </div>
  );
};
