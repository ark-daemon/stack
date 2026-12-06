import React, {useId} from 'react';
import {
  Bell,
  Check,
  Eye,
  EyeOff,
  FileText,
  Gift,
  Plus,
} from '../../components/icons';
import {CategoryIcon} from '../../components/CategoryIcon';
import {
  formatPeso,
  LAB_DAILY_SPEND_14D,
  LAB_NET_WORTH_SERIES,
  type LabTransaction,
} from '../labData';

export const InAppPrivacyButton: React.FC<{
  hideBalances: boolean;
  onToggle?: () => void;
  className?: string;
}> = ({hideBalances, onToggle, className = ''}) => (
  <button
    type="button"
    onClick={onToggle}
    aria-label={hideBalances ? 'Show balances' : 'Hide balances'}
    title={hideBalances ? 'Show balances' : 'Hide balances'}
    className={`inline-flex h-8.5 w-8.5 items-center justify-center rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1B182C] text-[#514E66] dark:text-[#C4C0DB] hover:border-[#5F5296]/40 hover:text-[#141224] dark:hover:text-white ${className}`}
  >
    {hideBalances ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
  </button>
);

export const InAppAlertButton: React.FC<{
  onClick: () => void;
  hasDot?: boolean;
}> = ({onClick, hasDot = true}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label="Notifications"
    className="relative inline-flex h-8.5 w-8.5 items-center justify-center rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1B182C] text-[#514E66] dark:text-[#C4C0DB] hover:border-[#5F5296]/40"
  >
    <Bell className="h-4 w-4" />
    {hasDot && <span className="absolute top-1.5 right-2 h-2 w-2 rounded-full bg-[#E04F5F]" />}
  </button>
);

export const MobileBottomThumbNav: React.FC<{
  items: readonly {id: string; label: string; icon: React.ComponentType<any>}[];
  activeId: string;
  onSelect: (id: string) => void;
  onPlus?: () => void;
  onPlusLongPress?: () => void;
  floating?: boolean;
  frosted?: boolean;
}> = ({
  items,
  activeId,
  onSelect,
  onPlus,
  onPlusLongPress,
  floating = true,
  frosted = false,
}) => {
  const timerRef = React.useRef<number | null>(null);
  const longPressedRef = React.useRef(false);

  const handlePointerDown = () => {
    if (!onPlusLongPress) return;
    longPressedRef.current = false;
    timerRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      onPlusLongPress();
    }, 420);
  };

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  return (
    <nav
      className={
        floating
          ? `sticky bottom-2.5 z-20 mx-3 mb-2 flex items-center justify-between gap-1 rounded-full border border-[#15102A]/[0.09] dark:border-white/[0.12] px-2 py-1.5 shadow-[0_12px_32px_-10px_rgba(21,16,42,0.22)] ${
              frosted
                ? 'bg-white/80 dark:bg-[#161326]/82 backdrop-blur-xl'
                : 'bg-white/95 dark:bg-[#161326]/95 backdrop-blur-md'
            }`
          : `sticky bottom-0 z-20 flex items-center justify-between gap-1 border-t border-[#15102A]/[0.08] dark:border-white/[0.08] px-2 py-2 ${
              frosted
                ? 'bg-white/85 dark:bg-[#14121F]/85 backdrop-blur-xl'
                : 'bg-white/95 dark:bg-[#14121F]/95 backdrop-blur-md'
            }`
      }
    >
      <div className="flex flex-1 items-center justify-around min-w-0">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`flex flex-col items-center gap-0.5 rounded-full px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                active
                  ? 'text-[#5F5296] dark:text-[#D6D6FF]'
                  : 'text-[#76728C] dark:text-[#9A95B5]'
              }`}
            >
              <Icon className="h-4.5 w-4.5" weight={active ? 'fill' : 'regular'} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {onPlus && (
        <button
          type="button"
          aria-label="New transaction"
          onPointerDown={handlePointerDown}
          onPointerUp={clearTimer}
          onPointerLeave={clearTimer}
          onContextMenu={(e) => {
            if (!onPlusLongPress) return;
            e.preventDefault();
            onPlusLongPress();
          }}
          onClick={() => {
            if (longPressedRef.current) {
              longPressedRef.current = false;
              return;
            }
            onPlus();
          }}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#D6D6FF] hover:bg-[#C9C9FC] text-[#34364A] shadow-sm"
        >
          <Plus className="h-5 w-5" weight="bold" />
        </button>
      )}
    </nav>
  );
};

export const SpendPulseBars14d: React.FC<{heightClass?: string}> = ({
  heightClass = 'h-24',
}) => {
  const maxDaily = Math.max(...LAB_DAILY_SPEND_14D.map((d) => d.amount));
  return (
    <div className={`flex items-end justify-between gap-1.5 ${heightClass}`}>
      {LAB_DAILY_SPEND_14D.map((d, idx) => {
        const pct = Math.max(16, Math.round((d.amount / maxDaily) * 100));
        const isToday = idx === LAB_DAILY_SPEND_14D.length - 1;
        return (
          <div key={d.day} className="flex-1 flex flex-col items-center justify-end h-full">
            <div
              title={`Dec ${d.day}: ${formatPeso(d.amount)}`}
              className={`w-full rounded-t-lg rounded-b-sm transition-all ${
                isToday
                  ? 'bg-[#5F5296] dark:bg-[#D6D6FF]'
                  : 'bg-[#E8E6FA] dark:bg-[#292347] hover:bg-[#D6D6FF]'
              }`}
              style={{height: `${pct}%`}}
            />
          </div>
        );
      })}
    </div>
  );
};

export const NetWorthSolidSpark: React.FC<{height?: number}> = ({height = 44}) => {
  const gradId = useId();
  const vals = LAB_NET_WORTH_SERIES.map((d) => d.value);
  const min = Math.min(...vals) * 0.96;
  const max = Math.max(...vals) * 1.01;
  const pts = vals.map((v, i) => [
    (i / (vals.length - 1)) * 200,
    height - ((v - min) / (max - min)) * (height - 8) - 4,
  ]);
  const line = pts
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');
  return (
    <svg viewBox={`0 0 200 ${height}`} className="w-full overflow-visible" style={{height}}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5F5296" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#5F5296" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L200,${height} L0,${height} Z`} fill={`url(#${gradId})`} />
      <path
        d={line}
        fill="none"
        stroke="#5F5296"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="3.4" fill="#5F5296" />
    </svg>
  );
};

export const ActivityRowCompact: React.FC<{
  tx: LabTransaction;
  hideBalances: boolean;
  onClick?: () => void;
  showTags?: boolean;
}> = ({tx, hideBalances, onClick, showTags = true}) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full flex items-center justify-between gap-2.5 rounded-2xl px-2.5 py-2 text-left hover:bg-[#F7F6FC] dark:hover:bg-[#1C192E] transition-colors"
  >
    <div className="flex items-center gap-2.5 min-w-0">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F2FA] dark:bg-[#221E38] text-[#5F5296] dark:text-[#D6D6FF]">
        <CategoryIcon icon={tx.categoryIcon} className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="text-xs sm:text-[13px] font-semibold truncate text-[#141224] dark:text-[#F4F3FB]">
            {tx.merchant}
          </p>
          {tx.note && <FileText className="h-3 w-3 shrink-0 text-[#76728C]" />}
        </div>
        <div className="flex flex-wrap items-center gap-1 text-[11px] text-[#76728C] dark:text-[#9A95B5]">
          <span className="truncate">{tx.accountName}</span>
          <span>·</span>
          <span className="shrink-0">{tx.timeLabel}</span>
          {showTags && tx.tags?.[0] && (
            <span className="rounded bg-[#EFEFFD] dark:bg-[#262044] px-1.5 py-0.5 text-[10px] font-medium text-[#5F5296] dark:text-[#D6D6FF]">
              #{tx.tags[0]}
            </span>
          )}
        </div>
      </div>
    </div>
    <div className="text-right shrink-0">
      <p
        className={`text-xs sm:text-[13px] font-bold tabular-nums ${
          tx.type === 'income'
            ? 'text-[#187954] dark:text-[#6EE7B7]'
            : 'text-[#141224] dark:text-[#F4F3FB]'
        }`}
      >
        {tx.type === 'income' ? '+' : '-'}
        {formatPeso(tx.amount, hideBalances)}
      </p>
      {tx.cashback && (
        <p className="inline-flex items-center justify-end gap-0.5 text-[10px] font-semibold text-[#187954] dark:text-[#6EE7B7]">
          <Gift className="h-2.5 w-2.5" />
          +{formatPeso(tx.cashback, hideBalances)}
        </p>
      )}
    </div>
  </button>
);

export const CheckBillPill: React.FC<{
  paid: boolean;
  amount: number;
  hideBalances: boolean;
  onClick: () => void;
}> = ({paid, amount, hideBalances, onClick}) => (
  <button
    type="button"
    onClick={onClick}
    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold shrink-0 transition-colors ${
      paid
        ? 'bg-[#E9F8F1] dark:bg-[#143025] text-[#187954] dark:text-[#6EE7B7]'
        : 'bg-[#D6D6FF] hover:bg-[#C9C9FC] text-[#34364A]'
    }`}
  >
    {paid ? <Check className="h-3 w-3" weight="bold" /> : formatPeso(amount, hideBalances)}
  </button>
);
