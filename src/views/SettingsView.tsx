import React, {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FileSpreadsheet,
  Keyboard,
  Layers,
  LayoutGrid,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Pencil,
  Play,
  Plus,
  Scale,
  Coins,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  User,
  Users,
  Vibrate,
  VibrateOff,
} from '../components/icons';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {LIVE_TOUR_STEPS} from '../lib/tourSteps';
import {HoldToConfirmButton} from '../components/HoldToConfirmButton';
import {LegalCenterModal, type LegalDocTab} from '../components/LegalCenterModal';
import {PWAInstallButton} from '../components/PWAInstallButton';
import {SelectDropdown} from '../components/SelectDropdown';
import {useFinance} from '../context/FinanceContext';
import {useToast} from '../context/ToastContext';
import {MOTION_EASINGS} from '../lib/fluidPhysics';
import {
  DEFAULT_WORK_HOURS_PER_MONTH,
  computeNextPaydayDate,
  formatPaydayScheduleLabel,
  resolveEffectiveHourlyRate,
} from '../lib/financeMetrics';
import {
  exportCombinedDataCsvAsync,
  exportFullBackupJson,
  exportPortfolioCsvAsync,
  exportTransactionsCsvAsync,
  formatCurrency,
  formatShortDate,
  getAvatarColorClass,
  getInitials,
  getTodayISO,
} from '../lib/format';
import {
  getHapticsEnabled,
  isHapticsSupported,
  setHapticsEnabled,
  subscribeHapticsEnabled,
  triggerHaptic,
} from '../lib/haptics';
import {buildCurrencyOptions} from '../lib/selectOptions';
import {APP_STAGE_LABEL, LIMITS, type CurrencyCode, type PaydaySchedulePreset} from '../types/finance';

interface SettingsViewProps {
  onOpenTrackMore?: () => void;
  onOpenCsvImport?: () => void;
  onOpenSetupWizard?: () => void;
  onOpenManageRoutines?: () => void;
  onOpenPaydaySplit?: () => void;
  onStartTour?: (stepId?: string) => void;
  onOpenWelcomeCarousel?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  onOpenTrackMore,
  onOpenCsvImport,
  onOpenSetupWizard,
  onOpenManageRoutines,
  onOpenPaydaySplit,
  onStartTour,
  onOpenWelcomeCarousel,
}) => {
  const {
    user,
    profile,
    accounts,
    pockets,
    categories,
    transactions,
    recurringItems,
    goals,
    sharedAccounts,
    sharedTransactions,
    holdings,
    savingsTargets,
    creditCards,
    loans,
    insurancePolicies,
    forexPositions,
    spaces,
    activeSpaceId,
    togetherSpace,
    spaceMembers,
    currency,
    theme,
    themePreference,
    privacyMode,
    paydaySchedule,
    activeModules,
    togglePrivacyMode,
    updatePreferences,
    setActiveSpace,
    createTogetherSpace,
    joinTogetherSpace,
    renameTogetherSpace,
    leaveTogetherSpace,
    seedSampleData,
    clearAllData,
    signOutUser,
  } = useFinance();
  const {showToast} = useToast();
  const prefersReduced = useReducedMotion();

  const [settingsTab, setSettingsTab] = useState<'spaces' | 'personal' | 'tutorial'>('spaces');
  const [displayName, setDisplayName] = useState(
    profile?.nameConfirmed === false ? '' : profile?.displayName || ''
  );

  useEffect(() => {
    setDisplayName(profile?.nameConfirmed === false ? '' : profile?.displayName || '');
  }, [profile?.displayName, profile?.nameConfirmed]);

  const [incomeInput, setIncomeInput] = useState(() =>
    typeof profile?.monthlyNetIncome === 'number' && profile.monthlyNetIncome > 0
      ? String(profile.monthlyNetIncome)
      : ''
  );
  const [hoursPerMonthInput, setHoursPerMonthInput] = useState(() =>
    typeof profile?.workHoursPerMonth === 'number' && profile.workHoursPerMonth > 0
      ? String(profile.workHoursPerMonth)
      : String(DEFAULT_WORK_HOURS_PER_MONTH)
  );
  const [savingHours, setSavingHours] = useState(false);

  useEffect(() => {
    setIncomeInput(
      typeof profile?.monthlyNetIncome === 'number' && profile.monthlyNetIncome > 0
        ? String(profile.monthlyNetIncome)
        : ''
    );
    setHoursPerMonthInput(
      typeof profile?.workHoursPerMonth === 'number' && profile.workHoursPerMonth > 0
        ? String(profile.workHoursPerMonth)
        : String(DEFAULT_WORK_HOURS_PER_MONTH)
    );
  }, [profile?.monthlyNetIncome, profile?.workHoursPerMonth]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [busyAction, setBusyAction] = useState<'sample' | 'clear' | 'name' | 'space' | null>(null);
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalDocTab>('privacy');

  // Multi-space management state
  const [spaceNameInput, setSpaceNameInput] = useState('');
  const [joinInput, setJoinInput] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [spaceError, setSpaceError] = useState('');
  const [createSpaceError, setCreateSpaceError] = useState('');
  const [confirmLeaveSpace, setConfirmLeaveSpace] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [renamingSpace, setRenamingSpace] = useState(false);
  const [renameValue, setRenameValue] = useState('');

  useEffect(() => {
    setRenamingSpace(false);
    setRenameValue(togetherSpace?.name ?? '');
    setConfirmLeaveSpace(false);
  }, [togetherSpace?.id, togetherSpace?.name]);

  const hapticsEnabled = useSyncExternalStore(
    subscribeHapticsEnabled,
    getHapticsEnabled,
    () => true
  );
  const hapticsSupported = isHapticsSupported();

  const flashNotice = (msg: string) => {
    showToast(msg, {tone: 'success'});
  };

  const handleToggleHaptics = () => {
    const next = !hapticsEnabled;
    setHapticsEnabled(next);
    if (next) {
      triggerHaptic('selection');
      showToast('Haptic feedback enabled.');
    } else {
      showToast('Haptic feedback disabled.');
    }
  };

  const [exportState, setExportState] = useState<{
    kind: 'combined' | 'transactions' | 'portfolio';
    percent: number;
    stage: string;
    done: boolean;
  } | null>(null);
  const exportResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (exportResetTimerRef.current !== null) {
        window.clearTimeout(exportResetTimerRef.current);
      }
    };
  }, []);

  const isExportingCsv = exportState !== null && !exportState.done;

  const scheduleExportReset = () => {
    if (exportResetTimerRef.current !== null) {
      window.clearTimeout(exportResetTimerRef.current);
    }
    exportResetTimerRef.current = window.setTimeout(() => {
      setExportState(null);
      exportResetTimerRef.current = null;
    }, 1800);
  };

  const handleExportCombinedCsv = async () => {
    if (isExportingCsv) return;
    if (transactions.length === 0 && holdings.length === 0) {
      triggerHaptic('warning');
      showToast('No transactions or portfolio holdings to export yet.');
      return;
    }
    if (exportResetTimerRef.current !== null) {
      window.clearTimeout(exportResetTimerRef.current);
      exportResetTimerRef.current = null;
    }
    setExportState({
      kind: 'combined',
      percent: 8,
      stage: 'Preparing workspace data…',
      done: false,
    });
    try {
      await exportCombinedDataCsvAsync(transactions, holdings, currency, ({percent, stage}) => {
        setExportState({kind: 'combined', percent, stage, done: percent >= 100});
      });
      triggerHaptic('success');
      flashNotice(
        `Exported ${transactions.length} ${transactions.length === 1 ? 'transaction' : 'transactions'} and ${holdings.length} ${holdings.length === 1 ? 'holding' : 'holdings'} as CSV.`
      );
      scheduleExportReset();
    } catch {
      setExportState(null);
      triggerHaptic('warning');
      showToast('Could not generate the CSV export. Please try again.', {tone: 'danger'});
    }
  };

  const handleExportTransactionsCsv = async () => {
    if (isExportingCsv) return;
    if (transactions.length === 0) {
      triggerHaptic('warning');
      showToast('No transactions to export yet.');
      return;
    }
    if (exportResetTimerRef.current !== null) {
      window.clearTimeout(exportResetTimerRef.current);
      exportResetTimerRef.current = null;
    }
    setExportState({
      kind: 'transactions',
      percent: 8,
      stage: 'Preparing transactions…',
      done: false,
    });
    try {
      await exportTransactionsCsvAsync(transactions, currency, ({percent, stage}) => {
        setExportState({kind: 'transactions', percent, stage, done: percent >= 100});
      });
      triggerHaptic('success');
      flashNotice(
        `Exported ${transactions.length} ${transactions.length === 1 ? 'transaction' : 'transactions'} as CSV.`
      );
      scheduleExportReset();
    } catch {
      setExportState(null);
      triggerHaptic('warning');
      showToast('Could not generate the transactions CSV. Please try again.', {tone: 'danger'});
    }
  };

  const handleExportPortfolioCsv = async () => {
    if (isExportingCsv) return;
    if (holdings.length === 0) {
      triggerHaptic('warning');
      showToast('No portfolio holdings to export yet.');
      return;
    }
    if (exportResetTimerRef.current !== null) {
      window.clearTimeout(exportResetTimerRef.current);
      exportResetTimerRef.current = null;
    }
    setExportState({
      kind: 'portfolio',
      percent: 8,
      stage: 'Preparing portfolio holdings…',
      done: false,
    });
    try {
      await exportPortfolioCsvAsync(holdings, currency, ({percent, stage}) => {
        setExportState({kind: 'portfolio', percent, stage, done: percent >= 100});
      });
      triggerHaptic('success');
      flashNotice(
        `Exported ${holdings.length} portfolio ${holdings.length === 1 ? 'holding' : 'holdings'} as CSV.`
      );
      scheduleExportReset();
    } catch {
      setExportState(null);
      triggerHaptic('warning');
      showToast('Could not generate the portfolio CSV. Please try again.', {tone: 'danger'});
    }
  };

  const handleExportFullBackupJson = () => {
    exportFullBackupJson({
      currency,
      accounts,
      pockets,
      categories,
      transactions,
      recurringItems,
      goals,
      holdings,
      creditCards,
      loans,
      insurancePolicies,
      forexPositions,
      defaultSavingsTarget:
        profile?.defaultSavingsTargetValue && profile.defaultSavingsTargetValue > 0
          ? {
              mode: profile.defaultSavingsTargetMode ?? 'fixed',
              value: profile.defaultSavingsTargetValue,
            }
          : null,
      savingsTargets,
    });
    triggerHaptic('success');
    flashNotice('Full JSON backup downloaded.');
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setBusyAction('name');
    try {
      await updatePreferences({displayName: displayName.trim(), nameConfirmed: true});
      flashNotice('Display name updated.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCurrencyChange = async (next: CurrencyCode) => {
    await updatePreferences({currency: next});
    flashNotice(`Base display currency set to ${next}.`);
  };

  const handleCreateSpace = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateSpaceError('');
    if (spaces.length >= LIMITS.MAX_JOINED_SPACES) {
      setCreateSpaceError(`You can join up to ${LIMITS.MAX_JOINED_SPACES} shared spaces.`);
      return;
    }
    setBusyAction('space');
    try {
      const created = await createTogetherSpace(spaceNameInput.trim() || 'Shared Space');
      if (created) {
        setSpaceNameInput('');
        flashNotice(`"${created.name}" created. Share the invite link with your group.`);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoinSpace = async (e: React.FormEvent) => {
    e.preventDefault();
    setSpaceError('');
    let spaceId = joinInput.trim();
    let code = joinCodeInput.trim().toUpperCase();

    if (spaceId.includes('space=') || spaceId.includes('together=')) {
      try {
        const parsed = new URL(spaceId);
        spaceId =
          parsed.searchParams.get('space')?.trim() ||
          parsed.searchParams.get('together')?.trim() ||
          '';
        code = parsed.searchParams.get('code')?.trim().toUpperCase() || code;
      } catch {
        // fallback to manual input
      }
    }

    setBusyAction('space');
    try {
      const res = await joinTogetherSpace(spaceId, code);
      if (res.ok) {
        setJoinInput('');
        setJoinCodeInput('');
        flashNotice('Joined shared space!');
      } else {
        setSpaceError(res.error || 'Could not join right now.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!togetherSpace || !renameValue.trim()) return;
    setBusyAction('space');
    try {
      await renameTogetherSpace(togetherSpace.id, renameValue.trim());
      setRenamingSpace(false);
      flashNotice('Space renamed.');
    } finally {
      setBusyAction(null);
    }
  };

  const inviteUrl =
    togetherSpace && typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?space=${encodeURIComponent(
          togetherSpace.id
        )}&code=${encodeURIComponent(togetherSpace.inviteCode)}`
      : '';

  const copyInviteLink = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      flashNotice('Copy manually from the invite box below.');
    }
  };

  const handleSeedSample = async () => {
    setBusyAction('sample');
    try {
      await seedSampleData();
      flashNotice('Philippine PHP sample data loaded.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleClearAll = async () => {
    setBusyAction('clear');
    try {
      await clearAllData();
      setConfirmClear(false);
      flashNotice('All personal records cleared.');
    } finally {
      setBusyAction(null);
    }
  };

  const isOwnerOfActiveSpace = Boolean(
    togetherSpace &&
      user &&
      (togetherSpace.createdBy === user.uid || togetherSpace.memberRoles?.[user.uid] === 'owner')
  );

  return (
    <div className="space-y-6 max-w-3xl pb-8">
      <div>
        <h1 className="hidden lg:block text-2xl sm:text-3xl font-semibold tracking-tight text-[#111820] dark:text-[#F1F5F9]">
          Settings
        </h1>
        <p className="lg:mt-1 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
          Manage shared spaces, currency preferences, offline install, and data backups
        </p>
      </div>

      {/* 3-Tab Segmented Header */}
      <div
        role="tablist"
        aria-label="Settings sections"
        className="grid grid-cols-3 gap-1.5 rounded-2xl surface-recessed p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={settingsTab === 'spaces'}
          onClick={() => {
            if (settingsTab !== 'spaces') triggerHaptic('selection');
            setSettingsTab('spaces');
          }}
          className={`relative min-h-[42px] inline-flex items-center justify-center rounded-xl px-1.5 sm:px-2 text-xs sm:text-sm font-medium transition-colors duration-150 ${
            settingsTab === 'spaces'
              ? 'bg-white dark:bg-[#262338] shadow-xs text-[#111820] dark:text-[#F1F5F9]'
              : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
          }`}
        >
          <span className="relative z-10 inline-flex items-center justify-center gap-1.5 sm:gap-2 truncate">
            <Users className="hidden min-[360px]:inline h-4 w-4 shrink-0" />
            <span className="truncate tabular-nums">
              Spaces{spaces.length > 0 ? ` (${spaces.length})` : ''}
            </span>
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={settingsTab === 'personal'}
          onClick={() => {
            if (settingsTab !== 'personal') triggerHaptic('selection');
            setSettingsTab('personal');
          }}
          className={`relative min-h-[42px] inline-flex items-center justify-center rounded-xl px-1.5 sm:px-2 text-xs sm:text-sm font-medium transition-colors duration-150 ${
            settingsTab === 'personal'
              ? 'bg-white dark:bg-[#262338] shadow-xs text-[#111820] dark:text-[#F1F5F9]'
              : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
          }`}
        >
          <span className="relative z-10 inline-flex items-center justify-center gap-1.5 sm:gap-2">
            <User className="hidden min-[360px]:inline h-4 w-4 shrink-0" />
            <span>Personal</span>
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={settingsTab === 'tutorial'}
          onClick={() => {
            if (settingsTab !== 'tutorial') triggerHaptic('selection');
            setSettingsTab('tutorial');
          }}
          className={`relative min-h-[42px] inline-flex items-center justify-center rounded-xl px-1.5 sm:px-2 text-xs sm:text-sm font-medium transition-colors duration-150 ${
            settingsTab === 'tutorial'
              ? 'bg-white dark:bg-[#262338] shadow-xs text-[#111820] dark:text-[#F1F5F9]'
              : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
          }`}
        >
          <span className="relative z-10 inline-flex items-center justify-center gap-1.5 sm:gap-2">
            <Compass className="hidden min-[360px]:inline h-4 w-4 shrink-0" />
            <span>Tutorial</span>
          </span>
        </button>
      </div>

      {settingsTab === 'spaces' ? (
        <div className="space-y-6">
          {/* Active Space Switcher List */}
          {spaces.length > 0 && (
            <section className="surface-card rounded-[28px] p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                    Your Spaces
                  </h2>
                  <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">
                    Switch active space (up to {LIMITS.MAX_JOINED_SPACES} spaces, {LIMITS.MAX_SPACE_MEMBERS} members each)
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {spaces.map((sp) => {
                  const active = sp.id === activeSpaceId;
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => void setActiveSpace(sp.id)}
                      className={`no-press flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
                        active
                          ? 'border-brand-ink bg-[#E6E6FA] dark:bg-[#21203B]'
                          : 'border-[#111820]/[0.07] dark:border-white/[0.07] hover:bg-[#F8F7FC] dark:hover:bg-[#1C192B]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p
                          title={sp.name}
                          className="truncate text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]"
                        >
                          {sp.name}
                        </p>
                        <p className="tabular-nums text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                          {sp.memberIds.length} {sp.memberIds.length === 1 ? 'member' : 'members'}
                        </p>
                      </div>
                      {active && (
                        <span className="shrink-0 text-xs font-semibold text-brand-ink">
                          Active
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Active Space Detail: Members, Rename, Invite Link, Leave */}
          {togetherSpace && (
            <section className="surface-card rounded-[28px] p-4 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  {renamingSpace ? (
                    <form onSubmit={handleRenameSubmit} className="animate-origin-left flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <input
                        type="text"
                        maxLength={LIMITS.SPACE_NAME_MAX}
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        className="flex-1 min-w-[160px] min-h-[44px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                      />
                      <button
                        type="submit"
                        disabled={busyAction === 'space'}
                        className="btn-primary min-h-[44px] rounded-xl px-4 text-xs font-medium"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingSpace(false)}
                        className="min-h-[44px] rounded-xl px-3 text-xs text-[#738291] dark:text-[#6E7E8F] hover:text-[#111820] dark:hover:text-[#F1F5F9]"
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center gap-2">
                      <h2
                        title={togetherSpace.name}
                        className="text-lg font-semibold text-[#111820] dark:text-[#F1F5F9] truncate"
                      >
                        {togetherSpace.name}
                      </h2>
                      {isOwnerOfActiveSpace && (
                        <button
                          type="button"
                          onClick={() => setRenamingSpace(true)}
                          aria-label="Rename space"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#738291] dark:text-[#6E7E8F] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  )}
                  <p className="mt-0.5 tabular-nums text-xs text-[#738291] dark:text-[#6E7E8F]">
                    {sharedAccounts.length} shared {sharedAccounts.length === 1 ? 'account' : 'accounts'} ·{' '}
                    {sharedTransactions.length} shared {sharedTransactions.length === 1 ? 'transaction' : 'transactions'}
                  </p>
                </div>

                {confirmLeaveSpace ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busyAction === 'space'}
                      onClick={async () => {
                        setBusyAction('space');
                        await leaveTogetherSpace(togetherSpace.id);
                        setBusyAction(null);
                        setConfirmLeaveSpace(false);
                        flashNotice(`Left "${togetherSpace.name}".`);
                      }}
                      className="min-h-[38px] rounded-xl bg-[#C84050] px-3 text-xs font-medium text-white hover:bg-[#B23645] transition whitespace-nowrap"
                    >
                      Confirm Leave
                    </button>
                    <button
                      type="button"
                      disabled={busyAction === 'space'}
                      onClick={() => setConfirmLeaveSpace(false)}
                      className="min-h-[38px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] px-3 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busyAction === 'space'}
                    onClick={() => setConfirmLeaveSpace(true)}
                    className="min-h-[38px] shrink-0 rounded-xl px-3 text-xs font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
                  >
                    Leave Space
                  </button>
                )}
              </div>

              {/* Members list */}
              <div className="space-y-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">
                  Members ({spaceMembers.length} / {LIMITS.MAX_SPACE_MEMBERS})
                </p>
                <div className="divide-y divide-[#111820]/[0.06] dark:divide-white/[0.06] rounded-2xl border border-[#111820]/[0.06] dark:border-white/[0.06] overflow-hidden">
                  {spaceMembers.map((m) => (
                    <div
                      key={m.uid}
                      className="flex items-center justify-between gap-3 px-4 py-3 bg-[#F8F7FC] dark:bg-[#0F0D18]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${getAvatarColorClass(m.name)}`}>
                          {getInitials(m.name)}
                        </span>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            dir="auto"
                            title={m.name}
                            className="truncate text-sm font-medium text-[#111820] dark:text-[#F1F5F9]"
                          >
                            {m.name}
                          </span>
                          {m.isMe && (
                            <span className="shrink-0 text-xs font-medium text-brand-ink">
                              (You)
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-medium capitalize text-[#738291] dark:text-[#6E7E8F]">
                        {m.role}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Invite Link */}
              {spaceMembers.length < LIMITS.MAX_SPACE_MEMBERS && (
                <div className="rounded-2xl bg-[#F1F0F6]/80 dark:bg-[#0F0D18] border border-[#111820]/[0.05] dark:border-white/[0.06] p-4 space-y-2.5">
                  <p className="break-words text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                    Invite People to {togetherSpace.name}
                  </p>
                  <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                    Anyone with this link can join this shared space. Great for partners, family, roommates, or group trips. Your personal accounts stay private.
                  </p>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={inviteUrl}
                      className="w-full sm:flex-1 min-w-0 min-h-[44px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-3 tabular-nums text-xs text-[#111820] dark:text-[#F1F5F9]"
                    />
                    <button
                      type="button"
                      onClick={copyInviteLink}
                      className="btn-primary relative inline-flex min-h-[44px] min-w-[108px] w-full sm:w-auto shrink-0 items-center justify-center rounded-xl px-4 text-xs font-medium"
                    >
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.span
                          key={copiedLink ? 'copied' : 'copy'}
                          initial={prefersReduced ? {opacity: 0} : {opacity: 0, scale: 0.92}}
                          animate={prefersReduced ? {opacity: 1} : {opacity: 1, scale: 1}}
                          exit={prefersReduced ? {opacity: 0} : {opacity: 0, scale: 0.92}}
                          transition={{duration: 0.16, ease: MOTION_EASINGS.easeOut}}
                          className="inline-flex items-center justify-center gap-1.5"
                        >
                          {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                        </motion.span>
                      </AnimatePresence>
                    </button>
                  </div>
                  <p className="tabular-nums text-[11px] text-[#738291] dark:text-[#6E7E8F] break-all">
                    Space ID: {togetherSpace.id} · Invite Code: {togetherSpace.inviteCode}
                  </p>
                </div>
              )}
            </section>
          )}

          {/* Create or Join Space */}
          <section className="surface-card rounded-[28px] p-4 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                {spaces.length > 0 ? 'Create or Join Another Space' : 'Start a Shared Space'}
              </h2>
              <p className="mt-0.5 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                Create separate spaces for your partner, household, family budget, or upcoming trips while keeping personal accounts private.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <form
                onSubmit={handleCreateSpace}
                className="rounded-2xl bg-[#F1F0F6]/80 dark:bg-[#0F0D18] border border-[#111820]/[0.05] dark:border-white/[0.06] p-4 space-y-3"
              >
                <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  Create a New Space
                </p>
                <input
                  type="text"
                  maxLength={LIMITS.SPACE_NAME_MAX}
                  value={spaceNameInput}
                  onChange={(e) => setSpaceNameInput(e.target.value)}
                  placeholder="e.g. Partner Fund, Family, Japan Trip"
                  className="w-full min-h-[42px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-3.5 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
                <button
                  type="submit"
                  disabled={busyAction === 'space'}
                  className="btn-primary w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-medium disabled:opacity-60"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create Space &amp; Invite Link
                </button>
                {createSpaceError && (
                  <p className="text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
                    {createSpaceError}
                  </p>
                )}
              </form>

              <form
                onSubmit={handleJoinSpace}
                className="rounded-2xl bg-[#F1F0F6]/80 dark:bg-[#0F0D18] border border-[#111820]/[0.05] dark:border-white/[0.06] p-4 space-y-3"
              >
                <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  Join with an Invite
                </p>
                <input
                  type="text"
                  maxLength={500}
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value)}
                  placeholder="Paste invite link or Space ID"
                  className="w-full min-h-[42px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-3.5 text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={12}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="Code (if manual)"
                    className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-3 tabular-nums text-xs uppercase text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                  />
                  <button
                    type="submit"
                    disabled={busyAction === 'space' || !joinInput.trim()}
                    className="shrink-0 min-h-[42px] rounded-xl bg-[#111820] dark:bg-[#F1F5F9] px-4 text-xs font-medium text-white dark:text-[#0C0B12] disabled:opacity-40 transition"
                  >
                    Join
                  </button>
                </div>
                {spaceError && (
                  <p className="text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
                    {spaceError}
                  </p>
                )}
              </form>
            </div>
          </section>
        </div>
      ) : settingsTab === 'personal' ? (
        <div className="space-y-6">
          {/* PWA Install Card (ONLY here in Settings) */}
          <PWAInstallButton variant="card" />

          {/* Preferences */}
          <section className="surface-card rounded-[28px] p-4 sm:p-6 space-y-6">
            <h2 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
              Preferences
            </h2>

            <form
              onSubmit={handleSaveName}
              className="pb-5 border-b border-[#111820]/[0.06] dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-end justify-between gap-3"
            >
              <div className="flex-1 min-w-0">
                <label
                  htmlFor="settings-display-name"
                  className="block text-sm font-medium text-[#111820] dark:text-[#F1F5F9]"
                >
                  Display Name
                </label>
                <p className="mt-0.5 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Shown in your greeting and shared Together spaces
                </p>
                <input
                  id="settings-display-name"
                  type="text"
                  maxLength={LIMITS.DISPLAY_NAME_MAX}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Enter the name to use"
                  className="mt-2 w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
              </div>
              <button
                type="submit"
                disabled={
                  busyAction === 'name' ||
                  !displayName.trim() ||
                  (profile?.nameConfirmed !== false &&
                    displayName.trim() === (profile?.displayName || '').trim())
                }
                className="btn-primary min-h-[44px] w-full sm:w-auto rounded-2xl px-5 text-sm font-medium disabled:opacity-50 whitespace-nowrap"
              >
                {busyAction === 'name' ? 'Saving…' : 'Save Name'}
              </button>
            </form>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">Appearance</p>
                <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                  {themePreference === 'system'
                    ? `Matches your device (currently ${theme === 'dark' ? 'Dark' : 'Light'})`
                    : 'Crisp White light or Obsidian Violet dark'}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-1.5 rounded-2xl surface-recessed p-1 w-full sm:w-72">
                {(
                  [
                    {key: 'system', label: 'System', Icon: Monitor},
                    {key: 'light', label: 'Light', Icon: Sun},
                    {key: 'dark', label: 'Dark', Icon: Moon},
                  ] as const
                ).map(({key, label, Icon}) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      if (themePreference !== key) triggerHaptic('selection');
                      updatePreferences({theme: key});
                    }}
                    className={`relative min-h-[40px] inline-flex items-center justify-center rounded-xl text-xs font-medium transition-colors duration-150 ${
                      themePreference === key
                        ? 'bg-white dark:bg-[#262338] shadow-xs text-[#111820] dark:text-[#F1F5F9]'
                        : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                    }`}
                  >
                    <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                  Base Display Currency (160+ World Currencies)
                </p>
                <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Converts accounts, forex, and transactions into your chosen currency (Rates by ExchangeRate-API)
                </p>
              </div>
              <SelectDropdown
                ariaLabel="Base Display Currency"
                value={currency}
                onChange={(val) => handleCurrencyChange(val as CurrencyCode)}
                options={buildCurrencyOptions(false)}
                align="right"
                menuMinWidth={260}
                searchPlaceholder="Search 160+ currencies…"
                className="min-h-[44px] w-full sm:w-64 shrink-0"
              />
            </div>

            {(() => {
              const {nextPaydayISO} = computeNextPaydayDate(getTodayISO(), paydaySchedule);
              const paydayDayOptions = Array.from({length: 31}, (_, idx) => {
                const d = idx + 1;
                return {value: String(d), label: `Day ${d} of month`};
              });
              const presetOptions: {key: PaydaySchedulePreset; label: string}[] = [
                {key: '15_30', label: '15th & 30th'},
                {key: '1_15', label: '1st & 15th'},
                {key: 'monthly', label: 'Monthly'},
                {key: 'biweekly', label: 'Bi-weekly'},
                {key: 'irregular', label: 'Irregular'},
              ];
              return (
                <div className="pt-5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex flex-col gap-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                        Payday Schedule
                      </p>
                      <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6] tabular-nums">
                        Powers Safe-to-Spend on Home ({formatPaydayScheduleLabel(paydaySchedule)}) · Next payday:{' '}
                        {formatShortDate(nextPaydayISO)}
                      </p>
                    </div>
                    <div className="flex flex-wrap sm:inline-flex gap-1 rounded-2xl surface-recessed p-1 w-full sm:w-auto shrink-0">
                      {presetOptions.map((opt) => {
                        const active = paydaySchedule.preset === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => {
                              if (!active) triggerHaptic('selection');
                              void updatePreferences({
                                paydaySchedule:
                                  opt.key === 'monthly'
                                    ? {preset: 'monthly', dayOfMonth: paydaySchedule.dayOfMonth ?? 30}
                                    : {preset: opt.key},
                              });
                            }}
                            className={`min-h-[38px] flex-1 sm:flex-initial rounded-xl px-2.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap ${
                              active
                                ? 'bg-white dark:bg-[#262338] shadow-xs text-[#111820] dark:text-[#F1F5F9]'
                                : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {paydaySchedule.preset === 'monthly' && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pl-0 sm:pl-2">
                      <span className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                        Monthly payday date
                      </span>
                      <SelectDropdown
                        ariaLabel="Monthly payday date"
                        value={String(paydaySchedule.dayOfMonth ?? 30)}
                        onChange={(val) =>
                          void updatePreferences({
                            paydaySchedule: {preset: 'monthly', dayOfMonth: Number(val) || 30},
                          })
                        }
                        options={paydayDayOptions}
                        align="right"
                        menuMinWidth={200}
                        className="min-h-[42px] w-full sm:w-52 tabular-nums"
                      />
                    </div>
                  )}
                </div>
              );
            })()}

            {(() => {
              const savedRate = resolveEffectiveHourlyRate(profile);
              const parsedIncome = parseFloat(incomeInput);
              const parsedHours = parseFloat(hoursPerMonthInput);
              const previewHours =
                Number.isFinite(parsedHours) && parsedHours > 0
                  ? Math.min(744, Math.round(parsedHours))
                  : DEFAULT_WORK_HOURS_PER_MONTH;
              const previewRate =
                Number.isFinite(parsedIncome) && parsedIncome > 0
                  ? parsedIncome / previewHours
                  : savedRate;
              const hoursActive = Boolean(profile?.showHoursOfWork);

              const handleSaveWorkRate = async (e: React.FormEvent) => {
                e.preventDefault();
                setSavingHours(true);
                try {
                  const hasValidIncome = Number.isFinite(parsedIncome) && parsedIncome > 0;
                  await updatePreferences({
                    monthlyNetIncome: hasValidIncome ? Math.round(parsedIncome * 100) / 100 : null,
                    workHoursPerMonth: previewHours,
                    showHoursOfWork: hasValidIncome ? true : false,
                  });
                  flashNotice(
                    hasValidIncome
                      ? 'Hours-of-Work rate saved and enabled'
                      : 'Hours-of-Work rate cleared'
                  );
                } finally {
                  setSavingHours(false);
                }
              };

              return (
                <div className="pt-5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                        Hours-of-Work Perspective
                      </p>
                      <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6] tabular-nums">
                        Shows expenses in hours of work inside Quick Entry
                        {previewRate ? ` (≈ ${formatCurrency(previewRate, currency)}/hr)` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={hoursActive}
                      aria-label="Toggle hours of work perspective"
                      onClick={() => {
                        triggerHaptic('selection');
                        if (!hoursActive && (!Number.isFinite(parsedIncome) || parsedIncome <= 0) && !savedRate) {
                          showToast('Enter your monthly take-home pay below and click Save.', {
                            tone: 'default',
                          });
                          return;
                        }
                        void updatePreferences({showHoursOfWork: !hoursActive});
                      }}
                      className={`min-h-[42px] w-full sm:w-auto inline-flex items-center justify-between sm:justify-center gap-3 rounded-2xl border px-4 text-xs font-medium transition shrink-0 ${
                        hoursActive
                          ? 'border-brand-ink/30 bg-[#E6E6FA]/80 dark:bg-[#21203B]/80 text-brand-ink'
                          : 'border-[#E2E0EC] dark:border-[#262338] text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" />
                        <span>{hoursActive ? 'Shown' : 'Hidden'}</span>
                      </span>
                      <span
                        aria-hidden="true"
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center justify-start rounded-full p-0.5 transition-colors duration-200 ${
                          hoursActive ? 'bg-brand-track' : 'bg-[#D2CFE0] dark:bg-[#312D46]'
                        }`}
                      >
                        <span
                          className={`h-4 w-4 rounded-full bg-white dark:bg-[#0C0B12] shadow-xs transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                            hoursActive ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </span>
                    </button>
                  </div>

                  <form
                    onSubmit={handleSaveWorkRate}
                    className="grid grid-cols-1 sm:grid-cols-[1fr_140px_auto] gap-2.5 items-end"
                  >
                    <div>
                      <label
                        htmlFor="settings-monthly-net-income"
                        className="block text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1"
                      >
                        Monthly take-home pay ({currency})
                      </label>
                      <input
                        id="settings-monthly-net-income"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        value={incomeInput}
                        onChange={(e) => setIncomeInput(e.target.value)}
                        placeholder="e.g. 32000"
                        className="w-full min-h-[42px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3.5 text-sm font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="settings-work-hours"
                        className="block text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1"
                      >
                        Work hrs / month
                      </label>
                      <input
                        id="settings-work-hours"
                        type="number"
                        inputMode="numeric"
                        min="1"
                        max="744"
                        value={hoursPerMonthInput}
                        onChange={(e) => setHoursPerMonthInput(e.target.value)}
                        className="w-full min-h-[42px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3.5 text-sm font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingHours}
                      className="btn-primary min-h-[42px] rounded-2xl px-4 text-xs sm:text-sm font-medium disabled:opacity-50 whitespace-nowrap"
                    >
                      {savingHours ? 'Saving…' : 'Save Rate'}
                    </button>
                  </form>
                </div>
              );
            })()}

            {onOpenManageRoutines && (
              <div className="pt-5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                    One-Tap Multi-Leg Routines
                  </p>
                  <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6] tabular-nums">
                    {(profile?.routines?.length ?? 0) === 0
                      ? 'Bundle daily commutes or gas + toll stops into a 1-tap preset'
                      : `${profile?.routines?.length} saved ${
                          profile?.routines?.length === 1 ? 'routine' : 'routines'
                        } ready inside Quick Entry`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenManageRoutines}
                  className="min-h-[44px] w-full sm:w-auto shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] px-4 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
                >
                  <Layers className="h-4 w-4 text-brand-ink" />
                  Manage Routines
                </button>
              </div>
            )}

            {onOpenPaydaySplit && (
              <div className="pt-5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                    Payday Split Checklist
                  </p>
                  <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6] tabular-nums">
                    {(profile?.paydaySplitPlan?.items.length ?? 0) === 0
                      ? 'Allocate kinsenas, katapusan, or bonus pay across buckets in 30 seconds'
                      : `${profile?.paydaySplitPlan?.items.length} saved ${
                          profile?.paydaySplitPlan?.items.length === 1 ? 'bucket' : 'buckets'
                        }${
                          profile?.paydaySplitPlan?.lastSplitDate
                            ? ` · Last run ${profile.paydaySplitPlan.lastSplitDate}`
                            : ''
                        }`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenPaydaySplit}
                  className="min-h-[44px] w-full sm:w-auto shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] px-4 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
                >
                  <Coins className="h-4 w-4 text-brand-ink" />
                  Open Split Checklist
                </button>
              </div>
            )}

            <div className="pt-5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                  Privacy Mode
                </p>
                <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Mask balances as ••••• when reviewing finances in public
                </p>
              </div>
              <button
                type="button"
                onClick={() => void togglePrivacyMode()}
                className="min-h-[44px] w-full sm:w-auto shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] px-4 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
              >
                {privacyMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                {privacyMode ? 'Balances Hidden' : 'Balances Visible'}
              </button>
            </div>

            <div className="pt-5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                  Haptic Feedback
                </p>
                <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Subtle vibration cues for tabs, toggles, sheets, and actions
                  {!hapticsSupported ? ' (unsupported on this browser)' : ''}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={hapticsEnabled}
                aria-label="Toggle haptic feedback"
                onClick={handleToggleHaptics}
                className={`min-h-[44px] w-full sm:w-auto inline-flex items-center justify-between sm:justify-center gap-3 rounded-2xl border px-4 text-xs font-medium transition ${
                  hapticsEnabled
                    ? 'border-brand-ink/30 bg-[#E6E6FA]/80 dark:bg-[#21203B]/80 text-brand-ink hover:bg-[#E6E6FA] dark:hover:bg-[#21203B]'
                    : 'border-[#E2E0EC] dark:border-[#262338] text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B]'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  {hapticsEnabled ? (
                    <Vibrate className="h-4 w-4" />
                  ) : (
                    <VibrateOff className="h-4 w-4" />
                  )}
                  <span>{hapticsEnabled ? 'Enabled' : 'Disabled'}</span>
                </span>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center justify-start rounded-full p-0.5 transition-colors duration-200 ${
                    hapticsEnabled
                      ? 'bg-brand-track'
                      : 'bg-[#D2CFE0] dark:bg-[#312D46]'
                  }`}
                >
                  <span
                    className={`h-4 w-4 rounded-full bg-white dark:bg-[#0C0B12] shadow-xs transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                      hapticsEnabled ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
            </div>

            {onOpenTrackMore && (
              <div className="pt-5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                    Track More Modules
                  </p>
                  <p className="tabular-nums text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                    {activeModules.length} of 4 optional modules enabled (Credit Cards, Loans, Insurance, Forex)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenTrackMore}
                  className="min-h-[44px] w-full sm:w-auto shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] px-4 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
                >
                  <LayoutGrid className="h-4 w-4 text-brand-ink" />
                  Configure Modules
                </button>
              </div>
            )}

            {onStartTour && (
              <div className="pt-5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                    Interactive Button Tour
                  </p>
                  <p className="tabular-nums text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                    Replay the spotlight walkthrough across all {LIVE_TOUR_STEPS.length} workspace controls anytime
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onStartTour()}
                  className="min-h-[44px] w-full sm:w-auto shrink-0 inline-flex items-center justify-center gap-2 rounded-2xl border border-brand-ink/25 bg-[#E6E6FA] dark:bg-[#21203B] px-4 text-xs font-semibold text-brand-ink hover:bg-[#DCDCF7] dark:hover:bg-[#2B2A4D] transition whitespace-nowrap"
                >
                  <Compass className="h-4 w-4" />
                  Replay Tour
                </button>
              </div>
            )}

            <div className="pt-5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                  Legal, Privacy &amp; Policies
                </p>
                <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Review Privacy Policy, Terms &amp; Conditions, Cookie Policy, Pricing, and Operator details
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    {tab: 'privacy' as LegalDocTab, label: 'Privacy'},
                    {tab: 'terms' as LegalDocTab, label: 'Terms'},
                    {tab: 'cookies' as LegalDocTab, label: 'Cookies'},
                    {tab: 'business' as LegalDocTab, label: 'Operator'},
                  ]
                ).map((item) => (
                  <button
                    key={item.tab}
                    type="button"
                    onClick={() => {
                      setLegalTab(item.tab);
                      setLegalOpen(true);
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-[#262338] px-3 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
                  >
                    <Scale className="h-3.5 w-3.5 text-brand-ink" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          <LegalCenterModal
            open={legalOpen}
            activeTab={legalTab}
            onChangeTab={setLegalTab}
            onClose={() => setLegalOpen(false)}
          />

          {/* Export & Data Management */}
          <section className="surface-card rounded-[28px] p-4 sm:p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Export Data &amp; Portability
              </h2>
              <p className="mt-0.5 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                Download your transactions and portfolio holdings as a CSV spreadsheet, or save a full JSON backup.
              </p>
            </div>

            {onOpenCsvImport && (
              <div className="surface-recessed rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-10 w-10 rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] flex items-center justify-center shrink-0">
                    <Upload className="h-5 w-5 text-brand-ink" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                      Import Data (CSV)
                    </p>
                    <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                      Import from Spendee, Wallet, Money Manager, Cashew, Monarch, YNAB, or bank sheets
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenCsvImport}
                  className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-4 py-2.5 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition whitespace-nowrap shrink-0"
                >
                  <Upload className="h-4 w-4 text-brand-ink" />
                  Import CSV
                </button>
              </div>
            )}

            <div className="surface-recessed rounded-2xl p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-10 w-10 rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="h-5 w-5 text-brand-ink" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                      Export Data (CSV)
                    </p>
                    <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6] tabular-nums">
                      {transactions.length} {transactions.length === 1 ? 'transaction' : 'transactions'} ·{' '}
                      {holdings.length} portfolio {holdings.length === 1 ? 'holding' : 'holdings'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isExportingCsv}
                  onClick={handleExportCombinedCsv}
                  className="btn-primary min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-75 disabled:cursor-wait"
                >
                  {exportState?.kind === 'combined' && !exportState.done ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Exporting…
                    </>
                  ) : exportState?.kind === 'combined' && exportState.done ? (
                    <>
                      <Check className="h-4 w-4" />
                      Exported
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      Export Data
                    </>
                  )}
                </button>
              </div>

              <AnimatePresence initial={false}>
                {exportState && (
                  <motion.div
                    key="csv-export-progress"
                    initial={prefersReduced ? {opacity: 0} : {opacity: 0, height: 0}}
                    animate={prefersReduced ? {opacity: 1} : {opacity: 1, height: 'auto'}}
                    exit={prefersReduced ? {opacity: 0} : {opacity: 0, height: 0}}
                    transition={{duration: 0.16, ease: MOTION_EASINGS.easeOut}}
                    style={{transformOrigin: 'top center'}}
                    className="overflow-hidden"
                    aria-live="polite"
                  >
                    <div className="pt-2.5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#4E5D6C] dark:text-[#9AA8B6] truncate">
                          {exportState.done ? (
                            <Check className="h-3.5 w-3.5 text-brand-ink shrink-0" />
                          ) : (
                            <Loader2 className="h-3.5 w-3.5 text-brand-ink animate-spin shrink-0" />
                          )}
                          <span className="truncate">{exportState.stage}</span>
                        </span>
                        <span className="font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9] shrink-0">
                          {exportState.percent}%
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label="CSV export progress"
                        aria-valuenow={exportState.percent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="h-1.5 w-full rounded-full bg-[#E2E0EC]/80 dark:bg-[#262338] overflow-hidden"
                      >
                        <motion.div
                          initial={{scaleX: 0}}
                          animate={{scaleX: Math.max(0, Math.min(1, exportState.percent / 100))}}
                          transition={{duration: 0.22, ease: [0.23, 1, 0.32, 1]}}
                          className="h-full w-full origin-left rounded-full bg-brand-track"
                        />
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                disabled={isExportingCsv}
                onClick={handleExportTransactionsCsv}
                className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] px-4 py-2.5 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] disabled:opacity-60 disabled:cursor-wait transition"
              >
                {exportState?.kind === 'transactions' && !exportState.done ? (
                  <>
                    <Loader2 className="h-4 w-4 text-brand-ink animate-spin" />
                    Exporting…
                  </>
                ) : exportState?.kind === 'transactions' && exportState.done ? (
                  <>
                    <Check className="h-4 w-4 text-brand-ink" />
                    Exported
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4 text-brand-ink" />
                    Transactions CSV
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={isExportingCsv}
                onClick={handleExportPortfolioCsv}
                className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] px-4 py-2.5 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] disabled:opacity-60 disabled:cursor-wait transition"
              >
                {exportState?.kind === 'portfolio' && !exportState.done ? (
                  <>
                    <Loader2 className="h-4 w-4 text-brand-ink animate-spin" />
                    Exporting…
                  </>
                ) : exportState?.kind === 'portfolio' && exportState.done ? (
                  <>
                    <Check className="h-4 w-4 text-brand-ink" />
                    Exported
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4 text-brand-ink" />
                    Portfolio CSV
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={isExportingCsv}
                onClick={handleExportFullBackupJson}
                className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] px-4 py-2.5 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] disabled:opacity-60 transition"
              >
                <FileJson className="h-4 w-4 text-brand-ink" />
                Full JSON Backup
              </button>
            </div>

            <div className="pt-4 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
              {import.meta.env.DEV && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleSeedSample}
                  className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-[#E6E6FA] dark:bg-[#21203B] px-4 py-2 text-xs font-medium text-brand-ink hover:opacity-90 disabled:opacity-60 transition"
                >
                  <Sparkles className="h-4 w-4" />
                  {busyAction === 'sample' ? 'Loading Sample…' : 'Load PH Sample Workspace'}
                </button>
              )}

              {!confirmClear ? (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => setConfirmClear(true)}
                  className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
                >
                  <Trash2 className="h-4 w-4" />
                  Clear All Personal Records
                </button>
              ) : (
                <div className="animate-origin-right grid grid-cols-2 sm:flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[44px] rounded-xl px-3 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]"
                  >
                    Cancel
                  </button>
                  <HoldToConfirmButton
                    disabled={busyAction === 'clear'}
                    busy={busyAction === 'clear'}
                    onConfirm={handleClearAll}
                    label="Hold 2s to Clear"
                    holdingLabel="Keep holding…"
                    busyLabel="Clearing…"
                    className="min-h-[44px] rounded-xl bg-[#C84050] px-4 text-xs font-medium text-white hover:bg-[#B23645] transition"
                  />
                </div>
              )}
            </div>
          </section>

          {/* Account */}
          <section className="surface-card rounded-[28px] p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <p
                title={profile?.displayName || 'Your Workspace'}
                className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9] truncate"
              >
                {profile?.displayName || 'Your Workspace'}
              </p>
              <p
                title={user?.email || 'Google Account'}
                className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6] truncate"
              >
                {APP_STAGE_LABEL} · {user?.email || 'Google Account'} · Real-time Supabase cloud sync active
              </p>
            </div>
            <button
              type="button"
              onClick={signOutUser}
              className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] px-4 py-2 text-sm font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition whitespace-nowrap shrink-0"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Interactive Tour Hero Card */}
          <section className="surface-hero rounded-[28px] p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-1.5 max-w-lg">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-brand-ink">
                <Compass className="h-4 w-4" />
                <span>Interactive Walkthrough</span>
              </div>
              <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-[#111820] dark:text-[#F1F5F9]">
                Replay the button-by-button spotlight tour
              </h2>
              <p className="text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6] leading-relaxed">
                Need a refresher? Follow the live spotlight across every button in stakd, or tap any specific tool below to jump straight to that step.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-stretch gap-2 shrink-0">
              {onStartTour && (
                <button
                  type="button"
                  onClick={() => onStartTour()}
                  className="btn-primary min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold whitespace-nowrap"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Start Full Tour ({LIVE_TOUR_STEPS.length})</span>
                </button>
              )}
              {onOpenWelcomeCarousel && (
                <button
                  type="button"
                  onClick={onOpenWelcomeCarousel}
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-2xl border border-brand-ink/25 bg-white/80 dark:bg-[#1C1830] px-4 text-xs font-semibold text-brand-ink hover:bg-[#E6E6FA] dark:hover:bg-[#262040] transition whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Replay Welcome Carousel</span>
                </button>
              )}
              {onOpenSetupWizard && (
                <button
                  type="button"
                  onClick={onOpenSetupWizard}
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-white/80 dark:bg-[#1C1830] px-4 text-xs font-semibold text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#262040] transition whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5 text-brand-ink" />
                  <span>Run 4-Step Setup Wizard</span>
                </button>
              )}
            </div>
          </section>

          {/* Jump to Any Button Guide */}
          <section className="surface-card rounded-[28px] p-4 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Jump to a Specific Button or Feature
              </h2>
              <p className="mt-0.5 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                Click any item to launch the spotlight directly on that button
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {LIVE_TOUR_STEPS.map((step, idx) => {
                const Icon = step.icon;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => onStartTour?.(step.id)}
                    className="group flex items-start justify-between gap-3 rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.07] bg-[#F8F7FC] dark:bg-[#0F0D18] p-3.5 text-left hover:border-brand-ink/35 dark:hover:border-brand-ink/35 hover:bg-[#E6E6FA]/70 dark:hover:bg-[#1E1834] transition"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="icon-squircle mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-[#1C1830] text-brand-ink shadow-xs">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="shrink-0 text-[10px] font-semibold tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <p
                            title={step.title}
                            className="truncate text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]"
                          >
                            {step.title}
                          </p>
                          {step.shortcut && (
                            <kbd className="shrink-0 rounded border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-1.5 py-0.5 font-mono text-[10px] text-[#514E66] dark:text-[#A39EB8]">
                              {step.shortcut}
                            </kbd>
                          )}
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-[#4E5D6C] dark:text-[#9AA8B6] leading-relaxed">
                          {step.body}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 mt-1 shrink-0 text-[#9A95B2] group-hover:text-brand-ink group-hover:translate-x-0.5 transition" />
                  </button>
                );
              })}
            </div>
          </section>

          {/* Quick Reference: Shortcuts & Natural-Language Syntax */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            <section className="surface-card rounded-[28px] p-5 space-y-3.5">
              <div className="flex items-center gap-2.5">
                <span className="icon-squircle flex h-8 w-8 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
                  <Keyboard className="h-4 w-4" />
                </span>
                <h3 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  Keyboard Shortcuts
                </h3>
              </div>

              <div className="divide-y divide-[#15102A]/[0.06] dark:divide-white/[0.06]">
                {[
                  {label: 'Open Quick Entry', keys: 'N'},
                  {label: 'Toggle Privacy Mode (hide balances)', keys: 'H'},
                  {label: 'Open Quick Jump Search', keys: '⌘K'},
                  {label: 'Step through Interactive Tour', keys: '← / →'},
                  {label: 'Close modal or tour', keys: 'ESC'},
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs"
                  >
                    <span className="text-[#4E5D6C] dark:text-[#9AA8B6]">{row.label}</span>
                    <kbd className="shrink-0 rounded-lg border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-2 py-0.5 font-mono text-[11px] font-medium text-[#111820] dark:text-[#F1F5F9]">
                      {row.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </section>

            <section className="surface-card rounded-[28px] p-5 space-y-3.5">
              <div className="flex items-center gap-2.5">
                <span className="icon-squircle flex h-8 w-8 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
                  <Sparkles className="h-4 w-4" />
                </span>
                <h3 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  Smart Entry Examples
                </h3>
              </div>

              <div className="space-y-2">
                {[
                  {cmd: '245 coffee yesterday gotyme', desc: 'Expense · auto-dated & categorized'},
                  {cmd: '145+85 lunch split', desc: 'Inline math · adds or divides on the fly'},
                  {cmd: '+58k payroll bpi', desc: 'Income · prefix with + or k shorthand'},
                  {cmd: '3k transfer from BPI to GoTyme', desc: 'Transfer · moves money without skewing spending'},
                ].map((ex) => (
                  <div
                    key={ex.cmd}
                    className="rounded-xl bg-[#F8F7FC] dark:bg-[#0F0D18] border border-[#15102A]/[0.05] dark:border-white/[0.06] px-3 py-2"
                  >
                    <p className="break-words tabular-nums text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                      {ex.cmd}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#738291] dark:text-[#8A99A8]">
                      {ex.desc}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
