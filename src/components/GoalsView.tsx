import React, { useMemo, useState } from 'react';
import {
  Archive,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  Compass,
  Landmark,
  PiggyBank,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { toast } from 'sonner';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import {
  NumberInput,
  NumberInputControl,
  NumberInputGroup,
} from '@ui-sdk/react/number-input';
import {
  Progress,
  ProgressIndicator,
  ProgressTrack,
} from '@ui-sdk/react/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select';
import {
  adjustGoalProgress,
  createGoal,
  deleteGoal,
  evaluateGoalMetrics,
  GOAL_TEMPLATES,
  setGoalStatus,
  updateGoalLinkedAccounts,
} from '../domain/goals';
import {
  type Account,
  type CurrencyCode,
  type Goal,
  type GoalFundingMode,
  type GoalStatus,
} from '../db';
import { EmojiPickerPopoverField } from './EmojiPickerPanel';
import { SegmentedControl } from './SegmentedControl';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Input } from './ui/input';
import {
  cn,
  formatCurrency,
  getCurrencyMeta,
  SUPPORTED_CURRENCIES,
} from '../lib/utils';

interface GoalsViewProps {
  goals: Goal[];
  accounts: Account[];
  displayCurrency: CurrencyCode;
  usdToPhp: number;
  hasPartner: boolean;
}

export const GoalsView: React.FC<GoalsViewProps> = ({
  goals,
  accounts,
  displayCurrency,
  usdToPhp,
  hasPartner,
}) => {
  const [statusFilter, setStatusFilter] = useState<GoalStatus>('active');
  const [glossaryOpen, setGlossaryOpen] = useState(false);

  // Create wizard dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [templateId, setTemplateId] = useState<string>('emergency');
  const [goalName, setGoalName] = useState('Emergency Fund');
  const [goalIcon, setGoalIcon] = useState('🛡️');
  const [goalScope, setGoalScope] = useState<'mine' | 'ours'>('mine');
  const [targetAmount, setTargetAmount] = useState<number | null>(null);
  const [goalCurrency, setGoalCurrency] = useState<CurrencyCode>(displayCurrency);
  const [targetDate, setTargetDate] = useState('');
  const [fundingMode, setFundingMode] = useState<GoalFundingMode>('budget');
  const [linkedAccountIds, setLinkedAccountIds] = useState<string[]>([]);

  // Contribute / Withdraw dialog
  const [fundingGoal, setFundingGoal] = useState<{
    goal: Goal;
    action: 'contribute' | 'withdraw';
  } | null>(null);
  const [adjustDelta, setAdjustDelta] = useState<number | null>(null);

  // Account Assignment dialog
  const [assignGoal, setAssignGoal] = useState<Goal | null>(null);
  const [assignAccountIds, setAssignAccountIds] = useState<string[]>([]);

  const spendableAccounts = useMemo(
    () => accounts.filter((a) => !a.isPocket),
    [accounts]
  );

  const visibleGoals = useMemo(
    () => goals.filter((g) => g.status === statusFilter),
    [goals, statusFilter]
  );

  const currencyItems = useMemo(
    () =>
      SUPPORTED_CURRENCIES.map((c) => ({
        value: c.code,
        label: `${c.code} (${c.symbol.trim()})`,
      })),
    []
  );

  const openWizard = () => {
    setStep(1);
    setTemplateId('emergency');
    setGoalName('Emergency Fund');
    setGoalIcon('🛡️');
    setGoalScope(hasPartner ? 'ours' : 'mine');
    setTargetAmount(null);
    setGoalCurrency(displayCurrency);
    setTargetDate('');
    setFundingMode('budget');
    setLinkedAccountIds([]);
    setCreateOpen(true);
  };

  const handleSelectTemplate = (tpl: { id: string; name: string; icon: string }) => {
    setTemplateId(tpl.id);
    setGoalName(tpl.id === 'custom' ? '' : tpl.name);
    setGoalIcon(tpl.icon);
    setStep(2);
  };

  const toggleLinkedAccount = (accountId: string, targetList: string[], setter: (ids: string[]) => void) => {
    setter(
      targetList.includes(accountId)
        ? targetList.filter((id) => id !== accountId)
        : [...targetList, accountId]
    );
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalName.trim() || !targetAmount || targetAmount <= 0) return;

    try {
      await createGoal({
        name: goalName,
        icon: goalIcon,
        templateId,
        scope: goalScope,
        targetAmount,
        currency: goalCurrency,
        targetDate: targetDate || undefined,
        fundingMode,
        linkedAccountIds:
          fundingMode === 'accounts' ? linkedAccountIds : undefined,
      });
      setCreateOpen(false);
      setStatusFilter('active');
      toast.success(`Created goal "${goalName.trim()}"`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not create goal');
    }
  };

  const handleAdjustProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fundingGoal || !adjustDelta || adjustDelta <= 0) return;

    const delta =
      fundingGoal.action === 'withdraw' ? -adjustDelta : adjustDelta;
    try {
      await adjustGoalProgress(fundingGoal.goal.id, delta);
      toast.success(
        fundingGoal.action === 'withdraw'
          ? `Withdrew ${formatCurrency(adjustDelta, fundingGoal.goal.currency)}`
          : `Contributed ${formatCurrency(adjustDelta, fundingGoal.goal.currency)}`
      );
      setFundingGoal(null);
      setAdjustDelta(null);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not update goal');
    }
  };

  const handleSaveAssignedAccounts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignGoal) return;
    await updateGoalLinkedAccounts(assignGoal.id, assignAccountIds);
    toast.success(`Updated linked accounts for "${assignGoal.name}"`);
    setAssignGoal(null);
  };

  const currencySymbol = getCurrencyMeta(goalCurrency).symbol.trim();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Goals
          </h1>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setGlossaryOpen(true)}
            className="rounded-xl text-xs font-medium text-[var(--text-muted)] hover:text-[var(--brand-primary-hover)] gap-1.5"
          >
            <BookOpen className="size-3.5" aria-hidden="true" />
            <span>Glossary</span>
          </Button>
        </div>

        <Button
          type="button"
          onClick={openWizard}
          className="rounded-xl gap-1.5 font-semibold"
        >
          <Plus className="size-4" aria-hidden="true" />
          <span>Add Goal</span>
        </Button>
      </div>

      <div>
        <SegmentedControl
          value={statusFilter}
          onChange={setStatusFilter}
          ariaLabel="Filter goals by status"
          itemClassName="text-xs py-1! px-3.5! font-semibold"
          options={[
            { value: 'active', label: 'Active' },
            { value: 'completed', label: 'Completed' },
            { value: 'archived', label: 'Archived' },
          ]}
        />
      </div>

      {visibleGoals.length === 0 ? (
        <div className="py-16 px-4 flex flex-col items-center justify-center text-center">
          <div className="size-16 rounded-2xl bg-[var(--brand-tint)] border border-[var(--brand-primary)]/20 flex items-center justify-center mb-5">
            <Compass
              className="size-8 text-[var(--brand-primary)]"
              aria-hidden="true"
            />
          </div>
          <h2 className="text-xl font-bold text-[var(--text-primary)]">
            {statusFilter === 'active'
              ? 'Every goal starts somewhere.'
              : statusFilter === 'completed'
                ? 'No completed goals yet.'
                : 'No archived goals.'}
          </h2>
          <p className="text-sm text-[var(--text-muted)] max-w-md mt-1.5">
            {statusFilter === 'active'
              ? "An emergency fund, a trip, something you've been eyeing. Set a number and we'll track it for you."
              : 'Goals you complete or archive appear here for your records.'}
          </p>
          {statusFilter === 'active' && (
            <Button
              type="button"
              onClick={openWizard}
              className="mt-6 rounded-xl px-5 font-semibold"
            >
              Create a goal
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleGoals.map((goal) => {
            const metrics = evaluateGoalMetrics(
              goal,
              accounts,
              displayCurrency,
              usdToPhp
            );
            return (
              <Card
                key={goal.id}
                className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl ring-0"
              >
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="size-10 rounded-xl bg-[var(--brand-tint)] border border-[var(--brand-primary)]/20 flex items-center justify-center text-xl shrink-0">
                        {goal.icon}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-[var(--text-primary)] truncate">
                          {goal.name}
                        </h3>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <Badge variant="secondary" className="text-[10px]">
                            {goal.scope === 'ours' ? 'Ours' : 'Mine'}
                          </Badge>
                          <Badge variant="outline" className="text-[10px]">
                            {goal.fundingMode === 'accounts'
                              ? 'From accounts'
                              : 'Budgeted'}
                          </Badge>
                          {metrics.isLacking && (
                            <Badge variant="destructive" className="text-[10px]">
                              Lacking
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {goal.status === 'active' && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`Archive goal ${goal.name}`}
                          onClick={() => {
                            void setGoalStatus(goal.id, 'archived');
                            toast.success(`Archived "${goal.name}"`);
                          }}
                        >
                          <Archive className="size-3.5" aria-hidden="true" />
                        </Button>
                      )}
                      {goal.status !== 'active' && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`Reopen goal ${goal.name}`}
                          onClick={() => {
                            void setGoalStatus(goal.id, 'active');
                            toast.success(`Moved "${goal.name}" back to Active`);
                          }}
                        >
                          <RotateCcw className="size-3.5" aria-hidden="true" />
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Delete goal ${goal.name}`}
                        onClick={() => {
                          void deleteGoal(goal.id);
                          toast.success(`Deleted "${goal.name}"`);
                        }}
                        className="text-[var(--text-muted)] hover:text-[var(--debt-rose)]"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-lg font-bold tabular-nums text-[var(--text-primary)]">
                        {formatCurrency(
                          metrics.savedInDisplayCurrency,
                          displayCurrency
                        )}
                      </span>
                      <span className="text-xs font-medium tabular-nums text-[var(--text-muted)]">
                        of{' '}
                        {formatCurrency(
                          metrics.targetInDisplayCurrency,
                          displayCurrency
                        )}{' '}
                        ({Math.round(metrics.progressPct)}%)
                      </span>
                    </div>
                    <Progress value={metrics.progressPct}>
                      <ProgressTrack className="h-2 rounded-full bg-[var(--brand-tint)]">
                        <ProgressIndicator className="rounded-full bg-[var(--brand-primary)] transition-all" />
                      </ProgressTrack>
                    </Progress>
                  </div>

                  {goal.targetDate && (
                    <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                      <Calendar className="size-3.5" aria-hidden="true" />
                      <span>
                        Target {format(parseISO(goal.targetDate), 'MMM d, yyyy')}
                      </span>
                    </div>
                  )}

                  {goal.status === 'active' && (
                    <div className="flex items-center gap-2 pt-1 flex-wrap">
                      {goal.fundingMode === 'budget' ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              setFundingGoal({ goal, action: 'contribute' });
                              setAdjustDelta(null);
                            }}
                            className="flex-1 rounded-xl text-xs font-semibold"
                          >
                            + Contribute
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setFundingGoal({ goal, action: 'withdraw' });
                              setAdjustDelta(null);
                            }}
                            disabled={goal.currentAmount <= 0}
                            className="rounded-xl text-xs font-semibold"
                          >
                            Withdraw
                          </Button>
                        </>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setAssignGoal(goal);
                            setAssignAccountIds(goal.linkedAccountIds || []);
                          }}
                          className="flex-1 rounded-xl text-xs font-semibold gap-1.5"
                        >
                          <Landmark className="size-3.5" aria-hidden="true" />
                          <span>
                            Assign ({(goal.linkedAccountIds || []).length})
                          </span>
                        </Button>
                      )}
                      {metrics.progressPct >= 100 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            void setGoalStatus(goal.id, 'completed');
                            toast.success(`Completed "${goal.name}"!`);
                          }}
                          className="rounded-xl text-xs font-semibold"
                        >
                          Complete
                        </Button>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Goals Glossary Modal (Screenshot 5) */}
      <Dialog open={glossaryOpen} onOpenChange={setGlossaryOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl bg-card border-border">
          <DialogHeader>
            <DialogTitle>Goals glossary</DialogTitle>
            <DialogDescription>
              How Stakd tracks your savings goals
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 text-xs leading-relaxed">
            <div>
              <p className="font-bold text-[var(--text-primary)]">
                Budget toward this goal
              </p>
              <p className="text-[var(--text-muted)]">
                Progress comes from your budget period — contribute or withdraw
                against the plan.
              </p>
            </div>
            <div>
              <p className="font-bold text-[var(--text-primary)]">
                Save from accounts
              </p>
              <p className="text-[var(--text-muted)]">
                Progress is labeled on real accounts. Assign when you have cash;
                release when you move it.
              </p>
            </div>
            <div>
              <p className="font-bold text-[var(--text-primary)]">Ours / Mine</p>
              <p className="text-[var(--text-muted)]">
                Ours goals are shared with your partner. Mine goals are only yours
                to see and manage.
              </p>
            </div>
            <div>
              <p className="font-bold text-[var(--text-primary)]">
                Contribute · Withdraw
              </p>
              <p className="text-[var(--text-muted)]">
                Add or remove budget-period funding on Budget toward this goal
                goals.
              </p>
            </div>
            <div>
              <p className="font-bold text-[var(--text-primary)]">
                Assign · Release
              </p>
              <p className="text-[var(--text-muted)]">
                Label or unlabel cash from accounts on Save from accounts goals.
              </p>
            </div>
            <div>
              <p className="font-bold text-[var(--text-primary)]">Lacking</p>
              <p className="text-[var(--text-muted)]">
                A linked account has less cash than the target assigned to this
                goal. Top up or release linked accounts anytime.
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* 2-Step Create a Goal Wizard (Screenshots 6 & 7) */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl bg-card border-border">
          <DialogHeader>
            <div className="flex items-center gap-2">
              {step === 2 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Back to goal templates"
                  onClick={() => setStep(1)}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </Button>
              )}
              <DialogTitle>Create a goal</DialogTitle>
            </div>
            <DialogDescription>
              {step === 1
                ? 'What are you saving for?'
                : 'Set your target amount, currency, and how you want to fund it.'}
            </DialogDescription>
          </DialogHeader>

          {step === 1 ? (
            <div className="grid grid-cols-3 gap-2.5 pt-2">
              {GOAL_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleSelectTemplate(tpl)}
                  className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--brand-primary)] hover:bg-[var(--brand-tint)]/50 transition-colors text-center"
                >
                  <span className="text-2xl">{tpl.icon}</span>
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {tpl.name}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="flex items-center gap-2.5">
                <EmojiPickerPopoverField
                  selectedEmoji={goalIcon}
                  accentColor="#9A5B0C"
                  onSelect={setGoalIcon}
                  buttonAriaLabel="Choose goal icon"
                  searchAriaLabel="Search goal emoji"
                />
                <Input
                  type="text"
                  required
                  aria-label="Goal name"
                  value={goalName}
                  onChange={(e) => setGoalName(e.target.value)}
                  placeholder="e.g. Tokyo Trip, Emergency Fund"
                  className="flex-1 rounded-xl"
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[var(--text-primary)] block">
                  Who is this goal for?
                </span>
                <SegmentedControl
                  value={goalScope}
                  onChange={setGoalScope}
                  ariaLabel="Goal ownership visibility"
                  itemClassName="text-xs py-1! font-semibold"
                  options={[
                    { value: 'mine', label: 'Just mine' },
                    { value: 'ours', label: 'Ours' },
                  ]}
                />
                <p className="text-[11px] text-[var(--text-muted)]">
                  {goalScope === 'ours'
                    ? 'Shared with your partner.'
                    : 'Only you can see and manage this goal.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <Field>
                    <FieldLabel className="text-xs font-semibold text-[var(--text-primary)]">
                      Target Amount
                    </FieldLabel>
                    <NumberInput
                      value={targetAmount}
                      onValueChange={(v) => setTargetAmount(v)}
                      min={1}
                      step={0.01}
                    >
                      <NumberInputGroup className="h-10 px-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] items-center gap-1.5">
                        <span className="text-xs font-semibold text-[var(--text-muted)]">
                          {currencySymbol}
                        </span>
                        <NumberInputControl
                          inputMode="decimal"
                          placeholder="0.00"
                          className="w-full text-sm font-semibold tabular-nums bg-transparent border-0"
                        />
                      </NumberInputGroup>
                    </NumberInput>
                  </Field>
                </div>

                <div className="sm:col-span-3">
                  <Field>
                    <FieldLabel className="text-xs font-semibold text-[var(--text-primary)]">
                      Goal currency
                    </FieldLabel>
                    <Select
                      value={goalCurrency}
                      onValueChange={(v) => v && setGoalCurrency(v)}
                      items={currencyItems}
                    >
                      <SelectTrigger className="w-full h-10 px-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {currencyItems.map((c) => (
                          <SelectItem key={c.value} value={c.value}>
                            <SelectItemIndicator />
                            {c.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>

                <div className="sm:col-span-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="goal-target-date"
                      className="text-xs font-semibold text-[var(--text-primary)] block"
                    >
                      Target Date (optional)
                    </label>
                    <Input
                      id="goal-target-date"
                      type="date"
                      value={targetDate}
                      onChange={(e) => setTargetDate(e.target.value)}
                      className="h-10 rounded-xl bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold text-[var(--text-primary)] block">
                  How will you save for this?
                </span>

                <button
                  type="button"
                  onClick={() => setFundingMode('budget')}
                  className={cn(
                    'w-full flex items-start gap-3 p-3.5 rounded-2xl border text-left transition-colors',
                    fundingMode === 'budget'
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)]/60'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]'
                  )}
                >
                  <PiggyBank
                    className="size-5 text-[var(--brand-primary)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <div className="text-sm font-bold text-[var(--text-primary)]">
                      Budget toward this goal
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      Contribute from your budget each period. Progress stays
                      virtual until you choose to save it elsewhere.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setFundingMode('accounts')}
                  className={cn(
                    'w-full flex items-start gap-3 p-3.5 rounded-2xl border text-left transition-colors',
                    fundingMode === 'accounts'
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)]/60'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]'
                  )}
                >
                  <Landmark
                    className="size-5 text-[var(--brand-primary)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <div className="text-sm font-bold text-[var(--text-primary)]">
                      Save from accounts
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      Label cash from one or more accounts. Assign when you have
                      cash; release when you move it.
                    </p>
                  </div>
                </button>

                {fundingMode === 'accounts' && spendableAccounts.length > 0 && (
                  <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2">
                    <span className="text-xs font-semibold text-[var(--text-primary)] block">
                      Link accounts backing this goal
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {spendableAccounts.map((acc) => {
                        const checked = linkedAccountIds.includes(acc.id);
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() =>
                              toggleLinkedAccount(
                                acc.id,
                                linkedAccountIds,
                                setLinkedAccountIds
                              )
                            }
                            className={cn(
                              'flex items-center justify-between px-2.5 py-2 rounded-xl border text-xs transition-colors',
                              checked
                                ? 'bg-[var(--brand-tint)] border-[var(--brand-primary)] text-[var(--brand-primary-hover)] font-semibold'
                                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                            )}
                          >
                            <span className="truncate">{acc.name}</span>
                            {checked && (
                              <Check className="size-3.5 shrink-0" aria-hidden="true" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setCreateOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={!goalName.trim() || !targetAmount || targetAmount <= 0}
                >
                  Create Goal
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Contribute / Withdraw Modal */}
      <Dialog
        open={Boolean(fundingGoal)}
        onOpenChange={(open) => {
          if (!open) setFundingGoal(null);
        }}
      >
        <DialogContent className="sm:max-w-sm rounded-2xl bg-card border-border">
          <DialogHeader>
            <DialogTitle>
              {fundingGoal?.action === 'withdraw'
                ? 'Withdraw from goal'
                : 'Contribute to goal'}
            </DialogTitle>
            <DialogDescription>
              {fundingGoal?.goal.icon} {fundingGoal?.goal.name}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAdjustProgress} className="space-y-4">
            <Field>
              <FieldLabel className="text-xs font-semibold text-[var(--text-primary)]">
                Goal contribution amount
              </FieldLabel>
              <NumberInput
                value={adjustDelta}
                onValueChange={(v) => setAdjustDelta(v)}
                min={0.01}
                step={0.01}
              >
                <NumberInputGroup className="h-11 px-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] items-center gap-2">
                  <span className="text-xs font-bold text-[var(--text-muted)]">
                    {fundingGoal
                      ? getCurrencyMeta(fundingGoal.goal.currency).symbol.trim()
                      : ''}
                  </span>
                  <NumberInputControl
                    inputMode="decimal"
                    placeholder="0.00"
                    className="w-full text-base font-bold tabular-nums bg-transparent border-0"
                  />
                </NumberInputGroup>
              </NumberInput>
            </Field>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setFundingGoal(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!adjustDelta || adjustDelta <= 0}
              >
                {fundingGoal?.action === 'withdraw' ? 'Withdraw' : 'Contribute'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Assign Linked Accounts Modal */}
      <Dialog
        open={Boolean(assignGoal)}
        onOpenChange={(open) => {
          if (!open) setAssignGoal(null);
        }}
      >
        <DialogContent className="sm:max-w-sm rounded-2xl bg-card border-border">
          <DialogHeader>
            <DialogTitle>Assign accounts</DialogTitle>
            <DialogDescription>
              Select accounts to track toward {assignGoal?.name}.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveAssignedAccounts} className="space-y-3">
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {spendableAccounts.map((acc) => {
                const checked = assignAccountIds.includes(acc.id);
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() =>
                      toggleLinkedAccount(
                        acc.id,
                        assignAccountIds,
                        setAssignAccountIds
                      )
                    }
                    className={cn(
                      'w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs transition-colors',
                      checked
                        ? 'bg-[var(--brand-tint)] border-[var(--brand-primary)] text-[var(--brand-primary-hover)] font-semibold'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                    )}
                  >
                    <span>{acc.name}</span>
                    <span className="tabular-nums text-[var(--text-muted)]">
                      {formatCurrency(acc.balance, acc.currency)}
                    </span>
                  </button>
                );
              })}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setAssignGoal(null)}
              >
                Cancel
              </Button>
              <Button type="submit">Save Linked Accounts</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
