import React, {useMemo} from 'react';
import {
  Banknote,
  BarChart3,
  CreditCard,
  Landmark,
  Moon,
  Repeat,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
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

interface HubTileItem {
  key: string;
  tab?: NavTab;
  label: string;
  compactLabel?: string;
  icon: AppIcon;
  badgeCount?: number;
  badgeTone?: 'alert' | 'neutral';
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

  const coreTiles = useMemo<HubTileItem[]>(
    () => [
      {key: 'budget', tab: 'budget', label: 'Budgets', icon: SlidersHorizontal},
      {key: 'goals', tab: 'goals', label: 'Goals', icon: Target},
      {
        key: 'recurring',
        tab: 'recurring',
        label: 'Bills',
        icon: Repeat,
        badgeCount: dueCount > 0 ? dueCount : undefined,
        badgeTone: 'alert',
      },
      {
        key: 'receivables',
        tab: 'receivables',
        label: 'Owed to You',
        icon: Banknote,
        badgeCount: openReceivablesCount > 0 ? openReceivablesCount : undefined,
        badgeTone: 'neutral',
      },
      {key: 'insights', tab: 'insights', label: 'Insights', icon: BarChart3},
      {key: 'categories', tab: 'categories', label: 'Categories', icon: Tag},
    ],
    [dueCount, openReceivablesCount]
  );

  const moduleTiles = useMemo<HubTileItem[]>(() => {
    const items: HubTileItem[] = [];
    if (activeModules.includes('investments')) {
      items.push({key: 'investments', tab: 'investments', label: 'Portfolio', icon: TrendingUp});
    }
    if (activeModules.includes('credit_cards')) {
      items.push({key: 'credit_cards', tab: 'credit_cards', label: 'Credit Cards', icon: CreditCard});
    }
    if (activeModules.includes('loans')) {
      items.push({key: 'loans', tab: 'loans', label: 'Loans', icon: Landmark});
    }
    if (activeModules.includes('insurance')) {
      items.push({key: 'insurance', tab: 'insurance', label: 'Insurance', icon: ShieldCheck});
    }
    items.push({
      key: 'track_more',
      label: 'Track More',
      icon: SlidersHorizontal,
      onPress: onOpenTrackMore,
    });
    return items;
  }, [activeModules, onOpenTrackMore]);

  const systemTiles = useMemo<HubTileItem[]>(
    () => [
      {
        key: 'recently_deleted',
        label: 'Recently Deleted',
        compactLabel: 'Deleted',
        icon: Trash2,
        badgeCount: deletedTransactions.length > 0 ? deletedTransactions.length : undefined,
        badgeTone: 'neutral',
        onPress: () => {
          try {
            window.sessionStorage.setItem('stakd_open_settings_section', 'data');
          } catch {
            // ignore storage errors
          }
          onNavigate('settings');
        },
      },
      {key: 'settings', tab: 'settings', label: 'Settings', icon: Settings},
      {
        key: 'theme_toggle',
        label: theme === 'dark' ? 'Light Mode' : 'Dark Mode',
        icon: theme === 'dark' ? Sun : Moon,
        onPress: onToggleTheme,
      },
    ],
    [deletedTransactions.length, onNavigate, onToggleTheme, theme]
  );

  const renderTile = (item: HubTileItem, testAttr: 'card' | 'tool') => {
    const Icon = item.icon;
    return (
      <button
        key={item.key}
        type="button"
        aria-label={item.label}
        data-more-card={testAttr === 'card' ? item.key : undefined}
        data-more-tool={testAttr === 'tool' ? item.key : undefined}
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
        className="surface-card relative min-h-[76px] rounded-2xl px-2 py-2.5 flex flex-col items-center justify-center gap-1.5 text-center transition-colors hover:bg-[#FAF9FE] dark:hover:bg-[var(--surface-elevated)]"
      >
        {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
          <span
            className={`absolute top-2 right-2 inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums leading-none ${
              item.badgeTone === 'alert'
                ? 'bg-[#DC3545] text-white'
                : 'bg-accent text-brand-ink dark:bg-[#9B87F5]/25 dark:text-[#D6CBFF]'
            }`}
          >
            {item.badgeCount}
          </span>
        )}
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent dark:bg-white/[0.06] text-brand-ink">
          <Icon className="h-[17px] w-[17px]" />
        </span>
        <span className="w-full truncate text-[12px] font-semibold leading-tight text-[#111820] dark:text-[#F2F2F3]">
          {item.compactLabel ? (
            <>
              <span className="min-[390px]:hidden">{item.compactLabel}</span>
              <span className="hidden min-[390px]:inline">{item.label}</span>
            </>
          ) : (
            item.label
          )}
        </span>
      </button>
    );
  };

  return (
    <div data-more-hub-view className="space-y-3.5 max-w-3xl mx-auto">
      {/* Compact Page Header */}
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display text-2xl font-medium tracking-[-0.02em] text-[#111820] dark:text-[#F2F2F3]">
          More
        </h1>
        <button
          type="button"
          data-more-customize-btn
          onClick={onOpenTrackMore}
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-3 text-xs font-semibold text-[#111820] dark:text-[#F2F2F3] hover:bg-[#F7F6FC] dark:hover:bg-[var(--surface-elevated)] transition-colors"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-brand-ink" />
          <span>Customize</span>
        </button>
      </div>

      {/* Section 1: Plan & Insights */}
      <section aria-label="Planning" className="space-y-1.5">
        <p className="px-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#738291] dark:text-[#8E8F94]">
          Plan &amp; Insights
        </p>
        <div className="grid grid-cols-3 gap-2">
          {coreTiles.map((item) => renderTile(item, 'card'))}
        </div>
      </section>

      {/* Section 2: Modules */}
      <section aria-label="Modules" className="space-y-1.5">
        <p className="px-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#738291] dark:text-[#8E8F94]">
          Track More
        </p>
        <div data-more-tools-grid className="grid grid-cols-3 gap-2">
          {moduleTiles.map((item) => renderTile(item, 'tool'))}
        </div>
      </section>

      {/* Section 3: System */}
      <section aria-label="System" className="space-y-1.5">
        <p className="px-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#738291] dark:text-[#8E8F94]">
          System
        </p>
        <div className="grid grid-cols-3 gap-2">
          {systemTiles.map((item) => renderTile(item, 'tool'))}
        </div>
      </section>
    </div>
  );
};
