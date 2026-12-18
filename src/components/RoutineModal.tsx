import React, {useEffect, useMemo, useState} from 'react';
import {
  Check,
  Edit3,
  Hash,
  Layers,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from './icons';
import {CategoryIcon} from './CategoryIcon';
import {IconPicker} from './IconPicker';
import {MoneyText} from './MoneyText';
import {SelectDropdown} from './SelectDropdown';
import {SheetModal} from './SheetModal';
import {useFinance} from '../context/FinanceContext';
import {toast} from 'sonner';
import {formatCurrency, makeSafeDocId} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {
  MAX_ROUTINES,
  MAX_ROUTINE_LEGS,
  getRoutineTotal,
  getStarterRoutineTemplates,
} from '../lib/routines';
import {
  CATEGORY_COLOR_META,
  CURRENCIES,
  LIMITS,
  type CategoryColor,
  type CategoryIconKey,
  type RoutineLeg,
  type RoutinePreset,
} from '../types/finance';

interface RoutineModalProps {
  open: boolean;
  onClose: () => void;
  onLogged?: () => void;
}

interface DraftLeg {
  id: string;
  label: string;
  amount: string;
  categoryId: string;
  accountId: string;
  tags: string;
}

export const RoutineModal: React.FC<RoutineModalProps> = ({open, onClose, onLogged}) => {
  const {
    profile,
    categories,
    accounts,
    currency,
    privacyMode,
    togetherSpace,
    saveRoutinePreset,
    deleteRoutinePreset,
    logRoutinePreset,
    deleteTransaction,
  } = useFinance();

  const savedRoutines = profile?.routines ?? [];
  const expenseCategories = useMemo(
    () => categories.filter((c) => c.categoryType !== 'income'),
    [categories]
  );
  const ownedAccounts = useMemo(
    () => accounts.filter((a) => !togetherSpace || a.scope !== 'together'),
    [accounts, togetherSpace]
  );

  const starterTemplates = useMemo(
    () =>
      getStarterRoutineTemplates({
        style: profile?.commuteStyle,
        categories,
        accounts: ownedAccounts.length > 0 ? ownedAccounts : accounts,
      }),
    [profile?.commuteStyle, categories, ownedAccounts, accounts]
  );

  const categoryOptions = useMemo(() => {
    const pool = expenseCategories.length > 0 ? expenseCategories : categories;
    return pool.map((c) => ({value: c.id, label: c.name}));
  }, [expenseCategories, categories]);

  const accountOptions = useMemo(() => {
    const list = ownedAccounts.length > 0 ? ownedAccounts : accounts;
    return [
      {value: '', label: 'Default wallet'},
      ...list.map((a) => ({value: a.id, label: a.name})),
    ];
  }, [ownedAccounts, accounts]);

  const makeBlankLeg = (index = 1): DraftLeg => ({
    id: `leg_${index}_${Math.random().toString(36).slice(2, 6)}`,
    label: '',
    amount: '',
    categoryId: categoryOptions[0]?.value ?? '',
    accountId: ownedAccounts[0]?.id ?? accounts[0]?.id ?? '',
    tags: '',
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<CategoryIconKey>('bus');
  const [color, setColor] = useState<CategoryColor>('sky');
  const [legs, setLegs] = useState<DraftLeg[]>(() => [makeBlankLeg(1)]);
  const [showEditor, setShowEditor] = useState(false);
  const [saving, setSaving] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setRunningId(null);
    setSaving(false);
    if (savedRoutines.length === 0) {
      setShowEditor(true);
      setEditingId(null);
      setName('');
      setIcon('bus');
      setColor('sky');
      setLegs([makeBlankLeg(1), makeBlankLeg(2)]);
    } else {
      setShowEditor(false);
      setEditingId(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const loadTemplateIntoEditor = (tpl: RoutinePreset, keepAsNew = true) => {
    triggerHaptic('selection');
    setError('');
    setEditingId(keepAsNew ? null : tpl.id);
    setName(tpl.name);
    setIcon(tpl.icon);
    setColor(tpl.color);
    setLegs(
      tpl.legs.slice(0, MAX_ROUTINE_LEGS).map((leg, i) => ({
        id: leg.id || `leg_${i + 1}`,
        label: leg.label,
        amount: leg.amount > 0 ? String(leg.amount) : '',
        categoryId: leg.categoryId || categoryOptions[0]?.value || '',
        accountId: leg.accountId || '',
        tags: leg.tags?.map((t) => `#${t}`).join(' ') ?? '',
      }))
    );
    setShowEditor(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Give this routine a short name (e.g. To Office).');
      return;
    }

    const parsedLegs: RoutineLeg[] = [];
    for (let i = 0; i < legs.length; i += 1) {
      const leg = legs[i];
      const amt = parseFloat(leg.amount);
      if (!Number.isFinite(amt) || amt <= 0) continue;
      const cleanLabel = leg.label.trim() || `Stop ${i + 1}`;
      const cleanTags = leg.tags
        .split(/[\s,]+/)
        .map((t) => t.replace(/^#/, '').trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 5);
      parsedLegs.push({
        id: leg.id || `leg_${i + 1}`,
        label: cleanLabel,
        amount: Math.round(amt * 100) / 100,
        categoryId: leg.categoryId || categoryOptions[0]?.value || 'other',
        ...(leg.accountId ? {accountId: leg.accountId} : {}),
        ...(cleanTags.length > 0 ? {tags: cleanTags} : {}),
      });
    }

    if (parsedLegs.length === 0) {
      setError('Add at least one leg with a positive amount.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await saveRoutinePreset({
        id: editingId || makeSafeDocId('rtn'),
        name: cleanName,
        icon,
        color,
        legs: parsedLegs,
      });
      triggerHaptic('success');
      toast.success(`Saved routine: ${cleanName}`);
      setShowEditor(false);
      setEditingId(null);
    } catch {
      setError('Could not save routine right now. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleRunRoutine = async (routine: RoutinePreset) => {
    if (runningId) return;
    setRunningId(routine.id);
    try {
      const res = await logRoutinePreset(routine);
      if (res.count <= 0) {
        triggerHaptic('warning');
        toast.error(`Could not log ${routine.name}. Add an active wallet first.`);
        return;
      }
      triggerHaptic('success');
      const spaceLabel = res.spaceName ? ` to ${res.spaceName}` : '';
      toast.success(
        `Logged ${routine.name}${spaceLabel} (${res.count} ${res.count === 1 ? 'item' : 'items'} · ${formatCurrency(
          res.total,
          currency
        )})`,
        {
          duration: 4800,
          ...(res.createdTransactions?.length
            ? {
                action: {
                  label: 'Undo',
                  onClick: () => {
                    void (async () => {
                      for (const created of res.createdTransactions!) {
                        await deleteTransaction(created);
                      }
                      toast(`Undid ${routine.name}`);
                    })();
                  },
                },
              }
            : {}),
        }
      );
      if (onLogged) onLogged();
      else onClose();
    } finally {
      setRunningId(null);
    }
  };

  const handleDeleteRoutine = async (routine: RoutinePreset) => {
    triggerHaptic('selection');
    await deleteRoutinePreset(routine.id);
    toast(`Removed routine: ${routine.name}`);
  };

  const draftTotal = legs.reduce((sum, leg) => {
    const n = parseFloat(leg.amount);
    return Number.isFinite(n) && n > 0 ? sum + n : sum;
  }, 0);

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      maxWidthClass="sm:max-w-lg"
      title="1-Tap Routines"
      subtitle="Bundle repeat stops like Tricycle + Jeep + MRT or Fuel + Toll into a single tap"
    >
      <div className="space-y-5 pb-4">
        {/* Saved Routines List */}
        {savedRoutines.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Your saved routines ({savedRoutines.length}/{MAX_ROUTINES})
              </p>
              {!showEditor && savedRoutines.length < MAX_ROUTINES && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setName('');
                    setIcon('bus');
                    setColor('sky');
                    setLegs([makeBlankLeg(1), makeBlankLeg(2)]);
                    setError('');
                    setShowEditor(true);
                  }}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-2.5 text-xs font-medium text-brand-ink hover:bg-[#E6E6FA]/60 dark:hover:bg-[#21203B] transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New routine</span>
                </button>
              )}
            </div>

            <div className="space-y-2">
              {savedRoutines.map((routine) => {
                const total = getRoutineTotal(routine);
                const meta = CATEGORY_COLOR_META[routine.color] ?? CATEGORY_COLOR_META.sky;
                return (
                  <div
                    key={routine.id}
                    className="surface-recessed rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.bg} ${meta.text}`}
                      >
                        <CategoryIcon icon={routine.icon} className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                          {routine.name}
                        </p>
                        <p className="truncate text-xs tabular-nums text-[#4E5D6C] dark:text-[#9A9AA3]">
                          {routine.legs.length} {routine.legs.length === 1 ? 'leg' : 'legs'} ·{' '}
                          <MoneyText
                            value={formatCurrency(total, currency, {masked: privacyMode})}
                            muteCents={false}
                          />{' '}
                          · {routine.legs.map((l) => l.label).join(' + ')}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        disabled={runningId !== null}
                        onClick={() => void handleRunRoutine(routine)}
                        className="btn-card-action inline-flex min-h-[34px] items-center gap-1 rounded-xl px-3 text-xs font-semibold whitespace-nowrap"
                      >
                        <Play className="h-3 w-3" weight="fill" />
                        <span>{runningId === routine.id ? 'Logging…' : 'Log now'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => loadTemplateIntoEditor(routine, false)}
                        aria-label={`Edit ${routine.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-brand-ink transition"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteRoutine(routine)}
                        aria-label={`Delete ${routine.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Quick Starter Templates Bar */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
            <Sparkles className="h-3.5 w-3.5 text-brand-ink" />
            <span>Starter templates (tap to load &amp; tweak)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {starterTemplates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => loadTemplateIntoEditor(tpl, true)}
                className="min-w-0 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] p-2.5 text-left hover:border-brand-ink/45 hover:bg-[#E6E6FA]/50 dark:hover:bg-[#21203B]/70 transition"
              >
                <p
                  title={tpl.name}
                  className="truncate text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]"
                >
                  {tpl.name}
                </p>
                <p className="mt-0.5 truncate text-[11px] tabular-nums text-[#4E5D6C] dark:text-[#9A9AA3]">
                  {tpl.legs.length} {tpl.legs.length === 1 ? 'leg' : 'legs'} ·{' '}
                  <MoneyText value={formatCurrency(getRoutineTotal(tpl), currency)} muteCents={false} />
                </p>
              </button>
            ))}
          </div>
        </div>

        {/* Create / Edit Routine Form */}
        {showEditor && (
          <form
            onSubmit={handleSave}
            className="rounded-2xl border border-[#DDD7F2] dark:border-[#2C2744] bg-[#F8F7FC]/75 dark:bg-[var(--surface-input)]/80 p-3.5 sm:p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Layers className="h-4 w-4 text-brand-ink shrink-0" />
                <p className="text-xs sm:text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  {editingId ? 'Edit Routine' : 'Build Routine'}
                </p>
              </div>
              {savedRoutines.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowEditor(false);
                    setEditingId(null);
                  }}
                  className="text-xs font-medium text-[#738291] hover:text-[#111820] dark:hover:text-[#F1F5F9]"
                >
                  Cancel
                </button>
              )}
            </div>

            <div>
              <label
                htmlFor="routine-name-input"
                className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1"
              >
                Routine Name
              </label>
              <input
                id="routine-name-input"
                type="text"
                maxLength={LIMITS.CATEGORY_NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. To Office (Normal)"
                className="w-full min-h-[42px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-3.5 text-sm font-medium text-[#111820] dark:text-[#F4F4F6] placeholder:text-[#738291] dark:placeholder:text-[#8E8E98] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20"
              />
            </div>

            <IconPicker
              value={icon}
              onChange={setIcon}
              color={color}
              label="Routine Icon or Emoji"
            />

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Legs ({legs.length}/{MAX_ROUTINE_LEGS})
                </span>
                {legs.length < MAX_ROUTINE_LEGS && (
                  <button
                    type="button"
                    onClick={() => setLegs((prev) => [...prev, makeBlankLeg(prev.length + 1)])}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add leg</span>
                  </button>
                )}
              </div>

              {legs.map((leg, idx) => (
                <div
                  key={leg.id}
                  className="rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] p-2.5 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={LIMITS.MERCHANT_MAX}
                      value={leg.label}
                      onChange={(e) =>
                        setLegs((prev) =>
                          prev.map((item) =>
                            item.id === leg.id ? {...item, label: e.target.value} : item
                          )
                        )
                      }
                      placeholder={`Stop ${idx + 1} (e.g. Jeep, MRT, Coffee)`}
                      aria-label={`Leg ${idx + 1} label`}
                      className="flex-1 min-w-0 min-h-[38px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#101013] px-3 text-xs font-medium text-[#111820] dark:text-[#F4F4F6] placeholder:text-[#738291] dark:placeholder:text-[#8E8E98] focus:border-brand-ink focus:outline-none"
                    />
                    <div className="flex min-h-[38px] w-32 shrink-0 items-center gap-1 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#101013] px-2.5 focus-within:border-brand-ink">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none shrink-0 text-xs font-normal text-[#6E6C7A] dark:text-[#9A9AA3]"
                      >
                        {(CURRENCIES.find((c) => c.code === currency)?.symbol ?? currency).trim()}
                      </span>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        max={LIMITS.AMOUNT_MAX}
                        step="any"
                        value={leg.amount}
                        onChange={(e) =>
                          setLegs((prev) =>
                            prev.map((item) =>
                              item.id === leg.id ? {...item, amount: e.target.value} : item
                            )
                          )
                        }
                        placeholder="0.00"
                        aria-label={`Leg ${idx + 1} amount`}
                        className="w-full min-w-0 min-h-[36px] bg-transparent text-right text-xs font-semibold tabular-nums text-[#111820] dark:text-[#F4F4F6] placeholder:text-[#738291] dark:placeholder:text-[#8E8E98] focus:outline-none"
                      />
                    </div>
                    {legs.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLegs((prev) => prev.filter((item) => item.id !== leg.id))}
                        aria-label={`Remove leg ${idx + 1}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#738291] dark:text-[#A4A4AE] hover:text-[#C84050] dark:hover:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <SelectDropdown
                      ariaLabel={`Leg ${idx + 1} category`}
                      variant="compact"
                      value={leg.categoryId}
                      onChange={(val) =>
                        setLegs((prev) =>
                          prev.map((item) =>
                            item.id === leg.id ? {...item, categoryId: val} : item
                          )
                        )
                      }
                      options={categoryOptions}
                      menuMinWidth={200}
                    />
                    <SelectDropdown
                      ariaLabel={`Leg ${idx + 1} account`}
                      variant="compact"
                      value={leg.accountId}
                      onChange={(val) =>
                        setLegs((prev) =>
                          prev.map((item) =>
                            item.id === leg.id ? {...item, accountId: val} : item
                          )
                        )
                      }
                      options={accountOptions}
                      align="right"
                      menuMinWidth={210}
                    />
                  </div>

                  <div className="flex items-center gap-1.5 rounded-xl bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-2.5 py-1.5">
                    <Hash className="h-3 w-3 shrink-0 text-[#738291]" />
                    <input
                      type="text"
                      autoCapitalize="none"
                      autoCorrect="off"
                      maxLength={LIMITS.MAX_TAGS * (LIMITS.TAG_MAX + 2)}
                      value={leg.tags}
                      onChange={(e) =>
                        setLegs((prev) =>
                          prev.map((item) =>
                            item.id === leg.id ? {...item, tags: e.target.value} : item
                          )
                        )
                      }
                      placeholder="Optional #tags (e.g. #commute #late-tax)"
                      className="flex-1 min-w-0 bg-transparent text-[11px] text-[#4E5D6C] dark:text-[#C5C3D4] placeholder:text-[#738291] dark:placeholder:text-[#8E8E98] focus:outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>

            {error && (
              <p className="rounded-xl bg-[#FCEEEF] dark:bg-[#32171D] px-3 py-2 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
                {error}
              </p>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="text-xs text-[#4E5D6C] dark:text-[#9A9AA3] tabular-nums">
                Total per tap:{' '}
                <span className="font-semibold text-[#111820] dark:text-[#F4F4F6]">
                  <MoneyText value={formatCurrency(draftTotal, currency)} />
                </span>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="btn-primary min-h-[42px] inline-flex items-center justify-center rounded-2xl px-5 text-xs sm:text-sm font-semibold"
              >
                <span>{saving ? 'Saving…' : 'Save Routine'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </SheetModal>
  );
};
