import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Archive, CheckCircle2, Pencil, Plus, Target} from '../components/icons';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {AccountLogo} from '../components/AccountLogo';
import {AnimatedCurrency, AnimatedPercent} from '../components/AnimatedNumber';
import {MoneyText} from '../components/MoneyText';
import {CategoryIcon} from '../components/CategoryIcon';
import {GoalModal} from '../components/GoalModal';
import {SelectDropdown} from '../components/SelectDropdown';
import {SheetModal} from '../components/SheetModal';
import {SpaceDropdown} from '../components/SpaceDropdown';
import {Tooltip} from '../components/Tooltip';
import {useFinance} from '../context/FinanceContext';
import {toast} from 'sonner';
import {MOTION_EASINGS} from '../lib/fluidPhysics';
import {formatCurrency, formatLongDate, formatShortDate, getTodayISO} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {
  CATEGORY_COLOR_META,
  CURRENCIES,
  LIMITS,
  type Goal,
  type GoalStatus,
  type ScopeFilter,
} from '../types/finance';

export const GoalsView: React.FC = () => {
  const {
    user,
    goals,
    accounts,
    currency,
    privacyMode,
    togetherSpace,
    convertToBase,
    contributeToGoal,
    saveGoal,
  } = useFinance();
  const prefersReducedMotion = useReducedMotion();

  const [tab, setTab] = useState<GoalStatus>('active');
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);

  // Contribute sheet state
  const [contributingGoal, setContributingGoal] = useState<Goal | null>(null);
  const [contribAmount, setContribAmount] = useState('');
  const [contribAccountId, setContribAccountId] = useState('');
  const [contribSaving, setContribSaving] = useState(false);
  const [justCompletedId, setJustCompletedId] = useState<string | null>(null);
  const [completedTabPulse, setCompletedTabPulse] = useState(false);
  const completionTimerRef = useRef<number | null>(null);
  const completedTabTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (completionTimerRef.current !== null) window.clearTimeout(completionTimerRef.current);
      if (completedTabTimerRef.current !== null) window.clearTimeout(completedTabTimerRef.current);
    };
  }, []);

  const scopedGoals = useMemo(() => {
    return goals.filter((g) => {
      if (scopeFilter === 'mine' && g.scope === 'together') return false;
      if (scopeFilter === 'together' && g.scope !== 'together') return false;
      return true;
    });
  }, [goals, scopeFilter]);

  const visibleGoals = useMemo(
    () => scopedGoals.filter((g) => g.status === tab),
    [scopedGoals, tab]
  );

  const summary = useMemo(() => {
    const active = scopedGoals.filter((g) => g.status === 'active');
    const saved = active.reduce((s, g) => s + convertToBase(g.currentAmount, g.currency), 0);
    const target = active.reduce((s, g) => s + convertToBase(g.targetAmount, g.currency), 0);
    const pct = target > 0 ? Math.min(100, (saved / target) * 100) : 0;
    return {saved, target, pct, count: active.length};
  }, [scopedGoals, convertToBase]);

  const openContribute = (goal: Goal, e: React.MouseEvent) => {
    e.stopPropagation();
    setContributingGoal(goal);
    setContribAmount('');
    setContribAccountId(goal.linkedAccountId ?? '');
  };

  const handleContributeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contributingGoal) return;
    const amt = parseFloat(contribAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;

    setContribSaving(true);
    try {
      const targetGoal = contributingGoal;
      const sourceAcc = accounts.find((a) => a.id === contribAccountId);
      const crossedComplete =
        targetGoal.targetAmount > 0 &&
        targetGoal.currentAmount < targetGoal.targetAmount &&
        targetGoal.currentAmount + amt >= targetGoal.targetAmount;
      await contributeToGoal(targetGoal, amt, sourceAcc);
      setContributingGoal(null);
      if (crossedComplete) {
        triggerHaptic('success');
        setJustCompletedId(targetGoal.id);
        if (completionTimerRef.current !== null) window.clearTimeout(completionTimerRef.current);
        completionTimerRef.current = window.setTimeout(() => setJustCompletedId(null), 1800);
      }
      triggerHaptic('success');
      toast.success(
        crossedComplete
          ? `Goal reached: "${targetGoal.name}"!`
          : privacyMode
            ? `Added contribution to ${targetGoal.name}`
            : `Added ${formatCurrency(amt, targetGoal.currency)} to ${targetGoal.name}`
      );
    } finally {
      setContribSaving(false);
    }
  };

  const handleQuickStatus = async (goal: Goal, nextStatus: GoalStatus, e: React.MouseEvent) => {
    e.stopPropagation();
    await saveGoal(
      {
        name: goal.name,
        targetAmount: goal.targetAmount,
        currentAmount: nextStatus === 'completed' ? Math.max(goal.currentAmount, goal.targetAmount) : goal.currentAmount,
        currency: goal.currency,
        targetDate: goal.targetDate,
        linkedAccountId: goal.linkedAccountId,
        status: nextStatus,
        color: goal.color,
        icon: goal.icon,
        note: goal.note,
        scope: goal.scope,
      },
      goal.id,
      goal.scope
    );
    if (nextStatus === 'completed') {
      triggerHaptic('success');
      setCompletedTabPulse(true);
      if (completedTabTimerRef.current !== null) window.clearTimeout(completedTabTimerRef.current);
      completedTabTimerRef.current = window.setTimeout(() => setCompletedTabPulse(false), 900);
    }
    if (nextStatus === 'completed') {
      toast.success(`Completed "${goal.name}"`);
    } else {
      toast(`Archived "${goal.name}"`);
    }
  };

  const getMonthlyPaceNeeded = (goal: Goal): {amount: number; isPastDue: boolean} | null => {
    if (!goal.targetDate || goal.currentAmount >= goal.targetAmount) return null;
    const [y, m, d] = goal.targetDate.split('-').map(Number);
    if (!y || !m || !d) return null;
    const target = new Date(y, m - 1, d);
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (target < todayStart) {
      return {amount: 0, isPastDue: true};
    }
    const diffMonths = Math.max(
      1,
      (target.getFullYear() - now.getFullYear()) * 12 + (target.getMonth() - now.getMonth())
    );
    return {amount: (goal.targetAmount - goal.currentAmount) / diffMonths, isPastDue: false};
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="space-y-2.5 sm:space-y-3">
        <div className="flex items-center justify-between gap-2.5">
          <h1 className="font-display text-[22px] sm:text-3xl font-bold tracking-tight text-[#111820] dark:text-[#F2F2F3] min-w-0 truncate">
            Goals
          </h1>

          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="btn-primary inline-flex h-11 shrink-0 whitespace-nowrap items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition"
          >
            <Plus className="h-4 w-4 shrink-0" />
            New Goal
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SpaceDropdown
            mode="filter"
            value={scopeFilter}
            onChange={setScopeFilter}
            ariaLabel="Filter goals by space"
            className="min-h-[40px] rounded-full text-xs"
          />
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4">
        <div className="surface-hero rounded-2xl sm:rounded-[28px] p-3.5 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-[#544A86] dark:text-[#A8A4BA]">Saved</p>
          <p
            title={formatCurrency(summary.saved, currency, {masked: privacyMode})}
            className="mt-1 sm:mt-1.5 text-base sm:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#121118] dark:text-[#F4F4F6]"
          >
            <span className="sm:hidden">
              <MoneyText
                value={formatCurrency(summary.saved, currency, {
                  compact: Math.abs(summary.saved) >= 100_000,
                  masked: privacyMode,
                })}
              />
            </span>
            <span className="hidden sm:inline">
              <AnimatedCurrency value={summary.saved} currency={currency} masked={privacyMode} />
            </span>
          </p>
        </div>
        <div className="surface-card rounded-2xl sm:rounded-[24px] p-3.5 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">Total Goal</p>
          <p
            title={formatCurrency(summary.target, currency, {masked: privacyMode})}
            className="mt-1 sm:mt-1.5 text-base sm:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#111820] dark:text-[#F1F5F9]"
          >
            <span className="sm:hidden">
              <MoneyText
                value={formatCurrency(summary.target, currency, {
                  compact: Math.abs(summary.target) >= 100_000,
                  masked: privacyMode,
                })}
              />
            </span>
            <span className="hidden sm:inline">
              <AnimatedCurrency value={summary.target} currency={currency} masked={privacyMode} />
            </span>
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 surface-card rounded-2xl sm:rounded-[24px] p-3.5 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">Progress</p>
          <p className="mt-1 sm:mt-1.5 text-base sm:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#111820] dark:text-[#F1F5F9]">
            <AnimatedPercent value={summary.pct} masked={privacyMode} />
          </p>
        </div>
      </div>

      {/* Status Tabs */}
      <div className="surface-recessed grid grid-cols-3 sm:inline-flex h-11 w-full sm:w-auto items-stretch rounded-full p-1">
        {(['active', 'completed', 'archived'] as const).map((status) => {
          const count = scopedGoals.filter((g) => g.status === status).length;
          const active = tab === status;
          return (
            <button
              key={status}
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setTab(status);
              }}
              className={`no-press relative h-full rounded-full px-2 sm:px-4 text-xs font-semibold capitalize tabular-nums whitespace-nowrap ${
                active
                  ? 'seg-pill-active'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
              }`}
            >
              <span
                className={`relative z-10 inline-flex items-center gap-1 transition-transform duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
                  status === 'completed' && completedTabPulse
                    ? prefersReducedMotion
                      ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                      : 'scale-[1.06] text-[#1F7A5A] dark:text-[#4ADEA8]'
                    : ''
                }`}
              >
                {status} ({count})
              </span>
            </button>
          );
        })}
      </div>

      {/* Goal Cards */}
      {visibleGoals.length === 0 ? (
        <div className="surface-card rounded-[28px] p-10 sm:p-12 text-center">
          <div className="icon-squircle mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
            <Target className="h-5 w-5" />
          </div>
          <p className="mt-4 text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
            No {tab} goals yet
          </p>
          <p className="mt-1 text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            Create a goal to save for an emergency fund, travel, or shared milestone.
          </p>
          {tab === 'active' && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
              className="btn-primary mt-5 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-5 text-sm font-medium transition"
            >
              <Plus className="h-4 w-4" />
              New Goal
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-5 items-stretch">
          {visibleGoals.map((goal) => {
            const tone = CATEGORY_COLOR_META[goal.color] ?? CATEGORY_COLOR_META.sage;
            const pct =
              goal.targetAmount > 0
                ? Math.max(0, Math.min(100, (goal.currentAmount / goal.targetAmount) * 100))
                : 0;
            const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
            const monthlyPace = getMonthlyPaceNeeded(goal);
            const currentYear = getTodayISO().slice(0, 4);
            const formattedTargetDate = goal.targetDate
              ? goal.targetDate.slice(0, 4) !== currentYear
                ? formatLongDate(goal.targetDate)
                : formatShortDate(goal.targetDate)
              : null;
            const goalMeta = [
              formattedTargetDate ? `Target ${formattedTargetDate}` : 'No deadline',
              goal.scope === 'together' && togetherSpace ? togetherSpace.name : null,
            ]
              .filter(Boolean)
              .join(' · ');

            return (
              <article
                key={`${goal.scope ?? 'mine'}_${goal.id}`}
                data-goal-card={goal.id}
                className="relative overflow-hidden surface-card surface-interactive h-full flex flex-col justify-between min-w-0 rounded-2xl sm:rounded-[28px] p-3.5 sm:p-6 gap-3 sm:gap-4"
              >
                {/* Tactile Glass Jar Liquid Fill rising from bottom proportional to progress % (compositor-only translate3d) */}
                {pct > 0 && (
                  <div
                    aria-hidden="true"
                    data-goal-liquid-fill
                    style={{
                      transform: `translate3d(0, ${(100 - Math.max(10, Math.min(100, pct))).toFixed(2)}%, 0)`,
                    }}
                    className="pointer-events-none absolute inset-0 z-0 transition-transform duration-200 ease-[var(--ease-out)] motion-reduce:transition-none"
                  >
                    <svg
                      viewBox="0 0 300 22"
                      preserveAspectRatio="none"
                      className={`block h-4 w-full -mb-px ${tone.text}`}
                    >
                      <path
                        d="M0 12 Q 75 2, 150 11 T 300 10 L 300 22 L 0 22 Z"
                        fill="currentColor"
                        fillOpacity="0.14"
                      />
                      <path
                        d="M0 12 Q 75 2, 150 11 T 300 10"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeOpacity="0.34"
                      />
                    </svg>
                    <div
                      className={`relative h-full w-full ${tone.bar} opacity-[0.11] dark:opacity-[0.16]`}
                    >
                      <span className="absolute left-[18%] top-4 h-2 w-2 rounded-full bg-white/50 dark:bg-white/25" />
                      <span className="absolute left-[46%] top-9 h-1.5 w-1.5 rounded-full bg-white/45 dark:bg-white/20" />
                      <span className="absolute right-[22%] top-6 h-2.5 w-2.5 rounded-full bg-white/40 dark:bg-white/20" />
                    </div>
                  </div>
                )}

                {justCompletedId === goal.id && !prefersReducedMotion && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-20 rounded-[28px] ring-2 ring-[#1F7A5A] dark:ring-[#4ADEA8] animate-goal-ring-pulse"
                  />
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditing(goal);
                    setModalOpen(true);
                  }}
                  className="no-press relative z-10 flex-1 flex flex-col justify-between gap-4 w-full text-left rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ink/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div
                        className={`icon-squircle mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-sm ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.08] ${tone.bg} ${tone.text}`}
                      >
                        <CategoryIcon icon={goal.icon} className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3
                          dir="auto"
                          title={goal.name}
                          className="line-clamp-2 break-words text-base font-semibold text-[#111820] dark:text-[#F1F5F9]"
                        >
                          {goal.name}
                        </h3>
                        <p
                          title={goalMeta}
                          className="truncate text-xs text-[#738291] dark:text-[#6E7E8F]"
                        >
                          {goalMeta}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {pct >= 100 ? (
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg border-2 border-dashed border-[#1F7A5A]/70 dark:border-[#4ADEA8]/70 bg-[#E6F8F0]/90 dark:bg-[#133326]/90 px-2.5 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#146C4C] dark:text-[#4ADEA8] -rotate-6 shadow-sm ${
                            justCompletedId === goal.id ? 'animate-stamp-settle' : ''
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" weight="fill" />
                          <span>Reached</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-white/80 dark:bg-black/25 px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#111820] dark:text-[#F1F5F9] ring-1 ring-black/[0.06] dark:ring-white/[0.08]">
                          {privacyMode ? '••%' : `${pct.toFixed(0)}%`}
                        </span>
                      )}
                      <span
                        title={`Edit ${goal.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-full text-[#738291] dark:text-[#9A9AA3] group-hover:text-brand-ink transition"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 mb-2">
                      <span className="text-xl font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                        <MoneyText
                          value={formatCurrency(goal.currentAmount, goal.currency, {masked: privacyMode})}
                        />
                      </span>
                      <span className="text-xs tabular-nums text-[#6E6C7A] dark:text-[#9A9AA3]">
                        of{' '}
                        <MoneyText
                          value={formatCurrency(goal.targetAmount, goal.currency, {masked: privacyMode})}
                          muteCents={false}
                        />
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#EAE7F5] dark:bg-[var(--surface-elevated)] overflow-hidden">
                      <motion.div
                        className={`h-full w-full rounded-full origin-left ${tone.bar}`}
                        initial={false}
                        animate={{scaleX: pct / 100}}
                        transition={
                          prefersReducedMotion
                            ? {duration: 0}
                            : {duration: 0.24, ease: MOTION_EASINGS.easeOut}
                        }
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E6C7A] dark:text-[#9A9AA3]">
                      <AnimatePresence mode="popLayout" initial={false}>
                        {remaining > 0 ? (
                          <span key="remaining" className="tabular-nums">
                            <MoneyText
                              value={formatCurrency(remaining, goal.currency, {masked: privacyMode})}
                              muteCents={false}
                            />{' '}
                            remaining
                          </span>
                        ) : (
                          <motion.span
                            key="reached"
                            initial={prefersReducedMotion ? {opacity: 0} : {opacity: 0, scale: 0.92}}
                            animate={prefersReducedMotion ? {opacity: 1} : {opacity: 1, scale: 1}}
                            transition={{
                              duration: prefersReducedMotion ? 0.16 : 0.24,
                              ease: MOTION_EASINGS.easeOut,
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-[#E6E2FF] dark:bg-[#231D42] px-2.5 py-0.5 text-[11px] font-semibold text-[#432EA8] dark:text-[#C4B5FD]"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            <span>Target reached</span>
                          </motion.span>
                        )}
                      </AnimatePresence>
                      {monthlyPace !== null && (
                        monthlyPace.isPastDue ? (
                          <span className="font-medium text-[#C84050] dark:text-[#F87D8A]">
                            Past due
                          </span>
                        ) : (
                          <span className="tabular-nums">
                            <MoneyText
                              value={formatCurrency(monthlyPace.amount, goal.currency, {
                                compact: true,
                                masked: privacyMode,
                              })}
                              muteCents={false}
                            />
                            /mo pace
                          </span>
                        )
                      )}
                    </div>
                  </div>
                </button>

                {goal.status === 'active' && (
                  <div className="relative z-10 flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={(e) => openContribute(goal, e)}
                      className="btn-card-action flex-1 min-h-[42px] rounded-full text-xs font-semibold"
                    >
                      + Contribute
                    </button>
                    <Tooltip label="Mark complete">
                      <button
                        type="button"
                        onClick={(e) => handleQuickStatus(goal, 'completed', e)}
                        aria-label={`Mark ${goal.name} complete`}
                        className="inline-flex h-[42px] items-center justify-center gap-1 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-3 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#432EA8] dark:hover:text-[#C4B5FD]"
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span className="hidden sm:inline">Done</span>
                      </button>
                    </Tooltip>
                    <Tooltip label="Archive goal">
                      <button
                        type="button"
                        onClick={(e) => handleQuickStatus(goal, 'archived', e)}
                        aria-label={`Archive ${goal.name}`}
                        className="flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]"
                      >
                        <Archive className="h-4 w-4" />
                      </button>
                    </Tooltip>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <GoalModal
        open={modalOpen}
        editing={editing}
        defaultScope={scopeFilter === 'together' ? 'together' : 'mine'}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
      />

      {/* Contribute Sheet */}
      <SheetModal
        open={Boolean(contributingGoal)}
        onClose={() => setContributingGoal(null)}
        title={`Contribute to ${contributingGoal?.name ?? 'Goal'}`}
        subtitle="Add money to this goal, or move it from a wallet"
        footer={
          <button
            type="submit"
            form="goal-contribute-form"
            disabled={contribSaving}
            className="btn-primary w-full min-h-[46px] rounded-2xl px-5 text-sm font-medium"
          >
            {contribSaving ? 'Saving…' : 'Add Contribution'}
          </button>
        }
      >
        <form id="goal-contribute-form" onSubmit={handleContributeSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Contribution Amount ({contributingGoal?.currency ?? currency})
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 tabular-nums text-lg text-[#738291] dark:text-[#8E8E9A]">
                {CURRENCIES.find((c) => c.code === (contributingGoal?.currency ?? currency))?.symbol ?? '₱'}
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0.01"
                max={LIMITS.AMOUNT_MAX}
                required
                value={contribAmount}
                onChange={(e) => setContribAmount(e.target.value)}
                placeholder="2500"
                className="w-full min-h-[50px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] pl-10 pr-4 text-xl tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
            {contributingGoal && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[500, 1000, 5000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setContribAmount(String(preset))}
                    className="min-h-[34px] rounded-xl bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] px-3 tabular-nums text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#E6E3F2] dark:hover:bg-[#2A2B2E] transition"
                  >
                    +{new Intl.NumberFormat('en-US').format(preset)}
                  </button>
                ))}
                {contributingGoal.targetAmount > contributingGoal.currentAmount && (
                  <button
                    type="button"
                    onClick={() =>
                      setContribAmount(
                        String(
                          Math.round(
                            (contributingGoal.targetAmount - contributingGoal.currentAmount) * 100
                          ) / 100
                        )
                      )
                    }
                    className="min-h-[34px] rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] px-3 text-xs font-medium text-brand-ink hover:opacity-90 transition"
                  >
                    Remaining (
                    <MoneyText
                      value={formatCurrency(
                        contributingGoal.targetAmount - contributingGoal.currentAmount,
                        contributingGoal.currency,
                        {compact: true, masked: privacyMode}
                      )}
                      muteCents={false}
                    />
                    )
                  </button>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Deduct from Account (optional)
            </label>
            <SelectDropdown
              ariaLabel="Deduct from Account"
              value={contribAccountId}
              onChange={setContribAccountId}
              searchPlaceholder="Search accounts…"
              options={[
                {
                  value: '',
                  label: 'Track goal progress only',
                  sublabel: 'No account debit',
                },
                ...accounts
                  .filter((acc) => !user || acc.ownerId === user.uid)
                  .map((acc) => ({
                    value: acc.id,
                    label: acc.name,
                    meta: formatCurrency(acc.balance, acc.currency, {masked: privacyMode}),
                    keywords: `${acc.name} ${acc.institution} ${acc.currency}`,
                    icon: (
                      <AccountLogo
                        name={acc.name}
                        institution={acc.institution}
                        preset={acc.preset}
                        accountType={acc.accountType}
                        color={acc.color}
                        size="xs"
                      />
                    ),
                  })),
              ]}
            />
          </div>
        </form>
      </SheetModal>
    </div>
  );
};
