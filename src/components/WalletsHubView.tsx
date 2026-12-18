import React, {Suspense, lazy, useEffect} from 'react';
import {PieChart, Wallet} from './icons';
import {triggerHaptic} from '../lib/haptics';
import type {AssetClass, CurrencyCode, Holding, NavTab, Transaction} from '../types/finance';

const loadAccountsView = () =>
  import('../views/AccountsView').then((m) => ({default: m.AccountsView}));
const loadPortfolioView = () =>
  import('../views/PortfolioView').then((m) => ({default: m.PortfolioView}));
const loadWalletDetailView = () =>
  import('../views/WalletDetailView').then((m) => ({default: m.WalletDetailView}));

const AccountsView = lazy(loadAccountsView);
const PortfolioView = lazy(loadPortfolioView);
const WalletDetailView = lazy(loadWalletDetailView);

interface WalletsHubViewProps {
  subTab: 'accounts' | 'portfolio';
  onChangeSubTab: (next: 'accounts' | 'portfolio') => void;
  selectedWalletId?: string | null;
  onOpenWalletDetail?: (accountId: string) => void;
  onCloseWalletDetail?: () => void;
  onAddTransactionForAccount?: (accountId: string) => void;
  onEditTransaction?: (tx: Transaction) => void;
  onViewReceipt?: (tx: Transaction) => void;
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
  <div className="space-y-4 sm:space-y-6 pb-6" aria-busy="true">
    <div className="surface-hero rounded-2xl sm:rounded-[28px] p-4 sm:p-6 min-h-[260px] space-y-4">
      <div className="shimmer-block h-4 w-32 rounded-md" />
      <div className="shimmer-block h-9 w-52 rounded-xl" />
      <div className="shimmer-block h-36 w-full rounded-2xl" />
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
      {[0, 1, 2].map((i) => (
        <div key={i} className="surface-card rounded-[24px] p-4 min-h-[120px] space-y-2.5">
          <div className="shimmer-block h-4 w-28 rounded-md" />
          <div className="shimmer-block h-7 w-36 rounded-lg" />
          <div className="shimmer-block h-1.5 w-full rounded-full" />
        </div>
      ))}
    </div>
  </div>
);

export const WalletsHubView: React.FC<WalletsHubViewProps> = React.memo(({
  subTab,
  onChangeSubTab,
  selectedWalletId,
  onOpenWalletDetail,
  onCloseWalletDetail,
  onAddTransactionForAccount,
  onEditTransaction,
  onViewReceipt,
  onOpenTransfer,
  onNavigate,
  onOpenAddHolding,
  onEditHolding,
}) => {
  // Prefetch the sibling sub-tab chunk during idle time so switching between
  // Accounts and Net Worth on mobile touch devices is instant (0ms Suspense).
  useEffect(() => {
    const prefetch = () => {
      if (subTab === 'accounts') {
        void loadPortfolioView();
        void loadWalletDetailView();
      } else {
        void loadAccountsView();
      }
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

  if (subTab === 'accounts' && selectedWalletId && onOpenWalletDetail && onCloseWalletDetail) {
    return (
      <Suspense fallback={<SubTabFallback />}>
        <WalletDetailView
          accountId={selectedWalletId}
          onSelectAccountId={onOpenWalletDetail}
          onBack={onCloseWalletDetail}
          onAddTransactionForAccount={(accId) => onAddTransactionForAccount?.(accId)}
          onEditTransaction={(tx) => onEditTransaction?.(tx)}
          onViewReceipt={onViewReceipt}
        />
      </Suspense>
    );
  }

  return (
    <div className="space-y-3.5 sm:space-y-5">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2.5">
          <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#111820] dark:text-[#F2F2F3] shrink-0">
            Wallets
          </h1>

          {/* Inline Accounts | Net Worth segmented switch right beside Wallets title */}
          <div
            role="tablist"
            aria-label="Wallets view switcher"
            data-wallets-switcher
            className="inline-flex rounded-2xl surface-recessed p-0.5 sm:p-1 gap-0.5 sm:gap-1 shrink-0"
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
              className={`no-press inline-flex min-h-[34px] sm:min-h-[36px] items-center gap-1.5 rounded-xl px-2.5 sm:px-3.5 text-xs font-semibold whitespace-nowrap ${
                subTab === 'accounts'
                  ? 'seg-pill-active'
                  : 'text-[#514E66] dark:text-[#9A9AA3] hover:text-[#111820] dark:hover:text-white'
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
              className={`no-press inline-flex min-h-[34px] sm:min-h-[36px] items-center gap-1.5 rounded-xl px-2.5 sm:px-3.5 text-xs font-semibold whitespace-nowrap ${
                subTab === 'portfolio'
                  ? 'seg-pill-active'
                  : 'text-[#514E66] dark:text-[#9A9AA3] hover:text-[#111820] dark:hover:text-white'
              }`}
            >
              <PieChart className="h-3.5 w-3.5" weight={subTab === 'portfolio' ? 'fill' : 'regular'} />
              <span>Net Worth</span>
            </button>
          </div>
        </div>
        <p className="text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9A9AA3]">
          Liquid accounts, savings pockets, and long-term net worth
        </p>
      </div>

      <Suspense fallback={<SubTabFallback />}>
        {subTab === 'accounts' ? (
          <AccountsView
            embedded
            onOpenTransfer={onOpenTransfer}
            onNavigate={onNavigate}
            onOpenWalletDetail={onOpenWalletDetail}
          />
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
