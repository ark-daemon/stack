import React, {useMemo, useState} from 'react';
import {Archive, CheckCircle2, Plus, Target} from 'lucide-react';
import {motion, useReducedMotion} from 'motion/react';
import {AccountLogo} from '../components/AccountLogo';
import {AnimatedCurrency, AnimatedPercent} from '../components/AnimatedNumber';
import {CategoryIcon} from '../components/CategoryIcon';
import {GoalModal} from '../components/GoalModal';
import {SelectDropdown} from '../components/SelectDropdown';
import {SheetModal} from '../components/SheetModal';
import {useFinance} from '../context/FinanceContext';
import {useToast} from '../context/ToastContext';
import {FLUID_SPRINGS} from '../lib/fluidPhysics';
import {formatCurrency, formatShortDate} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {
  CATEGORY_COLOR_META,
  type Goal,
  type GoalStatus,
  type ScopeFilter,
} from '../types/finance';

export const GoalsView: React.FC = () => {
  const {
    goals,
    accounts,
    currency,
    privacyMode,
    togetherSpace,
    convertToBase,
    contributeToGoal,
    saveGoal,
  } = useFinance();
  const {showToast} = useToast();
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
      await contributeToGoal(targetGoal, amt, sourceAcc);
      setContributingGoal(null);
      showToast(
        `Added ${formatCurrency(amt, targetGoal.currency)} to ${targetGoal.name}`,
        {tone: 'success'}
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
    showToast(
      nextStatus === 'completed' ? `Completed "${goal.name}"` : `Archived "${goal.name}"`,
      {tone: nextStatus === 'completed' ? 'success' : 'default'}
    );
  };

  const getMonthlyPaceNeeded = (goal: Goal): number | null => {
    if (!goal.targetDate || goal.currentAmount >= goal.targetAmount) return null;
    const [y, m, d] = goal.targetDate.split('-').map(Number);
    if (!y || !m || !d) return null;
    const target = new Date(y, m - 1, d);
    const now = new Date();
    const diffMonths = Math.max(
      1,
      (target.getFullYear() - now.getFullYear()) * 12 + (target.getMonth() - now.getMonth())
    );
    return (goal.targetAmount - goal.currentAmount) / diffMonths;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="hidden lg:block text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[#111820] dark:text-[#F1F5F9]">
            Goals
          </h1>
          <p className="lg:mt-1 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            Track personal and shared savings milestones with target date pacing
          </p>
        </div>

        <div className="flex items-center gap-2">
          {togetherSpace && (
            <SelectDropdown
              variant="toolbar"
              ariaLabel="Filter goals by scope"
              value={scopeFilter}
              onChange={(val) => setScopeFilter(val as ScopeFilter)}
              active={scopeFilter !== 'all'}
              align="right"
              menuMinWidth={175}
              options={[
                {value: 'all', label: 'Combined'},
                {value: 'mine', label: 'Mine'},
                {value: 'together', label: togetherSpace.name},
              ]}
              className="min-h-[44px] flex-1 sm:flex-none rounded-2xl text-xs"
            />
          )}
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="btn-primary inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-medium text-white transition"
          >
            <Plus className="h-4 w-4" />
            New Goal
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="surface-hero rounded-[28px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">Saved (Active)</p>
          <p className="mt-1.5 font-mono text-lg sm:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8] truncate">
            <AnimatedCurrency value={summary.saved} currency={currency} masked={privacyMode} />
          </p>
        </div>
        <div className="surface-card rounded-[24px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">Combined Target</p>
          <p className="mt-1.5 font-mono text-lg sm:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#111820] dark:text-[#F1F5F9] truncate">
            <AnimatedCurrency value={summary.target} currency={currency} masked={privacyMode} />
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 surface-card rounded-[24px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">Overall Progress</p>
          <p className="mt-1.5 font-mono text-lg sm:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#111820] dark:text-[#F1F5F9]">
            <AnimatedPercent value={summary.pct} masked={privacyMode} />
          </p>
        </div>
      </div>

      {/* Status Tabs */}
      <div className="surface-recessed grid grid-cols-3 sm:inline-flex w-full sm:w-auto rounded-2xl p-1">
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
              className={`relative min-h-[38px] rounded-xl px-2.5 sm:px-4 text-xs font-medium capitalize transition-colors ${
                active
                  ? 'text-[#111820] dark:text-[#F1F5F9]'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="goals-status-pill"
                  transition={FLUID_SPRINGS.indicator}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl bg-white dark:bg-[#262338] shadow-xs"
                />
              )}
              <span className="relative z-10">
                {status} ({count})
              </span>
            </button>
          );
        })}
      </div>

      {/* Goal Cards */}
      {visibleGoals.length === 0 ? (
        <div className="surface-card rounded-[28px] p-10 sm:p-12 text-center">
          <div className="icon-squircle mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]">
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
              className="btn-primary mt-5 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-5 text-sm font-medium text-white transition"
            >
              <Plus className="h-4 w-4" />
              New Goal
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {visibleGoals.map((goal) => {
            const tone = CATEGORY_COLOR_META[goal.color] ?? CATEGORY_COLOR_META.sage;
            const pct =
              goal.targetAmount > 0
                ? Math.min(100, (goal.currentAmount / goal.targetAmount) * 100)
                : 0;
            const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
            const monthlyPace = getMonthlyPaceNeeded(goal);

            return (
              <article
                key={`${goal.scope ?? 'mine'}_${goal.id}`}
                className="surface-card surface-interactive rounded-[28px] p-4 sm:p-6 space-y-4"
              >
                <button
                  type="button"
                  onClick={() => {
                    setEditing(goal);
                    setModalOpen(true);
                  }}
                  className="no-press block w-full text-left space-y-4 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FD1]/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`icon-squircle flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${tone.bg} ${tone.text}`}
                      >
                        <CategoryIcon icon={goal.icon} className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                          {goal.name}
                        </h3>
                        <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">
                          {[
                            goal.targetDate ? `Target ${formatShortDate(goal.targetDate)}` : 'No deadline',
                            goal.scope === 'together' && togetherSpace ? togetherSpace.name : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                      {pct.toFixed(0)}%
                    </span>
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between gap-2 mb-2">
                      <span className="font-mono text-xl font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                        {formatCurrency(goal.currentAmount, goal.currency, {masked: privacyMode})}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                        of {formatCurrency(goal.targetAmount, goal.currency, {masked: privacyMode})}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#EAE7F5] dark:bg-[#1C192B] overflow-hidden">
                      <motion.div
                        className={`h-full w-full rounded-full origin-left ${tone.bar}`}
                        initial={false}
                        animate={{scaleX: pct / 100}}
                        transition={
                          prefersReducedMotion
                            ? {duration: 0}
                            : {duration: 0.45, ease: [0.16, 1, 0.3, 1]}
                        }
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs text-[#738291] dark:text-[#6E7E8F]">
                      <span>
                        {remaining > 0
                          ? `${formatCurrency(remaining, goal.currency, {masked: privacyMode})} remaining`
                          : 'Target reached'}
                      </span>
                      {monthlyPace !== null && (
                        <span className="font-mono tabular-nums">
                          {formatCurrency(monthlyPace, goal.currency, {compact: true, masked: privacyMode})}/mo pace
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                {goal.status === 'active' && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={(e) => openContribute(goal, e)}
                      className="flex-1 min-h-[44px] rounded-2xl bg-[#F3F0FF] dark:bg-[#221B3D] text-xs font-semibold text-[#5B3FD1] dark:text-[#A78BFA] hover:bg-[#E8E2FF] dark:hover:bg-[#2D2452] transition"
                    >
                      + Contribute
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleQuickStatus(goal, 'completed', e)}
                      title="Mark completed"
                      aria-label={`Mark ${goal.name} completed`}
                      className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#E2E0EC] dark:border-[#262338] text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#5B3FD1] dark:hover:text-[#A78BFA] transition"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleQuickStatus(goal, 'archived', e)}
                      title="Archive goal"
                      aria-label={`Archive ${goal.name}`}
                      className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#E2E0EC] dark:border-[#262338] text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9] transition"
                    >
                      <Archive className="h-4 w-4" />
                    </button>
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
        subtitle="Add progress and optionally deduct from a linked account"
        footer={
          <button
            type="submit"
            form="goal-contribute-form"
            disabled={contribSaving}
            className="btn-primary w-full min-h-[46px] rounded-2xl px-5 text-sm font-medium text-white disabled:opacity-60 transition"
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
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0.01"
              required
              value={contribAmount}
              onChange={(e) => setContribAmount(e.target.value)}
              placeholder="2500"
              className="w-full min-h-[50px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 font-mono text-xl tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
            />
            {contributingGoal && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[500, 1000, 5000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setContribAmount(String(preset))}
                    className="min-h-[34px] rounded-xl bg-[#F1F0F6] dark:bg-[#1C192B] px-3 font-mono text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#E6E3F2] dark:hover:bg-[#262338] transition"
                  >
                    +{preset.toLocaleString()}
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
                    className="min-h-[34px] rounded-xl bg-[#F3F0FF] dark:bg-[#221B3D] px-3 text-xs font-medium text-[#5B3FD1] dark:text-[#A78BFA] hover:opacity-90 transition"
                  >
                    Remaining (
                    {formatCurrency(
                      contributingGoal.targetAmount - contributingGoal.currentAmount,
                      contributingGoal.currency,
                      {compact: true, masked: privacyMode}
                    )}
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
                ...accounts.map((acc) => ({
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
