import React, {Suspense, lazy, useEffect} from 'react';
import {PieChart, Wallet} from './icons';
import {triggerHaptic} from '../lib/haptics';
import type {AssetClass, CurrencyCode, Holding, NavTab} from '../types/finance';

const loadAccountsView = () =>
  import('../views/AccountsView').then((m) => ({default: m.AccountsView}));
const loadPortfolioView = () =>
  import('../views/PortfolioView').then((m) => ({default: m.PortfolioView}));

const AccountsView = lazy(loadAccountsView);
const PortfolioView = lazy(loadPortfolioView);

interface WalletsHubViewProps {
  subTab: 'accounts' | 'portfolio';
  onChangeSubTab: (next: 'accounts' | 'portfolio') => void;
  onOpenTransfer: (preset?: {
    toAccountId?: string;
    amount?: number;
    currency?: CurrencyCode;
  }) => void;
  onNavigate: (tab: NavTab) => void;
  onOpenAddHolding: (cls?: AssetClass) => void;
  onEditHolding: (holding: Holding) => void;
}

const SubTabFallback: React.FC = () => (
  <div className="space-y-3" aria-busy="true">
    <div className="shimmer-block h-28 rounded-3xl" />
    <div className="shimmer-block h-40 rounded-3xl" />
  </div>
);

export const WalletsHubView: React.FC<WalletsHubViewProps> = React.memo(({
  subTab,
  onChangeSubTab,
  onOpenTransfer,
  onNavigate,
  onOpenAddHolding,
  onEditHolding,
}) => {
  // Prefetch the sibling sub-tab chunk during idle time so switching between
  // Accounts and Net Worth on mobile touch devices is instant (0ms Suspense).
  useEffect(() => {
    const prefetch = () => {
      if (subTab === 'accounts') void loadPortfolioView();
      else void loadAccountsView();
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: {timeout: number}) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(prefetch, {timeout: 300});
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(prefetch, 120);
    return () => window.clearTimeout(timer);
  }, [subTab]);

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#111820] dark:text-[#F1F5F9]">
            Wallets
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            Liquid accounts, savings pockets, and long-term net worth
          </p>
        </div>

        {/* Standardized left-aligned filter switcher directly under page title & subtitle */}
        <div
          role="tablist"
          aria-label="Wallets view switcher"
          className="inline-flex rounded-2xl surface-recessed p-1 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'accounts'}
            onPointerEnter={() => void loadAccountsView()}
            onTouchStart={() => void loadAccountsView()}
            onClick={() => {
              if (subTab !== 'accounts') {
                triggerHaptic('selection');
                onChangeSubTab('accounts');
              }
            }}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
              subTab === 'accounts'
                ? 'bg-white dark:bg-[#262338] text-[#111820] dark:text-[#F1F5F9] shadow-xs'
                : 'text-[#514E66] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-white'
            }`}
          >
            <Wallet className="h-3.5 w-3.5" weight={subTab === 'accounts' ? 'fill' : 'regular'} />
            <span>Accounts</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'portfolio'}
            onPointerEnter={() => void loadPortfolioView()}
            onTouchStart={() => void loadPortfolioView()}
            onFocus={() => void loadPortfolioView()}
            onClick={() => {
              if (subTab !== 'portfolio') {
                triggerHaptic('selection');
                onChangeSubTab('portfolio');
              }
            }}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
              subTab === 'portfolio'
                ? 'bg-white dark:bg-[#262338] text-[#111820] dark:text-[#F1F5F9] shadow-xs'
                : 'text-[#514E66] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-white'
            }`}
          >
            <PieChart className="h-3.5 w-3.5" weight={subTab === 'portfolio' ? 'fill' : 'regular'} />
            <span>Net Worth</span>
          </button>
        </div>
      </div>

      <Suspense fallback={<SubTabFallback />}>
        {subTab === 'accounts' ? (
          <AccountsView embedded onOpenTransfer={onOpenTransfer} onNavigate={onNavigate} />
        ) : (
          <PortfolioView
            embedded
            onNavigate={onNavigate}
            onOpenAddHolding={onOpenAddHolding}
            onEditHolding={onEditHolding}
          />
        )}
      </Suspense>
    </div>
  );
});

WalletsHubView.displayName = 'WalletsHubView';
