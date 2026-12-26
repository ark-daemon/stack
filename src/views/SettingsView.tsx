import React, {Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore} from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  BellOff,
  BellRing,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FileSpreadsheet,
  Image as ImageIcon,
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
  RefreshCw,
  RotateCcw,
  Scale,
  Share,
  Coins,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  TrendingUp,
  Upload,
  User,
  Users,
  Vibrate,
  VibrateOff,
  Wallet,
  X,
  type AppIcon,
} from '../components/icons';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {LIVE_TOUR_STEPS} from '../lib/tourSteps';
import {CurrencyPicker} from '../components/CurrencyPicker';
import {DatePicker} from '../components/DatePicker';
import {HoldToConfirmButton} from '../components/HoldToConfirmButton';
import {lazyWithRetry} from '../lib/lazyRetry';
import type {LegalDocTab} from '../components/LegalCenterModal';

const LegalCenterModal = lazyWithRetry(() =>
  import('../components/LegalCenterModal').then((m) => ({default: m.LegalCenterModal}))
);
import {PWAInstallButton} from '../components/PWAInstallButton';
import {useCashflowPalette, type CashflowPalette} from '../lib/cashflowPalette';
import {SelectDropdown} from '../components/SelectDropdown';
import {SheetModal} from '../components/SheetModal';
import {SpaceDropdown} from '../components/SpaceDropdown';
import {isSpaceInviteExpired, useFinance} from '../context/FinanceContext';
import {getDaysRemainingInTrash} from '../lib/recentlyDeleted';
import {computeReceiptStorageSummary, formatReceiptBytes} from '../lib/receiptImage';
import {
  formatStorageBytes,
  getDeviceStorageSnapshot,
  runStorageJanitor,
  type DeviceStorageSnapshot,
} from '../lib/storageJanitor';
import {hapticSuccess, hapticTap} from '../lib/haptics';
import {toast} from 'sonner';
import {MOTION_EASINGS} from '../lib/fluidPhysics';
import {
  DEFAULT_WORK_HOURS_PER_MONTH,
  computeNextPaydayDate,
  formatPaydayScheduleLabel,
  resolveEffectiveHourlyRate,
} from '../lib/financeMetrics';
import {
  DATE_FORMAT_OPTIONS,
  exportCombinedDataCsvAsync,
  exportFullBackupJson,
  exportPortfolioCsvAsync,
  exportTransactionsCsvAsync,
  formatAppDate,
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
import {
  disableDevicePushNotifications,
  enableDevicePushNotifications,
  getPushStatus,
  loadDailyReminderPref,
  readLocalDailyReminderPref,
  saveDailyReminderPref,
  sendDailyReminderPreviewNotification,
  sendLocalSystemNotification,
  type PushStatus,
} from '../lib/pushNotifications';
import {
  DEFAULT_REMINDER_SLOTS_BY_FREQ,
  REMINDER_TIME_OPTIONS,
  detectBrowserTimezone,
  formatReminderTime,
  normalizeReminderSlots,
  parseReminderSlotValue,
  toReminderSlotValue,
  type ReminderFrequency,
  type ReminderPreference,
} from '../lib/reminderSchedule';
import {buildCurrencyOptions} from '../lib/selectOptions';
import {
  APP_STAGE_LABEL,
  LIMITS,
  type CurrencyCode,
  type DateFormatPreference,
  type InviteExpiryPreset,
  type NotificationPrefs,
  type PaydaySchedulePreset,
  type ScopeFilter,
} from '../types/finance';

type PersonalSectionKey = 'profile' | 'notifications' | 'workflow' | 'data' | 'account';

interface SettingsAccordionProps {
  id: PersonalSectionKey;
  title: string;
  subtitle: string;
  icon: AppIcon;
  badge?: string;
  badgeTone?: 'brand' | 'success' | 'muted';
  open: boolean;
  onToggle: (id: PersonalSectionKey) => void;
  children: React.ReactNode;
}

const SettingsAccordionCard: React.FC<SettingsAccordionProps> = ({
  id,
  title,
  subtitle,
  icon: Icon,
  badge,
  badgeTone = 'muted',
  open,
  onToggle,
  children,
}) => {
  const badgeClasses =
    badgeTone === 'success'
      ? 'bg-cf-pos-soft text-cf-pos'
      : badgeTone === 'brand'
        ? 'bg-[#EFEBFD] dark:bg-[#241B47] text-brand-ink'
        : 'bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] text-[#4E5D6C] dark:text-[#9AA8B6]';

  return (
    <section className="surface-card rounded-2xl sm:rounded-[24px] overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`settings-panel-${id}`}
        onClick={() => {
          triggerHaptic('selection');
          onToggle(id);
        }}
        className="w-full flex items-center justify-between gap-3 px-3.5 py-3 sm:px-5 sm:py-4 text-left hover:bg-[#F8F7FC]/70 dark:hover:bg-[#2A2B2E]/50 transition"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="icon-squircle flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFEBFD] dark:bg-[#241B47] text-brand-ink">
            <Icon className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <h2 className="text-sm sm:text-[15px] font-semibold leading-snug text-[#111820] dark:text-[#F1F5F9] whitespace-normal break-words">
                {title}
              </h2>
              {badge && (
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeClasses}`}
                >
                  {badge}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] sm:text-xs leading-snug text-[#738291] dark:text-[#8E9EAE] line-clamp-2 whitespace-normal">
              {subtitle}
            </p>
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#738291] dark:text-[#8E9EAE] transition-transform duration-200 ${
            open ? 'rotate-180 text-brand-ink' : ''
          }`}
        />
      </button>
      {open && (
        <div
          id={`settings-panel-${id}`}
          className="border-t border-[#111820]/[0.06] dark:border-white/[0.06] px-3.5 py-3.5 sm:px-5 sm:py-5 space-y-4"
        >
          {children}
        </div>
      )}
    </section>
  );
};

interface SettingsViewProps {
  onOpenTrackMore?: () => void;
  onOpenCsvImport?: () => void;
  onOpenSetupWizard?: () => void;
  onOpenManageRoutines?: () => void;
  onOpenPaydaySplit?: () => void;
  onStartTour?: (stepId?: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  onOpenTrackMore,
  onOpenCsvImport,
  onOpenSetupWizard,
  onOpenManageRoutines,
  onOpenPaydaySplit,
  onStartTour,
}) => {
  const {
    user,
    profile,
    accounts,
    pockets,
    categories,
    transactions,
    deletedTransactions,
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
    dateFormat,
    theme,
    themePreference,
    privacyMode,
    showSafeToSpend,
    paydaySchedule,
    activeModules,
    togglePrivacyMode,
    updatePreferences,
    setActiveSpace,
    createTogetherSpace,
    joinTogetherSpace,
    regenerateSpaceInvite,
    revokeSpaceInvite,
    renameTogetherSpace,
    leaveTogetherSpace,
    deleteMyAccount,
    restoreTransaction,
    permanentlyDeleteTransaction,
    emptyRecentlyDeleted,
    clearReceiptsOlderThanOneYear,
    seedSampleData,
    clearAllData,
    signOutUser,
    signOutAllDevices,
    isPublicDemo,
  } = useFinance();
  const [cashflowPalette, setCashflowPalette] = useCashflowPalette();
  const prefersReduced = useReducedMotion();

  const [settingsTab, setSettingsTab] = useState<'spaces' | 'personal' | 'tutorial'>(() => {
    try {
      if (window.sessionStorage.getItem('stakd_open_settings_section') === 'data') {
        return 'personal';
      }
    } catch {
      // ignore storage errors
    }
    return 'spaces';
  });
  const [openPersonalSection, setOpenPersonalSection] = useState<PersonalSectionKey | null>(() => {
    try {
      if (window.sessionStorage.getItem('stakd_open_settings_section') === 'data') {
        window.sessionStorage.removeItem('stakd_open_settings_section');
        return 'data';
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });
  const [emptyTrashOpen, setEmptyTrashOpen] = useState(false);
  const [trashBusyId, setTrashBusyId] = useState<string | null>(null);
  const [clearOldReceiptsOpen, setClearOldReceiptsOpen] = useState(false);
  const [clearingOldReceipts, setClearingOldReceipts] = useState(false);
  const [deviceStorage, setDeviceStorage] = useState<DeviceStorageSnapshot | null>(null);
  const [clearingDeviceCache, setClearingDeviceCache] = useState(false);
  const [signOutAllOpen, setSignOutAllOpen] = useState(false);
  const [signingOutAll, setSigningOutAll] = useState(false);
  const receiptStorage = useMemo(
    () => computeReceiptStorageSummary(transactions, deletedTransactions),
    [transactions, deletedTransactions]
  );

  useEffect(() => {
    if (settingsTab !== 'personal' || openPersonalSection !== 'data') return;
    let active = true;
    void getDeviceStorageSnapshot({
      activeTransactions: transactions,
      deletedTransactions,
      accounts,
    }).then((snap) => {
      if (active) setDeviceStorage(snap);
    });
    return () => {
      active = false;
    };
  }, [settingsTab, openPersonalSection, transactions, deletedTransactions, accounts]);

  const handleClearCachedImages = async () => {
    if (clearingDeviceCache) return;
    hapticTap();
    setClearingDeviceCache(true);
    try {
      const result = await runStorageJanitor({
        userId: user?.uid ?? null,
        activeTransactions: transactions,
        deletedTransactions,
        accounts,
        aggressiveClearCached: true,
      });
      const refreshed = await getDeviceStorageSnapshot({
        activeTransactions: transactions,
        deletedTransactions,
        accounts,
      });
      setDeviceStorage(refreshed);
      if (result.freedBytes > 0) {
        hapticSuccess();
        toast.success(`Freed ${formatStorageBytes(result.freedBytes)} of cached images.`);
      } else if (
        result.removedBlobCount > 0 ||
        result.expiredDeletedCount > 0 ||
        result.removedLocalStorageKeys.length > 0
      ) {
        hapticSuccess();
        toast.success('Cleaned temporary cached files on this device.');
      } else {
        toast('Device cache is already tidy.');
      }
    } finally {
      setClearingDeviceCache(false);
    }
  };
  const [pushStatus, setPushStatus] = useState<PushStatus | null>(null);
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void getPushStatus().then((st) => {
      if (active) setPushStatus(st);
    });
    return () => {
      active = false;
    };
  }, []);

  const [dailyReminder, setDailyReminder] = useState<ReminderPreference>(() =>
    readLocalDailyReminderPref()
  );
  const [dailyReminderBusy, setDailyReminderBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void loadDailyReminderPref(user?.uid).then((pref) => {
      if (active) setDailyReminder(pref);
    });
    return () => {
      active = false;
    };
  }, [user?.uid]);

  const handleToggleDailyReminder = async () => {
    if (dailyReminderBusy || pushStatus?.needsIosHomeScreen) return;
    triggerHaptic('selection');
    setDailyReminderBusy(true);
    try {
      const tz = detectBrowserTimezone();
      if (!dailyReminder.enabled) {
        const res = await enableDevicePushNotifications(user?.uid);
        const nextStatus = await getPushStatus();
        setPushStatus(nextStatus);
        if (!res.ok) {
          triggerHaptic('warning');
          toast.error(res.reason || 'Could not enable daily log reminders.');
          return;
        }
        const nextPref: ReminderPreference = {
          ...dailyReminder,
          enabled: true,
          timezone: tz,
        };
        setDailyReminder(nextPref);
        const enableWrites: Promise<unknown>[] = [
          saveDailyReminderPref(user?.uid, nextPref),
        ];
        if (!notifPrefs.pushEnabled) {
          enableWrites.push(
            updatePreferences({
              notificationPrefs: {
                ...profile?.notificationPrefs,
                pushEnabled: true,
              },
            })
          );
        }
        await Promise.all(enableWrites);
        triggerHaptic('success');
        toast.success(
          `Daily log reminder on for ${formatReminderTime(nextPref.reminderHour, nextPref.reminderMinute)}`
        );
      } else {
        const nextPref: ReminderPreference = {
          ...dailyReminder,
          enabled: false,
          timezone: tz,
        };
        setDailyReminder(nextPref);
        const disableTasks: Promise<unknown>[] = [
          saveDailyReminderPref(user?.uid, nextPref),
          disableDevicePushNotifications(user?.uid),
        ];
        if (notifPrefs.pushEnabled) {
          disableTasks.push(
            updatePreferences({
              notificationPrefs: {
                ...profile?.notificationPrefs,
                pushEnabled: false,
              },
            })
          );
        }
        await Promise.all(disableTasks);
        const nextStatus = await getPushStatus();
        setPushStatus(nextStatus);
        toast('Daily log reminder paused.');
      }
    } finally {
      setDailyReminderBusy(false);
    }
  };

  const handleChangeDailyReminderTime = async (slotValue: string, slotIndex = 0) => {
    const {hour, minute} = parseReminderSlotValue(slotValue);
    const currentSlots = normalizeReminderSlots(dailyReminder);
    const nextSlots = currentSlots.map((slot, idx) =>
      idx === slotIndex ? {hour, minute} : slot
    );
    const primary = nextSlots[0] ?? {hour, minute};
    const nextPref: ReminderPreference = {
      ...dailyReminder,
      reminderHour: primary.hour,
      reminderMinute: primary.minute,
      reminderSlots: nextSlots,
      timezone: detectBrowserTimezone(),
    };
    setDailyReminder(nextPref);
    triggerHaptic('selection');
    const savePromise = saveDailyReminderPref(user?.uid, nextPref);
    toast.promise(savePromise, {
      loading: 'Updating reminder time…',
      success: () => {
        triggerHaptic('success');
        const label =
          nextSlots.length > 1
            ? `Check-in #${slotIndex + 1} set to ${formatReminderTime(hour, minute)}`
            : `Daily reminder set to ${formatReminderTime(hour, minute)}`;
        return label;
      },
      error: 'Could not update reminder time.',
    });
    await savePromise;
  };

  const handleChangeDailyReminderFrequency = async (freq: ReminderFrequency) => {
    const defaultSlots = DEFAULT_REMINDER_SLOTS_BY_FREQ[freq];
    const nextSlots = defaultSlots.map((slot, idx) =>
      idx === defaultSlots.length - 1
        ? {hour: dailyReminder.reminderHour, minute: dailyReminder.reminderMinute}
        : slot
    );
    const primary = nextSlots[0];
    const nextPref: ReminderPreference = {
      ...dailyReminder,
      reminderHour: primary.hour,
      reminderMinute: primary.minute,
      reminderSlots: nextSlots,
      timezone: detectBrowserTimezone(),
    };
    setDailyReminder(nextPref);
    triggerHaptic('selection');
    const savePromise = saveDailyReminderPref(user?.uid, nextPref);
    toast.promise(savePromise, {
      loading: 'Updating reminder schedule…',
      success: () => {
        triggerHaptic('success');
        return `Daily reminders set to ${freq}× per day`;
      },
      error: 'Could not update reminder schedule.',
    });
    await savePromise;
  };

  const handleSendDailyReminderPreview = async () => {
    const previewPromise = sendDailyReminderPreviewNotification().then((ok) => {
      if (!ok) {
        throw new Error('Allow browser notifications first to preview the reminder.');
      }
      return ok;
    });
    toast.promise(previewPromise, {
      loading: 'Sending preview notification…',
      success: () => {
        triggerHaptic('success');
        return 'Preview notification sent to your device.';
      },
      error: (err) => {
        triggerHaptic('warning');
        return err instanceof Error ? err.message : 'Could not send preview notification.';
      },
    });
    try {
      await previewPromise;
    } catch {
      // handled in toast.promise
    }
  };

  const notifPrefs: Required<NotificationPrefs> = {
    billsDue: profile?.notificationPrefs?.billsDue !== false,
    loansDue: profile?.notificationPrefs?.loansDue !== false,
    lowBalance: profile?.notificationPrefs?.lowBalance !== false,
    budgetAlerts: profile?.notificationPrefs?.budgetAlerts !== false,
    autoDeduct: profile?.notificationPrefs?.autoDeduct !== false,
    pushEnabled: Boolean(profile?.notificationPrefs?.pushEnabled),
  };

  const enabledNotifCount = [
    notifPrefs.billsDue,
    notifPrefs.loansDue,
    notifPrefs.lowBalance,
    notifPrefs.budgetAlerts,
    notifPrefs.autoDeduct,
  ].filter(Boolean).length;

  const togglePersonalSection = (id: PersonalSectionKey) => {
    setOpenPersonalSection((prev) => (prev === id ? null : id));
  };

  const handleToggleNotifPref = (key: keyof Omit<NotificationPrefs, 'pushEnabled'>) => {
    triggerHaptic('selection');
    const next: NotificationPrefs = {
      ...profile?.notificationPrefs,
      [key]: !notifPrefs[key],
    };
    void updatePreferences({notificationPrefs: next});
  };

  const handleEnableDevicePush = async () => {
    setPushBusy(true);
    try {
      const res = await enableDevicePushNotifications(user?.uid);
      const nextStatus = await getPushStatus();
      setPushStatus(nextStatus);
      if (res.ok) {
        triggerHaptic('success');
        await updatePreferences({
          notificationPrefs: {
            ...profile?.notificationPrefs,
            pushEnabled: true,
          },
        });
        toast.success(
          res.subscribedToServer
            ? 'Device push alerts enabled and linked to this phone.'
            : 'Device alerts enabled on this device.'
        );
      } else {
        triggerHaptic('warning');
        toast.error(res.reason || 'Could not enable device alerts.');
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisableDevicePush = async () => {
    setPushBusy(true);
    try {
      await Promise.all([
        disableDevicePushNotifications(user?.uid),
        updatePreferences({
          notificationPrefs: {
            ...profile?.notificationPrefs,
            pushEnabled: false,
          },
        }),
      ]);
      const nextStatus = await getPushStatus();
      setPushStatus(nextStatus);
      toast('Device push alerts paused.');
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendTestAlert = async () => {
    const testPromise = sendLocalSystemNotification(
      'You’re all set',
      'Bills due, loan reminders, and daily check-ins will appear here.',
      '/'
    ).then((ok) => {
      if (!ok) {
        throw new Error('Enable Device Alerts first to send a test notification.');
      }
      return ok;
    });
    toast.promise(testPromise, {
      loading: 'Sending test notification…',
      success: () => {
        triggerHaptic('success');
        return 'Test notification sent to your device.';
      },
      error: (err) => {
        triggerHaptic('warning');
        return err instanceof Error ? err.message : 'Could not send test notification.';
      },
    });
    try {
      await testPromise;
    } catch {
      // handled in toast.promise
    }
  };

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
  const [busyAction, setBusyAction] = useState<
    'sample' | 'clear' | 'name' | 'space' | 'invite' | 'delete_account' | null
  >(null);
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalDocTab>('privacy');
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [deleteAccountError, setDeleteAccountError] = useState('');

  // Multi-space management state
  const [spaceNameInput, setSpaceNameInput] = useState('');
  const [createInviteExpiry, setCreateInviteExpiry] = useState<InviteExpiryPreset>('7d');
  const [manageInviteExpiry, setManageInviteExpiry] = useState<InviteExpiryPreset>('7d');
  const [joinInput, setJoinInput] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [spaceError, setSpaceError] = useState('');
  const [createSpaceError, setCreateSpaceError] = useState('');
  const [confirmLeaveSpace, setConfirmLeaveSpace] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [renamingSpace, setRenamingSpace] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [openGuideId, setOpenGuideId] = useState<string | null>('navigating');

  useEffect(() => {
    setRenamingSpace(false);
    setRenameValue(togetherSpace?.name ?? '');
    setConfirmLeaveSpace(false);
    if (!togetherSpace?.inviteExpiresAt) {
      setManageInviteExpiry('never');
    } else {
      const diffMs = new Date(togetherSpace.inviteExpiresAt).getTime() - Date.now();
      const diffDays = diffMs / (1000 * 60 * 60 * 24);
      if (diffDays <= 2) setManageInviteExpiry('24h');
      else if (diffDays <= 14) setManageInviteExpiry('7d');
      else setManageInviteExpiry('30d');
    }
  }, [togetherSpace?.id, togetherSpace?.name, togetherSpace?.inviteExpiresAt]);

  const hapticsEnabled = useSyncExternalStore(
    subscribeHapticsEnabled,
    getHapticsEnabled,
    () => true
  );
  const hapticsSupported = isHapticsSupported();

  const flashNotice = (msg: string) => {
    toast.success(msg);
  };

  const handleToggleHaptics = () => {
    const next = !hapticsEnabled;
    setHapticsEnabled(next);
    if (next) {
      triggerHaptic('selection');
      toast('Haptic feedback enabled.');
    } else {
      toast('Haptic feedback disabled.');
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
  const [exportRangePreset, setExportRangePreset] = useState<
    'all' | 'this_month' | '30d' | 'this_year' | 'custom'
  >('all');
  const [exportSpaceFilter, setExportSpaceFilter] = useState<ScopeFilter>('all');
  const [exportStartDate, setExportStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [exportEndDate, setExportEndDate] = useState<string>(() => getTodayISO());

  const resolvedExportBounds = useMemo(() => {
    const today = new Date();
    const toIso = (dt: Date) =>
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const todayIso = toIso(today);
    if (exportRangePreset === 'all') return {start: null as string | null, end: null as string | null, label: 'All time'};
    if (exportRangePreset === 'this_month') {
      const start = toIso(new Date(today.getFullYear(), today.getMonth(), 1));
      return {start, end: todayIso, label: 'This month'};
    }
    if (exportRangePreset === '30d') {
      const d = new Date(today);
      d.setDate(d.getDate() - 29);
      return {start: toIso(d), end: todayIso, label: 'Last 30 days'};
    }
    if (exportRangePreset === 'this_year') {
      return {start: `${today.getFullYear()}-01-01`, end: todayIso, label: 'This year'};
    }
    const start = exportStartDate || null;
    const end = exportEndDate || null;
    return {
      start,
      end,
      label:
        start && end
          ? `${formatAppDate(start, {format: dateFormat})} – ${formatAppDate(end, {format: dateFormat})}`
          : start
            ? `From ${formatAppDate(start, {format: dateFormat})}`
            : end
              ? `Until ${formatAppDate(end, {format: dateFormat})}`
              : 'Custom range',
    };
  }, [exportRangePreset, exportStartDate, exportEndDate, dateFormat]);

  const exportAccounts = useMemo(() => {
    if (exportSpaceFilter === 'all') return accounts;
    if (exportSpaceFilter === 'mine') return accounts.filter((a) => a.scope !== 'together');
    return accounts.filter((a) => a.scope === 'together');
  }, [accounts, exportSpaceFilter]);

  const exportTransactions = useMemo(() => {
    if (settingsTab !== 'personal') return [];
    const {start, end} = resolvedExportBounds;
    return transactions.filter((tx) => {
      if (exportSpaceFilter === 'mine' && tx.scope === 'together') return false;
      if (exportSpaceFilter === 'together' && tx.scope !== 'together') return false;
      if (start && tx.date < start) return false;
      if (end && tx.date > end) return false;
      return true;
    });
  }, [settingsTab, transactions, resolvedExportBounds, exportSpaceFilter]);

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
    if (exportTransactions.length === 0 && holdings.length === 0) {
      triggerHaptic('warning');
      toast('No transactions or holdings found in that date range.');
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
    const exportPromise = exportCombinedDataCsvAsync(
      exportTransactions,
      holdings,
      currency,
      ({percent, stage}) => {
        setExportState({kind: 'combined', percent, stage, done: percent >= 100});
      },
      dateFormat
    );
    toast.promise(exportPromise, {
      loading: 'Exporting workspace CSV…',
      success: () => {
        triggerHaptic('success');
        return `Exported ${exportTransactions.length} ${exportTransactions.length === 1 ? 'transaction' : 'transactions'} (${resolvedExportBounds.label}) and ${holdings.length} ${holdings.length === 1 ? 'holding' : 'holdings'} as CSV.`;
      },
      error: () => {
        triggerHaptic('warning');
        return 'Could not generate the CSV export. Please try again.';
      },
    });
    try {
      await exportPromise;
      scheduleExportReset();
    } catch {
      setExportState(null);
    }
  };

  const handleExportTransactionsCsv = async () => {
    if (isExportingCsv) return;
    if (exportTransactions.length === 0) {
      triggerHaptic('warning');
      toast('No transactions found in the selected date range.');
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
    const exportPromise = exportTransactionsCsvAsync(
      exportTransactions,
      currency,
      ({percent, stage}) => {
        setExportState({kind: 'transactions', percent, stage, done: percent >= 100});
      },
      dateFormat
    );
    toast.promise(exportPromise, {
      loading: 'Exporting transactions CSV…',
      success: () => {
        triggerHaptic('success');
        return `Exported ${exportTransactions.length} ${exportTransactions.length === 1 ? 'transaction' : 'transactions'} (${resolvedExportBounds.label}) as CSV.`;
      },
      error: () => {
        triggerHaptic('warning');
        return 'Could not generate the transactions CSV. Please try again.';
      },
    });
    try {
      await exportPromise;
      scheduleExportReset();
    } catch {
      setExportState(null);
    }
  };

  const handleExportPortfolioCsv = async () => {
    if (isExportingCsv) return;
    if (holdings.length === 0) {
      triggerHaptic('warning');
      toast('No portfolio holdings to export yet.');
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
    const exportPromise = exportPortfolioCsvAsync(holdings, currency, ({percent, stage}) => {
      setExportState({kind: 'portfolio', percent, stage, done: percent >= 100});
    });
    toast.promise(exportPromise, {
      loading: 'Exporting portfolio CSV…',
      success: () => {
        triggerHaptic('success');
        return `Exported ${holdings.length} portfolio ${holdings.length === 1 ? 'holding' : 'holdings'} as CSV.`;
      },
      error: () => {
        triggerHaptic('warning');
        return 'Could not generate the portfolio CSV. Please try again.';
      },
    });
    try {
      await exportPromise;
      scheduleExportReset();
    } catch {
      setExportState(null);
    }
  };

  const handleExportFullBackupJson = (overrideAll = false) => {
    exportFullBackupJson({
      currency,
      accounts: overrideAll ? accounts : exportAccounts,
      pockets,
      categories,
      transactions: overrideAll ? transactions : exportTransactions,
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
    flashNotice(
      overrideAll
        ? 'Full JSON backup downloaded.'
        : `JSON backup downloaded (${resolvedExportBounds.label}).`
    );
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setBusyAction('name');
    try {
      const savePromise = updatePreferences({
        displayName: displayName.trim(),
        nameConfirmed: true,
      });
      toast.promise(savePromise, {
        loading: 'Saving display name…',
        success: () => {
          triggerHaptic('success');
          return 'Display name updated.';
        },
        error: 'Could not update display name.',
      });
      await savePromise;
    } finally {
      setBusyAction(null);
    }
  };

  const handleCurrencyChange = async (next: CurrencyCode) => {
    const savePromise = updatePreferences({currency: next});
    toast.promise(savePromise, {
      loading: `Switching base currency to ${next}…`,
      success: `Base display currency set to ${next}.`,
      error: 'Could not update base currency.',
    });
    await savePromise;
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
      const createPromise = createTogetherSpace(
        spaceNameInput.trim() || 'Shared Space',
        createInviteExpiry
      );
      toast.promise(createPromise, {
        loading: 'Creating shared space…',
        success: (created) => {
          if (created) setSpaceNameInput('');
          return created
            ? `"${created.name}" created. Share the invite link with your group.`
            : 'Shared space created.';
        },
        error: 'Could not create shared space.',
      });
      await createPromise;
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegenerateInvite = async (expiryOverride?: InviteExpiryPreset) => {
    if (!togetherSpace) return;
    const targetExpiry = expiryOverride ?? manageInviteExpiry;
    setBusyAction('invite');
    try {
      const regenPromise = regenerateSpaceInvite(togetherSpace.id, targetExpiry).then((res) => {
        if (!res.ok) throw new Error(res.error || 'Could not regenerate invite link.');
        return res;
      });
      toast.promise(regenPromise, {
        loading: 'Refreshing invite link…',
        success: () => {
          triggerHaptic('success');
          return targetExpiry === 'never'
            ? 'Invite link updated (never expires).'
            : `Invite link updated (expires in ${
                targetExpiry === '24h'
                  ? '24 hours'
                  : targetExpiry === '7d'
                    ? '7 days'
                    : '30 days'
              }).`;
        },
        error: (err) =>
          err instanceof Error ? err.message : 'Could not regenerate invite link.',
      });
      try {
        await regenPromise;
      } catch {
        // handled in toast.promise
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevokeInvite = async () => {
    if (!togetherSpace) return;
    setBusyAction('invite');
    try {
      const revokePromise = revokeSpaceInvite(togetherSpace.id).then((res) => {
        if (!res.ok) throw new Error(res.error || 'Could not revoke invite link.');
        return res;
      });
      toast.promise(revokePromise, {
        loading: 'Revoking invite link…',
        success: () => {
          triggerHaptic('warning');
          return 'Invite link revoked. Old links can no longer join this space.';
        },
        error: (err) =>
          err instanceof Error ? err.message : 'Could not revoke invite link.',
      });
      try {
        await revokePromise;
      } catch {
        // handled in toast.promise
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (deleteConfirmInput.trim() !== 'DELETE') return;
    setBusyAction('delete_account');
    setDeleteAccountError('');
    try {
      const res = await deleteMyAccount();
      if (res.ok) {
        setDeleteAccountOpen(false);
        setDeleteConfirmInput('');
        toast('Account and all data permanently deleted');
      } else {
        setDeleteAccountError(res.error || 'Could not delete account right now.');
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

  const inviteIsRevoked = Boolean(
    togetherSpace && (togetherSpace.inviteRevoked || !togetherSpace.inviteCode)
  );
  const inviteIsExpired = Boolean(
    togetherSpace && !inviteIsRevoked && isSpaceInviteExpired(togetherSpace)
  );
  const inviteIsUsable = Boolean(togetherSpace && !inviteIsRevoked && !inviteIsExpired);

  const inviteOrigin =
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
      ? window.location.origin
      : (
          (import.meta.env.VITE_PUBLIC_APP_URL as string | undefined) || 'https://stakd.app'
        ).replace(/\/+$/, '');

  const inviteUrl =
    togetherSpace && inviteIsUsable
      ? `${inviteOrigin}/?space=${encodeURIComponent(
          togetherSpace.id
        )}&code=${encodeURIComponent(togetherSpace.inviteCode)}`
      : '';

  const copyInviteLink = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      triggerHaptic('selection');
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      flashNotice('Copy manually from the invite box below.');
    }
  };

  const shareInviteLink = async () => {
    if (!inviteUrl || !togetherSpace) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Join "${togetherSpace.name}" on Stakd`,
          text: `Track shared expenses together in "${togetherSpace.name}" on Stakd.`,
          url: inviteUrl,
        });
        return;
      } catch (err) {
        if ((err as {name?: string})?.name === 'AbortError') return;
      }
    }
    await copyInviteLink();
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
    <div data-settings-view className="w-full max-w-3xl mx-auto space-y-4 sm:space-y-6 pb-8">
      <div>
        <h1 className="font-display text-[22px] sm:text-3xl font-bold tracking-tight text-[#111820] dark:text-[#F2F2F3]">
          Settings
        </h1>
        <p className="mt-0.5 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9A9AA3]">
          Spaces, alerts, and preferences
        </p>
      </div>

      {/* 3-Tab Segmented Header */}
      <div
        role="tablist"
        aria-label="Settings sections"
        data-tour="settings-tabs"
        className="grid grid-cols-3 gap-1 rounded-full surface-recessed filter-track-compact p-1 h-11 items-stretch"
      >
        <button
          type="button"
          role="tab"
          aria-selected={settingsTab === 'spaces'}
          onClick={() => {
            if (settingsTab !== 'spaces') triggerHaptic('selection');
            setSettingsTab('spaces');
          }}
          className={`relative h-full w-full inline-flex items-center justify-center rounded-full px-2 text-[13px] font-semibold leading-none transition-colors duration-150 ${
            settingsTab === 'spaces'
              ? 'seg-pill-active'
              : 'text-[#4E5D6C] dark:text-[#9A9AA3] hover:text-[#111820] dark:hover:text-[#F4F4F6]'
          }`}
        >
          <span className="relative z-10 inline-flex items-center justify-center gap-1.5 sm:gap-2">
            <Users className="hidden min-[360px]:inline h-3.5 w-3.5 shrink-0" />
            <span className="tabular-nums whitespace-nowrap">
              <span className="min-[480px]:hidden">Spaces</span>
              <span className="hidden min-[480px]:inline">Shared Spaces</span>
              {spaces.length > 0 ? ` (${spaces.length})` : ''}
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
          className={`relative h-full w-full inline-flex items-center justify-center rounded-full px-2 text-[13px] font-semibold leading-none transition-colors duration-150 ${
            settingsTab === 'personal'
              ? 'seg-pill-active'
              : 'text-[#4E5D6C] dark:text-[#9A9AA3] hover:text-[#111820] dark:hover:text-[#F4F4F6]'
          }`}
        >
          <span className="relative z-10 inline-flex items-center justify-center gap-1.5 sm:gap-2">
            <User className="hidden min-[360px]:inline h-3.5 w-3.5 shrink-0" />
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
          className={`relative h-full w-full inline-flex items-center justify-center rounded-full px-2 text-[13px] font-semibold leading-none transition-colors duration-150 ${
            settingsTab === 'tutorial'
              ? 'seg-pill-active'
              : 'text-[#4E5D6C] dark:text-[#9A9AA3] hover:text-[#111820] dark:hover:text-[#F4F4F6]'
          }`}
        >
          <span className="relative z-10 inline-flex items-center justify-center gap-1.5 sm:gap-2">
            <Compass className="hidden min-[360px]:inline h-3.5 w-3.5 shrink-0" />
            <span>Tutorial</span>
          </span>
        </button>
      </div>

      {settingsTab === 'spaces' ? (
        <div className="space-y-4">
          {/* Active Space Switcher List */}
          {spaces.length > 0 && (
            <section className="surface-card rounded-[24px] sm:rounded-[28px] p-4 sm:p-5 space-y-3">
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
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    void setActiveSpace('mine');
                    toast('Switched to Personal (Just Me)');
                  }}
                  className={`no-press flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
                    !togetherSpace
                      ? 'border-brand-ink bg-[#E6E6FA] dark:bg-[#21203B]'
                      : 'border-[#111820]/[0.07] dark:border-white/[0.07] hover:bg-[#F8F7FC] dark:hover:bg-[#2A2B2E]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                      Personal (Just Me)
                    </p>
                    <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                      Personal accounts, budgets &amp; activity only
                    </p>
                  </div>
                  {!togetherSpace && (
                    <span className="shrink-0 text-xs font-semibold text-brand-ink">Active</span>
                  )}
                </button>

                {spaces.map((sp) => {
                  const active = Boolean(togetherSpace && sp.id === activeSpaceId);
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        void setActiveSpace(sp.id);
                        toast(`Switched to ${sp.name}`);
                      }}
                      className={`no-press flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
                        active
                          ? 'border-brand-ink bg-[#E6E6FA] dark:bg-[#21203B]'
                          : 'border-[#111820]/[0.07] dark:border-white/[0.07] hover:bg-[#F8F7FC] dark:hover:bg-[#2A2B2E]'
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
            <section className="surface-card rounded-[24px] sm:rounded-[28px] p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-3">
                <div className="flex-1 min-w-0">
                  {renamingSpace ? (
                    <form onSubmit={handleRenameSubmit} className="animate-origin-left flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <input
                        type="text"
                        maxLength={LIMITS.SPACE_NAME_MAX}
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        className="flex-1 min-w-[160px] min-h-[44px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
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
                    <div className="flex items-start gap-2">
                      <h2
                        title={togetherSpace.name}
                        className="text-base sm:text-lg font-semibold leading-snug text-[#111820] dark:text-[#F1F5F9] whitespace-normal break-words"
                      >
                        {togetherSpace.name}
                      </h2>
                      {isOwnerOfActiveSpace && (
                        <button
                          type="button"
                          onClick={() => setRenamingSpace(true)}
                          aria-label="Rename space"
                          className="-mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#738291] dark:text-[#6E7E8F] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                  <p className="mt-0.5 tabular-nums text-xs text-[#738291] dark:text-[#6E7E8F]">
                    {sharedAccounts.length} shared {sharedAccounts.length === 1 ? 'account' : 'accounts'} ·{' '}
                    {sharedTransactions.length} shared {sharedTransactions.length === 1 ? 'transaction' : 'transactions'}
                  </p>
                </div>

                <div className="hidden sm:flex items-center shrink-0">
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
                        className="min-h-[36px] rounded-xl bg-[#C84050] px-3 text-xs font-medium text-white hover:bg-[#B23645] transition whitespace-nowrap"
                      >
                        Confirm Leave
                      </button>
                      <button
                        type="button"
                        disabled={busyAction === 'space'}
                        onClick={() => setConfirmLeaveSpace(false)}
                        className="min-h-[36px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-3 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busyAction === 'space'}
                      onClick={() => setConfirmLeaveSpace(true)}
                      className="min-h-[36px] shrink-0 rounded-xl px-3 text-xs font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
                    >
                      Leave Space
                    </button>
                  )}
                </div>
              </div>

              {/* Members list */}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">
                  Members ({spaceMembers.length} / {LIMITS.MAX_SPACE_MEMBERS})
                </p>
                <div className="divide-y divide-[#111820]/[0.06] dark:divide-white/[0.06] rounded-2xl border border-[#111820]/[0.06] dark:border-white/[0.06] overflow-hidden">
                  {spaceMembers.map((m) => (
                    <div
                      key={m.uid}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-[#F8F7FC] dark:bg-[var(--surface-input)]"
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

              {/* Invite Link Share Card with Accurate Expiration, Copy, Share, Regenerate & Revoke */}
              {spaceMembers.length < LIMITS.MAX_SPACE_MEMBERS && (
                <div
                  data-space-invite-card
                  className="rounded-2xl bg-[#F8F7FC] dark:bg-[#101013] border border-[#15102A]/[0.08] dark:border-white/[0.08] p-3.5 sm:p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold text-[#1E1D26] dark:text-[#F4F4F6]">
                        Invite Link for {togetherSpace.name}
                      </p>
                      <p className="mt-0.5 text-xs text-[#6E6C7A] dark:text-[#9A9AA3]">
                        {inviteIsRevoked
                          ? 'This invite link is disabled. Generate a fresh link whenever you want to invite someone.'
                          : inviteIsExpired
                            ? 'This invite link has expired. Regenerate a new link to invite members.'
                            : 'Share this link so members can join this space. Your personal accounts always stay private.'}
                      </p>
                    </div>
                    <span
                      data-invite-status-pill
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                        inviteIsRevoked || inviteIsExpired
                          ? 'bg-[#FCEEEF] dark:bg-[#32171D] text-[#C84050] dark:text-[#F87D8A]'
                          : togetherSpace.inviteExpiresAt
                            ? 'bg-accent text-brand-ink'
                            : 'bg-[#EAF5F0] dark:bg-[#132C23] text-[#1F7A5A] dark:text-[#4ADEA8]'
                      }`}
                    >
                      <Clock className="h-3 w-3 shrink-0" />
                      {inviteIsRevoked
                        ? 'Revoked'
                        : inviteIsExpired
                          ? 'Expired'
                          : togetherSpace.inviteExpiresAt
                            ? `Expires ${formatAppDate(togetherSpace.inviteExpiresAt.slice(0, 10), {
                                format: dateFormat,
                              })}`
                            : 'Never expires'}
                    </span>
                  </div>

                  {inviteIsUsable && (
                    <div className="rounded-xl border border-[#15102A]/[0.09] dark:border-white/[0.09] bg-white dark:bg-[var(--surface-card)] p-2.5 space-y-2.5">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          aria-label="Space invite link"
                          value={inviteUrl}
                          onFocus={(e) => e.currentTarget.select()}
                          className="w-full min-w-0 bg-transparent px-1.5 font-mono text-xs text-[#1E1D26] dark:text-[#E5E5EC] focus:outline-none truncate"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#15102A]/[0.06] dark:border-white/[0.07]">
                        <button
                          type="button"
                          data-copy-invite-btn
                          onClick={copyInviteLink}
                          className="btn-primary relative inline-flex min-h-[38px] flex-1 sm:flex-none min-w-[116px] items-center justify-center rounded-xl px-4 text-xs font-semibold"
                        >
                          <span className="btn-label-stack">
                            <span data-hidden={copiedLink ? 'true' : undefined}>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy Link</span>
                            </span>
                            <span data-hidden={!copiedLink ? 'true' : undefined}>
                              <Check className="h-3.5 w-3.5" />
                              <span>Copied</span>
                            </span>
                          </span>
                        </button>
                        <button
                          type="button"
                          data-share-invite-btn
                          onClick={() => void shareInviteLink()}
                          className="inline-flex min-h-[38px] flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-xl border border-[#15102A]/[0.09] dark:border-white/[0.1] bg-[#F8F8FC] dark:bg-[var(--surface-elevated)] px-3.5 text-xs font-semibold text-[#1E1D26] dark:text-[#F4F4F6] hover:border-brand-ink/40 transition"
                        >
                          <Share className="h-3.5 w-3.5 text-brand-ink" />
                          <span>Share</span>
                        </button>
                        <span className="ml-auto hidden sm:inline tabular-nums text-[11px] text-[#6E6C7A] dark:text-[#9A9AA3]">
                          Code: <strong className="font-mono font-semibold text-[#1E1D26] dark:text-[#F4F4F6]">{togetherSpace.inviteCode}</strong>
                        </span>
                      </div>
                    </div>
                  )}

                  {isOwnerOfActiveSpace && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-medium text-[#6E6C7A] dark:text-[#9A9AA3]">
                          Link Expiry
                        </span>
                        <div className="w-40">
                          <SelectDropdown
                            ariaLabel="Invite link expiration"
                            value={manageInviteExpiry}
                            onChange={(val) => {
                              const next = val as InviteExpiryPreset;
                              setManageInviteExpiry(next);
                              void handleRegenerateInvite(next);
                            }}
                            options={[
                              {value: '24h', label: 'Expires in 24 hours'},
                              {value: '7d', label: 'Expires in 7 days'},
                              {value: '30d', label: 'Expires in 30 days'},
                              {value: 'never', label: 'Never expires'},
                            ]}
                            menuMinWidth={180}
                            className="min-h-[34px] text-xs"
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          data-regenerate-invite-btn
                          disabled={busyAction === 'invite'}
                          onClick={() => void handleRegenerateInvite()}
                          className="min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-[#4E5D6C] dark:text-[#9A9AA3] hover:bg-white dark:hover:bg-[#1B1B20] hover:text-brand-ink disabled:opacity-50 transition"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>{inviteIsRevoked ? 'Generate Link' : 'Regenerate'}</span>
                        </button>
                        {!inviteIsRevoked && (
                          <button
                            type="button"
                            data-revoke-invite-btn
                            disabled={busyAction === 'invite'}
                            onClick={() => void handleRevokeInvite()}
                            className="min-h-[34px] inline-flex items-center justify-center gap-1 rounded-xl px-2.5 text-xs font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] disabled:opacity-50 transition"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Revoke</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {inviteIsUsable && (
                    <p className="sm:hidden tabular-nums text-[11px] text-[#6E6C7A] dark:text-[#9A9AA3] flex flex-wrap items-center gap-x-1.5">
                      <span className="break-all">Space ID: {togetherSpace.id}</span>
                      <span>·</span>
                      <span className="whitespace-nowrap">Invite Code: {togetherSpace.inviteCode}</span>
                    </p>
                  )}
                </div>
              )}

              {/* Mobile Leave Space footer row (keeps space title untruncated on 360px phones) */}
              <div className="sm:hidden pt-2.5 border-t border-[#15102A]/[0.06] dark:border-white/[0.07] flex items-center justify-end gap-2">
                {confirmLeaveSpace ? (
                  <>
                    <button
                      type="button"
                      disabled={busyAction === 'space'}
                      onClick={() => setConfirmLeaveSpace(false)}
                      className="min-h-[36px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-3 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]"
                    >
                      Cancel
                    </button>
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
                      className="min-h-[36px] rounded-xl bg-[#C84050] px-3 text-xs font-medium text-white hover:bg-[#B23645] transition whitespace-nowrap"
                    >
                      Confirm Leave
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={busyAction === 'space'}
                    onClick={() => setConfirmLeaveSpace(true)}
                    className="min-h-[36px] rounded-xl px-3 text-xs font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
                  >
                    Leave Space
                  </button>
                )}
              </div>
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
                className="rounded-2xl bg-[#F1F0F6]/80 dark:bg-[var(--surface-input)] border border-[#111820]/[0.05] dark:border-white/[0.06] p-4 space-y-3"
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
                  className="w-full min-h-[42px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-3.5 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
                <SelectDropdown
                  ariaLabel="New space invite expiration"
                  value={createInviteExpiry}
                  onChange={(val) => setCreateInviteExpiry(val as InviteExpiryPreset)}
                  options={[
                    {value: '24h', label: 'Invite expires in 24 hours'},
                    {value: '7d', label: 'Invite expires in 7 days (default)'},
                    {value: '30d', label: 'Invite expires in 30 days'},
                    {value: 'never', label: 'Invite never expires'},
                  ]}
                  className="min-h-[40px] text-xs"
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
                className="rounded-2xl bg-[#F1F0F6]/80 dark:bg-[var(--surface-input)] border border-[#111820]/[0.05] dark:border-white/[0.06] p-4 space-y-3"
              >
                <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  Join with an Invite
                </p>
                <input
                  type="text"
                  maxLength={500}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="go"
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value)}
                  placeholder="Paste invite link or Space ID"
                  className="w-full min-h-[42px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-3.5 text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={12}
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="go"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="Manual Code (Optional)"
                    className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-3 tabular-nums text-xs uppercase text-[#111820] dark:text-[#F4F4F6] placeholder:normal-case placeholder:text-[#738291] dark:placeholder:text-[#8E8E98] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                  />
                  <button
                    type="submit"
                    disabled={busyAction === 'space' || !joinInput.trim()}
                    className="btn-primary shrink-0 min-h-[42px] rounded-xl px-4 text-xs font-semibold transition"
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
        <div className="space-y-3 sm:space-y-4">
          {/* PWA Install Card (renders only when install prompt is available) */}
          <PWAInstallButton variant="card" />

          {/* 1. Profile & Display */}
          <SettingsAccordionCard
            id="profile"
            title="Profile & Appearance"
            subtitle={`${profile?.displayName || 'Workspace'} · ${currency} · ${formatAppDate(
              getTodayISO(),
              {format: dateFormat}
            )}`}
            icon={User}
            open={openPersonalSection === 'profile'}
            onToggle={togglePersonalSection}
          >
            <form
              onSubmit={handleSaveName}
              className="pb-3.5 border-b border-[#111820]/[0.06] dark:border-white/[0.06] space-y-1.5"
            >
              <div>
                <label
                  htmlFor="settings-display-name"
                  className="block text-xs font-medium text-[#111820] dark:text-[#F1F5F9]"
                >
                  Display Name
                </label>
                <p className="text-[11px] text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Shown in your greeting and shared spaces
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="settings-display-name"
                  type="text"
                  maxLength={LIMITS.DISPLAY_NAME_MAX}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Enter the name to use"
                  className="flex-1 min-w-0 h-10 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 text-[16px] sm:text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
                <button
                  type="submit"
                  disabled={
                    busyAction === 'name' ||
                    !displayName.trim() ||
                    (profile?.nameConfirmed !== false &&
                      displayName.trim() === (profile?.displayName || '').trim())
                  }
                  className="btn-primary h-10 min-h-0 shrink-0 rounded-xl px-4 text-xs font-semibold whitespace-nowrap inline-flex items-center justify-center"
                >
                  <span className="btn-label-stack">
                    <span data-hidden={busyAction === 'name' ? 'true' : undefined}>Save</span>
                    <span data-hidden={busyAction !== 'name' ? 'true' : undefined}>Saving…</span>
                  </span>
                </button>
              </div>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#111820] dark:text-[#F4F4F6]">Appearance</p>
                <p className="text-[11px] text-[#4E5D6C] dark:text-[#9A9AA3]">
                  {themePreference === 'system'
                    ? `Matches device (${theme === 'dark' ? 'Matte Black' : 'Cool Soft'})`
                    : 'Light or dark'}
                </p>
              </div>
              <div
                data-appearance-control
                className="relative grid grid-cols-3 rounded-xl surface-recessed filter-track-compact p-0.5 h-8 w-52 shrink-0"
              >
                {(
                  [
                    {key: 'light', label: 'Light', Icon: Sun},
                    {key: 'system', label: 'System', Icon: Monitor},
                    {key: 'dark', label: 'Dark', Icon: Moon},
                  ] as const
                ).map(({key, label, Icon}) => (
                  <button
                    key={key}
                    type="button"
                    data-appearance-option={key}
                    aria-pressed={themePreference === key}
                    onClick={() => {
                      if (themePreference !== key) triggerHaptic('selection');
                      updatePreferences({theme: key});
                    }}
                    className="no-press relative h-7 min-h-0 inline-flex items-center justify-center rounded-[10px] text-xs font-medium text-[#4E5D6C] hover:text-[#1E1D26] dark:text-[#9A9AA3] dark:hover:text-[#E5E3F5] transition-colors duration-150"
                  >
                    <span className="inline-flex items-center justify-center gap-1">
                      <Icon className="h-3 w-3" />
                      {label}
                    </span>
                  </button>
                ))}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0.5 grid grid-cols-3 rounded-[10px] bg-white text-[#1E1D26] shadow-xs dark:bg-[rgba(150,135,226,0.20)] dark:text-[#DDD6FE] dark:shadow-none"
                  style={{
                    clipPath:
                      themePreference === 'light'
                        ? 'inset(0 66.667% 0 0 round 10px)'
                        : themePreference === 'system'
                          ? 'inset(0 33.333% 0 33.333% round 10px)'
                          : 'inset(0 0 0 66.667% round 10px)',
                    transition: prefersReduced
                      ? 'none'
                      : 'clip-path 180ms var(--ease-out)',
                  }}
                >
                  {(
                    [
                      {key: 'light', label: 'Light', Icon: Sun},
                      {key: 'system', label: 'System', Icon: Monitor},
                      {key: 'dark', label: 'Dark', Icon: Moon},
                    ] as const
                  ).map(({key, label, Icon}) => (
                    <span
                      key={key}
                      className="h-7 inline-flex items-center justify-center gap-1 rounded-[10px] text-xs font-medium"
                    >
                      <Icon className="h-3 w-3" />
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Cashflow Colors (Blue & Coral default vs Teal & Coral) */}
            <div
              data-cashflow-colors-section
              className="pt-3.5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#111820] dark:text-[#F4F4F6]">
                  Cashflow Colors
                </p>
                <p className="text-[11px] text-[#4E5D6C] dark:text-[#9A9AA3]">
                  Income, expenses &amp; charts
                </p>
              </div>
              <div
                role="group"
                aria-label="Cashflow Colors"
                className="relative grid grid-cols-2 rounded-xl surface-recessed filter-track-compact p-0.5 h-8 w-56 shrink-0"
              >
                {(
                  [
                    {
                      key: 'blue-coral' as CashflowPalette,
                      label: 'Blue & Coral',
                      posDot: 'bg-[#2563EB] dark:bg-[#60A5FA]',
                      negDot: 'bg-[#DC4C4C] dark:bg-[#FB7185]',
                    },
                    {
                      key: 'teal-coral' as CashflowPalette,
                      label: 'Teal & Coral',
                      posDot: 'bg-[#0F766E] dark:bg-[#2DD4BF]',
                      negDot: 'bg-[#DC4C4C] dark:bg-[#FB7185]',
                    },
                  ] as const
                ).map((opt) => {
                  const selected = cashflowPalette === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      data-cashflow-palette-option={opt.key}
                      aria-pressed={selected}
                      onClick={() => {
                        if (!selected) triggerHaptic('selection');
                        setCashflowPalette(opt.key);
                      }}
                      className="no-press relative h-7 min-h-0 inline-flex items-center justify-center rounded-[10px] px-2 text-xs font-medium text-[#4E5D6C] hover:text-[#1E1D26] dark:text-[#9A9AA3] dark:hover:text-[#E5E3F5] transition-colors duration-150"
                    >
                      <span className="inline-flex items-center justify-center gap-1 whitespace-nowrap">
                        <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                          <span className={`h-2 w-2 rounded-full ${opt.posDot}`} />
                          <span className={`h-2 w-2 rounded-full ${opt.negDot}`} />
                        </span>
                        <span>{opt.label}</span>
                      </span>
                    </button>
                  );
                })}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0.5 grid grid-cols-2 rounded-[10px] bg-white text-[#1E1D26] shadow-xs dark:bg-[rgba(150,135,226,0.20)] dark:text-[#DDD6FE] dark:shadow-none"
                  style={{
                    clipPath:
                      cashflowPalette === 'blue-coral'
                        ? 'inset(0 50% 0 0 round 10px)'
                        : 'inset(0 0 0 50% round 10px)',
                    transition: prefersReduced
                      ? 'none'
                      : 'clip-path 180ms var(--ease-out)',
                  }}
                >
                  {(
                    [
                      {
                        key: 'blue-coral' as CashflowPalette,
                        label: 'Blue & Coral',
                        posDot: 'bg-[#2563EB] dark:bg-[#60A5FA]',
                        negDot: 'bg-[#DC4C4C] dark:bg-[#FB7185]',
                      },
                      {
                        key: 'teal-coral' as CashflowPalette,
                        label: 'Teal & Coral',
                        posDot: 'bg-[#0F766E] dark:bg-[#2DD4BF]',
                        negDot: 'bg-[#DC4C4C] dark:bg-[#FB7185]',
                      },
                    ] as const
                  ).map((opt) => (
                    <span
                      key={opt.key}
                      className="h-7 inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-[10px] px-2 text-xs font-medium"
                    >
                      <span className="inline-flex items-center gap-0.5">
                        <span className={`h-2 w-2 rounded-full ${opt.posDot}`} />
                        <span className={`h-2 w-2 rounded-full ${opt.negDot}`} />
                      </span>
                      <span>{opt.label}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                  Base Display Currency
                </p>
                <p className="text-[11px] sm:text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Converts accounts and transactions across 160+ currencies
                </p>
              </div>
              <CurrencyPicker
                ariaLabel="Base Display Currency"
                value={currency}
                onChange={handleCurrencyChange}
                align="right"
                className="min-h-[40px] sm:min-h-[44px] w-full sm:w-64 shrink-0"
              />
            </div>

            {/* Changeable Date Format Selector (App-Wide) */}
            <div
              data-date-format-section
              className="pt-4 border-t border-[#111820]/[0.06] dark:border-white/[0.06] space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs sm:text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                    Date Format
                  </p>
                  <p className="text-[11px] sm:text-xs text-[#4E5D6C] dark:text-[#9A9AA3]">
                    Updates dates immediately across Overview, Activity, Bills &amp; Routines, Stats, Portfolio &amp; exports
                  </p>
                </div>
                <span className="rounded-full bg-[#EFEBFD] dark:bg-[#241B47] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-brand-ink">
                  Today: {formatAppDate(getTodayISO(), {format: dateFormat})}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DATE_FORMAT_OPTIONS.map((opt) => {
                  const selected = dateFormat === opt.key;
                  const liveSample = formatAppDate(getTodayISO(), {format: opt.key});
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      data-date-format-option={opt.key}
                      aria-pressed={selected}
                      onClick={() => {
                        triggerHaptic('selection');
                        void updatePreferences({dateFormat: opt.key as DateFormatPreference});
                        flashNotice(`Date format set to ${opt.label} (${liveSample}).`);
                      }}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                        selected
                          ? 'border-brand-ink bg-[#EFEBFD]/85 dark:bg-[#241B47]/85'
                          : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] hover:border-brand-ink/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9] truncate">
                          {opt.label}
                        </p>
                        <p className="mt-0.5 text-[11px] tabular-nums text-[#738291] dark:text-[#8E9EAE]">
                          {liveSample}
                        </p>
                      </div>
                      {selected && <Check className="h-4 w-4 shrink-0 text-brand-ink" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-[#111820]/[0.06] dark:border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                role="switch"
                aria-checked={privacyMode}
                aria-label="Toggle Privacy Mode"
                onClick={() => {
                  triggerHaptic('selection');
                  void togglePrivacyMode();
                }}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#101013] px-3.5 py-2.5 text-left hover:border-brand-ink/40 transition"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="shrink-0 text-brand-ink">
                    {privacyMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#111820] dark:text-[#F4F4F6]">
                      Privacy Mode
                    </p>
                    <p className="text-[11px] text-[#738291] dark:text-[#9A9AA3] truncate">
                      {privacyMode ? 'Balances masked as ••••' : 'Balances visible'}
                    </p>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    privacyMode
                      ? 'bg-[#6355D8] dark:bg-[#D5CFFF]'
                      : 'bg-[#D5D3E3] dark:bg-[#2E2E36]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white dark:bg-[var(--surface-card)] shadow-xs transition-transform duration-150 ease-[var(--ease-out)] ${
                      privacyMode ? 'translate-x-4.5' : 'translate-x-0.5'
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={hapticsEnabled}
                aria-label="Toggle haptic feedback"
                onClick={handleToggleHaptics}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#101013] px-3.5 py-2.5 text-left hover:border-brand-ink/40 transition"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="shrink-0 text-brand-ink">
                    {hapticsEnabled ? <Vibrate className="h-4 w-4" /> : <VibrateOff className="h-4 w-4 text-[#738291] dark:text-[#9A9AA3]" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#111820] dark:text-[#F4F4F6]">
                      Haptics
                    </p>
                    <p className="text-[11px] text-[#738291] dark:text-[#9A9AA3] truncate">
                      {!hapticsSupported
                        ? 'Not supported here'
                        : hapticsEnabled
                          ? 'Subtle tap feedback on'
                          : 'Tap feedback off'}
                    </p>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    hapticsEnabled
                      ? 'bg-[#6355D8] dark:bg-[#D5CFFF]'
                      : 'bg-[#D5D3E3] dark:bg-[#2E2E36]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white dark:bg-[var(--surface-card)] shadow-xs transition-transform duration-150 ease-[var(--ease-out)] ${
                      hapticsEnabled ? 'translate-x-4.5' : 'translate-x-0.5'
                    }`}
                  />
                </span>
              </button>
            </div>
          </SettingsAccordionCard>

          {/* 2. Notifications & Outside-App Push */}
          <SettingsAccordionCard
            id="notifications"
            title="Notifications & Device Push"
            subtitle={
              pushStatus?.needsIosHomeScreen
                ? 'Add to Home Screen on iPhone for outside-app alerts'
                : dailyReminder.enabled
                  ? `Daily check-in at ${formatReminderTime(dailyReminder.reminderHour, dailyReminder.reminderMinute)} · ${enabledNotifCount}/5 alerts on`
                  : pushStatus?.permission === 'granted' && notifPrefs.pushEnabled
                    ? `Outside-app alerts active · ${enabledNotifCount}/5 reminder types on`
                    : `In-app Bell active · ${enabledNotifCount}/5 reminder types on`
            }
            icon={
              dailyReminder.enabled || (pushStatus?.permission === 'granted' && notifPrefs.pushEnabled)
                ? BellRing
                : Bell
            }
            badge={
              pushStatus?.needsIosHomeScreen
                ? 'iPhone Setup'
                : dailyReminder.enabled
                  ? formatReminderTime(dailyReminder.reminderHour, dailyReminder.reminderMinute)
                  : pushStatus?.permission === 'granted' && notifPrefs.pushEnabled
                    ? 'Push On'
                    : undefined
            }
            badgeTone={
              dailyReminder.enabled || (pushStatus?.permission === 'granted' && notifPrefs.pushEnabled)
                ? 'success'
                : pushStatus?.needsIosHomeScreen
                  ? 'brand'
                  : 'muted'
            }
            open={openPersonalSection === 'notifications'}
            onToggle={togglePersonalSection}
          >
            {/* Smart Daily Log Reminder */}
            <div
              data-daily-reminder-card
              className="rounded-xl border border-[#111820]/[0.07] dark:border-[var(--border-subtle)] bg-[#F8F7FC] dark:bg-[var(--surface-recessed)] p-3.5 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent text-brand-ink">
                    <Clock className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                      Daily log reminder
                    </p>
                    <p className="mt-0.5 text-[11px] sm:text-xs text-[#4E5D6C] dark:text-[#9A9AA3] leading-relaxed">
                      Gentle nudge if you haven&apos;t logged anything yet today
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  data-daily-reminder-toggle
                  aria-label="Daily log reminder"
                  aria-checked={dailyReminder.enabled}
                  disabled={
                    dailyReminderBusy ||
                    Boolean(pushStatus?.needsIosHomeScreen) ||
                    pushStatus?.permission === 'denied'
                  }
                  onClick={() => void handleToggleDailyReminder()}
                  className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center justify-start rounded-full p-0.5 transition-colors duration-200 disabled:opacity-45 ${
                    dailyReminder.enabled ? 'bg-brand-track' : 'bg-[#D2CFE0] dark:bg-[#2A2A30]'
                  }`}
                >
                  <span
                    className={`h-4 w-4 rounded-full bg-white dark:bg-[#0C0C0E] shadow-xs transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                      dailyReminder.enabled ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {pushStatus?.needsIosHomeScreen ? (
                <p className="rounded-xl bg-[#EFEBFD]/70 dark:bg-[#1E1A30] px-3 py-2 text-[11px] text-[#3B2A85] dark:text-[#D5C9FF] leading-relaxed">
                  Add Stakd to your Home Screen first to turn on iPhone reminders
                </p>
              ) : (
                <>
                  <div className="space-y-2.5 pt-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                        Daily check-ins
                      </p>
                      <div
                        role="group"
                        aria-label="Daily reminder frequency"
                        className="inline-flex h-9 items-stretch rounded-full surface-recessed p-1 gap-0.5"
                      >
                        {([1, 2, 3] as ReminderFrequency[]).map((freq) => {
                          const currentCount = normalizeReminderSlots(dailyReminder).length;
                          const active = currentCount === freq;
                          return (
                            <button
                              key={freq}
                              type="button"
                              aria-pressed={active}
                              onClick={() => void handleChangeDailyReminderFrequency(freq)}
                              className={`h-full min-w-[34px] px-2.5 rounded-full text-xs font-semibold leading-none transition-colors ${
                                active
                                  ? 'seg-pill-active'
                                  : 'text-[#4E5D6C] dark:text-[#9A9AA3]'
                              }`}
                            >
                              {freq}×
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {(() => {
                      const activeSlots = normalizeReminderSlots(dailyReminder);
                      const slotLabels = ['1st check-in', '2nd check-in', '3rd check-in'];
                      return (
                        <div className="space-y-2">
                          {activeSlots.map((slot, slotIdx) => (
                            <div
                              key={slotIdx}
                              className="flex items-center justify-between gap-2.5"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                                  {activeSlots.length === 1
                                    ? 'Reminder time'
                                    : slotLabels[slotIdx] ?? `Check-in ${slotIdx + 1}`}
                                </p>
                                {slotIdx === activeSlots.length - 1 && (
                                  <p className="text-[11px] text-[#738291] dark:text-[#8E9EAE] truncate">
                                    {dailyReminder.timezone} · Skips if logged today
                                  </p>
                                )}
                              </div>
                              <div className="w-[126px] shrink-0">
                                <SelectDropdown
                                  value={toReminderSlotValue(slot.hour, slot.minute)}
                                  onChange={(val) =>
                                    void handleChangeDailyReminderTime(val, slotIdx)
                                  }
                                  options={REMINDER_TIME_OPTIONS}
                                  ariaLabel={
                                    activeSlots.length === 1
                                      ? 'Daily log reminder time'
                                      : `Daily check-in ${slotIdx + 1} time`
                                  }
                                  align="right"
                                  className="h-9 min-h-0 text-xs"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>

                  {pushStatus?.permission === 'denied' && (
                    <p className="rounded-xl bg-[#FCEEEF] dark:bg-[#2D161C] px-3 py-2 text-[11px] text-[#B43848] dark:text-[#FCA5B0] leading-relaxed">
                      Notifications are blocked in your browser or iOS Settings. Allow Notifications for Stakd there to turn this on.
                    </p>
                  )}

                  {import.meta.env.DEV && pushStatus && !pushStatus.hasVapidKey && (
                    <p className="rounded-xl border border-dashed border-[#D6D2EA] dark:border-white/[0.12] px-3 py-2 text-[11px] text-[#6E6C7A] dark:text-[#9A9AA3] leading-relaxed">
                      Dev hint: add <code className="font-mono text-[10px]">VITE_VAPID_PUBLIC_KEY</code> in{' '}
                      <code className="font-mono text-[10px]">.env</code> to enable background server push while closed.
                    </p>
                  )}

                  {dailyReminder.enabled && (
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <button
                        type="button"
                        data-daily-reminder-preview
                        onClick={() => void handleSendDailyReminderPreview()}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-white/[0.12] bg-white dark:bg-[var(--surface-card)] px-3 text-xs font-medium text-brand-ink hover:bg-accent/60 transition"
                      >
                        <BellRing className="h-3.5 w-3.5" />
                        Send test preview
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Device Push Status Card */}
            <div className="rounded-xl border border-[#DDD5FE] dark:border-[#372B63] bg-[#F7F4FF] dark:bg-[#181230] p-3.5 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EFEBFD] dark:bg-[#241B47] text-brand-ink">
                  <Smartphone className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                    Lock-Screen &amp; Outside-App Alerts
                  </p>
                  <p className="mt-0.5 text-[11px] sm:text-xs text-[#4E5D6C] dark:text-[#B4ACC9] leading-relaxed">
                    {pushStatus?.needsIosHomeScreen
                      ? 'Apple requires web apps to live on your Home Screen before sending outside-app alerts. In Safari, tap Share → Add to Home Screen, then reopen Stakd from that icon.'
                      : pushStatus?.permission === 'granted' && notifPrefs.pushEnabled
                        ? pushStatus.subscribed
                          ? 'Connected for device alerts and scheduled background Web Push reminders.'
                          : 'Device alerts are allowed! Scheduled push while closed activates once VAPID push keys are added to your host.'
                        : pushStatus?.permission === 'denied'
                          ? 'Alerts are currently blocked in your browser or iOS Settings. Re-allow Notifications for Stakd there first.'
                          : 'Get bill due reminders, twice-monthly loan alerts, and auto-deduct notices right on your phone.'}
                  </p>
                </div>
              </div>

              {!pushStatus?.needsIosHomeScreen && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {pushStatus?.permission === 'granted' && notifPrefs.pushEnabled ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleSendTestAlert()}
                        className="btn-primary min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
                      >
                        <BellRing className="h-3.5 w-3.5" />
                        Send Test Alert
                      </button>
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={() => void handleDisableDevicePush()}
                        className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-[#342A57] bg-white dark:bg-[#141026] px-3 text-xs font-medium text-[#4E5D6C] dark:text-[#B4ACC9] disabled:opacity-50"
                      >
                        <BellOff className="h-3.5 w-3.5" />
                        {pushBusy ? 'Pausing…' : 'Pause Device Alerts'}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={pushBusy || pushStatus?.permission === 'denied'}
                      onClick={() => void handleEnableDevicePush()}
                      className="btn-primary min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-50"
                    >
                      <BellRing className="h-3.5 w-3.5" />
                      {pushBusy ? 'Enabling…' : 'Enable Device Alerts'}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Individual Reminder Toggles */}
            <div className="divide-y divide-[#111820]/[0.06] dark:divide-white/[0.06] rounded-2xl border border-[#111820]/[0.06] dark:border-white/[0.06] overflow-hidden">
              {(
                [
                  {
                    key: 'billsDue',
                    label: 'Scheduled bills due soon',
                    desc: 'Reminders 3 days before and on bill due dates',
                  },
                  {
                    key: 'loansDue',
                    label: 'Loans & credit cards due',
                    desc: 'Includes 1×/mo and 2×/mo loan payment dates',
                  },
                  {
                    key: 'lowBalance',
                    label: 'Low account balance',
                    desc: 'Alerts when an account dips under your threshold',
                  },
                  {
                    key: 'budgetAlerts',
                    label: 'Category budget warnings',
                    desc: 'Flags categories at 90% or over monthly limit',
                  },
                  {
                    key: 'autoDeduct',
                    label: 'Auto-deducted bill notices',
                    desc: 'Shows a quick summary with 1-tap Undo when bills post',
                  },
                ] as const
              ).map((item) => {
                const enabled = notifPrefs[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    onClick={() => handleToggleNotifPref(item.key)}
                    className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-left hover:bg-[#EFEBFD]/50 dark:hover:bg-[#1C1830] transition"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                        {item.label}
                      </p>
                      <p className="text-[11px] text-[#738291] dark:text-[#8E9EAE]">
                        {item.desc}
                      </p>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center justify-start rounded-full p-0.5 transition-colors duration-200 ${
                        enabled ? 'bg-brand-track' : 'bg-[#D2CFE0] dark:bg-[#2A2A30]'
                      }`}
                    >
                      <span
                        className={`h-4 w-4 rounded-full bg-white dark:bg-[#0C0C0E] shadow-xs transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                          enabled ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </SettingsAccordionCard>

          {/* 3. Payday, Routines & Modules */}
          <SettingsAccordionCard
            id="workflow"
            title="Overview Display, Payday & Modules"
            subtitle={`${formatPaydayScheduleLabel(paydaySchedule)} · ${activeModules.length} optional ${
              activeModules.length === 1 ? 'module' : 'modules'
            } on`}
            icon={SlidersHorizontal}
            open={openPersonalSection === 'workflow'}
            onToggle={togglePersonalSection}
          >
            {/* Show Safe to Spend on Home Toggle */}
            <div className="pb-4 border-b border-[#111820]/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                  Show Safe to Spend on Home
                </p>
                <p className="text-[11px] sm:text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Display your payday-adjusted spendable balance inside the Home hero card
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={showSafeToSpend}
                aria-label="Show Safe to Spend on Home"
                onClick={() => {
                  triggerHaptic('selection');
                  void updatePreferences({showSafeToSpend: !showSafeToSpend});
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                  showSafeToSpend ? 'bg-brand-track' : 'bg-[#D2CFE0] dark:bg-[#2A2A30]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-150 ease-[var(--ease-out)] ${
                    showSafeToSpend ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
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
                <div className="flex flex-col gap-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                        Payday Schedule
                      </p>
                      <p className="text-[11px] sm:text-xs text-[#4E5D6C] dark:text-[#9AA8B6] tabular-nums">
                        Powers Safe-to-Spend ({formatPaydayScheduleLabel(paydaySchedule)}) · Next:{' '}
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
                            className={`min-h-[34px] flex-1 sm:flex-initial rounded-xl px-2.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap ${
                              active
                                ? 'bg-white dark:bg-[#2A2B2E] shadow-xs text-[#111820] dark:text-[#F1F5F9]'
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
                        className="min-h-[40px] w-full sm:w-52 tabular-nums"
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
                <div className="pt-4 border-t border-[#111820]/[0.06] dark:border-white/[0.06] space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                        Hours-of-Work Perspective
                      </p>
                      <p className="text-[11px] sm:text-xs text-[#4E5D6C] dark:text-[#9AA8B6] tabular-nums">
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
                          toast('Enter your monthly take-home pay below and click Save.');
                          return;
                        }
                        void updatePreferences({showHoursOfWork: !hoursActive});
                      }}
                      className={`min-h-[38px] w-full sm:w-auto inline-flex items-center justify-between sm:justify-center gap-3 rounded-xl border px-3.5 text-xs font-medium transition shrink-0 ${
                        hoursActive
                          ? 'border-brand-ink/30 bg-[#E6E6FA]/80 dark:bg-[#21203B]/80 text-brand-ink'
                          : 'border-[#E2E0EC] dark:border-white/[0.08] text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" />
                        <span>{hoursActive ? 'Shown' : 'Hidden'}</span>
                      </span>
                      <span
                        aria-hidden="true"
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center justify-start rounded-full p-0.5 transition-colors duration-200 ${
                          hoursActive ? 'bg-brand-track' : 'bg-[#D2CFE0] dark:bg-[#2A2A30]'
                        }`}
                      >
                        <span
                          className={`h-4 w-4 rounded-full bg-white dark:bg-[#0C0C0E] shadow-xs transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                            hoursActive ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </span>
                    </button>
                  </div>

                  <form
                    onSubmit={handleSaveWorkRate}
                    className="grid grid-cols-1 sm:grid-cols-[1fr_130px_auto] gap-2 items-end"
                  >
                    <div>
                      <label
                        htmlFor="settings-monthly-net-income"
                        className="block text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1"
                      >
                        Monthly take-home ({currency})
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
                        className="w-full min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 text-sm font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="settings-work-hours"
                        className="block text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1"
                      >
                        Work hrs / mo
                      </label>
                      <input
                        id="settings-work-hours"
                        type="number"
                        inputMode="numeric"
                        min="1"
                        max="744"
                        value={hoursPerMonthInput}
                        onChange={(e) => setHoursPerMonthInput(e.target.value)}
                        className="w-full min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 text-sm font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingHours}
                      className="btn-primary min-h-[40px] rounded-xl px-4 text-xs font-medium disabled:opacity-50 whitespace-nowrap inline-flex items-center justify-center"
                    >
                      <span className="btn-label-stack">
                        <span data-hidden={savingHours ? 'true' : undefined}>Save Rate</span>
                        <span data-hidden={!savingHours ? 'true' : undefined}>Saving…</span>
                      </span>
                    </button>
                  </form>
                </div>
              );
            })()}

            <div className="pt-4 border-t border-[#111820]/[0.06] dark:border-white/[0.06] grid grid-cols-1 sm:grid-cols-3 gap-2">
              {onOpenManageRoutines && (
                <button
                  type="button"
                  onClick={onOpenManageRoutines}
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-3 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                >
                  <Layers className="h-4 w-4 text-brand-ink shrink-0" />
                  <span className="truncate">Routines ({profile?.routines?.length ?? 0})</span>
                </button>
              )}
              {onOpenPaydaySplit && (
                <button
                  type="button"
                  onClick={onOpenPaydaySplit}
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-3 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                >
                  <Coins className="h-4 w-4 text-brand-ink shrink-0" />
                  <span className="truncate">Payday Split</span>
                </button>
              )}
              {onOpenTrackMore && (
                <button
                  type="button"
                  onClick={onOpenTrackMore}
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-3 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                >
                  <LayoutGrid className="h-4 w-4 text-brand-ink shrink-0" />
                  <span className="truncate">Modules ({activeModules.length})</span>
                </button>
              )}
            </div>
          </SettingsAccordionCard>

          {/* 4. Data & Privacy: Import, Export, Recently Deleted & Danger Zone */}
          <SettingsAccordionCard
            id="data"
            title="Data & Privacy"
            subtitle={`Backup (${exportTransactions.length} entries) · ${
              deletedTransactions.length > 0
                ? `${deletedTransactions.length} recently deleted`
                : 'Recently Deleted empty'
            }`}
            icon={Download}
            open={openPersonalSection === 'data'}
            onToggle={togglePersonalSection}
          >
            {onOpenCsvImport && (
              <div className="surface-recessed rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] flex items-center justify-center shrink-0">
                    <Upload className="h-4 w-4 text-brand-ink" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                      Import Data (CSV)
                    </p>
                    <p className="text-[11px] text-[#4E5D6C] dark:text-[#9AA8B6]">
                      Spendee, Wallet, Money Manager, Cashew, Monarch, YNAB, or bank sheets
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenCsvImport}
                  className="min-h-[38px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-3.5 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5 text-brand-ink" />
                  Import CSV
                </button>
              </div>
            )}

            {/* Date Range & Space Filter for Downloads */}
            <div className="surface-recessed rounded-2xl p-3 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  <Calendar className="h-3.5 w-3.5 text-brand-ink" />
                  Date range &amp; space filter
                </span>
                <span
                  data-export-summary-badge
                  className="rounded-full bg-white dark:bg-[var(--surface-card)] border border-[#15102A]/[0.07] dark:border-white/[0.08] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-brand-ink"
                >
                  {exportTransactions.length}{' '}
                  {exportTransactions.length === 1 ? 'transaction' : 'transactions'} ·{' '}
                  {exportAccounts.length} {exportAccounts.length === 1 ? 'account' : 'accounts'}{' '}
                  matched
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    {id: 'all', label: 'All time'},
                    {id: 'this_month', label: 'This month'},
                    {id: '30d', label: 'Last 30 days'},
                    {id: 'this_year', label: 'This year'},
                    {id: 'custom', label: 'Custom'},
                  ] as const
                ).map((opt) => {
                  const active = exportRangePreset === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-export-preset={opt.id}
                      onClick={() => {
                        triggerHaptic('selection');
                        setExportRangePreset(opt.id);
                      }}
                      className={`min-h-[34px] rounded-xl border px-3 text-xs font-semibold transition ${
                        active
                          ? 'border-brand-ink bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                          : 'border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] text-[#4E5D6C] dark:text-[#9AA8B6]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}

                <SpaceDropdown
                  mode="filter"
                  value={exportSpaceFilter}
                  onChange={setExportSpaceFilter}
                  ariaLabel="Filter export by space"
                  className="min-h-[34px] rounded-xl text-xs"
                />
              </div>

              {exportRangePreset === 'custom' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <div>
                    <label className="block text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1">
                      Start date
                    </label>
                    <DatePicker value={exportStartDate} onChange={setExportStartDate} />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1">
                      End date
                    </label>
                    <DatePicker value={exportEndDate} onChange={setExportEndDate} />
                  </div>
                </div>
              )}
            </div>

            <div className="surface-recessed rounded-2xl p-3 sm:p-4 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="h-4 w-4 text-brand-ink" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                      Combined Export (CSV)
                    </p>
                    <p className="text-[11px] text-[#4E5D6C] dark:text-[#9AA8B6] tabular-nums">
                      {exportTransactions.length} tx ({resolvedExportBounds.label}) · {holdings.length}{' '}
                      {holdings.length === 1 ? 'holding' : 'holdings'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isExportingCsv}
                  onClick={handleExportCombinedCsv}
                  className="btn-primary min-h-[38px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-75 disabled:cursor-wait"
                >
                  <span className="btn-label-stack">
                    <span
                      data-hidden={
                        exportState?.kind === 'combined' && !exportState.done ? undefined : 'true'
                      }
                    >
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Exporting…
                    </span>
                    <span
                      data-hidden={
                        exportState?.kind === 'combined' && exportState.done ? undefined : 'true'
                      }
                    >
                      <Check className="h-3.5 w-3.5" />
                      Exported
                    </span>
                    <span
                      data-hidden={exportState?.kind === 'combined' ? 'true' : undefined}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export CSV
                    </span>
                  </span>
                </button>
              </div>

              <AnimatePresence initial={false}>
                {exportState && (
                  <motion.div
                    key="csv-export-progress"
                    initial={prefersReduced ? {opacity: 0} : {opacity: 0, y: -4}}
                    animate={prefersReduced ? {opacity: 1} : {opacity: 1, y: 0}}
                    exit={prefersReduced ? {opacity: 0} : {opacity: 0, y: -4}}
                    transition={{duration: 0.16, ease: MOTION_EASINGS.easeOut}}
                    aria-live="polite"
                  >
                    <div className="pt-2 border-t border-[#111820]/[0.06] dark:border-white/[0.06] space-y-1.5">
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
                        className="h-1.5 w-full rounded-full bg-[#E2E0EC]/80 dark:bg-[#2A2B2E] overflow-hidden"
                      >
                        <motion.div
                          initial={{scaleX: 0}}
                          animate={{scaleX: Math.max(0, Math.min(1, exportState.percent / 100))}}
                          transition={{duration: 0.22, ease: MOTION_EASINGS.easeOut}}
                          className="h-full w-full origin-left rounded-full bg-brand-track"
                        />
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                disabled={isExportingCsv}
                onClick={handleExportTransactionsCsv}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-3 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] disabled:opacity-60 disabled:cursor-wait transition"
              >
                <Download className="h-3.5 w-3.5 text-brand-ink" />
                Transactions CSV
              </button>
              <button
                type="button"
                disabled={isExportingCsv}
                onClick={handleExportPortfolioCsv}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-3 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] disabled:opacity-60 disabled:cursor-wait transition"
              >
                <Download className="h-3.5 w-3.5 text-brand-ink" />
                Portfolio CSV
              </button>
              <button
                type="button"
                disabled={isExportingCsv}
                onClick={() => handleExportFullBackupJson(false)}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-3 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] disabled:opacity-60 transition"
              >
                <FileJson className="h-3.5 w-3.5 text-brand-ink" />
                Download Full JSON Backup
              </button>
            </div>

            {/* Receipt Storage Meter & Optional 1-Year Cleanup */}
            <div
              data-settings-receipt-storage
              className="surface-recessed rounded-2xl p-3.5 sm:p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <ImageIcon className="h-3.5 w-3.5 text-brand-ink shrink-0" />
                    <p className="text-xs sm:text-sm font-semibold text-[#111820] dark:text-[#F2F2F3]">
                      Receipt storage
                    </p>
                  </div>
                  <p
                    data-settings-receipt-summary
                    className="mt-0.5 text-xs font-medium tabular-nums text-[#4E5D6C] dark:text-[#C4C4CC]"
                  >
                    {receiptStorage.count}{' '}
                    {receiptStorage.count === 1 ? 'photo' : 'photos'} ·{' '}
                    {formatReceiptBytes(receiptStorage.totalBytes)} used
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5B586B] dark:text-[#9A9AA3]">
                    Photos are compressed on your device and kept private to your account or shared space.
                  </p>
                </div>

                <button
                  type="button"
                  data-clear-old-receipts-btn
                  disabled={receiptStorage.olderThanOneYearCount === 0 || clearingOldReceipts}
                  onClick={() => {
                    hapticTap();
                    setClearOldReceiptsOpen(true);
                  }}
                  className="min-h-[34px] shrink-0 inline-flex items-center gap-1 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-2.5 text-[11px] font-semibold text-[#4E5D6C] dark:text-[#D1D1D6] hover:border-brand-ink/40 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>Clear photos older than 1 year</span>
                </button>
              </div>
            </div>

            {/* Device Storage Readout & Safe Cached Image Cleanup */}
            <div
              data-settings-device-storage
              className="surface-recessed rounded-2xl p-3.5 sm:p-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Smartphone className="h-3.5 w-3.5 text-brand-ink shrink-0" />
                    <p className="text-xs sm:text-sm font-semibold text-[#111820] dark:text-[#F2F2F3]">
                      Device storage
                    </p>
                  </div>
                  <p
                    data-settings-device-storage-summary
                    className="mt-0.5 text-xs font-medium tabular-nums text-[#4E5D6C] dark:text-[#C4C4CC]"
                  >
                    {deviceStorage === null
                      ? 'Checking device storage…'
                      : deviceStorage.estimateSupported && deviceStorage.usageBytes !== null
                        ? `Used on this device: ${formatStorageBytes(deviceStorage.usageBytes)}${
                            deviceStorage.localBlobCount > 0
                              ? ` · ${deviceStorage.localBlobCount} ${
                                  deviceStorage.localBlobCount === 1 ? 'cached item' : 'cached items'
                                }`
                              : ''
                          }`
                        : deviceStorage.localBlobCount > 0
                          ? `Cached on this device: ${formatStorageBytes(deviceStorage.localBlobBytes)} · ${
                              deviceStorage.localBlobCount
                            } ${deviceStorage.localBlobCount === 1 ? 'item' : 'items'}`
                          : 'Managed automatically on this device'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5B586B] dark:text-[#9A9AA3]">
                    Clears only re-fetchable image caches and orphaned files. Your ledger and offline QR codes stay untouched.
                  </p>
                </div>

                <button
                  type="button"
                  data-clear-cached-images-btn
                  disabled={clearingDeviceCache}
                  onClick={() => void handleClearCachedImages()}
                  className="min-h-[36px] self-start sm:self-center shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-3 text-[11px] font-semibold text-[#4E5D6C] dark:text-[#D1D1D6] hover:border-brand-ink/40 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  {clearingDeviceCache && <Loader2 className="h-3 w-3 animate-spin" />}
                  <span>{clearingDeviceCache ? 'Clearing…' : 'Clear cached images'}</span>
                </button>
              </div>
            </div>

            {/* Recently Deleted (30-Day Undo Bin) */}
            <div
              data-settings-recently-deleted
              className="surface-recessed rounded-2xl p-3.5 sm:p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-xs sm:text-sm font-semibold text-[#111820] dark:text-[#F2F2F3]">
                      Recently Deleted
                    </p>
                    <span className="rounded-full bg-white dark:bg-[var(--surface-card)] border border-[#E2E0EC] dark:border-white/[0.08] px-2 py-px text-[10px] font-semibold tabular-nums text-[#5B586B] dark:text-[#B3B3B8]">
                      {deletedTransactions.length}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#5B586B] dark:text-[#9A9AA3]">
                    Deleted transactions stay here for 30 days so you can restore them with exact balance recovery.
                  </p>
                </div>

                {deletedTransactions.length > 0 && (
                  <button
                    type="button"
                    data-empty-trash-btn
                    onClick={() => {
                      hapticTap();
                      setEmptyTrashOpen(true);
                    }}
                    className="min-h-[34px] shrink-0 inline-flex items-center gap-1 rounded-xl border border-[#C84050]/25 dark:border-[#F87D8A]/25 px-2.5 text-[11px] font-semibold text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition whitespace-nowrap"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Empty trash</span>
                  </button>
                )}
              </div>

              {deletedTransactions.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#DCD8EA] dark:border-white/[0.08] bg-white/70 dark:bg-[var(--surface-card)]/60 px-3 py-3 text-center text-xs text-[#686578] dark:text-[#8E8F94]">
                  No deleted transactions in the last 30 days.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto overscroll-contain pr-0.5">
                  {deletedTransactions.map((tx) => {
                    const daysLeft = getDaysRemainingInTrash(tx.deletedAt);
                    const busy = trashBusyId === tx.id;
                    return (
                      <div
                        key={tx.id}
                        data-deleted-tx-row={tx.id}
                        className="rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="truncate text-xs font-semibold text-[#111820] dark:text-[#F2F2F3]">
                              {tx.merchant || tx.categoryName}
                            </p>
                            <span className="shrink-0 rounded-full bg-[#F2F0FE] dark:bg-[var(--surface-elevated)] px-1.5 py-px text-[10px] font-medium tabular-nums text-[#5B586B] dark:text-[#B3B3B8]">
                              {daysLeft}d left
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] tabular-nums text-[#686578] dark:text-[#8E8F94]">
                            {tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : ''}
                            {formatCurrency(tx.amount, tx.currency ?? currency)}
                            {tx.accountName ? ` · ${tx.accountName}` : ''} · {tx.date}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            data-restore-deleted-tx={tx.id}
                            disabled={busy}
                            onClick={async () => {
                              setTrashBusyId(tx.id);
                              try {
                                await restoreTransaction(tx);
                                hapticSuccess();
                                toast.success(`Restored "${tx.merchant || tx.categoryName}"`);
                              } finally {
                                setTrashBusyId(null);
                              }
                            }}
                            className="min-h-[34px] inline-flex items-center gap-1 rounded-xl bg-accent px-2.5 text-[11px] font-semibold text-brand-ink hover:opacity-90 disabled:opacity-50 transition"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Restore</span>
                          </button>
                          <button
                            type="button"
                            data-purge-deleted-tx={tx.id}
                            disabled={busy}
                            onClick={async () => {
                              setTrashBusyId(tx.id);
                              try {
                                await permanentlyDeleteTransaction(tx.id);
                                hapticTap();
                                toast(`Permanently removed "${tx.merchant || tx.categoryName}"`);
                              } finally {
                                setTrashBusyId(null);
                              }
                            }}
                            aria-label={`Delete ${tx.merchant || tx.categoryName} permanently`}
                            className="min-h-[34px] inline-flex items-center gap-1 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-2.5 text-[11px] font-medium text-[#686578] dark:text-[#9A9AA3] hover:text-[#C84050] dark:hover:text-[#F87D8A] hover:border-[#C84050]/35 disabled:opacity-50 transition"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span className="sm:hidden">Delete</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5">
              {import.meta.env.DEV && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleSeedSample}
                  className="min-h-[38px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] px-3.5 text-xs font-medium text-brand-ink hover:opacity-90 disabled:opacity-60 transition"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {busyAction === 'sample' ? 'Loading Sample…' : 'Load PH Sample Workspace'}
                </button>
              )}

              {!confirmClear ? (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => setConfirmClear(true)}
                  className="min-h-[38px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear All Personal Records
                </button>
              ) : (
                <div className="animate-origin-right grid grid-cols-2 sm:flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[38px] rounded-xl px-3 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]"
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
                    className="min-h-[38px] rounded-xl bg-[#C84050] px-3.5 text-xs font-medium text-white hover:bg-[#B23645] transition"
                  />
                </div>
              )}
            </div>
          </SettingsAccordionCard>

          {/* 5. Account & Legal */}
          <SettingsAccordionCard
            id="account"
            title="Account & Legal"
            subtitle={`${user?.email || 'Workspace'} · ${APP_STAGE_LABEL}`}
            icon={ShieldCheck}
            open={openPersonalSection === 'account'}
            onToggle={togglePersonalSection}
          >
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-[#111820] dark:text-[#F1F5F9] truncate">
                    {profile?.displayName || 'Your Workspace'}
                  </p>
                  <p className="text-[11px] sm:text-xs text-[#4E5D6C] dark:text-[#9AA8B6] truncate">
                    {isPublicDemo
                      ? 'Demo preview · Sign in to sync across devices'
                      : `${user?.email || 'Google Account'} · Automatic cloud sync active`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-settings-sign-out
                    onClick={() => void signOutUser()}
                    className="min-h-[40px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-4 text-xs sm:text-sm font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition whitespace-nowrap"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Sign Out</span>
                  </button>
                  <button
                    type="button"
                    data-settings-sign-out-all
                    onClick={() => {
                      hapticTap();
                      setSignOutAllOpen(true);
                    }}
                    className="min-h-[40px] flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-3.5 text-xs font-medium text-[#5B586B] dark:text-[#B3B3B8] hover:text-[#111820] dark:hover:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition whitespace-nowrap"
                  >
                    <span>Sign out of all devices</span>
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-[#686578] dark:text-[#8E8F94]">
                Sign Out only logs out this device so your phone stays signed in.
              </p>
            </div>

            <div className="pt-3.5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] space-y-2">
              <p className="text-[11px] font-medium text-[#738291] dark:text-[#8E9EAE]">
                Privacy &amp; Terms
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    {tab: 'privacy' as LegalDocTab, label: 'Privacy Policy'},
                    {tab: 'terms' as LegalDocTab, label: 'Terms of Use'},
                  ]
                ).map((item) => (
                  <button
                    key={item.tab}
                    type="button"
                    onClick={() => {
                      setLegalTab(item.tab);
                      setLegalOpen(true);
                    }}
                    className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-3 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                  >
                    <Scale className="h-3.5 w-3.5 text-brand-ink" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Danger Zone: Delete Account */}
            <div
              data-danger-zone
              className="mt-2 rounded-2xl border border-[#C84050]/25 dark:border-[#F87D8A]/25 bg-[#FCEEEF]/55 dark:bg-[#32171D]/45 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-[#C84050] dark:text-[#F87D8A]" />
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-[#C84050] dark:text-[#F87D8A]">
                    Danger Zone
                  </p>
                  <p className="mt-0.5 text-[11px] sm:text-xs text-[#6B333C] dark:text-[#E5B4BB] leading-relaxed">
                    Permanently erase your transactions, wallets, budgets, goals, uploaded receipt photos, shared space memberships, and account login.
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-open-delete-account
                onClick={() => {
                  setDeleteConfirmInput('');
                  setDeleteAccountError('');
                  setDeleteAccountOpen(true);
                }}
                className="min-h-[40px] w-full sm:w-auto shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C84050] px-4 text-xs font-semibold text-white hover:bg-[#B23645] transition whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Account</span>
              </button>
            </div>
          </SettingsAccordionCard>

          {legalOpen && (
            <Suspense fallback={null}>
              <LegalCenterModal
                open={legalOpen}
                activeTab={legalTab}
                onChangeTab={setLegalTab}
                onClose={() => setLegalOpen(false)}
              />
            </Suspense>
          )}

          {/* Clear Receipts Older Than 1 Year Confirmation Dialog (Centered Dialog) */}
          <SheetModal
            open={clearOldReceiptsOpen}
            mobileLayout="dialog"
            maxWidthClass="sm:max-w-sm"
            onClose={() => {
              if (!clearingOldReceipts) setClearOldReceiptsOpen(false);
            }}
            title="Clear old receipt photos?"
            subtitle={`Removes ${receiptStorage.olderThanOneYearCount} ${
              receiptStorage.olderThanOneYearCount === 1 ? 'photo' : 'photos'
            } (${formatReceiptBytes(receiptStorage.olderThanOneYearBytes)}) from entries older than 1 year.`}
            footer={
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={clearingOldReceipts}
                  onClick={() => setClearOldReceiptsOpen(false)}
                  className="min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-3.5 text-xs font-semibold text-[#4E5D6C] dark:text-[#B3B3B8] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-confirm-clear-old-receipts
                  disabled={clearingOldReceipts}
                  onClick={async () => {
                    setClearingOldReceipts(true);
                    try {
                      const res = await clearReceiptsOlderThanOneYear();
                      hapticSuccess();
                      setClearOldReceiptsOpen(false);
                      toast.success(
                        `Cleared ${res.clearedCount} old ${
                          res.clearedCount === 1 ? 'photo' : 'photos'
                        } (${formatReceiptBytes(res.freedBytes)})`
                      );
                    } finally {
                      setClearingOldReceipts(false);
                    }
                  }}
                  className="min-h-[40px] rounded-xl bg-[#C84050] px-4 text-xs font-semibold text-white hover:bg-[#B23645] disabled:opacity-60 transition"
                >
                  {clearingOldReceipts ? 'Clearing…' : 'Clear old photos'}
                </button>
              </div>
            }
          >
            <p className="text-xs text-[#5B586B] dark:text-[#B3B3B8] leading-relaxed">
              Your transactions, notes, and wallet balances stay completely untouched. Only the old photo files are deleted.
            </p>
          </SheetModal>

          {/* Empty Recently Deleted Confirmation Dialog (Centered Dialog, zero drag physics) */}
          <SheetModal
            open={emptyTrashOpen}
            mobileLayout="dialog"
            maxWidthClass="sm:max-w-sm"
            onClose={() => setEmptyTrashOpen(false)}
            title="Empty Recently Deleted?"
            subtitle={`This permanently removes ${deletedTransactions.length} ${
              deletedTransactions.length === 1 ? 'deleted entry' : 'deleted entries'
            }. Wallet balances will not change.`}
            footer={
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEmptyTrashOpen(false)}
                  className="min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-3.5 text-xs font-semibold text-[#4E5D6C] dark:text-[#B3B3B8] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-confirm-empty-trash
                  onClick={async () => {
                    await emptyRecentlyDeleted();
                    hapticSuccess();
                    setEmptyTrashOpen(false);
                    toast('Emptied Recently Deleted');
                  }}
                  className="min-h-[40px] rounded-xl bg-[#C84050] px-4 text-xs font-semibold text-white hover:bg-[#B23645] transition"
                >
                  Empty Trash
                </button>
              </div>
            }
          >
            <p className="text-xs text-[#5B586B] dark:text-[#B3B3B8] leading-relaxed">
              Once emptied, these transactions cannot be restored from Settings.
            </p>
          </SheetModal>

          {/* Sign Out of All Devices Confirmation Dialog (Centered Dialog) */}
          <SheetModal
            open={signOutAllOpen}
            mobileLayout="dialog"
            maxWidthClass="sm:max-w-sm"
            onClose={() => {
              if (!signingOutAll) setSignOutAllOpen(false);
            }}
            title="Sign out of all devices?"
            subtitle="Revokes active Stakd sessions on every phone, tablet, and browser signed into this account."
            footer={
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={signingOutAll}
                  onClick={() => setSignOutAllOpen(false)}
                  className="min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] px-3.5 text-xs font-semibold text-[#4E5D6C] dark:text-[#B3B3B8] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-confirm-sign-out-all
                  disabled={signingOutAll}
                  onClick={async () => {
                    setSigningOutAll(true);
                    try {
                      await signOutAllDevices();
                      setSignOutAllOpen(false);
                      toast('Signed out of all devices');
                    } finally {
                      setSigningOutAll(false);
                    }
                  }}
                  className="min-h-[40px] rounded-xl bg-[#C84050] px-4 text-xs font-semibold text-white hover:bg-[#B23645] disabled:opacity-60 transition"
                >
                  {signingOutAll ? 'Signing out…' : 'Sign out everywhere'}
                </button>
              </div>
            }
          >
            <p className="text-xs text-[#5B586B] dark:text-[#B3B3B8] leading-relaxed">
              Your saved data stays safely synced in the cloud. You will just need to sign back in on each device.
            </p>
          </SheetModal>

          {/* Delete Account Confirmation Modal */}
          <SheetModal
            open={deleteAccountOpen}
            mobileLayout="dialog"
            maxWidthClass="sm:max-w-md"
            onClose={() => {
              if (busyAction !== 'delete_account') {
                setDeleteAccountOpen(false);
                setDeleteConfirmInput('');
                setDeleteAccountError('');
              }
            }}
            title="Delete Your Account?"
            subtitle="This action is permanent and cannot be undone"
          >
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#C84050]/25 dark:border-[#F87D8A]/25 bg-[#FCEEEF]/70 dark:bg-[#32171D]/60 p-3.5 space-y-2 text-xs text-[#5E232B] dark:text-[#F2C3CA]">
                <p className="font-semibold text-[#C84050] dark:text-[#F87D8A]">
                  The following will be permanently erased:
                </p>
                <ul className="list-disc pl-4 space-y-1 leading-relaxed">
                  <li>All transactions, notes, recurring bills, and 1-tap routines</li>
                  <li>All wallets, savings pockets, budgets, goals, and portfolio positions</li>
                  <li>All uploaded receipt photos in private cloud storage and on this device</li>
                  <li>Your shared space memberships (and any spaces where you are the sole member)</li>
                  <li>Your Stakd account login and notification preferences</li>
                </ul>
              </div>

              <button
                type="button"
                data-delete-backup-shortcut
                onClick={() => handleExportFullBackupJson(true)}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl border border-[#DCD9EB] dark:border-white/[0.12] bg-white dark:bg-[var(--surface-elevated)] px-4 text-xs font-semibold text-[#111820] dark:text-[#F1F5F9] shadow-[0_1px_2px_rgba(21,16,42,0.05)] hover:bg-[#F7F6FC] dark:hover:bg-[#2A2B2E] hover:border-brand-ink/40 transition"
              >
                <FileJson className="h-4 w-4 text-brand-ink" />
                <span>Download JSON backup first</span>
              </button>

              <div>
                <label
                  htmlFor="delete-account-confirm-input"
                  className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
                >
                  Type{' '}
                  <span className="font-mono font-bold text-[#C84050] dark:text-[#F87D8A]">
                    DELETE
                  </span>{' '}
                  to confirm
                </label>
                <input
                  id="delete-account-confirm-input"
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="done"
                  value={deleteConfirmInput}
                  onChange={(e) => setDeleteConfirmInput(e.target.value)}
                  placeholder="Type DELETE"
                  className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 font-mono text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-[#C84050] focus:outline-none focus:ring-2 focus:ring-[#C84050]/20 transition"
                />
              </div>

              {deleteAccountError && (
                <p className="rounded-xl bg-[#FCEEEF] dark:bg-[#32171D] px-3.5 py-2.5 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
                  {deleteAccountError}
                </p>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={busyAction === 'delete_account'}
                  onClick={() => {
                    setDeleteAccountOpen(false);
                    setDeleteConfirmInput('');
                  }}
                  className="min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] px-4 text-xs sm:text-sm font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F8F7FC] dark:hover:bg-[#2A2B2E] transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-confirm-delete-account
                  disabled={deleteConfirmInput.trim() !== 'DELETE' || busyAction === 'delete_account'}
                  onClick={() => void handleConfirmDeleteAccount()}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#C84050] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#B23645] disabled:opacity-100 disabled:bg-[#E8D6D9] disabled:text-[#7D3A43] dark:disabled:bg-[#3A2328] dark:disabled:text-[#D898A2] disabled:cursor-not-allowed transition"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>
                    {busyAction === 'delete_account' ? 'Deleting…' : 'Permanently Delete Account'}
                  </span>
                </button>
              </div>
            </div>
          </SheetModal>
        </div>
      ) : (
        <div className="space-y-4 sm:space-y-5" data-tutorial-tab>
          {/* Quick Start Interactive Walkthrough Hero */}
          <section className="surface-hero rounded-2xl sm:rounded-[28px] p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 max-w-lg">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-ink">
                <Compass className="h-4 w-4" />
                <span>Quick Start</span>
              </div>
              <h2 className="text-base sm:text-xl font-semibold tracking-tight text-[#111820] dark:text-[#F1F5F9]">
                Master Stakd in 2 minutes
              </h2>
              <p className="text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9A9AA3] leading-relaxed">
                Explore the 5 quick guides below or launch the live spotlight tour across Overview, Wallets, Activity, Bills &amp; Routines, and the More hub.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-stretch gap-2 shrink-0">
              {onStartTour && (
                <button
                  type="button"
                  data-start-tour-btn
                  onClick={() => onStartTour()}
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#4D3EB0] hover:bg-[#3F319A] text-white dark:bg-[#D5CFFF] dark:hover:bg-[#E2DCFF] dark:text-[#181626] px-4 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Start Spotlight Tour ({LIVE_TOUR_STEPS.length})</span>
                </button>
              )}
              {onOpenSetupWizard && (
                <button
                  type="button"
                  onClick={onOpenSetupWizard}
                  className="min-h-[40px] inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white/80 dark:bg-[var(--surface-recessed)] px-4 text-xs font-semibold text-[#111820] dark:text-[#F4F4F6] hover:bg-[#F1F0F6] dark:hover:bg-[rgba(155,135,245,0.12)] dark:hover:border-[rgba(196,181,253,0.28)] transition whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5 text-brand-ink" />
                  <span>Run Setup Wizard</span>
                </button>
              )}
            </div>
          </section>

          {/* 5 Collapsible Pocket Deck Visual Guide Cards */}
          <div className="space-y-2.5">
            {(
              [
                {
                  id: 'navigating',
                  title: '1. Navigating Stakd',
                  subtitle: 'Desktop left sidebar, Overview, mobile dock & More hub',
                  icon: Wallet,
                  bullets: [
                    'Desktop left sidebar: Jump in one click to Core pages (Overview, Wallets, Activity, Bills & Routines), Plan & Tools (Budget, Goals, To Collect, Stats, Categories), and enabled Track More modules, or click Customize to hide and reorder tools.',
                    'Overview hero card: Toggle between Ready Cash and Net Worth right at the top, and tap the collapsible Wallets drawer to filter recent activity by any bank or e-wallet.',
                    'Mobile dock & More hub: On phones, switch between Home (Overview), Wallets, Activity, and the 3×2 More sheet, with the floating + button always under your thumb.',
                  ],
                },
                {
                  id: 'logging',
                  title: '2. Logging in 3 Seconds',
                  subtitle: 'Smart typing, live currency parser, mobile math strip & 1-Tap Routines',
                  icon: Sparkles,
                  bullets: [
                    'Type naturally in Log Entry: Try "245 pickup coffee gotyme", "145+85 lunch", or "baht 105 snacks". Stakd parses the amount, wallet, currency, and suggests a category automatically.',
                    'Mobile bottom math strip: On phones, use the compact +, −, ×, ÷ keypad right above the keyboard without switching apps.',
                    '1-Tap Routines: Save multi-leg habits like your daily commute or work lunch under Bills & Routines → 1-Tap Routines, then log every leg in a single tap (with Undo).',
                  ],
                },
                {
                  id: 'spaces',
                  title: '3. Personal vs. Shared Spaces',
                  subtitle: 'Switch to Personal (Just Me) anytime, Private wallets & expiring invites',
                  icon: Users,
                  bullets: [
                    'Personal (Just Me) always stays one tap away in the top Space switcher and in every page’s Space dropdown.',
                    'Keep personal wallets private: Choose Personal when adding a wallet or entry so partners or trip members never see your private accounts.',
                    'Expiring & revocable invite links: In Settings → Spaces, set links to expire after 24 hours, 7 days, or 30 days, and regenerate or revoke a link anytime.',
                  ],
                },
                {
                  id: 'customizing',
                  title: '4. Customizing Stakd',
                  subtitle: 'Safe to Spend, Privacy Eye, date formats & Track More',
                  icon: SlidersHorizontal,
                  bullets: [
                    'Safe to Spend & Privacy Eye: Turn Safe to Spend on or off in Settings → Personal → Payday, Routines & Modules, and tap the top-bar Eye icon anytime (or press H) to mask balances as •••• while commuting.',
                    'Personal style: Switch between Light, System, and Matte Black Dark mode, pick from 4 Date Formats, customize category icons or emojis, and drag-and-drop category order.',
                    'Track More modules: Turn Portfolio, Credit Cards, Loans & OLA, and Insurance on or off anytime via Manage or More → Track More without ever losing saved data.',
                  ],
                },
                {
                  id: 'portfolio-backups',
                  title: '5. Migrating Investments & Backups',
                  subtitle: 'Ongoing Portfolio positions with "Already owned" & date-range exports',
                  icon: TrendingUp,
                  bullets: [
                    'Migrate existing holdings safely: Enable Portfolio in Track More, add stocks, ETFs, crypto, Pag-IBIG MP2, bonds, or real estate, and leave "Already owned (don’t deduct from cash wallet)" ON so your bank balances stay accurate.',
                    'Update prices in seconds: Select any holding in Portfolio to update its current price or add/trim shares, and unrealized P&L and Net Worth recalculate live.',
                    'Date-range CSV & JSON backups: Open Settings → Personal → Import, Export & Backup to filter by date range and space, then download clean CSV sheets or a full JSON backup.',
                  ],
                },
              ] as const
            ).map((guide) => {
              const Icon = guide.icon;
              const isOpen = openGuideId === guide.id;
              return (
                <section
                  key={guide.id}
                  data-tutorial-guide={guide.id}
                  className="surface-card rounded-2xl sm:rounded-[24px] overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => {
                      triggerHaptic('selection');
                      setOpenGuideId((prev) => (prev === guide.id ? null : guide.id));
                    }}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 sm:py-4 text-left hover:bg-[#F8F7FC]/70 dark:hover:bg-[#2A2B2E]/50 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFEBFD] dark:bg-[#241B47] text-brand-ink">
                        <Icon className="h-4.5 w-4.5" weight="duotone" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm sm:text-[15px] font-semibold leading-snug text-[#111820] dark:text-[#F1F5F9] whitespace-normal">
                          {guide.title}
                        </h3>
                        <p className="mt-0.5 text-[11px] sm:text-xs leading-snug text-[#738291] dark:text-[#8E9EAE] line-clamp-2 whitespace-normal">
                          {guide.subtitle}
                        </p>
                      </div>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#738291] dark:text-[#8E9EAE] transition-transform duration-150 ${
                        isOpen ? 'rotate-180 text-brand-ink' : ''
                      }`}
                    />
                  </button>
                  <div
                    className="stakd-collapse"
                    data-open={isOpen ? 'true' : 'false'}
                    aria-hidden={!isOpen}
                  >
                    <div className="stakd-collapse-inner">
                      <div className="border-t border-[#15102A]/[0.06] dark:border-white/[0.06] px-4 py-3.5 sm:px-5 sm:py-4">
                        <ul className="space-y-2.5">
                          {guide.bullets.map((line) => {
                            const colonIdx = line.indexOf(':');
                            const hasLeadIn = colonIdx > 0 && colonIdx <= 42;
                            return (
                              <li
                                key={line}
                                className="flex items-start gap-2.5 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#B4ACC9] leading-relaxed"
                              >
                                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-track" />
                                <span>
                                  {hasLeadIn ? (
                                    <>
                                      <strong className="font-semibold text-[#1E1D26] dark:text-[#F4F3FA]">
                                        {line.slice(0, colonIdx + 1)}
                                      </strong>
                                      {line.slice(colonIdx + 1)}
                                    </>
                                  ) : (
                                    line
                                  )}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>

          {/* Quick Reference: Shortcuts (desktop pointer devices) & Smart Entry Examples */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            <section className="hidden lg:block surface-card rounded-[28px] p-5 space-y-3.5">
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
                  {label: 'Open Log Entry', keys: 'N'},
                  {label: 'Toggle Global Privacy Eye', keys: 'H'},
                  {label: 'Step through Spotlight Tour', keys: '← / →'},
                  {label: 'Close modal or sheet', keys: 'ESC'},
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs"
                  >
                    <span className="text-[#4E5D6C] dark:text-[#9AA8B6]">{row.label}</span>
                    <kbd className="shrink-0 rounded-lg border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-2 py-0.5 font-mono text-[11px] font-medium text-[#111820] dark:text-[#F1F5F9]">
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
                  {cmd: '245 pickup coffee gotyme', desc: 'Expense · auto-picks category & wallet'},
                  {cmd: '145+85 lunch', desc: 'Inline math · adds or splits on the fly'},
                  {cmd: 'baht 105 snacks', desc: 'Live currency · auto-switches to THB'},
                  {cmd: '3k transfer bpi to gotyme', desc: 'Transfer · moves money without skewing spend'},
                ].map((ex) => (
                  <div
                    key={ex.cmd}
                    className="rounded-xl bg-[#F8F7FC] dark:bg-[var(--surface-input)] border border-[#15102A]/[0.05] dark:border-white/[0.06] px-3 py-2"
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
