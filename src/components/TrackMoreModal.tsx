import React from 'react';
import {type AppIcon, CreditCard, Globe2, Landmark, ShieldCheck, TrendingUp} from './icons';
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
              className="rounded-2xl bg-[#F5F4FA] dark:bg-[#1B1B24] border border-[#15102A]/[0.06] dark:border-white/[0.08] p-4 space-y-2.5"
            >
              {/* Top header row: icon + title + accessible switch so descriptions span full width */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`icon-squircle flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      isActive
                        ? 'bg-[#E6E6FA] dark:bg-[#241B47] text-brand-ink'
                        : 'bg-white dark:bg-[#13131A] text-[#5B586B] dark:text-[#9895A8]'
                    }`}
                  >
                    <Icon className="h-5 w-5" weight="duotone" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <p className="text-sm font-semibold text-[#1E1D26] dark:text-[#F4F3FA]">
                        {mod.label}
                      </p>
                      {count > 0 && (
                        <span className="text-xs tabular-nums text-[#686578] dark:text-[#9895A8]">
                          · {count} tracked
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isActive}
                  aria-label={`Toggle ${mod.label}`}
                  onClick={() => void toggleModule(mod.key)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-150 ${
                    isActive
                      ? 'bg-[#6355D8] dark:bg-[#9B87F5]'
                      : 'bg-[#D6D3E3] dark:bg-[#2C2C38]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-150 ${
                      isActive ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <p className="text-xs text-[#5B586B] dark:text-[#B4B1C4] leading-relaxed">
                {mod.description}
              </p>

              {isActive && onNavigate && (
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate(mod.key);
                      onClose();
                    }}
                    className="inline-flex items-center text-xs font-semibold text-brand-ink hover:underline"
                  >
                    {mod.key === 'investments' ? 'Open Portfolio →' : `Open ${mod.label} →`}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </SheetModal>
  );
};
