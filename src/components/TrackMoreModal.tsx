import React from 'react';
import {type AppIcon, Check, CreditCard, Globe2, Landmark, ShieldCheck, TrendingUp} from './icons';
import {useFinance} from '../context/FinanceContext';
import {TRACK_MODULES, type NavTab, type TrackModuleKey} from '../types/finance';
import {SheetModal} from './SheetModal';

interface TrackMoreModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate?: (tab: NavTab) => void;
}

const MODULE_ICONS: Record<TrackModuleKey, AppIcon> = {
  investments: TrendingUp,
  credit_cards: CreditCard,
  loans: Landmark,
  insurance: ShieldCheck,
  forex: Globe2,
};

export const TrackMoreModal: React.FC<TrackMoreModalProps> = ({
  open,
  onClose,
  onNavigate,
}) => {
  const {
    activeModules,
    toggleModule,
    holdings,
    accounts,
    creditCards,
    loans,
    insurancePolicies,
    forexPositions,
  } = useFinance();

  const countByModule: Record<TrackModuleKey, number> = {
    investments:
      holdings.filter((h) => h.assetClass !== 'cash' && h.assetClass !== 'debt').length +
      accounts.filter((a) => a.accountType === 'stocks' || a.accountType === 'crypto').length,
    credit_cards: creditCards.length,
    loans: loans.length,
    insurance: insurancePolicies.length,
    forex: forexPositions.length,
  };

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title="Track More"
      subtitle="Turn extra tools on whenever you need them"
    >
      <div className="space-y-3">
        {TRACK_MODULES.map((mod) => {
          const Icon = MODULE_ICONS[mod.key];
          const isActive = activeModules.includes(mod.key);
          const count = countByModule[mod.key];
          return (
            <div
              key={mod.key}
              className="flex items-start justify-between gap-3 rounded-2xl bg-[#F1F0F6]/75 dark:bg-[#0E0E11] border border-[#15102A]/[0.05] dark:border-white/[0.06] p-4"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`mt-0.5 icon-squircle flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                    isActive
                      ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                      : 'bg-white dark:bg-[#1C1C21] text-[#4E5D6C] dark:text-[#9AA8B6]'
                  }`}
                >
                  <Icon className="h-5 w-5" weight="duotone" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                      {mod.label}
                    </p>
                    {count > 0 && (
                      <span className="text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                        · {count} tracked
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#4E5D6C] dark:text-[#9AA8B6] leading-relaxed">
                    {mod.description}
                  </p>
                  {isActive && onNavigate && (
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate(mod.key);
                        onClose();
                      }}
                      className="mt-2 text-xs font-medium text-brand-ink hover:underline"
                    >
                      {mod.key === 'investments' ? 'Open Portfolio →' : `Open ${mod.label} →`}
                    </button>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => void toggleModule(mod.key)}
                className={`inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-xl border px-3.5 text-xs font-medium transition ${
                  isActive
                    ? 'btn-card-action border-transparent'
                    : 'bg-white dark:bg-[#1C1C21] border-[#E2E0EC] dark:border-[#26262C] text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F8F7FC] dark:hover:bg-[#242429]'
                }`}
              >
                <span className="btn-label-stack">
                  <span
                    data-hidden={isActive ? undefined : 'true'}
                    className="inline-flex items-center justify-center gap-1.5"
                  >
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    Enabled
                  </span>
                  <span
                    data-hidden={isActive ? 'true' : undefined}
                    className="inline-flex items-center justify-center"
                  >
                    Enable
                  </span>
                </span>
              </button>
            </div>
          );
        })}
      </div>
      <div className="h-3" aria-hidden="true" />
    </SheetModal>
  );
};
