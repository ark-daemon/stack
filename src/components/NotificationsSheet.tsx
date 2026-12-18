import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  BellRing,
  CheckCircle2,
  CreditCard,
  Landmark,
  Repeat,
  RotateCcw,
  X,
  Zap,
} from './icons';
import {MoneyText} from './MoneyText';
import {useFinance} from '../context/FinanceContext';
import {toast} from 'sonner';
import {
  getNextLoanDueDate,
  isAccountLowBalance,
  isExcludedFromCashflow,
} from '../lib/financeMetrics';
import {
  formatCurrency,
  formatRelativeDate,
  formatShortDate,
  getCurrentMonthKey,
  getTodayISO,
  shiftIsoDate,
} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {
  enableDevicePushNotifications,
  getPushStatus,
  sendLocalSystemNotification,
  type PushStatus,
} from '../lib/pushNotifications';
import type {NavTab, RecurringItem} from '../types/finance';
import {FloatingPopover} from './FloatingPopover';
import {SheetModal} from './SheetModal';

interface NotificationsSheetProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: NavTab) => void;
  desktopAnchorRef?: React.RefObject<HTMLElement | null>;
}

import {useNotificationAlertCount} from '../lib/notificationAlerts';
export {useNotificationAlertCount};

export const NotificationsSheet: React.FC<NotificationsSheetProps> = ({
  open,
  onClose,
  onNavigate,
  desktopAnchorRef,
}) => {
  const {
    user,
    profile,
    recurringItems,
    loans,
    creditCards,
    accounts,
    categories,
    transactions,
    currency,
    privacyMode,
    convertToBase,
    markRecurringPaid,
    deleteTransaction,
    updatePreferences,
    autoDeductedNotices,
    dismissAutoDeductedNotice,
  } = useFinance();

  const [payingId, setPayingId] = useState<string | null>(null);
  const [pushStatus, setPushStatus] = useState<PushStatus | null>(null);
  const [enablingPush, setEnablingPush] = useState(false);
  const [dismissedPushBanner, setDismissedPushBanner] = useState<boolean>(() => {
    try {
      return typeof sessionStorage !== 'undefined' && sessionStorage.getItem('stakd_dismiss_push_banner') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!open) return;
    void getPushStatus().then(setPushStatus);
  }, [open]);

  const prefs = profile?.notificationPrefs;
  const today = getTodayISO();
  const soon = shiftIsoDate(today, 3);
  const monthKey = getCurrentMonthKey();

  const dueRecurring = useMemo(
    () =>
      prefs?.billsDue === false
        ? []
        : recurringItems
            .filter((r) => r.status === 'active' && r.nextDueDate <= soon)
            .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate)),
    [prefs?.billsDue, recurringItems, soon]
  );

  const dueLoans = useMemo(
    () =>
      prefs?.loansDue === false
        ? []
        : loans
            .filter((l) => l.remainingBalance > 0)
            .map((l) => ({loan: l, nextDue: getNextLoanDueDate(l, today)}))
            .filter((x) => x.nextDue <= soon)
            .sort((a, b) => a.nextDue.localeCompare(b.nextDue)),
    [prefs?.loansDue, loans, today, soon]
  );

  const dueCards = useMemo(() => {
    if (prefs?.loansDue === false) return [];
    const todayDay = new Date().getDate();
    return creditCards.filter((c) => {
      if (c.statementBalance <= 0) return false;
      const diff = c.dueDay - todayDay;
      return diff >= 0 && diff <= 3;
    });
  }, [prefs?.loansDue, creditCards]);

  const lowAccounts = useMemo(
    () => (prefs?.lowBalance === false ? [] : accounts.filter((a) => isAccountLowBalance(a))),
    [prefs?.lowBalance, accounts]
  );

  const hotBudgets = useMemo(() => {
    if (prefs?.budgetAlerts === false) return [];
    const spentMap = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.monthKey !== monthKey || tx.type !== 'expense' || isExcludedFromCashflow(tx)) continue;
      spentMap.set(
        tx.categoryId,
        (spentMap.get(tx.categoryId) ?? 0) + convertToBase(tx.amount, tx.currency ?? currency)
      );
    }
    return categories
      .filter((c) => c.categoryType !== 'income' && c.monthlyLimit > 0)
      .map((c) => {
        const spent = spentMap.get(c.id) ?? 0;
        const pct = Math.round((spent / c.monthlyLimit) * 100);
        return {cat: c, spent, pct};
      })
      .filter((x) => x.pct >= 90)
      .sort((a, b) => b.pct - a.pct);
  }, [prefs?.budgetAlerts, categories, transactions, monthKey, convertToBase, currency]);

  const handlePayNow = async (item: RecurringItem) => {
    if (payingId) return;
    setPayingId(item.id);
    try {
      const createdTx = await markRecurringPaid(item);
      triggerHaptic('success');
      toast.success(`${item.type === 'income' ? 'Logged' : 'Paid'}: ${item.title}`, {
        duration: 5000,
        ...(createdTx
          ? {
              action: {
                label: 'Undo',
                onClick: () => {
                  void deleteTransaction(createdTx).then(() => {
                    toast(`Undid ${item.title}`);
                  });
                },
              },
            }
          : {}),
      });
    } finally {
      setPayingId(null);
    }
  };

  const handleEnablePush = async () => {
    if (enablingPush) return;
    setEnablingPush(true);
    try {
      const res = await enableDevicePushNotifications(user?.uid);
      const next = await getPushStatus();
      setPushStatus(next);
      if (res.ok) {
        await updatePreferences({notificationPrefs: {pushEnabled: true}});
        await sendLocalSystemNotification(
          'stakd alerts are on',
          'You will get outside-app notifications for upcoming bills, loans, and low balances.'
        );
        triggerHaptic('success');
        toast.success('Device alerts enabled!');
      } else if (res.reason) {
        triggerHaptic('warning');
        toast.error(res.reason, {duration: 5000});
      }
    } finally {
      setEnablingPush(false);
    }
  };

  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const totalAlerts =
    autoDeductedNotices.length +
    dueRecurring.length +
    dueLoans.length +
    dueCards.length +
    lowAccounts.length +
    hotBudgets.length;

  const subtitleText =
    totalAlerts > 0
      ? `${totalAlerts} active ${totalAlerts === 1 ? 'reminder' : 'reminders'} across bills, loans & budgets`
      : 'You are all caught up';

  const bodyContent = (
    <div className="space-y-3.5">
        {/* Outside-App Push Notification Prompt */}
        {pushStatus && pushStatus.permission !== 'granted' && !dismissedPushBanner && (
          <div className="rounded-xl border border-brand-ink/20 bg-[#EFEBFD] dark:bg-[var(--surface-elevated)] p-3 space-y-2">
            <div className="flex items-start gap-2.5">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white dark:bg-[#2A2B2E] text-brand-ink">
                <BellRing className="h-3.5 w-3.5" weight="duotone" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#111820] dark:text-[#F4F4F6]">
                  {pushStatus.needsIosHomeScreen
                    ? 'Get iPhone Lock-Screen Alerts'
                    : 'Enable Outside-App Alerts'}
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-[#4E5D6C] dark:text-[#C5C3D4]">
                  {pushStatus.needsIosHomeScreen
                    ? 'On iPhone, tap Safari Share → Add to Home Screen first, then open Stakd to enable alerts.'
                    : 'Turn on device notifications for upcoming bills, loan due dates, and low balances.'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Dismiss device alert prompt"
                onClick={() => {
                  setDismissedPushBanner(true);
                  try {
                    sessionStorage.setItem('stakd_dismiss_push_banner', '1');
                  } catch {
                    // ignore storage errors
                  }
                }}
                className="-mr-1 -mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#5D5A6E] dark:text-[#A5A3B8] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {!pushStatus.needsIosHomeScreen && pushStatus.supported && (
              <button
                type="button"
                disabled={enablingPush}
                onClick={handleEnablePush}
                className="btn-primary w-full min-h-[34px] rounded-xl px-3 text-xs font-semibold disabled:opacity-60"
              >
                {enablingPush ? 'Enabling…' : 'Allow Device Notifications'}
              </button>
            )}
          </div>
        )}

        {/* Auto-Deducted Recurring Logs */}
        {autoDeductedNotices.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8]">
              Auto-Deducted Today
            </p>
            <div className="space-y-1.5">
              {autoDeductedNotices.map((notice) => (
                <div
                  key={notice.id}
                  className="rounded-xl border border-[#111820]/[0.07] dark:border-[var(--border-subtle)] bg-[#F8F7FC] dark:bg-[var(--surface-recessed)] px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9] truncate">
                      {notice.title}
                    </p>
                    <p className="text-[11px] text-[#4E5D6C] dark:text-[#9A9AA3] tabular-nums">
                      Auto-logged ·{' '}
                      <MoneyText
                        value={`${notice.type === 'income' ? '+' : '−'}${formatCurrency(
                          notice.amount,
                          notice.currency,
                          {masked: privacyMode}
                        )}`}
                        muteCents={false}
                      />
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteTransaction(notice.tx);
                      dismissAutoDeductedNotice(notice.id);
                      toast(`Undid auto-deduct for ${notice.title}`);
                    }}
                    className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl bg-[#EFEBFD] dark:bg-[#231B42] px-2.5 text-[11px] font-semibold text-brand-ink"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Undo
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Due / Overdue Recurring Bills */}
        {dueRecurring.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8]">
              Bills &amp; Subscriptions Due Soon
            </p>
            <div className="space-y-1.5">
              {dueRecurring.map((item) => {
                const overdue = item.nextDueDate < today;
                return (
                  <div
                    key={`${item.scope ?? 'mine'}_${item.id}`}
                    className="rounded-xl border border-[#111820]/[0.07] dark:border-[var(--border-subtle)] bg-[#F8F7FC] dark:bg-[var(--surface-recessed)] px-3 py-2.5 flex items-start justify-between gap-2.5"
                  >
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                          overdue
                            ? 'bg-[#FCEEEF] dark:bg-[#3A1E24] text-[#C84050] dark:text-[#F87D8A]'
                            : 'bg-[#EFEBFD] dark:bg-[#231B42] text-brand-ink'
                        }`}
                      >
                        <Repeat className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold leading-snug text-[#111820] dark:text-[#F1F5F9] break-words">
                          {item.title}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] tabular-nums">
                          <span className="text-[#738291] dark:text-[#9A9AA3] whitespace-nowrap">
                            {overdue ? 'Overdue' : formatRelativeDate(item.nextDueDate)} ({formatShortDate(item.nextDueDate)})
                          </span>
                          <span className="text-[#738291] dark:text-[#6E7E8F]" aria-hidden="true">·</span>
                          <span className="font-semibold text-[#111820] dark:text-[#F1F5F9] whitespace-nowrap shrink-0">
                            <MoneyText
                              value={formatCurrency(item.amount, item.currency, {masked: privacyMode})}
                              muteCents={false}
                            />
                          </span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={payingId === item.id}
                      onClick={() => void handlePayNow(item)}
                      className="btn-card-action inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl px-2.5 text-[11px] font-semibold whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="btn-label-stack">
                        <span data-hidden={payingId === item.id ? 'true' : undefined}>
                          {item.type === 'income' ? 'Log' : 'Mark Paid'}
                        </span>
                        <span data-hidden={payingId === item.id ? undefined : 'true'}>…</span>
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Loans & Credit Cards Due Soon */}
        {(dueLoans.length > 0 || dueCards.length > 0) && (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8]">
              Loans &amp; Cards Due Soon
            </p>
            <div className="space-y-1.5">
              {dueLoans.map(({loan, nextDue}) => (
                <button
                  key={loan.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    onClose();
                    onNavigate('loans');
                  }}
                  className="w-full rounded-xl border border-[#111820]/[0.07] dark:border-[var(--border-subtle)] bg-[#F8F7FC] dark:bg-[var(--surface-recessed)] px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FDF4E6] dark:bg-[#312412] text-[#B87318] dark:text-[#F0B95B]">
                      <Landmark className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9] truncate">
                        {loan.name}
                      </p>
                      <p className="text-[11px] text-[#738291] dark:text-[#8A99A8] tabular-nums">
                        Due {formatShortDate(nextDue)} ({formatRelativeDate(nextDue)})
                        {loan.paymentFrequency === 'twice_monthly' ? ' · 2×/mo' : ''}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-[#C84050] dark:text-[#F87D8A] shrink-0">
                    <MoneyText
                      value={formatCurrency(loan.monthlyInstallment, loan.currency, {masked: privacyMode})}
                      muteCents={false}
                    />
                  </span>
                </button>
              ))}
              {dueCards.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    onClose();
                    onNavigate('credit_cards');
                  }}
                  className="w-full rounded-xl border border-[#111820]/[0.07] dark:border-[var(--border-subtle)] bg-[#F8F7FC] dark:bg-[var(--surface-recessed)] px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FCEEEF] dark:bg-[#3A1E24] text-[#C84050] dark:text-[#F87D8A]">
                      <CreditCard className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9] truncate">
                        {card.name}
                      </p>
                      <p className="text-[11px] text-[#738291] dark:text-[#8A99A8] tabular-nums">
                        Due on day {card.dueDay}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-[#C84050] dark:text-[#F87D8A] shrink-0">
                    <MoneyText
                      value={formatCurrency(card.statementBalance, card.currency, {masked: privacyMode})}
                      muteCents={false}
                    />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Low Balance Accounts */}
        {lowAccounts.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8]">
              Low Balance Alerts
            </p>
            <div className="space-y-1.5">
              {lowAccounts.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    onClose();
                    onNavigate('accounts');
                  }}
                  className="w-full rounded-xl border border-[#111820]/[0.07] dark:border-[var(--border-subtle)] bg-[#F8F7FC] dark:bg-[var(--surface-recessed)] px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FDF4E6] dark:bg-[#312412] text-[#B87318] dark:text-[#F0B95B]">
                      <Zap className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9] truncate">
                        {acc.name} is running low
                      </p>
                      <p className="text-[11px] text-[#738291] dark:text-[#9A9AA3] tabular-nums">
                        Alert threshold:{' '}
                        <MoneyText
                          value={formatCurrency(acc.lowBalanceThreshold ?? 0, acc.currency, {masked: privacyMode})}
                          muteCents={false}
                        />
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-[#B87318] dark:text-[#F0B95B] shrink-0">
                    <MoneyText
                      value={formatCurrency(acc.balance, acc.currency, {masked: privacyMode})}
                      muteCents={false}
                    />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Budget Limit Warnings */}
        {hotBudgets.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8]">
              Budget Pace Warnings
            </p>
            <div className="space-y-1.5">
              {hotBudgets.map(({cat, spent, pct}) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    onClose();
                    onNavigate('budget');
                  }}
                  className="w-full rounded-xl border border-[#111820]/[0.07] dark:border-[var(--border-subtle)] bg-[#F8F7FC] dark:bg-[var(--surface-recessed)] px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                        pct >= 100
                          ? 'bg-[#FCEEEF] dark:bg-[#3A1E24] text-[#C84050] dark:text-[#F87D8A]'
                          : 'bg-[#FDF4E6] dark:bg-[#312412] text-[#B87318] dark:text-[#F0B95B]'
                      }`}
                    >
                      <AlertCircle className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p
                        title={`${cat.name} at ${pct}% of limit`}
                        className="flex items-baseline gap-1 text-xs font-semibold text-[#111820] dark:text-[#F4F4F6] min-w-0"
                      >
                        <span className="truncate">{cat.name}</span>
                        <span className="shrink-0 whitespace-nowrap">at {pct}% of limit</span>
                      </p>
                      <p className="text-[11px] text-[#738291] dark:text-[#9A9AA3] tabular-nums">
                        <MoneyText
                          value={formatCurrency(spent, currency, {masked: privacyMode})}
                          muteCents={false}
                        />{' '}
                        of{' '}
                        <MoneyText
                          value={formatCurrency(cat.monthlyLimit, currency, {masked: privacyMode})}
                          muteCents={false}
                        />
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-[#738291] dark:text-[#9A9AA3] shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}

        {totalAlerts === 0 && (
          <div className="py-8 text-center space-y-2">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EFEBFD] dark:bg-[#231B42] text-brand-ink">
              <Bell className="h-5 w-5" weight="duotone" />
            </div>
            <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
              No urgent alerts right now
            </p>
            <p className="text-xs text-[#738291] dark:text-[#8A99A8] text-pretty">
              Upcoming bills, loan due dates, and low balances will appear here.
            </p>
          </div>
        )}
      </div>
  );

  const footerAction = (
    <button
      type="button"
      onClick={() => {
        onClose();
        onNavigate('settings');
      }}
      className="w-full min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-elevated)] text-xs font-semibold text-[#3C4655] dark:text-[#D5D5E0] hover:bg-[#EFEFF7] dark:hover:bg-[#2A2B2E] transition-colors"
    >
      Manage Notification Settings
    </button>
  );

  if (isDesktop && desktopAnchorRef) {
    return (
      <FloatingPopover
        open={open}
        anchorRef={desktopAnchorRef}
        onClose={onClose}
        align="right"
        minWidth={376}
        maxWidth={408}
        offset={10}
        className="p-0 flex flex-col max-h-[min(80dvh,620px)] bg-white dark:bg-[var(--surface-card)] border border-[#15102A]/[0.12] dark:border-white/[0.12] shadow-[0_20px_50px_rgba(15,12,34,0.18)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
      >
        <div
          data-notifications-popover
          className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-[#15102A]/[0.06] dark:border-white/[0.07] bg-white dark:bg-[var(--surface-card)]"
        >
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F4F4F6]">
              Notifications
            </h2>
            <p className="text-[11px] text-[#6E6C7A] dark:text-[#9A9AA3] truncate">
              {subtitleText}
            </p>
          </div>
          {totalAlerts > 0 && (
            <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold tabular-nums text-brand-ink">
              {totalAlerts}
            </span>
          )}
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 bg-white dark:bg-[var(--surface-card)]">
          {bodyContent}
        </div>
        <div className="shrink-0 border-t border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] p-3">
          {footerAction}
        </div>
      </FloatingPopover>
    );
  }

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title="Notifications"
      subtitle={subtitleText}
      footer={footerAction}
    >
      {bodyContent}
    </SheetModal>
  );
};
