import React, {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {lazyWithRetry} from '../lib/lazyRetry';

const ALLOW_DEMO_FIXTURE = import.meta.env.DEV;
const LazyBreakUiToggle = import.meta.env.DEV
  ? lazyWithRetry(() => import('../components/BreakUiToggle').then((m) => ({default: m.BreakUiToggle})))
  : null;
import {
  buildBreakUiFixture,
  readBreakUiModeFromUrl,
  readPublicDemoFromUrl,
  writeBreakUiModeToUrl,
  writePublicDemoToUrl,
  type BreakUiMode,
} from '../lib/breakUiFixtures';
import {wipeLocalDeviceData} from '../lib/accountCleanup';
import {clearAllLocalReceipts} from '../lib/localReceipts';
import {
  isTerminalAuthRevocationError,
  requestPersistentStorage,
  shouldPreserveActiveSession,
  signOutWithScope,
} from '../lib/sessionHardening';
import {
  getCachedSupabaseUserSync,
  handleCloudError,
  isSupabaseConfigured,
  loadAndClearPendingInvite,
  mapSupabaseUser,
  OperationType,
  savePendingInvite,
  supabase,
  type AppUser,
} from '../lib/supabase';
import {
  collection,
  db,
  deleteDoc,
  deleteMyAccountRpc,
  doc,
  getDoc,
  getDocs,
  hydrateStoreFromLocalCache,
  hydrateUserWorkspace,
  joinTogetherSpaceRpc,
  manageSpaceInviteRpc,
  onSnapshot,
  query,
  resetStoreCache,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from '../lib/supabaseStore';
import {
  advanceDateByCadence,
  clampNumber,
  clampString,
  getActiveDateFormat,
  getCurrentMonthKey,
  getCurrentTimeHHMM,
  getTodayISO,
  isValidIsoDate,
  makeInviteCode,
  makeSafeDocId,
  setActiveDateFormat,
  shiftMonthKey,
} from '../lib/format';
import {convertAmount, useLiveFxRates, type FxRatesMap} from '../lib/fx';
import {
  applyAccentColorToRoot,
  getInitialAccentColor,
  LOCAL_ACCENT_KEY,
  normalizeHexColor,
} from '../lib/accentTheme';
import {
  DEFAULT_PAYDAY_SCHEDULE,
  DEFAULT_WORK_HOURS_PER_MONTH,
  computeAccountReconciliation,
  getTransactionSourceDeduction,
} from '../lib/financeMetrics';
import {
  buildHistoricalFxSnapshot,
  computeTransactionBalanceDeltas,
  computeTransactionEditDeltas,
  validateActualBalance,
  validateTransactionAmount,
  type FxRateSource,
  type LedgerBalanceDeltas,
} from '../lib/ledgerEngine';
import {fromCents, roundMoney, toCents} from '../lib/moneyMath';
import {
  computeNextRecurringState,
  getRecurringCycleKey,
  isAutoLogEnabled,
  selectDueAutoLogItems,
} from '../lib/recurring';
import {
  loadRecentlyDeletedWithPruned,
  persistRecentlyDeleted,
  pruneExpiredTombstones,
  stampSoftDelete,
  stripDeletedTombstone,
} from '../lib/recentlyDeleted';
import {sharedDebouncedStorageWriter} from '../lib/debouncedStorage';
import {runStorageJanitor, scheduleIdleStorageJanitor} from '../lib/storageJanitor';
import {
  findReceiptsOlderThanOneYear,
  stripReceiptMetadata,
} from '../lib/receiptImage';
import {deleteReceiptObjects} from '../lib/receiptStorage';
import {buildReconcileClassification, sortAccountsByOrder} from '../lib/walletStats';
import {MAX_ROUTINES, MAX_ROUTINE_LEGS, buildRoutineTransactions} from '../lib/routines';
import {
  MAX_PAYDAY_SPLIT_ITEMS,
  computePaydaySplitBreakdown,
} from '../lib/paydaySplit';
import {
  buildHistoricalSnapshots,
  resolveSeedTransactionDate,
  SAMPLE_ACCOUNTS,
  SAMPLE_CATEGORIES,
  SAMPLE_CATEGORY_GROUPS,
  SAMPLE_CREDIT_CARDS,
  SAMPLE_FOREX,
  SAMPLE_GOALS,
  SAMPLE_HOLDINGS,
  SAMPLE_INSURANCE,
  SAMPLE_LOANS,
  SAMPLE_POCKETS,
  SAMPLE_RECURRING,
  SAMPLE_TRANSACTIONS,
  STARTER_CATEGORIES,
  STARTER_CATEGORY_GROUPS,
  getPinnedStarterCategoryIds,
} from '../lib/seedData';
import {
  LIMITS,
  type Account,
  type AccountType,
  type AssetClass,
  type BillingCycle,
  type BudgetCategory,
  type CategoryColor,
  type CategoryGroup,
  type CategoryIconKey,
  type CommuteStyle,
  type CreditCard,
  type CurrencyCode,
  type DateFormatPreference,
  type ForexPosition,
  type Goal,
  type GoalStatus,
  type Holding,
  type HoldingEntryMode,
  type InsurancePolicy,
  type InsurancePolicyType,
  type InviteExpiryPreset,
  type LiquidityTier,
  type ReconcileBalanceMode,
  type Loan,
  type LoanPaymentFrequency,
  type NetWorthSnapshot,
  type NotificationPrefs,
  type PaydaySchedule,
  type Pocket,
  type Receivable,
  type ReceivableStatus,
  type RecurringCadence,
  type RecurringEndCondition,
  type RecurringItem,
  type RecurringPaymentHandling,
  type PaydaySplitItem,
  type PaydaySplitMode,
  type PaydaySplitPlan,
  type PaydaySplitTargetKind,
  type RoutinePreset,
  type SavingsTarget,
  type SavingsTargetMode,
  type SpaceRole,
  type ThemeMode,
  type TogetherSpace,
  type TrackModuleKey,
  type Transaction,
  type TransactionType,
  type UserProfile,
  getHoldingMarketValue,
} from '../types/finance';

export interface CategoryGroupInput {
  name: string;
  groupType: 'expense' | 'income';
  color: CategoryColor;
  icon: CategoryIconKey;
  sortOrder?: number;
}

export interface CategoryInput {
  name: string;
  monthlyLimit: number;
  color: CategoryColor;
  icon: CategoryIconKey;
  groupId?: string;
  categoryType?: 'expense' | 'income';
  sortOrder?: number;
}

export interface TransactionInput {
  type: TransactionType;
  amount: number;
  categoryId: string;
  categoryName: string;
  merchant: string;
  note: string;
  date: string;
  time?: string;
  accountId?: string;
  accountName?: string;
  toAccountId?: string;
  toAccountName?: string;
  toAmount?: number;
  toCurrency?: CurrencyCode;
  transferFee?: number;
  fee?: number;
  cashback?: number;
  cashbackAccountId?: string;
  cashbackAccountName?: string;
  paymentMethod?: 'qr' | 'card' | 'transfer';
  isReconciliation?: boolean;
  isBalanceAdjustment?: boolean;
  currency?: CurrencyCode;
  fxRateAtTx?: number;
  baseCurrencyAtTx?: CurrencyCode;
  baseAmountSnapshot?: number;
  fxRateSource?: FxRateSource;
  tags?: string[];
  scope?: 'mine' | 'together';
  receiptPath?: string | null;
  receiptBytes?: number | null;
  receiptMime?: string | null;
  recurringCadence?: RecurringCadence;
  recurringPaymentHandling?: RecurringPaymentHandling;
  recurringStartDate?: string;
  recurringEndCondition?: RecurringEndCondition;
  recurringEndDate?: string;
  recurringMaxPayments?: number;
  recurringMaxTotalAmount?: number;
}

export interface RecurringItemInput {
  title: string;
  type: 'expense' | 'income';
  amount: number;
  currency: CurrencyCode;
  cadence: RecurringCadence;
  nextDueDate: string;
  categoryId: string;
  categoryName: string;
  accountId?: string;
  accountName?: string;
  status?: 'active' | 'paused';
  autoLog?: boolean;
  paymentHandling?: RecurringPaymentHandling;
  startDate?: string;
  endCondition?: RecurringEndCondition;
  endDate?: string;
  maxPayments?: number;
  maxTotalAmount?: number;
  note: string;
  scope?: 'mine' | 'together';
}

export interface GoalInput {
  name: string;
  targetAmount: number;
  currentAmount: number;
  currency: CurrencyCode;
  targetDate?: string;
  linkedAccountId?: string;
  status?: GoalStatus;
  color: CategoryColor;
  icon: CategoryIconKey;
  note: string;
  scope?: 'mine' | 'together';
}

export interface SpaceMemberInfo {
  uid: string;
  name: string;
  role: SpaceRole;
  isMe: boolean;
}

export interface HoldingInput {
  assetClass: AssetClass;
  liquidityTier?: LiquidityTier | null;
  name: string;
  symbol: string;
  quantity: number;
  unitPrice: number;
  costBasis: number;
  currency?: CurrencyCode;
  entryMode?: HoldingEntryMode;
  apr: number;
  institution: string;
  note: string;
  scope?: 'mine' | 'together';
  spaceId?: string;
  deductAccountId?: string;
}

export interface AccountInput {
  name: string;
  preset: string;
  accountType: AccountType;
  liquidityTier?: LiquidityTier | null;
  currency: CurrencyCode;
  balance: number;
  interestRatePa?: number | null;
  lowBalanceThreshold?: number | null;
  excludeFromSafeToSpend?: boolean;
  archived?: boolean;
  institution: string;
  color: CategoryColor;
  note: string;
  scope?: 'mine' | 'together';
}

export interface PocketInput {
  accountId: string;
  name: string;
  balance: number;
  targetAmount: number;
  note: string;
}

export interface CreditCardInput {
  name: string;
  issuer: string;
  creditLimit: number;
  statementBalance: number;
  currency: CurrencyCode;
  statementDay: number;
  dueDay: number;
  note: string;
  artId?: string;
  last4?: string;
  customArtDataUrl?: string;
  scope?: 'mine' | 'together';
  spaceId?: string;
}

export interface LoanInput {
  name: string;
  provider: string;
  loanKind?: 'installment' | 'revolving' | 'short_term';
  remainingBalance: number;
  monthlyInstallment: number;
  remainingMonths: number;
  monthlyFeePercent: number;
  dueDay: number;
  paymentFrequency?: LoanPaymentFrequency;
  secondDueDay?: number;
  currency: CurrencyCode;
  note: string;
  scope?: 'mine' | 'together';
  spaceId?: string;
}

export interface ReceivableInput {
  personName: string;
  description: string;
  amount: number;
  currency: CurrencyCode;
  date: string;
  dueDate?: string;
  status?: ReceivableStatus;
  note: string;
}

export interface AutoDeductNotice {
  id: string;
  title: string;
  amount: number;
  currency: CurrencyCode;
  type: 'expense' | 'income';
  tx: Transaction;
}

export interface InsurancePolicyInput {
  name: string;
  provider: string;
  policyType: InsurancePolicyType;
  coverageAmount: number;
  premiumAmount: number;
  cycle: BillingCycle;
  renewalDate: string;
  currency: CurrencyCode;
  note: string;
  scope?: 'mine' | 'together';
  spaceId?: string;
}

export interface ForexPositionInput {
  foreignCurrency: CurrencyCode;
  quoteCurrency: CurrencyCode;
  amount: number;
  entryRate: number;
  location: string;
  note: string;
  scope?: 'mine' | 'together';
  spaceId?: string;
}

export interface PendingInvite {
  spaceId: string;
  code: string;
}

export interface BulkImportOptions {
  updateBalances?: boolean;
  newCategories?: CategoryInput[];
  onProgress?: (progress: {completed: number; total: number; stage: string}) => void;
}

export interface BulkImportResult {
  importedCount: number;
  createdCategoriesCount: number;
  updatedAccountsCount: number;
}

export interface OnboardingStarterAccountInput {
  name: string;
  preset: string;
  accountType: AccountType;
  balance: number;
  interestRatePa?: number | null;
  lowBalanceThreshold?: number | null;
  excludeFromSafeToSpend?: boolean;
  archived?: boolean;
  institution: string;
  color: CategoryColor;
  note: string;
}

export interface OnboardingSetupInput {
  displayName: string;
  currency: CurrencyCode;
  paydaySchedule: PaydaySchedule;
  enabledModules: TrackModuleKey[];
  starterAccounts: OnboardingStarterAccountInput[];
  commuteStyle?: CommuteStyle;
  seedCategories?: boolean;
  onboardingComplete: boolean;
}

export interface ExecutePaydaySplitInput {
  netPay: number;
  sourceAccountId: string;
  date: string;
  logIncome?: boolean;
  incomeTitle?: string;
  items: PaydaySplitItem[];
}

export interface ExecutePaydaySplitResult {
  loggedIncome: boolean;
  transfersCount: number;
  pocketsCount: number;
  goalsCount: number;
  allocatedTotal: number;
}

interface FinanceContextValue {
  user: AppUser | null;
  authLoading: boolean;
  dataLoading: boolean;
  profile: UserProfile | null;
  accounts: Account[];
  personalAccounts: Account[];
  sharedAccounts: Account[];
  pockets: Pocket[];
  categoryGroups: CategoryGroup[];
  categories: BudgetCategory[];
  transactions: Transaction[];
  personalTransactions: Transaction[];
  sharedTransactions: Transaction[];
  /** Soft-deleted transactions kept for 30 days in Settings -> Data & Privacy -> Recently Deleted. */
  deletedTransactions: Transaction[];
  recurringItems: RecurringItem[];
  personalRecurringItems: RecurringItem[];
  sharedRecurringItems: RecurringItem[];
  goals: Goal[];
  personalGoals: Goal[];
  sharedGoals: Goal[];
  holdings: Holding[];
  snapshots: NetWorthSnapshot[];
  savingsTargets: SavingsTarget[];
  creditCards: CreditCard[];
  loans: Loan[];
  receivables: Receivable[];
  insurancePolicies: InsurancePolicy[];
  forexPositions: ForexPosition[];
  spaces: TogetherSpace[];
  activeSpaceId: string;
  togetherSpace: TogetherSpace | null;
  spaceMembers: SpaceMemberInfo[];
  partnerName: string | null;
  pendingInvite: PendingInvite | null;
  dismissPendingInvite: () => void;
  currency: CurrencyCode;
  dateFormat: DateFormatPreference;
  theme: 'light' | 'dark';
  themePreference: ThemeMode;
  privacyMode: boolean;
  showSafeToSpend: boolean;
  accentColor: string;
  enabledModules: TrackModuleKey[];
  disabledModules: TrackModuleKey[];
  activeModules: TrackModuleKey[];
  investmentsEnabled: boolean;
  paydaySchedule: PaydaySchedule;
  fxRates: FxRatesMap;
  usdToPhp: number;
  fxIsLive: boolean;
  convertToBase: (amount: number, from: CurrencyCode) => number;
  authError: string | null;
  isPublicDemo: boolean;
  enterPublicDemo: () => void;
  exitPublicDemo: (options?: {openSignIn?: boolean}) => void;
  signInWithGoogle: () => Promise<void>;
  signInWithGoogleToken: (idToken: string, rawNonce?: string) => Promise<{ok: boolean; error?: string}>;
  signInWithMagicLink: (email: string) => Promise<{ok: boolean; error?: string}>;
  signOutUser: () => Promise<void>;
  signOutAllDevices: () => Promise<void>;
  toggleTheme: () => Promise<void>;
  togglePrivacyMode: () => Promise<void>;
  toggleModule: (moduleKey: TrackModuleKey) => Promise<void>;
  updatePreferences: (patch: {
    displayName?: string;
    nameConfirmed?: boolean;
    currency?: CurrencyCode;
    dateFormat?: DateFormatPreference;
    theme?: ThemeMode;
    onboardingComplete?: boolean;
    privacyMode?: boolean;
    showSafeToSpend?: boolean;
    accentColor?: string;
    enabledModules?: TrackModuleKey[];
    disabledModules?: TrackModuleKey[];
    paydaySchedule?: PaydaySchedule;
    commuteStyle?: CommuteStyle;
    pinnedCategoryIds?: string[];
    routines?: RoutinePreset[];
    monthlyNetIncome?: number | null;
    workHoursPerMonth?: number | null;
    hourlyRate?: number | null;
    showHoursOfWork?: boolean;
    paydaySplitPlan?: PaydaySplitPlan;
    notificationPrefs?: NotificationPrefs;
  }) => Promise<void>;
  saveDefaultSavingsTarget: (mode: SavingsTargetMode, value: number) => Promise<void>;
  saveMonthSavingsTarget: (monthKey: string, mode: SavingsTargetMode, value: number) => Promise<void>;
  clearMonthSavingsTarget: (monthKey: string) => Promise<void>;
  saveCategoryGroup: (input: CategoryGroupInput, existingId?: string) => Promise<void>;
  deleteCategoryGroup: (id: string) => Promise<void>;
  reorderCategoryGroups: (orderedIds: string[]) => Promise<void>;
  saveCategory: (input: CategoryInput, existingId?: string) => Promise<BudgetCategory | null>;
  deleteCategory: (id: string) => Promise<void>;
  reorderCategories: (orderedIds: string[]) => Promise<void>;
  saveTransaction: (
    input: TransactionInput,
    existingId?: string,
    existingScope?: 'mine' | 'together'
  ) => Promise<Transaction | null>;
  importTransactionsBatch: (
    inputs: TransactionInput[],
    options?: BulkImportOptions
  ) => Promise<BulkImportResult>;
  deleteTransaction: (tx: Transaction) => Promise<void>;
  restoreTransaction: (tx: Transaction) => Promise<void>;
  permanentlyDeleteTransaction: (txId: string) => Promise<void>;
  emptyRecentlyDeleted: () => Promise<void>;
  clearReceiptsOlderThanOneYear: () => Promise<{clearedCount: number; freedBytes: number}>;
  saveRecurringItem: (
    input: RecurringItemInput,
    existingId?: string,
    existingScope?: 'mine' | 'together'
  ) => Promise<void>;
  deleteRecurringItem: (item: RecurringItem) => Promise<void>;
  markRecurringPaid: (item: RecurringItem, accountOverride?: Account) => Promise<Transaction | null>;
  revertRecurringPayment: (
    item: RecurringItem,
    previousSnapshot: {
      nextDueDate: string;
      completedPayments: number;
      completedTotalAmount: number;
      status: 'active' | 'paused';
      lastPaidDate?: string;
    },
    loggedTx?: Transaction | null
  ) => Promise<void>;
  autoDeductedNotices: AutoDeductNotice[];
  dismissAutoDeductedNotice: (id: string) => void;
  saveGoal: (
    input: GoalInput,
    existingId?: string,
    existingScope?: 'mine' | 'together'
  ) => Promise<void>;
  deleteGoal: (goal: Goal) => Promise<void>;
  contributeToGoal: (goal: Goal, amount: number, sourceAccount?: Account) => Promise<void>;
  saveAccount: (
    input: AccountInput,
    existingId?: string,
    existingScope?: 'mine' | 'together'
  ) => Promise<void>;
  reconcileAccountBalance: (
    account: Account,
    actualBalance: number,
    note?: string,
    options?: {mode?: ReconcileBalanceMode}
  ) => Promise<{delta: number; mode?: ReconcileBalanceMode}>;
  archiveAccount: (account: Account, archived: boolean) => Promise<void>;
  deleteAccount: (account: Account) => Promise<void>;
  reorderAccounts: (orderedIds: string[]) => Promise<void>;
  toggleAccountExcludeFromTotal: (account: Account, exclude: boolean) => Promise<void>;
  updateAccountQr: (
    account: Account,
    qr: {qrPath: string; qrBytes: number; qrMime: string} | null
  ) => Promise<void>;
  savePocket: (input: PocketInput, existingId?: string) => Promise<void>;
  transferPocketFunds: (
    pocket: Pocket,
    direction: 'to_pocket' | 'to_account',
    amount: number
  ) => Promise<void>;
  closePocketAndRefund: (pocket: Pocket) => Promise<void>;
  saveHolding: (input: HoldingInput, existingId?: string) => Promise<void>;
  deleteHolding: (id: string) => Promise<void>;
  saveCreditCard: (input: CreditCardInput, existingId?: string) => Promise<void>;
  deleteCreditCard: (id: string) => Promise<void>;
  logCardCharge: (
    card: CreditCard,
    amount: number,
    merchant: string,
    categoryId?: string,
    categoryName?: string
  ) => Promise<void>;
  payCardStatement: (card: CreditCard, amount: number, sourceAccount?: Account) => Promise<void>;
  saveLoan: (input: LoanInput, existingId?: string) => Promise<void>;
  deleteLoan: (id: string) => Promise<void>;
  logLoanPayment: (loan: Loan, amount: number, sourceAccount?: Account) => Promise<void>;
  saveReceivable: (input: ReceivableInput, existingId?: string) => Promise<Receivable | null>;
  deleteReceivable: (id: string) => Promise<void>;
  settleReceivable: (
    item: Receivable,
    targetAccount?: Account,
    options?: {logTransaction?: boolean}
  ) => Promise<Transaction | null>;
  reopenReceivable: (item: Receivable, settledTx?: Transaction | null) => Promise<void>;
  saveInsurancePolicy: (input: InsurancePolicyInput, existingId?: string) => Promise<void>;
  deleteInsurancePolicy: (id: string) => Promise<void>;
  logInsurancePremium: (policy: InsurancePolicy, sourceAccount?: Account) => Promise<void>;
  saveForexPosition: (input: ForexPositionInput, existingId?: string) => Promise<void>;
  deleteForexPosition: (id: string) => Promise<void>;
  setActiveSpace: (spaceId: string) => Promise<void>;
  createTogetherSpace: (spaceName?: string, expiry?: InviteExpiryPreset) => Promise<TogetherSpace | null>;
  joinTogetherSpace: (spaceId: string, inviteCode: string) => Promise<{ok: boolean; error?: string}>;
  regenerateSpaceInvite: (
    spaceId: string,
    expiry: InviteExpiryPreset
  ) => Promise<{ok: boolean; inviteCode?: string; inviteExpiresAt?: string | null; error?: string}>;
  revokeSpaceInvite: (spaceId: string) => Promise<{ok: boolean; error?: string}>;
  renameTogetherSpace: (spaceId: string, newName: string) => Promise<void>;
  leaveTogetherSpace: (spaceId?: string) => Promise<void>;
  deleteMyAccount: () => Promise<{ok: boolean; error?: string}>;
  seedSampleData: () => Promise<void>;
  seedStarterCategories: () => Promise<{addedGroups: number; addedCategories: number}>;
  completeOnboardingSetup: (input: OnboardingSetupInput) => Promise<void>;
  saveRoutinePreset: (routine: RoutinePreset) => Promise<void>;
  deleteRoutinePreset: (routineId: string) => Promise<void>;
  reorderRoutines: (orderedIds: string[]) => Promise<void>;
  logRoutinePreset: (
    routine: RoutinePreset,
    options?: {date?: string; scope?: 'mine' | 'together'}
  ) => Promise<{
    count: number;
    total: number;
    createdTransactions?: Transaction[];
    scope?: 'mine' | 'together';
    spaceName?: string;
  }>;
  savePaydaySplitPlan: (plan: PaydaySplitPlan) => Promise<void>;
  executePaydaySplit: (input: ExecutePaydaySplitInput) => Promise<ExecutePaydaySplitResult>;
  clearAllData: () => Promise<void>;
}

export interface PrivacyContextValue {
  privacyMode: boolean;
  togglePrivacyMode: () => Promise<void>;
}

export type FinanceUIContextValue = Pick<
  FinanceContextValue,
  | 'currency'
  | 'dateFormat'
  | 'theme'
  | 'themePreference'
  | 'showSafeToSpend'
  | 'accentColor'
  | 'activeSpaceId'
  | 'togetherSpace'
  | 'spaceMembers'
  | 'partnerName'
  | 'enabledModules'
  | 'disabledModules'
  | 'activeModules'
  | 'investmentsEnabled'
  | 'paydaySchedule'
  | 'fxRates'
  | 'usdToPhp'
  | 'fxIsLive'
  | 'convertToBase'
>;

export type FinanceAuthContextValue = Pick<
  FinanceContextValue,
  | 'user'
  | 'authLoading'
  | 'dataLoading'
  | 'profile'
  | 'spaces'
  | 'pendingInvite'
  | 'authError'
  | 'autoDeductedNotices'
  | 'isPublicDemo'
>;

export type FinanceLedgerContextValue = Pick<
  FinanceContextValue,
  | 'accounts'
  | 'personalAccounts'
  | 'sharedAccounts'
  | 'pockets'
  | 'categoryGroups'
  | 'categories'
  | 'transactions'
  | 'personalTransactions'
  | 'sharedTransactions'
  | 'deletedTransactions'
  | 'recurringItems'
  | 'personalRecurringItems'
  | 'sharedRecurringItems'
  | 'goals'
  | 'personalGoals'
  | 'sharedGoals'
  | 'holdings'
  | 'snapshots'
  | 'savingsTargets'
  | 'creditCards'
  | 'loans'
  | 'receivables'
  | 'insurancePolicies'
  | 'forexPositions'
>;

export type FinanceActionsContextValue = Omit<
  FinanceContextValue,
  | keyof FinanceAuthContextValue
  | keyof FinanceUIContextValue
  | keyof FinanceLedgerContextValue
  | 'privacyMode'
>;

const FinanceContext = createContext<FinanceContextValue | null>(null);
const PrivacyContext = createContext<PrivacyContextValue | null>(null);
const FinanceUIContext = createContext<FinanceUIContextValue | null>(null);
const FinanceAuthContext = createContext<FinanceAuthContextValue | null>(null);
const FinanceLedgerContext = createContext<FinanceLedgerContextValue | null>(null);
const FinanceActionsContext = createContext<FinanceActionsContextValue | null>(null);

const FINANCE_ACTION_KEYS: (keyof FinanceActionsContextValue)[] = [
  'dismissPendingInvite',
  'enterPublicDemo',
  'exitPublicDemo',
  'signInWithGoogle',
  'signInWithGoogleToken',
  'signInWithMagicLink',
  'signOutUser',
  'signOutAllDevices',
  'toggleTheme',
  'togglePrivacyMode',
  'toggleModule',
  'updatePreferences',
  'saveDefaultSavingsTarget',
  'saveMonthSavingsTarget',
  'clearMonthSavingsTarget',
  'saveCategoryGroup',
  'deleteCategoryGroup',
  'reorderCategoryGroups',
  'saveCategory',
  'deleteCategory',
  'reorderCategories',
  'saveTransaction',
  'importTransactionsBatch',
  'deleteTransaction',
  'restoreTransaction',
  'permanentlyDeleteTransaction',
  'emptyRecentlyDeleted',
  'clearReceiptsOlderThanOneYear',
  'saveRecurringItem',
  'deleteRecurringItem',
  'markRecurringPaid',
  'revertRecurringPayment',
  'dismissAutoDeductedNotice',
  'saveGoal',
  'deleteGoal',
  'contributeToGoal',
  'saveAccount',
  'reconcileAccountBalance',
  'archiveAccount',
  'deleteAccount',
  'reorderAccounts',
  'toggleAccountExcludeFromTotal',
  'updateAccountQr',
  'savePocket',
  'transferPocketFunds',
  'closePocketAndRefund',
  'saveHolding',
  'deleteHolding',
  'saveCreditCard',
  'deleteCreditCard',
  'logCardCharge',
  'payCardStatement',
  'saveLoan',
  'deleteLoan',
  'logLoanPayment',
  'saveReceivable',
  'deleteReceivable',
  'settleReceivable',
  'reopenReceivable',
  'saveInsurancePolicy',
  'deleteInsurancePolicy',
  'logInsurancePremium',
  'saveForexPosition',
  'deleteForexPosition',
  'setActiveSpace',
  'createTogetherSpace',
  'joinTogetherSpace',
  'regenerateSpaceInvite',
  'revokeSpaceInvite',
  'renameTogetherSpace',
  'leaveTogetherSpace',
  'deleteMyAccount',
  'seedSampleData',
  'seedStarterCategories',
  'completeOnboardingSetup',
  'saveRoutinePreset',
  'deleteRoutinePreset',
  'reorderRoutines',
  'logRoutinePreset',
  'savePaydaySplitPlan',
  'executePaydaySplit',
  'clearAllData',
];

function stripVolatileProfileFields(p: UserProfile | null): string {
  if (!p) return '';
  const {updatedAt: _u, privacyMode: _p, ...rest} = p;
  return JSON.stringify(rest);
}

const LOCAL_THEME_KEY = 'stakd_theme_pref';
const LOCAL_PRIVACY_KEY = 'stakd_privacy_pref';
const PROFILE_TOGGLE_DEBOUNCE_MS = 500;
const LOCAL_GROUP_ORDER_KEY = 'stakd_cat_group_order_v1';
const LOCAL_CAT_ORDER_KEY = 'stakd_cat_item_order_v1';

function readOrderMap(storageKey: string): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function writeOrderMap(storageKey: string, map: Record<string, number>): void {
  if (typeof window === 'undefined') return;
  try {
    const snapshot = {...map};
    sharedDebouncedStorageWriter.schedule(storageKey, () => JSON.stringify(snapshot));
  } catch {
    // ignore storage errors
  }
}

function applyCategoryGroupOrder(groups: CategoryGroup[]): CategoryGroup[] {
  const localMap = readOrderMap(LOCAL_GROUP_ORDER_KEY);
  return [...groups]
    .map((g) => ({
      ...g,
      sortOrder: typeof localMap[g.id] === 'number' ? localMap[g.id] : g.sortOrder,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

function applyCategoryOrder(cats: BudgetCategory[]): BudgetCategory[] {
  const localMap = readOrderMap(LOCAL_CAT_ORDER_KEY);
  return [...cats]
    .map((c) => ({
      ...c,
      sortOrder:
        typeof localMap[c.id] === 'number'
          ? localMap[c.id]
          : typeof c.sortOrder === 'number'
            ? c.sortOrder
            : undefined,
    }))
    .sort(
      (a, b) =>
        (a.sortOrder ?? 9999) - (b.sortOrder ?? 9999) || a.name.localeCompare(b.name)
    );
}

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'system';
  const stored = window.localStorage.getItem(LOCAL_THEME_KEY) || window.localStorage.getItem('vela_theme_pref');
  if (stored === 'dark' || stored === 'light' || stored === 'system') return stored;
  return 'system';
}

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

const LOCAL_SAFE_TO_SPEND_KEY = 'stakd_show_safe_to_spend';
const LOCAL_ACTIVE_SPACE_KEY = 'stakd_active_space_id';
const LOCAL_SPACE_INVITE_META_KEY = 'stakd_space_invite_meta_v1';

interface LocalInviteMeta {
  inviteCode?: string;
  inviteExpiresAt?: string | null;
  inviteRevoked?: boolean;
}

function readLocalInviteMetaMap(): Record<string, LocalInviteMeta> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_SPACE_INVITE_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, LocalInviteMeta>) : {};
  } catch {
    return {};
  }
}

function writeLocalInviteMeta(spaceId: string, meta: LocalInviteMeta): void {
  if (typeof window === 'undefined') return;
  try {
    const map = readLocalInviteMetaMap();
    map[spaceId] = meta;
    sharedDebouncedStorageWriter.schedule(LOCAL_SPACE_INVITE_META_KEY, () => JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function computeInviteExpiresAt(preset: InviteExpiryPreset): string | null {
  const now = Date.now();
  if (preset === '24h') return new Date(now + 24 * 60 * 60 * 1000).toISOString();
  if (preset === '7d') return new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString();
  if (preset === '30d') return new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString();
  return null;
}

export function isSpaceInviteExpired(space: Pick<TogetherSpace, 'inviteExpiresAt' | 'inviteRevoked' | 'inviteCode'>): boolean {
  if (space.inviteRevoked || !space.inviteCode) return true;
  if (!space.inviteExpiresAt) return false;
  const ts = Date.parse(space.inviteExpiresAt);
  return Number.isFinite(ts) && ts <= Date.now();
}

function compareTransactionsDesc(a: Transaction, b: Transaction): number {
  const d = b.date.localeCompare(a.date);
  if (d !== 0) return d;
  const t = (b.time || '').localeCompare(a.time || '');
  if (t !== 0) return t;
  const ca = typeof a.createdAt === 'string' ? a.createdAt : '';
  const cb = typeof b.createdAt === 'string' ? b.createdAt : '';
  return cb.localeCompare(ca);
}

function getInitialPrivacy(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(LOCAL_PRIVACY_KEY) === 'true';
}

function getInitialShowSafeToSpend(): boolean {
  if (typeof window === 'undefined') return true;
  return window.localStorage.getItem(LOCAL_SAFE_TO_SPEND_KEY) !== 'false';
}

function getInitialActiveSpaceId(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(LOCAL_ACTIVE_SPACE_KEY) || '';
  } catch {
    return '';
  }
}

function readPendingInviteFromUrl(): PendingInvite | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const spaceId = (params.get('space') || params.get('together') || '').trim();
    const code = (params.get('code') || '').trim().toUpperCase();
    if (spaceId && code && LIMITS.ID_PATTERN.test(spaceId) && code.length >= 6 && code.length <= 12) {
      return {spaceId, code};
    }
  } catch {
    return null;
  }
  return null;
}

function cleanTags(tags?: string[]): string[] {
  if (!tags || tags.length === 0) return [];
  const unique: string[] = [];
  for (const raw of tags) {
    const cleaned = raw.replace(/^#/, '').trim().toLowerCase().slice(0, LIMITS.TAG_MAX);
    if (cleaned && !unique.includes(cleaned)) {
      unique.push(cleaned);
    }
    if (unique.length >= LIMITS.MAX_TAGS) break;
  }
  return unique;
}

const VALID_PAYDAY_SPLIT_KINDS = new Set<PaydaySplitTargetKind>([
  'transfer',
  'pocket',
  'goal',
  'keep',
]);
const VALID_PAYDAY_SPLIT_MODES = new Set<PaydaySplitMode>(['percent', 'fixed']);

function normalizePaydaySplitPlan(plan: PaydaySplitPlan): PaydaySplitPlan {
  const cleanItems: PaydaySplitItem[] = (plan.items ?? [])
    .slice(0, MAX_PAYDAY_SPLIT_ITEMS)
    .map((item, idx) => {
      const kind: PaydaySplitTargetKind = VALID_PAYDAY_SPLIT_KINDS.has(item.kind)
        ? item.kind
        : 'keep';
      const mode: PaydaySplitMode = VALID_PAYDAY_SPLIT_MODES.has(item.mode) ? item.mode : 'percent';
      const rawId = item.id?.trim();
      const id =
        rawId && LIMITS.ID_PATTERN.test(rawId)
          ? rawId.slice(0, LIMITS.ID_MAX)
          : makeSafeDocId(`ps${idx}`);
      const value = clampNumber(
        Number(item.value),
        0,
        mode === 'percent' ? 100 : LIMITS.AMOUNT_MAX
      );
      const next: PaydaySplitItem = {
        id,
        label: clampString(item.label || `Bucket ${idx + 1}`, 48) || `Bucket ${idx + 1}`,
        kind,
        mode,
        value,
        enabled: item.enabled !== false,
      };
      if (
        kind === 'transfer' &&
        item.targetAccountId &&
        LIMITS.ID_PATTERN.test(item.targetAccountId)
      ) {
        next.targetAccountId = item.targetAccountId.slice(0, LIMITS.ID_MAX);
      }
      if (kind === 'pocket' && item.targetPocketId && LIMITS.ID_PATTERN.test(item.targetPocketId)) {
        next.targetPocketId = item.targetPocketId.slice(0, LIMITS.ID_MAX);
      }
      if (kind === 'goal' && item.targetGoalId && LIMITS.ID_PATTERN.test(item.targetGoalId)) {
        next.targetGoalId = item.targetGoalId.slice(0, LIMITS.ID_MAX);
      }
      if (item.note?.trim()) {
        next.note = clampString(item.note.trim(), 120);
      }
      return next;
    });

  const normalized: PaydaySplitPlan = {items: cleanItems};
  if (plan.sourceAccountId && LIMITS.ID_PATTERN.test(plan.sourceAccountId)) {
    normalized.sourceAccountId = plan.sourceAccountId.slice(0, LIMITS.ID_MAX);
  }
  if (
    typeof plan.lastPayAmount === 'number' &&
    Number.isFinite(plan.lastPayAmount) &&
    plan.lastPayAmount > 0
  ) {
    normalized.lastPayAmount = clampNumber(plan.lastPayAmount, 0, LIMITS.AMOUNT_MAX);
  }
  if (plan.lastSplitDate && LIMITS.DATE_PATTERN.test(plan.lastSplitDate)) {
    normalized.lastSplitDate = plan.lastSplitDate;
  }
  return normalized;
}

function buildPaydaySplitExecution(params: {
  ownerId: string;
  input: ExecutePaydaySplitInput;
  personalAccounts: Account[];
  pockets: Pocket[];
  personalGoals: Goal[];
  categories: BudgetCategory[];
  fxRates: FxRatesMap;
}): {
  normalizedPlan: PaydaySplitPlan;
  transactions: Transaction[];
  accountDeltas: Map<string, number>;
  pocketDeltas: Map<string, number>;
  goalDeltas: Map<string, number>;
} & ExecutePaydaySplitResult {
  const safeNetPay = clampNumber(params.input.netPay, 0, LIMITS.AMOUNT_MAX);
  const sourceAcc = params.personalAccounts.find((a) => a.id === params.input.sourceAccountId);
  if (!sourceAcc) {
    throw new Error('Select a valid personal source account.');
  }
  const safeDate = LIMITS.DATE_PATTERN.test(params.input.date) ? params.input.date : getTodayISO();
  const safeMonthKey = safeDate.slice(0, 7);
  const normalizedPlan = normalizePaydaySplitPlan({
    sourceAccountId: sourceAcc.id,
    lastPayAmount: safeNetPay,
    lastSplitDate: safeDate,
    items: params.input.items,
  });

  if (safeNetPay <= 0) {
    return {
      normalizedPlan,
      transactions: [],
      accountDeltas: new Map<string, number>(),
      pocketDeltas: new Map<string, number>(),
      goalDeltas: new Map<string, number>(),
      loggedIncome: false,
      transfersCount: 0,
      pocketsCount: 0,
      goalsCount: 0,
      allocatedTotal: 0,
    };
  }

  const breakdown = computePaydaySplitBreakdown(safeNetPay, normalizedPlan.items);
  if (breakdown.isOverAllocated) {
    throw new Error('Split allocations exceed net pay. Reduce amounts before running.');
  }

  const transactions: Transaction[] = [];
  const accountDeltas = new Map<string, number>();
  const pocketDeltas = new Map<string, number>();
  const goalDeltas = new Map<string, number>();
  const addAccDelta = (id: string, delta: number) =>
    accountDeltas.set(id, (accountDeltas.get(id) ?? 0) + delta);

  const shouldLogIncome = params.input.logIncome !== false;
  if (shouldLogIncome) {
    const incomeCat = params.categories.find((c) => c.categoryType === 'income');
    const title = clampString(
      params.input.incomeTitle?.trim() || 'Payday Salary',
      LIMITS.MERCHANT_MAX
    );
    transactions.push({
      id: makeSafeDocId('tx'),
      ownerId: params.ownerId,
      type: 'income',
      amount: safeNetPay,
      categoryId: incomeCat?.id ?? 'income',
      categoryName: incomeCat?.name ?? 'Salary',
      merchant: title || 'Payday Salary',
      note: 'Logged via Split My Sweldo',
      date: safeDate,
      monthKey: safeMonthKey,
      accountId: sourceAcc.id,
      accountName: sourceAcc.name,
      currency: sourceAcc.currency,
      tags: ['payday-split'],
      scope: 'mine',
    });
    addAccDelta(sourceAcc.id, safeNetPay);
  }

  let transfersCount = 0;
  let pocketsCount = 0;
  let goalsCount = 0;

  for (const row of breakdown.rows) {
    if (row.computedAmount <= 0) continue;
    const {item, computedAmount} = row;

    if (item.kind === 'transfer' && item.targetAccountId && item.targetAccountId !== sourceAcc.id) {
      const destAcc = params.personalAccounts.find((a) => a.id === item.targetAccountId);
      if (!destAcc) continue;
      const toAmount =
        Math.round(
          convertAmount(computedAmount, sourceAcc.currency, destAcc.currency, params.fxRates) * 100
        ) / 100;
      const isDiffCurrency = sourceAcc.currency !== destAcc.currency;
      transactions.push({
        id: makeSafeDocId('tx'),
        ownerId: params.ownerId,
        type: 'transfer',
        amount: computedAmount,
        ...(isDiffCurrency ? {toAmount, toCurrency: destAcc.currency} : {}),
        categoryId: 'transfer',
        categoryName: 'Transfer',
        merchant: clampString(`${sourceAcc.name} -> ${destAcc.name}`, LIMITS.MERCHANT_MAX),
        note: clampString(item.note || `Payday split: ${item.label}`, LIMITS.NOTE_MAX),
        date: safeDate,
        monthKey: safeMonthKey,
        accountId: sourceAcc.id,
        accountName: sourceAcc.name,
        toAccountId: destAcc.id,
        toAccountName: destAcc.name,
        currency: sourceAcc.currency,
        tags: ['payday-split'],
        scope: 'mine',
      });
      addAccDelta(sourceAcc.id, -computedAmount);
      addAccDelta(destAcc.id, toAmount);
      transfersCount += 1;
      continue;
    }

    if (item.kind === 'pocket' && item.targetPocketId) {
      const pocket = params.pockets.find((p) => p.id === item.targetPocketId);
      const parentAcc = pocket
        ? params.personalAccounts.find((a) => a.id === pocket.accountId)
        : undefined;
      if (!pocket || !parentAcc) continue;
      const pocketAmt =
        Math.round(
          convertAmount(computedAmount, sourceAcc.currency, parentAcc.currency, params.fxRates) *
            100
        ) / 100;
      pocketDeltas.set(pocket.id, (pocketDeltas.get(pocket.id) ?? 0) + pocketAmt);
      if (parentAcc.id === sourceAcc.id) {
        addAccDelta(sourceAcc.id, -pocketAmt);
      } else {
        const isDiffCurrency = sourceAcc.currency !== parentAcc.currency;
        transactions.push({
          id: makeSafeDocId('tx'),
          ownerId: params.ownerId,
          type: 'transfer',
          amount: computedAmount,
          ...(isDiffCurrency ? {toAmount: pocketAmt, toCurrency: parentAcc.currency} : {}),
          categoryId: 'transfer',
          categoryName: 'Transfer',
          merchant: clampString(`${sourceAcc.name} -> ${pocket.name}`, LIMITS.MERCHANT_MAX),
          note: clampString(`Payday split to pocket: ${pocket.name}`, LIMITS.NOTE_MAX),
          date: safeDate,
          monthKey: safeMonthKey,
          accountId: sourceAcc.id,
          accountName: sourceAcc.name,
          toAccountId: parentAcc.id,
          toAccountName: parentAcc.name,
          currency: sourceAcc.currency,
          tags: ['payday-split'],
          scope: 'mine',
        });
        addAccDelta(sourceAcc.id, -computedAmount);
      }
      pocketsCount += 1;
      continue;
    }

    if (item.kind === 'goal' && item.targetGoalId) {
      const goal = params.personalGoals.find((g) => g.id === item.targetGoalId);
      if (!goal) continue;
      const goalAmt =
        Math.round(
          convertAmount(computedAmount, sourceAcc.currency, goal.currency, params.fxRates) * 100
        ) / 100;
      goalDeltas.set(goal.id, (goalDeltas.get(goal.id) ?? 0) + goalAmt);
      addAccDelta(sourceAcc.id, -computedAmount);
      goalsCount += 1;
    }
  }

  return {
    normalizedPlan,
    transactions,
    accountDeltas,
    pocketDeltas,
    goalDeltas,
    loggedIncome: shouldLogIncome,
    transfersCount,
    pocketsCount,
    goalsCount,
    allocatedTotal: breakdown.allocatedTotal,
  };
}

export const FinanceProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const initialBootRef = useRef<{user: AppUser | null; hasCache: boolean} | null>(null);
  if (initialBootRef.current === null) {
    const cachedUser =
      typeof window !== 'undefined' && isSupabaseConfigured && !readBreakUiModeFromUrl() && !readPublicDemoFromUrl()
        ? getCachedSupabaseUserSync()
        : null;
    const hasCache = cachedUser ? hydrateStoreFromLocalCache(cachedUser.uid) : false;
    initialBootRef.current = {user: hasCache ? cachedUser : null, hasCache};
  }
  const lastLocalHydratedUidRef = useRef<string | null>(
    initialBootRef.current?.hasCache && initialBootRef.current.user
      ? initialBootRef.current.user.uid
      : null
  );
  const [user, setUser] = useState<AppUser | null>(() => initialBootRef.current?.user ?? null);
  const [authLoading, setAuthLoading] = useState(() => !initialBootRef.current?.hasCache);
  const [dataLoading, setDataLoading] = useState(false);
  const [profileReady, setProfileReady] = useState(() => Boolean(initialBootRef.current?.hasCache));
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [personalAccounts, setPersonalAccounts] = useState<Account[]>([]);
  const [sharedAccounts, setSharedAccounts] = useState<Account[]>([]);
  const [pockets, setPockets] = useState<Pocket[]>([]);
  const [categoryGroups, setCategoryGroups] = useState<CategoryGroup[]>([]);
  const [categories, setCategories] = useState<BudgetCategory[]>([]);
  const [personalTransactions, setPersonalTransactions] = useState<Transaction[]>([]);
  const [sharedTransactions, setSharedTransactions] = useState<Transaction[]>([]);
  const [personalRecurringItems, setPersonalRecurringItems] = useState<RecurringItem[]>([]);
  const [sharedRecurringItems, setSharedRecurringItems] = useState<RecurringItem[]>([]);
  const [personalGoals, setPersonalGoals] = useState<Goal[]>([]);
  const [sharedGoals, setSharedGoals] = useState<Goal[]>([]);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [snapshots, setSnapshots] = useState<NetWorthSnapshot[]>([]);
  const [savingsTargets, setSavingsTargets] = useState<SavingsTarget[]>([]);
  const [creditCards, setCreditCards] = useState<CreditCard[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [receivables, setReceivables] = useState<Receivable[]>([]);
  const [insurancePolicies, setInsurancePolicies] = useState<InsurancePolicy[]>([]);
  const [forexPositions, setForexPositions] = useState<ForexPosition[]>([]);
  const [spaces, setSpaces] = useState<TogetherSpace[]>([]);
  const [localActiveSpaceId, setLocalActiveSpaceId] = useState<string>(getInitialActiveSpaceId);
  const [pendingInvite, setPendingInvite] = useState<PendingInvite | null>(readPendingInviteFromUrl);

  const [localTheme, setLocalTheme] = useState<ThemeMode>(getInitialTheme);
  const [localDateFormat, setLocalDateFormat] = useState<DateFormatPreference>(getActiveDateFormat);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(getSystemPrefersDark);
  const [localPrivacy, setLocalPrivacy] = useState<boolean>(getInitialPrivacy);
  const syncedPrivacyFromProfileRef = useRef(false);
  const [localShowSafeToSpend, setLocalShowSafeToSpend] = useState<boolean>(
    getInitialShowSafeToSpend
  );
  const [localAccentColor, setLocalAccentColor] = useState<string>(getInitialAccentColor);
  const [breakUiMode, setBreakUiMode] = useState<BreakUiMode | null>(() =>
    ALLOW_DEMO_FIXTURE ? readBreakUiModeFromUrl() : null
  );
  const [publicDemoMode, setPublicDemoMode] = useState<boolean>(() => readPublicDemoFromUrl());
  const isDevFixtureActive = Boolean(ALLOW_DEMO_FIXTURE && breakUiMode);
  const isPublicDemo = Boolean(!user && publicDemoMode && !isDevFixtureActive);
  const isSandboxActive = Boolean(isDevFixtureActive || isPublicDemo);
  const localPrivacyRef = useRef<boolean>(localPrivacy);
  localPrivacyRef.current = localPrivacy;
  const activeUserRef = useRef<AppUser | null>(null);
  activeUserRef.current = user;
  const explicitSignOutRef = useRef(false);
  const profilePatchTimerRef = useRef<number | null>(null);
  const pendingProfilePatchRef = useRef<{
    uid: string;
    patch: Record<string, unknown>;
  } | null>(null);

  const cancelPendingProfilePatch = useCallback((keys?: string[]) => {
    const pending = pendingProfilePatchRef.current;
    if (!pending) {
      if (profilePatchTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(profilePatchTimerRef.current);
        profilePatchTimerRef.current = null;
      }
      return;
    }
    if (keys && keys.length > 0) {
      for (const key of keys) {
        delete pending.patch[key];
      }
      if (Object.keys(pending.patch).length > 0) {
        return;
      }
    }
    if (profilePatchTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(profilePatchTimerRef.current);
      profilePatchTimerRef.current = null;
    }
    pendingProfilePatchRef.current = null;
  }, []);

  const flushPendingProfilePatch = useCallback(() => {
    if (profilePatchTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(profilePatchTimerRef.current);
      profilePatchTimerRef.current = null;
    }
    const pending = pendingProfilePatchRef.current;
    pendingProfilePatchRef.current = null;
    if (!pending || Object.keys(pending.patch).length === 0) return;
    // Never flush a stale profile patch after sign-out or account switch
    if (explicitSignOutRef.current || activeUserRef.current?.uid !== pending.uid) {
      return;
    }
    void updateDoc(doc(db, 'users', pending.uid), {
      ...pending.patch,
      updatedAt: serverTimestamp(),
    }).catch((error) => {
      handleCloudError(error, OperationType.UPDATE, `users/${pending.uid}`);
    });
  }, []);

  const queueProfilePatch = useCallback(
    (uid: string, patch: Record<string, unknown>) => {
      if (!uid || explicitSignOutRef.current || activeUserRef.current?.uid !== uid) {
        return;
      }
      const existing = pendingProfilePatchRef.current;
      if (existing && existing.uid !== uid) {
        cancelPendingProfilePatch();
      }
      const current = pendingProfilePatchRef.current;
      pendingProfilePatchRef.current = {
        uid,
        patch: current ? {...current.patch, ...patch} : {...patch},
      };
      if (typeof window === 'undefined') {
        flushPendingProfilePatch();
        return;
      }
      if (profilePatchTimerRef.current !== null) {
        window.clearTimeout(profilePatchTimerRef.current);
      }
      profilePatchTimerRef.current = window.setTimeout(() => {
        profilePatchTimerRef.current = null;
        flushPendingProfilePatch();
      }, PROFILE_TOGGLE_DEBOUNCE_MS);
    },
    [cancelPendingProfilePatch, flushPendingProfilePatch]
  );

  // Cancel any pending debounced profile patch when the signed-in uid changes
  const prevProfilePatchUidRef = useRef<string | null>(user?.uid ?? null);
  useEffect(() => {
    const nextUid = user?.uid ?? null;
    if (prevProfilePatchUidRef.current !== nextUid) {
      prevProfilePatchUidRef.current = nextUid;
      cancelPendingProfilePatch();
    }
  }, [user?.uid, cancelPendingProfilePatch]);

  // Flush pending debounced profile writes immediately when hiding/leaving the page or unmounting
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingProfilePatch();
      }
    };
    const handlePageHide = () => {
      flushPendingProfilePatch();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      flushPendingProfilePatch();
    };
  }, [flushPendingProfilePatch]);
  const [devTheme, setDevTheme] = useState<ThemeMode>(() =>
    readPublicDemoFromUrl() ? 'light' : getInitialTheme()
  );
  const [devDateFormat, setDevDateFormat] = useState<DateFormatPreference>(getActiveDateFormat);
  const [devPrivacy, setDevPrivacy] = useState<boolean>(getInitialPrivacy);
  const [devShowSafeToSpend, setDevShowSafeToSpend] = useState<boolean>(getInitialShowSafeToSpend);
  const [devAccentColor, setDevAccentColor] = useState<string>(getInitialAccentColor);
  const [devActiveSpaceId, setDevActiveSpaceId] = useState<string>('');
  const [devEnabledModulesOverride, setDevEnabledModulesOverride] = useState<TrackModuleKey[] | null>(null);
  const [devDisabledModulesOverride, setDevDisabledModulesOverride] = useState<TrackModuleKey[] | null>(null);
  const [devPaydayScheduleOverride, setDevPaydayScheduleOverride] = useState<PaydaySchedule | null>(null);
  const [devAccountsOverride, setDevAccountsOverride] = useState<Account[] | null>(null);
  const [devPocketsOverride, setDevPocketsOverride] = useState<Pocket[] | null>(null);
  const [devGoalsOverride, setDevGoalsOverride] = useState<Goal[] | null>(null);
  const [devHoldingsOverride, setDevHoldingsOverride] = useState<Holding[] | null>(null);
  const [devSpacesOverride, setDevSpacesOverride] = useState<TogetherSpace[] | null>(null);
  const [devCategoryGroupsOverride, setDevCategoryGroupsOverride] = useState<CategoryGroup[] | null>(null);
  const [devCategoriesOverride, setDevCategoriesOverride] = useState<BudgetCategory[] | null>(null);
  const [devProfilePatchOverride, setDevProfilePatchOverride] = useState<Partial<UserProfile> | null>(null);
  const [devTransactionsOverride, setDevTransactionsOverride] = useState<Transaction[] | null>(null);
  const [devRecurringOverride, setDevRecurringOverride] = useState<RecurringItem[] | null>(null);
  const [devLoansOverride, setDevLoansOverride] = useState<Loan[] | null>(null);
  const [devCreditCardsOverride, setDevCreditCardsOverride] = useState<CreditCard[] | null>(null);
  const [devReceivablesOverride, setDevReceivablesOverride] = useState<Receivable[] | null>(null);
  const [autoDeductedNotices, setAutoDeductedNotices] = useState<AutoDeductNotice[]>([]);
  const autoDeductProcessedRef = useRef<Set<string>>(new Set());
  const autoDeductProcessedUidRef = useRef<string | null>(null);
  const lastCheckedAutoLogDateRef = useRef<string | null>(null);
  const [deletedTransactions, setDeletedTransactions] = useState<Transaction[]>([]);
  const deletedTransactionsRef = useRef<Transaction[]>([]);
  deletedTransactionsRef.current = deletedTransactions;
  const [devDeletedTransactions, setDevDeletedTransactions] = useState<Transaction[]>([]);
  const devDeletedTransactionsRef = useRef<Transaction[]>([]);
  devDeletedTransactionsRef.current = devDeletedTransactions;

  // Hydrate & auto-prune (>30 days) soft-deleted tombstones on user change, cleaning expired receipt files
  useEffect(() => {
    if (!user?.uid) {
      setDeletedTransactions([]);
      return;
    }
    const {kept, expiredReceiptPaths} = loadRecentlyDeletedWithPruned(user.uid);
    setDeletedTransactions(kept);
    if (expiredReceiptPaths.length > 0) {
      void deleteReceiptObjects({
        paths: expiredReceiptPaths,
        useSupabase: Boolean(isSupabaseConfigured),
      });
    }
  }, [user?.uid]);

  useEffect(() => {
    if (!ALLOW_DEMO_FIXTURE || !breakUiMode) {
      setDevDeletedTransactions([]);
      return;
    }
    const {kept, expiredReceiptPaths} = loadRecentlyDeletedWithPruned(`dev_${breakUiMode}`);
    setDevDeletedTransactions(kept);
    if (expiredReceiptPaths.length > 0) {
      void deleteReceiptObjects({
        paths: expiredReceiptPaths,
        useSupabase: false,
      });
    }
  }, [breakUiMode]);

  const permanentlyDeleteTransaction = useCallback(
    async (txId: string) => {
      if (!user) return;
      const removedReceiptPath = deletedTransactionsRef.current.find(
        (item) => item.id === txId
      )?.receiptPath;
      setDeletedTransactions((prev) => {
        const next = prev.filter((item) => item.id !== txId);
        persistRecentlyDeleted(user.uid, next);
        return next;
      });
      if (removedReceiptPath) {
        await deleteReceiptObjects({
          paths: [removedReceiptPath],
          useSupabase: Boolean(isSupabaseConfigured),
        });
      }
    },
    [user]
  );

  const emptyRecentlyDeleted = useCallback(async () => {
    if (!user) return;
    const pathsToDelete = deletedTransactionsRef.current
      .map((item) => item.receiptPath || '')
      .filter(Boolean);
    setDeletedTransactions([]);
    persistRecentlyDeleted(user.uid, []);
    if (pathsToDelete.length > 0) {
      await deleteReceiptObjects({
        paths: pathsToDelete,
        useSupabase: Boolean(isSupabaseConfigured),
      });
    }
  }, [user]);

  const dismissAutoDeductedNotice = useCallback((id: string) => {
    setAutoDeductedNotices((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const resetSandboxOverrides = useCallback(() => {
    setDevActiveSpaceId('');
    setDevPrivacy(false);
    setDevEnabledModulesOverride(null);
    setDevDisabledModulesOverride(null);
    setDevPaydayScheduleOverride(null);
    setDevAccountsOverride(null);
    setDevPocketsOverride(null);
    setDevGoalsOverride(null);
    setDevHoldingsOverride(null);
    setDevSpacesOverride(null);
    setDevCategoryGroupsOverride(null);
    setDevCategoriesOverride(null);
    setDevProfilePatchOverride(null);
    setDevTransactionsOverride(null);
    setDevRecurringOverride(null);
    setDevLoansOverride(null);
    setDevCreditCardsOverride(null);
    setDevReceivablesOverride(null);
    setDevDeletedTransactions([]);
  }, []);

  const enterPublicDemo = useCallback(() => {
    resetSandboxOverrides();
    setDevTheme('light');
    setPublicDemoMode(true);
    writePublicDemoToUrl(true);
    if (typeof window !== 'undefined') {
      window.scrollTo({top: 0, behavior: 'instant' as ScrollBehavior});
    }
  }, [resetSandboxOverrides]);

  const exitPublicDemo = useCallback(
    (options?: {openSignIn?: boolean}) => {
      resetSandboxOverrides();
      void clearAllLocalReceipts();
      setPublicDemoMode(false);
      writePublicDemoToUrl(false, options);
      if (typeof window !== 'undefined') {
        window.scrollTo({top: 0, behavior: 'instant' as ScrollBehavior});
      }
    },
    [resetSandboxOverrides]
  );

  const handleChangeBreakUiMode = useCallback(
    (next: BreakUiMode | null) => {
      writeBreakUiModeToUrl(next);
      setBreakUiMode(next);
      if (next) {
        setPublicDemoMode(false);
        writePublicDemoToUrl(false);
      }
      resetSandboxOverrides();
    },
    [resetSandboxOverrides]
  );

  const {rates: fxRates, usdToPhp, isLive: fxIsLive} = useLiveFxRates({
    enabled: Boolean(user || isPublicDemo),
  });

  const themePreference: ThemeMode = profile?.theme ?? localTheme;
  const effectiveThemePreference: ThemeMode = isSandboxActive ? devTheme : themePreference;
  const effectiveTheme: 'light' | 'dark' =
    effectiveThemePreference === 'system'
      ? systemPrefersDark
        ? 'dark'
        : 'light'
      : effectiveThemePreference;
  const theme: 'light' | 'dark' =
    themePreference === 'system'
      ? systemPrefersDark
        ? 'dark'
        : 'light'
      : themePreference;
  const currency: CurrencyCode = profile?.currency ?? 'PHP';
  const dateFormat: DateFormatPreference = profile?.dateFormat ?? localDateFormat;
  const effectiveDateFormat: DateFormatPreference = isSandboxActive ? devDateFormat : dateFormat;
  const privacyMode: boolean = localPrivacy;
  const showSafeToSpend: boolean = profile?.showSafeToSpend ?? localShowSafeToSpend;
  const accentColor: string = normalizeHexColor(profile?.accentColor ?? localAccentColor);
  const effectiveAccentColor: string = isSandboxActive
    ? normalizeHexColor(devAccentColor)
    : accentColor;
  const enabledModules: TrackModuleKey[] = useMemo(
    () => profile?.enabledModules ?? [],
    [profile?.enabledModules]
  );
  const disabledModules: TrackModuleKey[] = useMemo(
    () => profile?.disabledModules ?? [],
    [profile?.disabledModules]
  );
  const paydaySchedule: PaydaySchedule = useMemo(
    () => profile?.paydaySchedule ?? DEFAULT_PAYDAY_SCHEDULE,
    [profile?.paydaySchedule]
  );

  const hasInvestmentData = useMemo(
    () =>
      holdings.some((h) => h.assetClass !== 'cash' && h.assetClass !== 'debt') ||
      personalAccounts.some((a) => a.accountType === 'stocks' || a.accountType === 'crypto') ||
      sharedAccounts.some((a) => a.accountType === 'stocks' || a.accountType === 'crypto'),
    [holdings, personalAccounts, sharedAccounts]
  );

  const investmentsEnabled = useMemo(
    () =>
      enabledModules.includes('investments') ||
      (hasInvestmentData && !disabledModules.includes('investments')),
    [enabledModules, hasInvestmentData, disabledModules]
  );

  const activeModules: TrackModuleKey[] = useMemo(() => {
    const VALID_MODULES = new Set<TrackModuleKey>([
      'investments',
      'credit_cards',
      'loans',
      'insurance',
    ]);
    const set = new Set<TrackModuleKey>(
      enabledModules.filter((m): m is TrackModuleKey => VALID_MODULES.has(m))
    );
    if (!investmentsEnabled) set.delete('investments');
    else set.add('investments');
    if (creditCards.length > 0) set.add('credit_cards');
    if (loans.length > 0) set.add('loans');
    if (insurancePolicies.length > 0) set.add('insurance');
    return Array.from(set);
  }, [
    enabledModules,
    investmentsEnabled,
    creditCards.length,
    loans.length,
    insurancePolicies.length,
  ]);

  const convertToBase = useCallback(
    (amount: number, from: CurrencyCode) => convertAmount(amount, from, currency, fxRates),
    [currency, fxRates]
  );

  const activeSpaceId = useMemo(() => {
    const preferred = localActiveSpaceId || profile?.activeSpaceId || profile?.togetherSpaceId || '';
    if (preferred === 'mine') return '';
    if (preferred && spaces.some((s) => s.id === preferred)) return preferred;
    return spaces[0]?.id || '';
  }, [localActiveSpaceId, profile?.activeSpaceId, profile?.togetherSpaceId, spaces]);

  const togetherSpace = useMemo<TogetherSpace | null>(
    () => spaces.find((s) => s.id === activeSpaceId) ?? null,
    [spaces, activeSpaceId]
  );

  const spaceMembers = useMemo<SpaceMemberInfo[]>(() => {
    if (!togetherSpace || !user) return [];
    return togetherSpace.memberIds.map((uid) => ({
      uid,
      name: togetherSpace.memberNames?.[uid] || (uid === user.uid ? 'You' : 'Member'),
      role: togetherSpace.memberRoles?.[uid] || (uid === togetherSpace.createdBy ? 'owner' : 'member'),
      isMe: uid === user.uid,
    }));
  }, [togetherSpace, user]);

  const accounts = useMemo<Account[]>(() => {
    if (sharedAccounts.length === 0) return sortAccountsByOrder(personalAccounts);
    const mine = personalAccounts.map((a) => ({...a, scope: 'mine' as const}));
    const together = sharedAccounts.map((a) => ({
      ...a,
      scope: 'together' as const,
      spaceId: activeSpaceId,
    }));
    return sortAccountsByOrder([...mine, ...together]);
  }, [personalAccounts, sharedAccounts, activeSpaceId]);

  const transactions = useMemo<Transaction[]>(() => {
    if (sharedTransactions.length === 0) return personalTransactions;
    const mine = personalTransactions.map((t) => ({...t, scope: 'mine' as const}));
    const together = sharedTransactions.map((t) => ({
      ...t,
      scope: 'together' as const,
      spaceId: activeSpaceId,
    }));
    return [...mine, ...together].sort(compareTransactionsDesc);
  }, [personalTransactions, sharedTransactions, activeSpaceId]);

  const recurringItems = useMemo<RecurringItem[]>(() => {
    if (sharedRecurringItems.length === 0) return personalRecurringItems;
    const mine = personalRecurringItems.map((r) => ({...r, scope: 'mine' as const}));
    const together = sharedRecurringItems.map((r) => ({
      ...r,
      scope: 'together' as const,
      spaceId: activeSpaceId,
    }));
    return [...mine, ...together].sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
  }, [personalRecurringItems, sharedRecurringItems, activeSpaceId]);

  const goals = useMemo<Goal[]>(() => {
    if (sharedGoals.length === 0) return personalGoals;
    const mine = personalGoals.map((g) => ({...g, scope: 'mine' as const}));
    const together = sharedGoals.map((g) => ({
      ...g,
      scope: 'together' as const,
      spaceId: activeSpaceId,
    }));
    return [...mine, ...together].sort((a, b) => a.name.localeCompare(b.name));
  }, [personalGoals, sharedGoals, activeSpaceId]);

  const partnerName = useMemo(() => {
    if (!togetherSpace || !user) return null;
    const others = togetherSpace.memberIds
      .filter((id) => id !== user.uid)
      .map((id) => togetherSpace.memberNames?.[id] || 'Member');
    if (others.length === 0) return null;
    if (others.length === 1) return others[0];
    return `${others[0]} +${others.length - 1}`;
  }, [togetherSpace, user]);

  const dismissPendingInvite = useCallback(() => {
    setPendingInvite(null);
    if (
      typeof window !== 'undefined' &&
      (window.location.search.includes('together=') || window.location.search.includes('space='))
    ) {
      const url = new URL(window.location.href);
      url.searchParams.delete('together');
      url.searchParams.delete('space');
      url.searchParams.delete('code');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Apply theme class to document root without DOM-wide CSS transition repaints.
  // Public Hero/Sign-In screens stay locked to Light Mode without overwriting saved user preferences.
  useEffect(() => {
    const root = document.documentElement;
    const isPublicAuthScreen = !user && !isSandboxActive;
    const appliedDark = !isPublicAuthScreen && effectiveTheme === 'dark';

    if (appliedDark) root.classList.add('dark');
    else root.classList.remove('dark');
    root.style.colorScheme = appliedDark ? 'dark' : 'light';

    if (!isPublicAuthScreen && !isSandboxActive) {
      window.localStorage.setItem(LOCAL_THEME_KEY, themePreference);
    }

    const activeHeaderColor = appliedDark ? '#0E0E0F' : '#F8F7FC';
    const themeMetas = Array.from(
      document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    );
    if (themeMetas.length === 0) {
      const meta = document.createElement('meta');
      meta.name = 'theme-color';
      meta.content = activeHeaderColor;
      document.head.appendChild(meta);
    } else if (!isPublicAuthScreen && effectiveThemePreference === 'system') {
      // Restore OS-aware scheme colors when following system preference
      for (const meta of themeMetas) {
        if (meta.media.includes('dark')) meta.content = '#0E0E0F';
        else if (meta.media.includes('light')) meta.content = '#F8F7FC';
        else meta.content = activeHeaderColor;
      }
    } else {
      // Explicit Light/Dark override or public Light Mode lock
      for (const meta of themeMetas) {
        meta.content = activeHeaderColor;
      }
    }

    const appleStatusMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-status-bar-style"]'
    );
    if (appleStatusMeta) {
      appleStatusMeta.content = appliedDark ? 'black-translucent' : 'default';
    }
  }, [user, effectiveTheme, effectiveThemePreference, themePreference, isSandboxActive]);

  useEffect(() => {
    if (isPublicDemo) return;
    const effectivePriv = isDevFixtureActive ? devPrivacy : privacyMode;
    try {
      window.localStorage.setItem(LOCAL_PRIVACY_KEY, String(effectivePriv));
    } catch {
      // ignore storage quota errors
    }
  }, [privacyMode, devPrivacy, isDevFixtureActive, isPublicDemo]);

  useEffect(() => {
    if (isPublicDemo) return;
    const effectiveSafe = isDevFixtureActive ? devShowSafeToSpend : showSafeToSpend;
    try {
      window.localStorage.setItem(LOCAL_SAFE_TO_SPEND_KEY, String(effectiveSafe));
    } catch {
      // ignore storage quota errors
    }
  }, [showSafeToSpend, devShowSafeToSpend, isDevFixtureActive, isPublicDemo]);

  useEffect(() => {
    applyAccentColorToRoot(effectiveAccentColor, effectiveTheme === 'dark');
    if (isPublicDemo) return;
    try {
      window.localStorage.setItem(LOCAL_ACCENT_KEY, effectiveAccentColor);
    } catch {
      // ignore storage quota errors
    }
  }, [effectiveAccentColor, effectiveTheme, isPublicDemo]);

  // Silently request persistent browser storage in standalone PWA mode or once signed in
  // so iOS WebKit / Android Chrome protect saved auth tokens and caches from eviction.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isStandalonePwa =
      (navigator as Navigator & {standalone?: boolean}).standalone === true ||
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(display-mode: standalone)').matches);
    if (user || isStandalonePwa) {
      void requestPersistentStorage();
    }
  }, [user]);

  // Once-per-session idle storage janitor: safely purges >30d expired trash, sweeps
  // orphaned IndexedDB blobs, enforces 30 MB LRU on synced caches, and cleans stale keys
  // without delaying startup or touching unsynced local receipts / active offline QR Ph files.
  const storageJanitorRanRef = useRef<string | null>(null);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (authLoading || dataLoading || isPublicDemo) return;
    const sessionOwnerKey =
      user?.uid || (ALLOW_DEMO_FIXTURE && breakUiMode ? `dev_${breakUiMode}` : null);
    if (!sessionOwnerKey) return;
    if (storageJanitorRanRef.current === sessionOwnerKey) return;
    storageJanitorRanRef.current = sessionOwnerKey;

    const activeDeletedList =
      ALLOW_DEMO_FIXTURE && breakUiMode
        ? devDeletedTransactionsRef.current
        : deletedTransactionsRef.current;

    return scheduleIdleStorageJanitor(async () => {
      await runStorageJanitor({
        userId: sessionOwnerKey,
        activeTransactions: transactions,
        deletedTransactions: activeDeletedList,
        accounts,
        onPurgeExpiredDeleted: (kept) => {
          if (ALLOW_DEMO_FIXTURE && breakUiMode) {
            setDevDeletedTransactions(kept);
          } else {
            setDeletedTransactions(kept);
          }
          persistRecentlyDeleted(sessionOwnerKey, kept);
        },
      });
    });
  }, [authLoading, dataLoading, isPublicDemo, user?.uid, breakUiMode, transactions, accounts]);

  useEffect(() => {
    setActiveDateFormat(effectiveDateFormat);
  }, [effectiveDateFormat]);

  // Listen to Supabase Auth state
  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      setDataLoading(false);
      return;
    }

    let active = true;
    let lastHandledUid: string | null = null;

    const cleanOAuthParamsIfNeeded = () => {
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      const hasInvite = params.has('space') || params.has('together');
      const hasOAuthCode = params.has('code') && !hasInvite;
      const hasError = params.has('error') || params.has('error_description');
      if (hasOAuthCode || hasError || window.location.hash.includes('access_token=')) {
        params.delete('code');
        params.delete('state');
        params.delete('error');
        params.delete('error_code');
        params.delete('error_description');
        const nextSearch = params.toString();
        window.history.replaceState(
          {},
          '',
          window.location.pathname + (nextSearch ? `?${nextSearch}` : '')
        );
      }
    };

    const syncUserSession = async (nextUser: AppUser | null) => {
      if (!active) return;
      setUser((prev) =>
        prev &&
        nextUser &&
        prev.uid === nextUser.uid &&
        prev.email === nextUser.email &&
        prev.displayName === nextUser.displayName &&
        prev.photoURL === nextUser.photoURL
          ? prev
          : nextUser
      );
      setAuthLoading(false);

      if (!nextUser) {
        cancelPendingProfilePatch();
        lastHandledUid = null;
        lastLocalHydratedUidRef.current = null;
        resetStoreCache({clearLocalStorage: true});
        setProfile(null);
        setProfileReady(false);
        setPersonalAccounts([]);
        setSharedAccounts([]);
        setPockets([]);
        setCategoryGroups([]);
        setCategories([]);
        setPersonalTransactions([]);
        setSharedTransactions([]);
        setPersonalRecurringItems([]);
        setSharedRecurringItems([]);
        setPersonalGoals([]);
        setSharedGoals([]);
        setHoldings([]);
        setSnapshots([]);
        setSavingsTargets([]);
        setCreditCards([]);
        setLoans([]);
        setReceivables([]);
        setInsurancePolicies([]);
        setForexPositions([]);
        setSpaces([]);
        setLocalActiveSpaceId('');
        setDataLoading(false);
        return;
      }

      cleanOAuthParamsIfNeeded();
      const restoredInvite = loadAndClearPendingInvite();
      if (restoredInvite) {
        setPendingInvite(restoredInvite);
      }

      if (lastHandledUid === nextUser.uid) {
        return;
      }
      cancelPendingProfilePatch();
      lastHandledUid = nextUser.uid;
      syncedPrivacyFromProfileRef.current = false;
      setAuthError(null);

      // Local-first instant hydration: paint immediately from persistent SWR cache when available
      // (skip if initialBootRef already hydrated this exact uid on mount)
      const alreadyHydratedFromBoot = lastLocalHydratedUidRef.current === nextUser.uid;
      const hadLocalCache = alreadyHydratedFromBoot || hydrateStoreFromLocalCache(nextUser.uid);
      lastLocalHydratedUidRef.current = hadLocalCache ? nextUser.uid : null;
      if (hadLocalCache) {
        setDataLoading(false);
        if (active) setProfileReady(true);
      } else {
        setDataLoading(true);
      }

      const userPath = `users/${nextUser.uid}`;
      const userRef = doc(db, 'users', nextUser.uid);

      try {
        const hydratedProfile = await hydrateUserWorkspace(
          nextUser.uid,
          getInitialActiveSpaceId()
        );
        if (!hydratedProfile) {
          await setDoc(userRef, {
            uid: nextUser.uid,
            displayName: '',
            nameConfirmed: false,
            currency: 'PHP' as CurrencyCode,
            theme: getInitialTheme(),
            onboardingComplete: false,
            privacyMode: false,
            enabledModules: [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        if (active) setProfileReady(true);
      } catch (error) {
        if (hadLocalCache) {
          console.warn('Background workspace hydration deferred (using local cache):', error);
          if (active) setProfileReady(true);
        } else {
          handleCloudError(error, OperationType.WRITE, userPath);
        }
      }
    };

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const rawCode = (params.get('error_code') || params.get('error') || '').trim().toLowerCase();
      const rawDesc = (params.get('error_description') || '').trim().toLowerCase();
      if (rawCode || rawDesc) {
        const mappedError =
          rawCode === 'access_denied' || rawDesc.includes('access_denied') || rawDesc.includes('canceled')
            ? 'Sign-in was canceled. Please try again.'
            : rawCode === 'otp_expired' || rawDesc.includes('expired')
              ? 'That sign-in link has expired. Request a fresh link to continue.'
              : rawCode === 'over_email_send_rate_limit' || rawDesc.includes('rate limit')
                ? 'Too many sign-in attempts. Wait a minute and try again.'
                : 'Sign-in could not be completed. Please try again.';
        setAuthError(mappedError);
      }
    }

    supabase.auth
      .getSession()
      .then(({data, error}) => {
        if (!active) return;
        if (error && !isTerminalAuthRevocationError(error)) {
          // Transient offline/network wake-up error: do not bounce active user to Sign-In
          if (activeUserRef.current) {
            setAuthLoading(false);
            return;
          }
        }
        const mapped = mapSupabaseUser(data.session?.user);
        if (mapped) {
          setPublicDemoMode(false);
          writePublicDemoToUrl(false);
        } else if (
          activeUserRef.current &&
          typeof navigator !== 'undefined' &&
          navigator.onLine === false
        ) {
          setAuthLoading(false);
          return;
        }
        void syncUserSession(mapped);
      })
      .catch((err) => {
        console.error('Supabase session init failed:', err);
        if (active) {
          if (isTerminalAuthRevocationError(err)) {
            void syncUserSession(null);
          } else {
            setAuthLoading(false);
            setDataLoading(false);
          }
        }
      });

    const {data: authSub} = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      const nextUser = mapSupabaseUser(session?.user);
      const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;

      if (
        shouldPreserveActiveSession({
          event,
          hasSessionUser: Boolean(nextUser),
          hasActiveUser: Boolean(activeUserRef.current),
          isOnline,
          explicitSignOutInProgress: explicitSignOutRef.current,
        })
      ) {
        return;
      }

      if (nextUser) {
        explicitSignOutRef.current = false;
        setPublicDemoMode(false);
        writePublicDemoToUrl(false);
      } else if (event === 'SIGNED_OUT') {
        explicitSignOutRef.current = false;
      }

      void syncUserSession(nextUser);
    });

    return () => {
      active = false;
      authSub.subscription.unsubscribe();
    };
  }, []);

  // Attach personal real-time Supabase listeners once authenticated
  useEffect(() => {
    const uid = user?.uid;
    if (!uid || !profileReady) return;
    let loadedFlags = {
      profile: false,
      accounts: false,
      pockets: false,
      categoryGroups: false,
      categories: false,
      transactions: false,
      recurringItems: false,
      goals: false,
      holdings: false,
      snapshots: false,
      savingsTargets: false,
      creditCards: false,
      loans: false,
      receivables: false,
      insurance: false,
      forex: false,
      spaces: false,
    };

    const markLoaded = (key: keyof typeof loadedFlags) => {
      loadedFlags = {...loadedFlags, [key]: true};
      // Gate first paint on core Overview slices only so unused Track More modules never block interactivity
      if (
        loadedFlags.profile &&
        loadedFlags.accounts &&
        loadedFlags.categories &&
        loadedFlags.transactions &&
        loadedFlags.recurringItems
      ) {
        setDataLoading(false);
      }
    };

    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (snap.exists()) {
            const incoming = snap.data() as unknown as UserProfile;
            if (!syncedPrivacyFromProfileRef.current && typeof incoming.privacyMode === 'boolean') {
              syncedPrivacyFromProfileRef.current = true;
              setLocalPrivacy(incoming.privacyMode);
            }
            setProfile((prev) =>
              stripVolatileProfileFields(prev) === stripVolatileProfileFields(incoming)
                ? prev
                : incoming
            );
          }
          markLoaded('profile');
        },
        (err) => handleCloudError(err, OperationType.GET, `users/${uid}`)
      )
    );

    const accPath = `users/${uid}/accounts`;
    unsubs.push(
      onSnapshot(
        query(collection(db, accPath), where('ownerId', '==', uid)),
        (snap) => {
          const rows = snap.docs
            .map((d) => ({id: d.id, ...(d.data() as Omit<Account, 'id'>), scope: 'mine' as const}))
            .sort((a, b) => a.name.localeCompare(b.name));
          setPersonalAccounts(rows);
          markLoaded('accounts');
        },
        (err) => handleCloudError(err, OperationType.LIST, accPath)
      )
    );

    const pktPath = `users/${uid}/pockets`;
    unsubs.push(
      onSnapshot(
        query(collection(db, pktPath), where('ownerId', '==', uid)),
        (snap) => {
          const rows = snap.docs
            .map((d) => ({id: d.id, ...(d.data() as Omit<Pocket, 'id'>)}))
            .sort((a, b) => a.name.localeCompare(b.name));
          setPockets(rows);
          markLoaded('pockets');
        },
        (err) => handleCloudError(err, OperationType.LIST, pktPath)
      )
    );

    const catPath = `users/${uid}/budgetCategories`;
    unsubs.push(
      onSnapshot(
        query(collection(db, catPath), where('ownerId', '==', uid)),
        (snap) => {
          const rows = applyCategoryOrder(
            snap.docs.map((d) => ({id: d.id, ...(d.data() as Omit<BudgetCategory, 'id'>)}))
          );
          setCategories(rows);
          markLoaded('categories');
        },
        (err) => handleCloudError(err, OperationType.LIST, catPath)
      )
    );

    const txPath = `users/${uid}/transactions`;
    unsubs.push(
      onSnapshot(
        query(collection(db, txPath), where('ownerId', '==', uid)),
        (snap) => {
          const rows = snap.docs
            .map((d) => ({id: d.id, ...(d.data() as Omit<Transaction, 'id'>), scope: 'mine' as const}))
            .sort(compareTransactionsDesc);
          setPersonalTransactions(rows);
          markLoaded('transactions');
        },
        (err) => handleCloudError(err, OperationType.LIST, txPath)
      )
    );

    const holdPath = `users/${uid}/holdings`;
    unsubs.push(
      onSnapshot(
        query(collection(db, holdPath), where('ownerId', '==', uid)),
        (snap) => {
          const rows = snap.docs
            .map((d) => ({id: d.id, ...(d.data() as Omit<Holding, 'id'>)}))
            .sort((a, b) => getHoldingMarketValue(b) - getHoldingMarketValue(a));
          setHoldings(rows);
          markLoaded('holdings');
        },
        (err) => handleCloudError(err, OperationType.LIST, holdPath)
      )
    );

    const snapPath = `users/${uid}/snapshots`;
    unsubs.push(
      onSnapshot(
        query(collection(db, snapPath), where('ownerId', '==', uid)),
        (snap) => {
          const rows = snap.docs
            .map((d) => ({id: d.id, ...(d.data() as Omit<NetWorthSnapshot, 'id'>)}))
            .sort((a, b) => a.monthKey.localeCompare(b.monthKey));
          setSnapshots(rows);
          markLoaded('snapshots');
        },
        (err) => handleCloudError(err, OperationType.LIST, snapPath)
      )
    );

    const targetsPath = `users/${uid}/savingsTargets`;
    unsubs.push(
      onSnapshot(
        query(collection(db, targetsPath), where('ownerId', '==', uid)),
        (snap) => {
          const rows = snap.docs
            .map((d) => ({id: d.id, ...(d.data() as Omit<SavingsTarget, 'id'>)}))
            .sort((a, b) => a.monthKey.localeCompare(b.monthKey));
          setSavingsTargets(rows);
          markLoaded('savingsTargets');
        },
        (err) => handleCloudError(err, OperationType.LIST, targetsPath)
      )
    );

    const ccPath = `users/${uid}/creditCards`;
    unsubs.push(
      onSnapshot(
        query(collection(db, ccPath), where('ownerId', '==', uid)),
        (snap) => {
          const rows = snap.docs
            .map((d) => ({id: d.id, ...(d.data() as Omit<CreditCard, 'id'>)}))
            .sort((a, b) => a.name.localeCompare(b.name));
          setCreditCards(rows);
          markLoaded('creditCards');
        },
        (err) => handleCloudError(err, OperationType.LIST, ccPath)
      )
    );

    const loanPath = `users/${uid}/loans`;
    unsubs.push(
      onSnapshot(
        query(collection(db, loanPath), where('ownerId', '==', uid)),
        (snap) => {
          const rows = snap.docs
            .map((d) => ({id: d.id, ...(d.data() as Omit<Loan, 'id'>)}))
            .sort((a, b) => a.dueDay - b.dueDay);
          setLoans(rows);
          markLoaded('loans');
        },
        (err) => handleCloudError(err, OperationType.LIST, loanPath)
      )
    );

    const receivablesPath = `users/${uid}/receivables`;
    unsubs.push(
      onSnapshot(
        query(collection(db, receivablesPath), where('ownerId', '==', uid)),
        (snap) => {
          const rows = snap.docs
            .map((d) => ({id: d.id, ...(d.data() as Omit<Receivable, 'id'>)}))
            .sort((a, b) => b.date.localeCompare(a.date));
          setReceivables(rows);
          markLoaded('receivables');
        },
        (err) => handleCloudError(err, OperationType.LIST, receivablesPath)
      )
    );

    const insPath = `users/${uid}/insurancePolicies`;
    unsubs.push(
      onSnapshot(
        query(collection(db, insPath), where('ownerId', '==', uid)),
        (snap) => {
          const rows = snap.docs
            .map((d) => ({id: d.id, ...(d.data() as Omit<InsurancePolicy, 'id'>)}))
            .sort((a, b) => a.renewalDate.localeCompare(b.renewalDate));
          setInsurancePolicies(rows);
          markLoaded('insurance');
        },
        (err) => handleCloudError(err, OperationType.LIST, insPath)
      )
    );

    const fxPath = `users/${uid}/forexPositions`;
    unsubs.push(
      onSnapshot(
        query(collection(db, fxPath), where('ownerId', '==', uid)),
        (snap) => {
          const rows = snap.docs
            .map((d) => ({id: d.id, ...(d.data() as Omit<ForexPosition, 'id'>)}))
            .sort((a, b) => a.foreignCurrency.localeCompare(b.foreignCurrency));
          setForexPositions(rows);
          markLoaded('forex');
        },
        (err) => handleCloudError(err, OperationType.LIST, fxPath)
      )
    );

    const groupPath = `users/${uid}/categoryGroups`;
    unsubs.push(
      onSnapshot(
        query(collection(db, groupPath), where('ownerId', '==', uid)),
        (snap) => {
          const rows = applyCategoryGroupOrder(
            snap.docs.map((d) => ({id: d.id, ...(d.data() as Omit<CategoryGroup, 'id'>)}))
          );
          setCategoryGroups(rows);
          markLoaded('categoryGroups');
        },
        (err) => handleCloudError(err, OperationType.LIST, groupPath)
      )
    );

    const recPath = `users/${uid}/recurringItems`;
    unsubs.push(
      onSnapshot(
        query(collection(db, recPath), where('ownerId', '==', uid)),
        (snap) => {
          const rows = snap.docs
            .map((d) => ({id: d.id, ...(d.data() as Omit<RecurringItem, 'id'>), scope: 'mine' as const}))
            .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
          setPersonalRecurringItems(rows);
          markLoaded('recurringItems');
        },
        (err) => handleCloudError(err, OperationType.LIST, recPath)
      )
    );

    const goalPath = `users/${uid}/goals`;
    unsubs.push(
      onSnapshot(
        query(collection(db, goalPath), where('ownerId', '==', uid)),
        (snap) => {
          const rows = snap.docs
            .map((d) => ({id: d.id, ...(d.data() as Omit<Goal, 'id'>), scope: 'mine' as const}))
            .sort((a, b) => a.name.localeCompare(b.name));
          setPersonalGoals(rows);
          markLoaded('goals');
        },
        (err) => handleCloudError(err, OperationType.LIST, goalPath)
      )
    );

    // Real-time listener for ALL shared spaces the user belongs to
    unsubs.push(
      onSnapshot(
        query(collection(db, 'spaces'), where('memberIds', 'array-contains', uid)),
        (snap) => {
          const localInviteMap = readLocalInviteMetaMap();
          const rows = snap.docs
            .map((d) => {
              const raw = {id: d.id, ...(d.data() as Omit<TogetherSpace, 'id'>)};
              const localMeta = localInviteMap[d.id];
              if (
                localMeta &&
                raw.inviteExpiresAt === undefined &&
                raw.inviteRevoked === undefined
              ) {
                return {
                  ...raw,
                  ...(localMeta.inviteCode !== undefined ? {inviteCode: localMeta.inviteCode} : {}),
                  ...(localMeta.inviteExpiresAt !== undefined
                    ? {inviteExpiresAt: localMeta.inviteExpiresAt}
                    : {}),
                  ...(localMeta.inviteRevoked !== undefined
                    ? {inviteRevoked: localMeta.inviteRevoked}
                    : {}),
                };
              }
              return raw;
            })
            .sort((a, b) => a.name.localeCompare(b.name));
          setSpaces(rows);
          markLoaded('spaces');
        },
        (err) => handleCloudError(err, OperationType.LIST, 'spaces')
      )
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [user?.uid, profileReady]);

  // Listen to active Shared Space subcollections when linked
  useEffect(() => {
    const uid = user?.uid;
    if (!uid || !profileReady || !activeSpaceId) {
      setSharedAccounts([]);
      setSharedTransactions([]);
      setSharedRecurringItems([]);
      setSharedGoals([]);
      return;
    }

    const sharedAccPath = `spaces/${activeSpaceId}/accounts`;
    const sharedTxPath = `spaces/${activeSpaceId}/transactions`;
    const sharedRecPath = `spaces/${activeSpaceId}/recurringItems`;
    const sharedGoalPath = `spaces/${activeSpaceId}/goals`;

    const unsubSharedAcc = onSnapshot(
      query(collection(db, sharedAccPath), where('memberIds', 'array-contains', uid)),
      (snap) => {
        const rows = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Account, 'id'>),
            scope: 'together' as const,
            spaceId: activeSpaceId,
          }))
          .sort((a, b) => a.name.localeCompare(b.name));
        setSharedAccounts(rows);
      },
      (err) => handleCloudError(err, OperationType.LIST, sharedAccPath)
    );

    const unsubSharedTx = onSnapshot(
      query(collection(db, sharedTxPath), where('memberIds', 'array-contains', uid)),
      (snap) => {
        const rows = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Transaction, 'id'>),
            scope: 'together' as const,
            spaceId: activeSpaceId,
          }))
          .sort(compareTransactionsDesc);
        setSharedTransactions(rows);
      },
      (err) => handleCloudError(err, OperationType.LIST, sharedTxPath)
    );

    const unsubSharedRec = onSnapshot(
      query(collection(db, sharedRecPath), where('memberIds', 'array-contains', uid)),
      (snap) => {
        const rows = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<RecurringItem, 'id'>),
            scope: 'together' as const,
            spaceId: activeSpaceId,
          }))
          .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
        setSharedRecurringItems(rows);
      },
      (err) => handleCloudError(err, OperationType.LIST, sharedRecPath)
    );

    const unsubSharedGoal = onSnapshot(
      query(collection(db, sharedGoalPath), where('memberIds', 'array-contains', uid)),
      (snap) => {
        const rows = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Goal, 'id'>),
            scope: 'together' as const,
            spaceId: activeSpaceId,
          }))
          .sort((a, b) => a.name.localeCompare(b.name));
        setSharedGoals(rows);
      },
      (err) => handleCloudError(err, OperationType.LIST, sharedGoalPath)
    );

    return () => {
      unsubSharedAcc();
      unsubSharedTx();
      unsubSharedRec();
      unsubSharedGoal();
    };
  }, [user?.uid, profileReady, activeSpaceId]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    if (!supabase || !isSupabaseConfigured) {
      setAuthError(
        'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment.'
      );
      return;
    }

    savePendingInvite(pendingInvite);

    try {
      const redirectTo =
        typeof window !== 'undefined'
          ? `${window.location.origin}${window.location.pathname}${window.location.search}`
          : undefined;
      const {error} = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: {
            access_type: 'offline',
            prompt: 'select_account',
          },
        },
      });
      if (error) {
        setAuthError(error.message || 'Unable to sign in with Google right now. Please try again.');
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to sign in with Google right now. Please try again.';
      setAuthError(message);
    }
  }, [pendingInvite]);

  const signInWithGoogleToken = useCallback(
    async (idToken: string, rawNonce?: string): Promise<{ok: boolean; error?: string}> => {
      setAuthError(null);
      if (!supabase || !isSupabaseConfigured) {
        const msg =
          'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment.';
        setAuthError(msg);
        return {ok: false, error: msg};
      }

      savePendingInvite(pendingInvite);

      try {
        const {error} = await supabase.auth.signInWithIdToken({
          provider: 'google',
          token: idToken,
          ...(rawNonce ? {nonce: rawNonce} : {}),
        });
        if (error) {
          const msg =
            error.message || 'Unable to verify Google sign-in right now. Try the redirect option below.';
          setAuthError(msg);
          return {ok: false, error: msg};
        }
        return {ok: true};
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Unable to verify Google sign-in right now. Try the redirect option below.';
        setAuthError(message);
        return {ok: false, error: message};
      }
    },
    [pendingInvite]
  );

  const signInWithMagicLink = useCallback(
    async (email: string): Promise<{ok: boolean; error?: string}> => {
      const cleaned = email.trim().toLowerCase();
      if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
        return {ok: false, error: 'Enter a valid email address.'};
      }
      if (!supabase || !isSupabaseConfigured) {
        return {
          ok: false,
          error:
            'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment.',
        };
      }

      savePendingInvite(pendingInvite);

      try {
        const emailRedirectTo =
          typeof window !== 'undefined' ? window.location.origin : undefined;
        const {error} = await supabase.auth.signInWithOtp({
          email: cleaned,
          options: {
            emailRedirectTo,
          },
        });
        if (error) {
          const lower = (error.message || '').toLowerCase();
          if (
            lower.includes('rate') ||
            lower.includes('too many') ||
            lower.includes('security purposes') ||
            error.status === 429
          ) {
            return {
              ok: false,
              error: 'Too many link requests. Wait a minute and try again.',
            };
          }
          if (lower.includes('invalid') && lower.includes('email')) {
            return {
              ok: false,
              error: 'Enter a valid email address.',
            };
          }
          if (lower.includes('network') || lower.includes('fetch')) {
            return {
              ok: false,
              error: 'Could not reach the sign-in service. Check your connection and try again.',
            };
          }
          return {
            ok: false,
            error: 'Could not send a sign-in link right now. Please try again.',
          };
        }
        return {ok: true};
      } catch {
        return {
          ok: false,
          error: 'Could not reach the sign-in service. Check your connection and try again.',
        };
      }
    },
    [pendingInvite]
  );

  // Device-local sign-out by default so desktop sign-out never silently logs out iOS/Android PWAs
  const signOutUser = useCallback(async () => {
    explicitSignOutRef.current = true;
    cancelPendingProfilePatch();
    lastLocalHydratedUidRef.current = null;
    resetStoreCache({clearLocalStorage: true});
    if (!supabase) return;
    await signOutWithScope(supabase.auth, 'local');
  }, [cancelPendingProfilePatch]);

  // Explicit global sign-out revoking refresh tokens across every signed-in device
  const signOutAllDevices = useCallback(async () => {
    explicitSignOutRef.current = true;
    cancelPendingProfilePatch();
    lastLocalHydratedUidRef.current = null;
    resetStoreCache({clearLocalStorage: true});
    if (!supabase) return;
    await signOutWithScope(supabase.auth, 'global');
  }, [cancelPendingProfilePatch]);

  const updatePreferences = useCallback(
    async (patch: {
      displayName?: string;
      nameConfirmed?: boolean;
      currency?: CurrencyCode;
      dateFormat?: DateFormatPreference;
      theme?: ThemeMode;
      onboardingComplete?: boolean;
      privacyMode?: boolean;
      showSafeToSpend?: boolean;
      accentColor?: string;
      enabledModules?: TrackModuleKey[];
      disabledModules?: TrackModuleKey[];
      paydaySchedule?: PaydaySchedule;
      commuteStyle?: CommuteStyle;
      pinnedCategoryIds?: string[];
      routines?: RoutinePreset[];
      monthlyNetIncome?: number | null;
      workHoursPerMonth?: number | null;
      hourlyRate?: number | null;
      showHoursOfWork?: boolean;
      paydaySplitPlan?: PaydaySplitPlan;
      notificationPrefs?: NotificationPrefs;
    }) => {
      if (patch.theme) setLocalTheme(patch.theme);
      if (patch.dateFormat) {
        setActiveDateFormat(patch.dateFormat);
        setLocalDateFormat(patch.dateFormat);
      }
      if (patch.privacyMode !== undefined) {
        localPrivacyRef.current = patch.privacyMode;
        setLocalPrivacy(patch.privacyMode);
      }
      if (patch.showSafeToSpend !== undefined) setLocalShowSafeToSpend(patch.showSafeToSpend);
      if (patch.accentColor !== undefined) {
        setLocalAccentColor(normalizeHexColor(patch.accentColor));
      }
      // Optimistically update local profile immediately so toggles never block on network latency
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              ...(patch.displayName !== undefined
                ? {
                    displayName:
                      clampString(patch.displayName, LIMITS.DISPLAY_NAME_MAX) || 'stakd Member',
                  }
                : {}),
              ...(patch.nameConfirmed !== undefined
                ? {nameConfirmed: Boolean(patch.nameConfirmed)}
                : {}),
              ...(patch.currency !== undefined ? {currency: patch.currency} : {}),
              ...(patch.dateFormat !== undefined ? {dateFormat: patch.dateFormat} : {}),
              ...(patch.theme !== undefined ? {theme: patch.theme} : {}),
              ...(patch.onboardingComplete !== undefined
                ? {onboardingComplete: Boolean(patch.onboardingComplete)}
                : {}),
              ...(patch.privacyMode !== undefined
                ? {privacyMode: Boolean(patch.privacyMode)}
                : {}),
              ...(patch.showSafeToSpend !== undefined
                ? {showSafeToSpend: Boolean(patch.showSafeToSpend)}
                : {}),
              ...(patch.accentColor !== undefined
                ? {accentColor: normalizeHexColor(patch.accentColor)}
                : {}),
              ...(patch.enabledModules !== undefined
                ? {enabledModules: Array.from(new Set(patch.enabledModules))}
                : {}),
              ...(patch.disabledModules !== undefined
                ? {disabledModules: Array.from(new Set(patch.disabledModules))}
                : {}),
              ...(patch.paydaySchedule !== undefined
                ? {paydaySchedule: patch.paydaySchedule}
                : {}),
              ...(patch.commuteStyle !== undefined ? {commuteStyle: patch.commuteStyle} : {}),
              ...(patch.pinnedCategoryIds !== undefined
                ? {pinnedCategoryIds: patch.pinnedCategoryIds.slice(0, 12)}
                : {}),
              ...(patch.routines !== undefined ? {routines: patch.routines.slice(0, MAX_ROUTINES)} : {}),
              ...(patch.showHoursOfWork !== undefined
                ? {showHoursOfWork: Boolean(patch.showHoursOfWork)}
                : {}),
              ...(patch.paydaySplitPlan !== undefined
                ? {paydaySplitPlan: normalizePaydaySplitPlan(patch.paydaySplitPlan)}
                : {}),
              ...(patch.notificationPrefs !== undefined
                ? {
                    notificationPrefs: {
                      ...(prev.notificationPrefs ?? {}),
                      ...patch.notificationPrefs,
                    },
                  }
                : {}),
            }
          : prev
      );
      if (!user) return;
      const path = `users/${user.uid}`;
      try {
        const payload: Record<string, unknown> = {updatedAt: serverTimestamp()};
        if (patch.displayName !== undefined) {
          payload.displayName =
            clampString(patch.displayName, LIMITS.DISPLAY_NAME_MAX) || 'stakd Member';
        }
        if (patch.nameConfirmed !== undefined) {
          payload.nameConfirmed = Boolean(patch.nameConfirmed);
        }
        if (patch.currency !== undefined) payload.currency = patch.currency;
        if (patch.dateFormat !== undefined) payload.dateFormat = patch.dateFormat;
        if (patch.theme !== undefined) payload.theme = patch.theme;
        if (patch.onboardingComplete !== undefined) {
          payload.onboardingComplete = Boolean(patch.onboardingComplete);
        }
        if (patch.privacyMode !== undefined) {
          payload.privacyMode = Boolean(patch.privacyMode);
        }
        if (patch.showSafeToSpend !== undefined) {
          payload.showSafeToSpend = Boolean(patch.showSafeToSpend);
        }
        if (patch.accentColor !== undefined) {
          payload.accentColor = normalizeHexColor(patch.accentColor);
        }
        if (patch.enabledModules !== undefined) {
          payload.enabledModules = Array.from(new Set(patch.enabledModules));
        }
        if (patch.disabledModules !== undefined) {
          payload.disabledModules = Array.from(new Set(patch.disabledModules));
        }
        if (patch.paydaySchedule !== undefined) {
          payload.paydaySchedule = patch.paydaySchedule;
        }
        if (patch.commuteStyle !== undefined) {
          payload.commuteStyle = patch.commuteStyle;
        }
        if (patch.pinnedCategoryIds !== undefined) {
          payload.pinnedCategoryIds = patch.pinnedCategoryIds.slice(0, 12);
        }
        if (patch.routines !== undefined) {
          payload.routines = patch.routines.slice(0, MAX_ROUTINES);
        }
        if (patch.monthlyNetIncome !== undefined) {
          payload.monthlyNetIncome =
            patch.monthlyNetIncome === null
              ? null
              : clampNumber(patch.monthlyNetIncome, 0, LIMITS.AMOUNT_MAX);
        }
        if (patch.workHoursPerMonth !== undefined) {
          payload.workHoursPerMonth =
            patch.workHoursPerMonth === null
              ? null
              : clampNumber(patch.workHoursPerMonth, 1, 744) || DEFAULT_WORK_HOURS_PER_MONTH;
        }
        if (patch.hourlyRate !== undefined) {
          payload.hourlyRate =
            patch.hourlyRate === null ? null : clampNumber(patch.hourlyRate, 0, LIMITS.AMOUNT_MAX);
        }
        if (patch.showHoursOfWork !== undefined) {
          payload.showHoursOfWork = Boolean(patch.showHoursOfWork);
        }
        if (patch.paydaySplitPlan !== undefined) {
          payload.paydaySplitPlan = normalizePaydaySplitPlan(patch.paydaySplitPlan);
        }
        if (patch.notificationPrefs !== undefined) {
          payload.notificationPrefs = {
            ...(profile?.notificationPrefs ?? {}),
            ...patch.notificationPrefs,
          };
        }
        if (patch.privacyMode !== undefined) {
          cancelPendingProfilePatch(['privacyMode']);
        }
        await updateDoc(doc(db, 'users', user.uid), payload);
      } catch (error) {
        handleCloudError(error, OperationType.UPDATE, path);
      }
    },
    [user, profile?.notificationPrefs, cancelPendingProfilePatch]
  );

  const toggleTheme = useCallback(async () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    await updatePreferences({theme: next});
  }, [theme, updatePreferences]);

  const togglePrivacyMode = useCallback(async () => {
    const next = !localPrivacyRef.current;
    localPrivacyRef.current = next;
    setLocalPrivacy(next);
    if (!isPublicDemo && !isDevFixtureActive) {
      try {
        window.localStorage.setItem(LOCAL_PRIVACY_KEY, String(next));
      } catch {
        // ignore storage quota errors
      }
    }
    if (!user) return;
    queueProfilePatch(user.uid, {privacyMode: next});
  }, [isPublicDemo, isDevFixtureActive, user, queueProfilePatch]);

  const toggleModule = useCallback(
    async (moduleKey: TrackModuleKey) => {
      const currentEnabled = profile?.enabledModules ?? [];
      const currentDisabled = profile?.disabledModules ?? [];
      if (moduleKey === 'investments') {
        if (investmentsEnabled) {
          await updatePreferences({
            enabledModules: currentEnabled.filter((m) => m !== 'investments'),
            disabledModules: Array.from(new Set([...currentDisabled, 'investments'])),
          });
        } else {
          await updatePreferences({
            enabledModules: Array.from(new Set([...currentEnabled, 'investments'])),
            disabledModules: currentDisabled.filter((m) => m !== 'investments'),
          });
        }
        return;
      }
      const exists = currentEnabled.includes(moduleKey);
      const next = exists
        ? currentEnabled.filter((m) => m !== moduleKey)
        : [...currentEnabled, moduleKey];
      await updatePreferences({enabledModules: next});
    },
    [profile?.enabledModules, profile?.disabledModules, investmentsEnabled, updatePreferences]
  );

  const saveDefaultSavingsTarget = useCallback(
    async (mode: SavingsTargetMode, value: number) => {
      if (!user) return;
      const path = `users/${user.uid}`;
      const maxVal = mode === 'percent' ? 100 : LIMITS.AMOUNT_MAX;
      const safeValue = clampNumber(value, 0, maxVal);
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          defaultSavingsTargetMode: mode,
          defaultSavingsTargetValue: safeValue,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleCloudError(error, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const saveMonthSavingsTarget = useCallback(
    async (monthKey: string, mode: SavingsTargetMode, value: number) => {
      if (!user) return;
      const safeMonthKey = LIMITS.MONTH_PATTERN.test(monthKey)
        ? monthKey
        : getCurrentMonthKey();
      const maxVal = mode === 'percent' ? 100 : LIMITS.AMOUNT_MAX;
      const safeValue = clampNumber(value, 0, maxVal);
      const path = `users/${user.uid}/savingsTargets/${safeMonthKey}`;
      const ref = doc(db, 'users', user.uid, 'savingsTargets', safeMonthKey);

      try {
        await setDoc(ref, {
          ownerId: user.uid,
          monthKey: safeMonthKey,
          mode,
          value: safeValue,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleCloudError(error, OperationType.WRITE, path);
      }
    },
    [user]
  );

  const clearMonthSavingsTarget = useCallback(
    async (monthKey: string) => {
      if (!user) return;
      if (!LIMITS.MONTH_PATTERN.test(monthKey)) return;
      const path = `users/${user.uid}/savingsTargets/${monthKey}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'savingsTargets', monthKey));
      } catch (error) {
        handleCloudError(error, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const syncCurrentSnapshot = useCallback(
    async (nextHoldings: Holding[]) => {
      if (!user) return;
      const monthKey = getCurrentMonthKey();
      const accountAssets = accounts.reduce(
        (sum, acc) => sum + Math.max(0, convertToBase(acc.balance, acc.currency)),
        0
      );
      const pocketAssets = pockets.reduce((sum, p) => {
        const parent = personalAccounts.find((a) => a.id === p.accountId);
        return sum + convertToBase(p.balance, parent?.currency ?? currency);
      }, 0);
      const holdingAssets = nextHoldings
        .filter((h) => h.assetClass !== 'debt')
        .reduce((sum, h) => sum + convertToBase(getHoldingMarketValue(h), h.currency ?? currency), 0);
      const forexAssets = forexPositions.reduce(
        (sum, fx) => sum + convertToBase(fx.amount, fx.foreignCurrency),
        0
      );

      const holdingDebt = nextHoldings
        .filter((h) => h.assetClass === 'debt')
        .reduce((sum, h) => sum + convertToBase(getHoldingMarketValue(h), h.currency ?? currency), 0);
      const cardDebt = creditCards.reduce(
        (sum, c) => sum + convertToBase(c.statementBalance, c.currency),
        0
      );
      const loanDebt = loans.reduce(
        (sum, l) => sum + convertToBase(l.remainingBalance, l.currency),
        0
      );

      const totalAssets = accountAssets + pocketAssets + holdingAssets + forexAssets;
      const totalLiabilities = holdingDebt + cardDebt + loanDebt;
      const netWorth = totalAssets - totalLiabilities;

      const snapPath = `users/${user.uid}/snapshots/${monthKey}`;
      const snapRef = doc(db, 'users', user.uid, 'snapshots', monthKey);

      try {
        const safeAssets = clampNumber(Math.round(totalAssets * 100) / 100, 0, LIMITS.QUANTITY_MAX);
        const safeLiab = clampNumber(
          Math.round(totalLiabilities * 100) / 100,
          0,
          LIMITS.QUANTITY_MAX
        );
        const safeNW = clampNumber(
          Math.round(netWorth * 100) / 100,
          -LIMITS.QUANTITY_MAX,
          LIMITS.QUANTITY_MAX
        );
        await setDoc(snapRef, {
          ownerId: user.uid,
          monthKey,
          totalAssets: safeAssets,
          totalLiabilities: safeLiab,
          netWorth: safeNW,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleCloudError(error, OperationType.WRITE, snapPath);
      }
    },
    [user, accounts, pockets, personalAccounts, currency, forexPositions, creditCards, loans, convertToBase]
  );

  // Category Groups
  const saveCategoryGroup = useCallback(
    async (input: CategoryGroupInput, existingId?: string) => {
      if (!user) return;
      const docId = existingId || makeSafeDocId('grp');
      const path = `users/${user.uid}/categoryGroups/${docId}`;
      const ref = doc(db, 'users', user.uid, 'categoryGroups', docId);
      const cleanName = clampString(input.name, LIMITS.CATEGORY_NAME_MAX) || 'Group';
      const sortOrder = clampNumber(input.sortOrder ?? categoryGroups.length, 0, 1000);

      try {
        if (existingId) {
          await updateDoc(ref, {
            name: cleanName,
            groupType: input.groupType,
            color: input.color,
            icon: input.icon,
            sortOrder,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            ownerId: user.uid,
            name: cleanName,
            groupType: input.groupType,
            color: input.color,
            icon: input.icon,
            sortOrder,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleCloudError(
          error,
          existingId ? OperationType.UPDATE : OperationType.CREATE,
          path
        );
      }
    },
    [user, categoryGroups.length]
  );

  const deleteCategoryGroup = useCallback(
    async (id: string) => {
      if (!user) return;
      const path = `users/${user.uid}/categoryGroups/${id}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'categoryGroups', id));
      } catch (error) {
        handleCloudError(error, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const reorderCategoryGroups = useCallback(
    async (orderedIds: string[]) => {
      if (orderedIds.length === 0) return;
      const orderMap = {...readOrderMap(LOCAL_GROUP_ORDER_KEY)};
      orderedIds.forEach((id, idx) => {
        orderMap[id] = idx;
      });
      writeOrderMap(LOCAL_GROUP_ORDER_KEY, orderMap);

      setCategoryGroups((prev) =>
        [...prev]
          .map((g) => (typeof orderMap[g.id] === 'number' ? {...g, sortOrder: orderMap[g.id]} : g))
          .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
      );

      if (!user) return;
      try {
        const batch = writeBatch(db);
        orderedIds.forEach((id, idx) => {
          batch.update(doc(db, 'users', user.uid, 'categoryGroups', id), {
            sortOrder: idx,
            updatedAt: serverTimestamp(),
          });
        });
        await batch.commit();
      } catch {
        // Graceful fallback: local order already saved
      }
    },
    [user]
  );

  // Categories
  const saveCategory = useCallback(
    async (input: CategoryInput, existingId?: string): Promise<BudgetCategory | null> => {
      if (!user) return null;
      const docId = existingId || makeSafeDocId('cat');
      const path = `users/${user.uid}/budgetCategories/${docId}`;
      const ref = doc(db, 'users', user.uid, 'budgetCategories', docId);
      const cleanName = clampString(input.name, LIMITS.CATEGORY_NAME_MAX) || 'General';
      const cleanLimit = clampNumber(input.monthlyLimit, 0, LIMITS.AMOUNT_MAX);
      const extra: Record<string, unknown> = {};
      if (input.groupId !== undefined) extra.groupId = clampString(input.groupId, LIMITS.ID_MAX);
      if (input.categoryType !== undefined) extra.categoryType = input.categoryType;
      if (typeof input.sortOrder === 'number' && Number.isFinite(input.sortOrder)) {
        extra.sortOrder = clampNumber(input.sortOrder, 0, 10_000);
      }

      try {
        if (existingId) {
          await updateDoc(ref, {
            name: cleanName,
            monthlyLimit: cleanLimit,
            color: input.color,
            icon: input.icon,
            ...extra,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            ownerId: user.uid,
            name: cleanName,
            monthlyLimit: cleanLimit,
            color: input.color,
            icon: input.icon,
            ...extra,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return {
          id: docId,
          ownerId: user.uid,
          name: cleanName,
          monthlyLimit: cleanLimit,
          color: input.color,
          icon: input.icon,
          ...(input.groupId ? {groupId: clampString(input.groupId, LIMITS.ID_MAX)} : {}),
          categoryType: input.categoryType ?? 'expense',
          ...(typeof input.sortOrder === 'number' ? {sortOrder: input.sortOrder} : {}),
        };
      } catch (error) {
        handleCloudError(
          error,
          existingId ? OperationType.UPDATE : OperationType.CREATE,
          path
        );
        return null;
      }
    },
    [user]
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      if (!user) return;
      const path = `users/${user.uid}/budgetCategories/${id}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'budgetCategories', id));
      } catch (error) {
        handleCloudError(error, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const reorderCategories = useCallback(
    async (orderedIds: string[]) => {
      if (orderedIds.length === 0) return;
      const orderMap = {...readOrderMap(LOCAL_CAT_ORDER_KEY)};
      orderedIds.forEach((id, idx) => {
        orderMap[id] = idx;
      });
      writeOrderMap(LOCAL_CAT_ORDER_KEY, orderMap);

      setCategories((prev) =>
        [...prev]
          .map((c) => (typeof orderMap[c.id] === 'number' ? {...c, sortOrder: orderMap[c.id]} : c))
          .sort(
            (a, b) =>
              (a.sortOrder ?? 9999) - (b.sortOrder ?? 9999) || a.name.localeCompare(b.name)
          )
      );

      if (!user) return;
      try {
        const batch = writeBatch(db);
        orderedIds.forEach((id, idx) => {
          batch.update(doc(db, 'users', user.uid, 'budgetCategories', id), {
            sortOrder: idx,
            updatedAt: serverTimestamp(),
          });
        });
        await batch.commit();
      } catch {
        // Graceful fallback: local order already saved
      }
    },
    [user]
  );

  // Accounts & Pockets
  const saveAccount = useCallback(
    async (input: AccountInput, existingId?: string, existingScope?: 'mine' | 'together') => {
      if (!user) return;
      const targetScope =
        existingScope ?? (input.scope === 'together' && togetherSpace ? 'together' : 'mine');
      const docId = existingId || makeSafeDocId('acc');
      const cleanName = clampString(input.name, LIMITS.ACCOUNT_NAME_MAX) || 'Account';
      const cleanPreset = clampString(input.preset || 'custom', 40) || 'custom';
      const cleanInstitution = clampString(input.institution || '', LIMITS.INSTITUTION_MAX);
      const cleanNote = clampString(input.note || '', LIMITS.NOTE_MAX);
      const cleanBalance = clampNumber(
        roundMoney(input.balance),
        -LIMITS.QUANTITY_MAX,
        LIMITS.QUANTITY_MAX
      );
      const tierField =
        input.liquidityTier !== undefined ? {liquidityTier: input.liquidityTier} : {};
      const thresholdField =
        input.lowBalanceThreshold !== undefined
          ? {
              lowBalanceThreshold:
                input.lowBalanceThreshold === null
                  ? null
                  : clampNumber(input.lowBalanceThreshold, 0, LIMITS.AMOUNT_MAX),
            }
          : {};
      const interestRateField =
        input.interestRatePa !== undefined
          ? {
              interestRatePa:
                input.interestRatePa === null
                  ? null
                  : Math.round(clampNumber(input.interestRatePa, 0, 100) * 100) / 100,
            }
          : {};
      const resolvedExcludeFromSafeToSpend =
        input.excludeFromSafeToSpend !== undefined
          ? input.excludeFromSafeToSpend
          : !existingId && input.accountType === 'stored_value'
            ? true
            : undefined;
      const safeToSpendField =
        resolvedExcludeFromSafeToSpend !== undefined
          ? {excludeFromSafeToSpend: resolvedExcludeFromSafeToSpend}
          : {};
      const archivedField =
        input.archived !== undefined ? {archived: input.archived} : {};

      if (targetScope === 'together' && togetherSpace) {
        const path = `spaces/${togetherSpace.id}/accounts/${docId}`;
        const ref = doc(db, 'spaces', togetherSpace.id, 'accounts', docId);
        const ownerName =
          clampString(profile?.displayName || user.displayName || 'You', LIMITS.DISPLAY_NAME_MAX) ||
          'You';
        try {
          if (existingId) {
            await updateDoc(ref, {
              name: cleanName,
              preset: cleanPreset,
              accountType: input.accountType,
              ...tierField,
              ...thresholdField,
              ...interestRateField,
              ...safeToSpendField,
              ...archivedField,
              currency: input.currency,
              balance: cleanBalance,
              institution: cleanInstitution,
              color: input.color,
              note: cleanNote,
              ownerName,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(ref, {
              ownerId: user.uid,
              ownerName,
              memberIds: togetherSpace.memberIds,
              name: cleanName,
              preset: cleanPreset,
              accountType: input.accountType,
              ...tierField,
              ...thresholdField,
              ...interestRateField,
              ...safeToSpendField,
              ...archivedField,
              currency: input.currency,
              balance: cleanBalance,
              institution: cleanInstitution,
              color: input.color,
              note: cleanNote,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          handleCloudError(
            error,
            existingId ? OperationType.UPDATE : OperationType.CREATE,
            path
          );
        }
        return;
      }

      const path = `users/${user.uid}/accounts/${docId}`;
      const ref = doc(db, 'users', user.uid, 'accounts', docId);
      try {
        if (existingId) {
          await updateDoc(ref, {
            name: cleanName,
            preset: cleanPreset,
            accountType: input.accountType,
            ...tierField,
            ...thresholdField,
            ...interestRateField,
            ...safeToSpendField,
            ...archivedField,
            currency: input.currency,
            balance: cleanBalance,
            institution: cleanInstitution,
            color: input.color,
            note: cleanNote,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            ownerId: user.uid,
            name: cleanName,
            preset: cleanPreset,
            accountType: input.accountType,
            ...tierField,
            ...thresholdField,
            ...interestRateField,
            ...safeToSpendField,
            ...archivedField,
            currency: input.currency,
            balance: cleanBalance,
            institution: cleanInstitution,
            color: input.color,
            note: cleanNote,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleCloudError(
          error,
          existingId ? OperationType.UPDATE : OperationType.CREATE,
          path
        );
      }
    },
    [user, togetherSpace, profile?.displayName]
  );

  const reconcileAccountBalance = useCallback(
    async (
      account: Account,
      actualTotalBalance: number,
      note?: string,
      options?: {mode?: ReconcileBalanceMode}
    ): Promise<{delta: number; mode?: ReconcileBalanceMode}> => {
      const cleanActualTotal = validateActualBalance(actualTotalBalance);
      if (cleanActualTotal === null) {
        return {delta: 0};
      }
      const accountPocketsTotal =
        account.scope !== 'together'
          ? pockets
              .filter((p) => p.accountId === account.id)
              .reduce((sum, p) => sum + p.balance, 0)
          : 0;
      const {delta, nextSpendableBalance} = computeAccountReconciliation({
        spendableBalance: account.balance,
        pocketsTotal: accountPocketsTotal,
        actualTotal: cleanActualTotal,
      });
      if (!user || account.ownerId !== user.uid || Math.abs(delta) < 0.005) {
        return {delta: 0};
      }
      const nextSpendableClamped = clampNumber(
        nextSpendableBalance,
        -LIMITS.QUANTITY_MAX,
        LIMITS.QUANTITY_MAX
      );

      const existingInterestCat = categories.find((c) => {
        const norm = c.name.trim().toLowerCase();
        return norm === 'interest' || norm === 'interest earned';
      });
      const classification = buildReconcileClassification({
        delta,
        requestedMode: options?.mode,
        accountName: account.name,
        existingInterestCategory: existingInterestCat
          ? {id: existingInterestCat.id, name: existingInterestCat.name}
          : null,
      });

      const isShared = account.scope === 'together' && Boolean(togetherSpace);
      const txId = makeSafeDocId(classification.effectiveMode === 'interest' ? 'int' : 'recadj');
      const today = getTodayISO();
      const monthKey = today.slice(0, 7);
      const loggedByName =
        clampString(profile?.displayName || user.displayName || 'You', LIMITS.DISPLAY_NAME_MAX) ||
        'You';
      const defaultNote =
        classification.effectiveMode === 'interest'
          ? `Interest earned on ${account.name}`
          : 'Reconciled balance to match reality';
      const safeNote = clampString(note?.trim() || defaultNote, LIMITS.NOTE_MAX);

      const accRef =
        isShared && togetherSpace
          ? doc(db, 'spaces', togetherSpace.id, 'accounts', account.id)
          : doc(db, 'users', user.uid, 'accounts', account.id);
      const txRef =
        isShared && togetherSpace
          ? doc(db, 'spaces', togetherSpace.id, 'transactions', txId)
          : doc(db, 'users', user.uid, 'transactions', txId);

      const batch = writeBatch(db);
      batch.update(accRef, {
        balance: nextSpendableClamped,
        updatedAt: serverTimestamp(),
      });

      if (classification.effectiveMode === 'interest' && !existingInterestCat) {
        const interestCatRef = doc(db, 'users', user.uid, 'budgetCategories', classification.categoryId);
        batch.set(interestCatRef, {
          ownerId: user.uid,
          name: classification.categoryName,
          monthlyLimit: 0,
          color: 'sky',
          icon: 'sparkles',
          categoryType: 'income',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const fxSnap = buildHistoricalFxSnapshot({
        amount: Math.abs(delta),
        txCurrency: account.currency,
        baseCurrency: currency,
        fxRates,
      });

      const txPayload: Record<string, unknown> = {
        ownerId: user.uid,
        type: classification.type,
        isReconciliation: classification.isReconciliation,
        isBalanceAdjustment: classification.isBalanceAdjustment,
        amount: roundMoney(Math.abs(delta)),
        categoryId: classification.categoryId,
        categoryName: classification.categoryName,
        merchant: clampString(classification.merchant, LIMITS.MERCHANT_MAX),
        note: safeNote,
        date: today,
        time: getCurrentTimeHHMM(),
        monthKey,
        accountId: account.id,
        accountName: clampString(account.name, LIMITS.ACCOUNT_NAME_MAX),
        currency: account.currency,
        ...fxSnap,
        tags: classification.tags,
        loggedByName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (isShared && togetherSpace) {
        txPayload.memberIds = togetherSpace.memberIds;
      }
      batch.set(txRef, txPayload);

      try {
        await batch.commit();
      } catch (error) {
        handleCloudError(error, OperationType.WRITE, `accounts/${account.id}/reconcile`);
      }
      return {delta, mode: classification.effectiveMode};
    },
    [user, togetherSpace, pockets, categories, profile?.displayName, currency, fxRates]
  );

  const archiveAccount = useCallback(
    async (account: Account, archived: boolean) => {
      if (!user || account.ownerId !== user.uid) return;
      const isShared = account.scope === 'together' && Boolean(togetherSpace);
      const path = isShared
        ? `spaces/${togetherSpace!.id}/accounts/${account.id}`
        : `users/${user.uid}/accounts/${account.id}`;
      const ref = isShared
        ? doc(db, 'spaces', togetherSpace!.id, 'accounts', account.id)
        : doc(db, 'users', user.uid, 'accounts', account.id);
      try {
        await updateDoc(ref, {
          archived,
          archivedAt: archived ? new Date().toISOString() : '',
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleCloudError(error, OperationType.UPDATE, path);
      }
    },
    [user, togetherSpace]
  );

  const deleteAccount = useCallback(
    async (account: Account) => {
      if (!user) return;
      if (account.ownerId !== user.uid) return;
      if (account.qrPath) {
        void deleteReceiptObjects({
          paths: [account.qrPath],
          useSupabase: Boolean(isSupabaseConfigured),
        });
      }
      if (account.scope === 'together' && togetherSpace) {
        const path = `spaces/${togetherSpace.id}/accounts/${account.id}`;
        try {
          await deleteDoc(doc(db, 'spaces', togetherSpace.id, 'accounts', account.id));
        } catch (error) {
          handleCloudError(error, OperationType.DELETE, path);
        }
        return;
      }

      const path = `users/${user.uid}/accounts/${account.id}`;
      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'users', user.uid, 'accounts', account.id));
        pockets
          .filter((p) => p.accountId === account.id)
          .forEach((p) => batch.delete(doc(db, 'users', user.uid, 'pockets', p.id)));
        await batch.commit();
      } catch (error) {
        handleCloudError(error, OperationType.DELETE, path);
      }
    },
    [user, togetherSpace, pockets]
  );

  const reorderAccounts = useCallback(
    async (orderedIds: string[]) => {
      if (!user || orderedIds.length === 0) return;
      const byId = new Map(accounts.map((a) => [a.id, a]));
      try {
        const batch = writeBatch(db);
        let updated = 0;
        orderedIds.forEach((id, index) => {
          const acc = byId.get(id);
          if (!acc || acc.ownerId !== user.uid) return;
          const isShared = acc.scope === 'together' && Boolean(togetherSpace);
          const ref = isShared
            ? doc(db, 'spaces', togetherSpace!.id, 'accounts', acc.id)
            : doc(db, 'users', user.uid, 'accounts', acc.id);
          batch.update(ref, {sortOrder: index, updatedAt: serverTimestamp()});
          updated += 1;
        });
        if (updated > 0) await batch.commit();
      } catch (error) {
        handleCloudError(error, OperationType.UPDATE, `users/${user.uid}/accounts/reorder`);
      }
    },
    [user, accounts, togetherSpace]
  );

  const toggleAccountExcludeFromTotal = useCallback(
    async (account: Account, exclude: boolean) => {
      if (!user || account.ownerId !== user.uid) return;
      const isShared = account.scope === 'together' && Boolean(togetherSpace);
      const path = isShared
        ? `spaces/${togetherSpace!.id}/accounts/${account.id}`
        : `users/${user.uid}/accounts/${account.id}`;
      const ref = isShared
        ? doc(db, 'spaces', togetherSpace!.id, 'accounts', account.id)
        : doc(db, 'users', user.uid, 'accounts', account.id);
      try {
        await updateDoc(ref, {
          excludeFromTotal: exclude,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleCloudError(error, OperationType.UPDATE, path);
      }
    },
    [user, togetherSpace]
  );

  const updateAccountQr = useCallback(
    async (
      account: Account,
      qr: {qrPath: string; qrBytes: number; qrMime: string} | null
    ) => {
      if (!user || account.ownerId !== user.uid) return;
      const prevQrPath = account.qrPath;
      const isShared = account.scope === 'together' && Boolean(togetherSpace);
      const path = isShared
        ? `spaces/${togetherSpace!.id}/accounts/${account.id}`
        : `users/${user.uid}/accounts/${account.id}`;
      const ref = isShared
        ? doc(db, 'spaces', togetherSpace!.id, 'accounts', account.id)
        : doc(db, 'users', user.uid, 'accounts', account.id);
      try {
        await updateDoc(ref, {
          qrPath: qr ? qr.qrPath : null,
          qrBytes: qr ? qr.qrBytes : null,
          qrMime: qr ? qr.qrMime : null,
          updatedAt: serverTimestamp(),
        });
        if (prevQrPath && prevQrPath !== qr?.qrPath) {
          void deleteReceiptObjects({
            paths: [prevQrPath],
            useSupabase: Boolean(isSupabaseConfigured),
          });
        }
      } catch (error) {
        handleCloudError(error, OperationType.UPDATE, path);
      }
    },
    [user, togetherSpace]
  );

  const savePocket = useCallback(
    async (input: PocketInput, existingId?: string) => {
      if (!user) return;
      const docId = existingId || makeSafeDocId('pkt');
      const path = `users/${user.uid}/pockets/${docId}`;
      const ref = doc(db, 'users', user.uid, 'pockets', docId);
      const cleanName = clampString(input.name, LIMITS.ACCOUNT_NAME_MAX) || 'Savings Pocket';
      const cleanBalance = clampNumber(input.balance, 0, LIMITS.QUANTITY_MAX);
      const cleanTarget = clampNumber(input.targetAmount, 0, LIMITS.QUANTITY_MAX);
      const cleanNote = clampString(input.note || '', LIMITS.SHORT_NOTE_MAX);

      try {
        if (existingId) {
          await updateDoc(ref, {
            name: cleanName,
            balance: cleanBalance,
            targetAmount: cleanTarget,
            note: cleanNote,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            ownerId: user.uid,
            accountId: input.accountId,
            name: cleanName,
            balance: cleanBalance,
            targetAmount: cleanTarget,
            note: cleanNote,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleCloudError(
          error,
          existingId ? OperationType.UPDATE : OperationType.CREATE,
          path
        );
      }
    },
    [user, togetherSpace?.id]
  );

  const transferPocketFunds = useCallback(
    async (pocket: Pocket, direction: 'to_pocket' | 'to_account', amount: number) => {
      if (!user) return;
      const parentAccount = personalAccounts.find((a) => a.id === pocket.accountId);
      if (!parentAccount) return;
      const cleanAmt = clampNumber(amount, 0.01, LIMITS.AMOUNT_MAX);
      const actualAmt = direction === 'to_account' ? Math.min(cleanAmt, pocket.balance) : cleanAmt;
      if (actualAmt <= 0) return;

      const nextPocketBalance =
        direction === 'to_pocket'
          ? Math.round((pocket.balance + actualAmt) * 100) / 100
          : Math.max(0, Math.round((pocket.balance - actualAmt) * 100) / 100);
      const nextAccountBalance =
        direction === 'to_pocket'
          ? Math.round((parentAccount.balance - actualAmt) * 100) / 100
          : Math.round((parentAccount.balance + actualAmt) * 100) / 100;

      const batch = writeBatch(db);
      batch.update(doc(db, 'users', user.uid, 'pockets', pocket.id), {
        balance: nextPocketBalance,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', user.uid, 'accounts', parentAccount.id), {
        balance: nextAccountBalance,
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (error) {
        handleCloudError(error, OperationType.UPDATE, `users/${user.uid}/pockets/${pocket.id}`);
      }
    },
    [user, personalAccounts]
  );

  const closePocketAndRefund = useCallback(
    async (pocket: Pocket) => {
      if (!user) return;
      const parentAccount = personalAccounts.find((a) => a.id === pocket.accountId);
      const batch = writeBatch(db);
      batch.delete(doc(db, 'users', user.uid, 'pockets', pocket.id));
      if (parentAccount && pocket.balance > 0) {
        batch.update(doc(db, 'users', user.uid, 'accounts', parentAccount.id), {
          balance: Math.round((parentAccount.balance + pocket.balance) * 100) / 100,
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (error) {
        handleCloudError(error, OperationType.DELETE, `users/${user.uid}/pockets/${pocket.id}`);
      }
    },
    [user, personalAccounts]
  );

  // Helper to apply centavo-exact account & credit card deltas inside a Supabase writeBatch
  const applyLedgerDeltasToBatch = useCallback(
    (batch: ReturnType<typeof writeBatch>, deltas: LedgerBalanceDeltas) => {
      if (!user) return;
      for (const [accId, deltaCents] of deltas.accountDeltasCents.entries()) {
        if (deltaCents === 0) continue;
        const acc = accounts.find((a) => a.id === accId && a.ownerId === user.uid);
        if (!acc) continue;
        const nextBal = clampNumber(
          fromCents(toCents(acc.balance) + deltaCents),
          -LIMITS.QUANTITY_MAX,
          LIMITS.QUANTITY_MAX
        );
        const accRef =
          acc.scope === 'together' && togetherSpace
            ? doc(db, 'spaces', togetherSpace.id, 'accounts', acc.id)
            : doc(db, 'users', user.uid, 'accounts', acc.id);
        batch.update(accRef, {balance: nextBal, updatedAt: serverTimestamp()});
      }
      for (const [cardId, deltaCents] of deltas.cardDeltasCents.entries()) {
        if (deltaCents === 0) continue;
        const card = creditCards.find((c) => c.id === cardId && c.ownerId === user.uid);
        if (!card) continue;
        const nextCardBal = clampNumber(
          fromCents(Math.max(0, toCents(card.statementBalance) + deltaCents)),
          0,
          LIMITS.UNIT_PRICE_MAX
        );
        batch.update(doc(db, 'users', user.uid, 'creditCards', card.id), {
          statementBalance: nextCardBal,
          updatedAt: serverTimestamp(),
        });
      }
    },
    [user, accounts, creditCards, togetherSpace]
  );

  // Transactions (supports income, expense, cashback, account-to-account transfer, atomic edits, locked historical FX, and optional recurring creation)
  const saveTransaction = useCallback(
    async (
      input: TransactionInput,
      existingId?: string,
      existingScope?: 'mine' | 'together'
    ): Promise<Transaction | null> => {
      if (!user) return null;
      const targetScope =
        existingScope ?? (input.scope === 'together' && togetherSpace ? 'together' : 'mine');
      const docId = existingId || makeSafeDocId('tx');
      const existingTx = existingId ? transactions.find((t) => t.id === existingId) : undefined;

      const isAdj = Boolean(input.isReconciliation || input.isBalanceAdjustment);
      const safeAmount = validateTransactionAmount(input.amount, {isAdjustment: isAdj});
      if (safeAmount === null) {
        return null;
      }

      const safeDate = isValidIsoDate(input.date)
        ? input.date
        : getTodayISO();
      const safeTime =
        input.time && /^\d{1,2}:\d{2}$/.test(input.time.trim())
          ? input.time
              .trim()
              .split(':')
              .map((p) => p.padStart(2, '0'))
              .join(':')
          : existingId
            ? existingTx?.time
            : getCurrentTimeHHMM();
      const monthKey = safeDate.slice(0, 7);
      const safeCategoryId =
        input.type === 'transfer'
          ? 'transfer'
          : input.type === 'income'
            ? LIMITS.ID_PATTERN.test(input.categoryId)
              ? input.categoryId.slice(0, LIMITS.ID_MAX)
              : 'income'
            : LIMITS.ID_PATTERN.test(input.categoryId)
              ? input.categoryId.slice(0, LIMITS.ID_MAX)
              : 'general';
      const safeCategoryName =
        input.type === 'transfer'
          ? 'Transfer'
          : input.type === 'income'
            ? clampString(input.categoryName || 'Salary', LIMITS.CATEGORY_NAME_MAX) || 'Salary'
            : clampString(input.categoryName || 'General', LIMITS.CATEGORY_NAME_MAX) || 'General';

      const linkedAccount = input.accountId
        ? accounts.find((a) => a.id === input.accountId)
        : undefined;
      const linkedCard =
        !linkedAccount && input.accountId
          ? creditCards.find((c) => c.id === input.accountId)
          : undefined;
      const linkedToAccount = input.toAccountId
        ? accounts.find((a) => a.id === input.toAccountId)
        : undefined;
      const linkedToCard =
        !linkedToAccount && input.toAccountId
          ? creditCards.find((c) => c.id === input.toAccountId)
          : undefined;

      const safeAccountId = linkedAccount?.id ?? linkedCard?.id ?? '';
      const safeAccountName = linkedAccount
        ? clampString(linkedAccount.name, LIMITS.ACCOUNT_NAME_MAX)
        : linkedCard
          ? clampString(linkedCard.name, LIMITS.ACCOUNT_NAME_MAX)
          : clampString(input.accountName || '', LIMITS.ACCOUNT_NAME_MAX);
      const safeToAccountId = linkedToAccount?.id ?? linkedToCard?.id ?? '';
      const safeToAccountName = linkedToAccount
        ? clampString(linkedToAccount.name, LIMITS.ACCOUNT_NAME_MAX)
        : linkedToCard
          ? clampString(linkedToCard.name, LIMITS.ACCOUNT_NAME_MAX)
          : clampString(input.toAccountName || '', LIMITS.ACCOUNT_NAME_MAX);

      const safeCurrency: CurrencyCode =
        input.currency ?? linkedAccount?.currency ?? linkedCard?.currency ?? currency;

      // Preserve locked historical FX on unchanged edits, or snapshot at save time for non-base currency
      const hasExplicitFxOverride =
        (typeof input.baseAmountSnapshot === 'number' &&
          Number.isFinite(input.baseAmountSnapshot) &&
          input.baseAmountSnapshot > 0) ||
        (typeof input.fxRateAtTx === 'number' &&
          Number.isFinite(input.fxRateAtTx) &&
          input.fxRateAtTx > 0);
      const canPreserveExistingFx =
        Boolean(existingTx) &&
        !hasExplicitFxOverride &&
        safeCurrency !== currency &&
        (existingTx?.currency ?? currency) === safeCurrency &&
        existingTx?.baseCurrencyAtTx === currency &&
        typeof existingTx?.fxRateAtTx === 'number' &&
        existingTx.fxRateAtTx > 0;
      const fxSnapshot = canPreserveExistingFx
        ? buildHistoricalFxSnapshot({
            amount: safeAmount,
            txCurrency: safeCurrency,
            baseCurrency: currency,
            fxRates,
            manualFxRate: existingTx!.fxRateAtTx,
            manualBaseAmount:
              toCents(existingTx!.amount) === toCents(safeAmount)
                ? existingTx!.baseAmountSnapshot
                : undefined,
            fxRateSource: existingTx!.fxRateSource ?? 'live',
          })
        : buildHistoricalFxSnapshot({
            amount: safeAmount,
            txCurrency: safeCurrency,
            baseCurrency: currency,
            fxRates,
            manualFxRate: input.fxRateAtTx,
            manualBaseAmount: input.baseAmountSnapshot,
            fxRateSource: input.fxRateSource,
          });
      const safeToCurrency: CurrencyCode | undefined =
        input.type === 'transfer'
          ? input.toCurrency ?? linkedToAccount?.currency ?? linkedToCard?.currency ?? safeCurrency
          : undefined;
      const safeToAmount: number | undefined =
        input.type === 'transfer'
          ? clampNumber(
              typeof input.toAmount === 'number' &&
                Number.isFinite(input.toAmount) &&
                input.toAmount > 0
                ? roundMoney(input.toAmount)
                : roundMoney(
                    convertAmount(safeAmount, safeCurrency, safeToCurrency ?? safeCurrency, fxRates)
                  ),
              0.01,
              LIMITS.AMOUNT_MAX
            )
          : undefined;
      const safeTransferFee: number | undefined =
        input.type === 'transfer' &&
        typeof input.transferFee === 'number' &&
        Number.isFinite(input.transferFee) &&
        input.transferFee > 0
          ? clampNumber(Math.round(input.transferFee * 100) / 100, 0, LIMITS.AMOUNT_MAX)
          : undefined;
      const safeExpenseFee: number | undefined =
        input.type === 'expense' &&
        typeof input.fee === 'number' &&
        Number.isFinite(input.fee) &&
        input.fee > 0
          ? clampNumber(Math.round(input.fee * 100) / 100, 0, LIMITS.AMOUNT_MAX)
          : undefined;
      const safeCashback: number | undefined =
        input.type === 'expense' &&
        typeof input.cashback === 'number' &&
        Number.isFinite(input.cashback) &&
        input.cashback > 0
          ? clampNumber(Math.round(input.cashback * 100) / 100, 0, LIMITS.AMOUNT_MAX)
          : undefined;
      const cashbackTargetId =
        safeCashback !== undefined ? input.cashbackAccountId || safeAccountId || '' : '';
      const linkedCashbackAccount = cashbackTargetId
        ? accounts.find((a) => a.id === cashbackTargetId)
        : undefined;
      const safeCashbackAccountId = linkedCashbackAccount?.id ?? '';
      const safeCashbackAccountName = linkedCashbackAccount
        ? clampString(linkedCashbackAccount.name, LIMITS.ACCOUNT_NAME_MAX)
        : clampString(input.cashbackAccountName || '', LIMITS.ACCOUNT_NAME_MAX);

      const defaultMerchant =
        input.type === 'transfer'
          ? safeAccountName && safeToAccountName
            ? linkedToCard
              ? `Card Payment · ${safeAccountName} → ${safeToAccountName}`
              : `Transfer ${safeAccountName} → ${safeToAccountName}`
            : 'Account Transfer'
          : input.type === 'income'
            ? 'Income Deposit'
            : 'Expense';
      const safeMerchant = clampString(input.merchant, LIMITS.MERCHANT_MAX) || defaultMerchant;
      const safeNote = clampString(input.note || '', LIMITS.NOTE_MAX);
      const safeTags = cleanTags(input.tags);
      const loggedByName =
        clampString(profile?.displayName || user.displayName || 'You', LIMITS.DISPLAY_NAME_MAX) ||
        'You';

      const isShared = targetScope === 'together' && Boolean(togetherSpace);
      const path = isShared
        ? `spaces/${togetherSpace!.id}/transactions/${docId}`
        : `users/${user.uid}/transactions/${docId}`;
      const txRef = isShared
        ? doc(db, 'spaces', togetherSpace!.id, 'transactions', docId)
        : doc(db, 'users', user.uid, 'transactions', docId);

      try {
        const batch = writeBatch(db);
        const optionalFields: Record<string, unknown> = {
          currency: safeCurrency,
          tags: safeTags,
          loggedByName,
        };
        if (safeTime) optionalFields.time = safeTime;
        if (safeAccountId) optionalFields.accountId = safeAccountId;
        else if (existingId) optionalFields.accountId = '';
        if (safeAccountName) optionalFields.accountName = safeAccountName;
        else if (existingId) optionalFields.accountName = '';
        const resolvedReceiptPath =
          input.receiptPath === null
            ? undefined
            : typeof input.receiptPath === 'string' && input.receiptPath.trim()
              ? input.receiptPath.trim()
              : existingTx?.receiptPath;
        const resolvedReceiptBytes =
          input.receiptPath === null
            ? undefined
            : typeof input.receiptBytes === 'number' && input.receiptBytes > 0
              ? input.receiptBytes
              : existingTx?.receiptBytes;
        const resolvedReceiptMime =
          input.receiptPath === null
            ? undefined
            : typeof input.receiptMime === 'string' && input.receiptMime.trim()
              ? input.receiptMime.trim()
              : existingTx?.receiptMime;
        if (input.receiptPath === null) {
          optionalFields.receiptPath = null;
          optionalFields.receiptBytes = null;
          optionalFields.receiptMime = null;
        } else if (resolvedReceiptPath) {
          optionalFields.receiptPath = resolvedReceiptPath;
          if (resolvedReceiptBytes !== undefined) optionalFields.receiptBytes = resolvedReceiptBytes;
          if (resolvedReceiptMime) optionalFields.receiptMime = resolvedReceiptMime;
        }
        if (isAdj) {
          optionalFields.isReconciliation = true;
          optionalFields.isBalanceAdjustment = true;
        }
        if (fxSnapshot.baseAmountSnapshot !== undefined) {
          optionalFields.fxRateAtTx = fxSnapshot.fxRateAtTx;
          optionalFields.baseCurrencyAtTx = fxSnapshot.baseCurrencyAtTx;
          optionalFields.baseAmountSnapshot = fxSnapshot.baseAmountSnapshot;
          optionalFields.fxRateSource = fxSnapshot.fxRateSource;
        } else if (existingId && existingTx?.baseAmountSnapshot !== undefined) {
          optionalFields.fxRateAtTx = null;
          optionalFields.baseCurrencyAtTx = null;
          optionalFields.baseAmountSnapshot = null;
          optionalFields.fxRateSource = null;
        }
        if (input.type === 'expense') {
          if (existingId) {
            optionalFields.fee = safeExpenseFee ?? 0;
            optionalFields.cashback = safeCashback ?? 0;
            optionalFields.cashbackAccountId = safeCashback ? safeCashbackAccountId : '';
            optionalFields.cashbackAccountName = safeCashback ? safeCashbackAccountName : '';
            optionalFields.toAccountId = '';
            optionalFields.toAccountName = '';
            optionalFields.transferFee = 0;
          } else {
            if (safeExpenseFee !== undefined) optionalFields.fee = safeExpenseFee;
            if (safeCashback !== undefined) {
              optionalFields.cashback = safeCashback;
              if (safeCashbackAccountId) optionalFields.cashbackAccountId = safeCashbackAccountId;
              if (safeCashbackAccountName) optionalFields.cashbackAccountName = safeCashbackAccountName;
            }
          }
        } else if (input.type === 'income' && existingId) {
          optionalFields.fee = 0;
          optionalFields.cashback = 0;
          optionalFields.cashbackAccountId = '';
          optionalFields.cashbackAccountName = '';
          optionalFields.toAccountId = '';
          optionalFields.toAccountName = '';
          optionalFields.transferFee = 0;
        }
        if (input.type === 'transfer') {
          if (safeToAccountId) optionalFields.toAccountId = safeToAccountId;
          if (safeToAccountName) optionalFields.toAccountName = safeToAccountName;
          if (safeToAmount !== undefined) optionalFields.toAmount = safeToAmount;
          if (safeToCurrency) optionalFields.toCurrency = safeToCurrency;
          if (existingId) {
            optionalFields.transferFee = safeTransferFee ?? 0;
            optionalFields.fee = 0;
            optionalFields.cashback = 0;
            optionalFields.cashbackAccountId = '';
            optionalFields.cashbackAccountName = '';
          } else if (safeTransferFee !== undefined) {
            optionalFields.transferFee = safeTransferFee;
          }
        }

        const builtNextTx: Transaction = {
          id: docId,
          ownerId: user.uid,
          type: input.type,
          amount: safeAmount,
          categoryId: safeCategoryId,
          categoryName: safeCategoryName,
          merchant: safeMerchant,
          note: safeNote,
          date: safeDate,
          ...(safeTime ? {time: safeTime} : {}),
          monthKey,
          ...(safeAccountId ? {accountId: safeAccountId} : {}),
          ...(safeAccountName ? {accountName: safeAccountName} : {}),
          ...(input.type === 'transfer' && safeToAccountId ? {toAccountId: safeToAccountId} : {}),
          ...(input.type === 'transfer' && safeToAccountName ? {toAccountName: safeToAccountName} : {}),
          ...(input.type === 'transfer' && safeToAmount !== undefined ? {toAmount: safeToAmount} : {}),
          ...(input.type === 'transfer' && safeToCurrency ? {toCurrency: safeToCurrency} : {}),
          ...(safeExpenseFee !== undefined ? {fee: safeExpenseFee} : {}),
          ...(safeTransferFee !== undefined ? {transferFee: safeTransferFee} : {}),
          ...(safeCashback !== undefined
            ? {
                cashback: safeCashback,
                ...(safeCashbackAccountId ? {cashbackAccountId: safeCashbackAccountId} : {}),
                ...(safeCashbackAccountName ? {cashbackAccountName: safeCashbackAccountName} : {}),
              }
            : {}),
          ...(input.paymentMethod ? {paymentMethod: input.paymentMethod} : {}),
          ...(isAdj ? {isReconciliation: true, isBalanceAdjustment: true} : {}),
          ...fxSnapshot,
          currency: safeCurrency,
          tags: safeTags,
          loggedByName,
          scope: targetScope,
          ...(isShared && togetherSpace ? {spaceId: togetherSpace.id} : {}),
          ...(resolvedReceiptPath
            ? {
                receiptPath: resolvedReceiptPath,
                ...(resolvedReceiptBytes !== undefined
                  ? {receiptBytes: resolvedReceiptBytes}
                  : {}),
                ...(resolvedReceiptMime ? {receiptMime: resolvedReceiptMime} : {}),
              }
            : {}),
        };

        if (existingId) {
          batch.update(txRef, {
            type: input.type,
            amount: safeAmount,
            categoryId: safeCategoryId,
            categoryName: safeCategoryName,
            merchant: safeMerchant,
            note: safeNote,
            date: safeDate,
            monthKey,
            ...optionalFields,
            updatedAt: serverTimestamp(),
          });

          // Atomically reverse old balance effect and apply updated wallet/amount/type/fee effect
          if (existingTx) {
            const editDeltas = computeTransactionEditDeltas({
              oldTx: existingTx,
              newTx: builtNextTx,
              accounts,
              creditCards,
              baseCurrency: currency,
              fxRates,
              ownerUid: user.uid,
            });
            applyLedgerDeltasToBatch(batch, editDeltas);
          }
        } else {
          if (isShared && togetherSpace) {
            batch.set(txRef, {
              ownerId: user.uid,
              memberIds: togetherSpace.memberIds,
              type: input.type,
              amount: safeAmount,
              categoryId: safeCategoryId,
              categoryName: safeCategoryName,
              merchant: safeMerchant,
              note: safeNote,
              date: safeDate,
              monthKey,
              ...optionalFields,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(txRef, {
              ownerId: user.uid,
              type: input.type,
              amount: safeAmount,
              categoryId: safeCategoryId,
              categoryName: safeCategoryName,
              merchant: safeMerchant,
              note: safeNote,
              date: safeDate,
              monthKey,
              ...optionalFields,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          const createDeltas = computeTransactionBalanceDeltas({
            tx: builtNextTx,
            direction: 1,
            accounts,
            creditCards,
            baseCurrency: currency,
            fxRates,
            ownerUid: user.uid,
          });
          applyLedgerDeltasToBatch(batch, createDeltas);
        }

        // Optionally create RecurringItem in the same atomic batch (works for new & already-logged income/expense)
        if (input.recurringCadence && input.type !== 'transfer') {
          const recId = makeSafeDocId('rec');
          const nextDueDate =
            input.recurringStartDate && isValidIsoDate(input.recurringStartDate)
              ? input.recurringStartDate
              : advanceDateByCadence(safeDate, input.recurringCadence);
          const recRef =
            isShared && togetherSpace
              ? doc(db, 'spaces', togetherSpace.id, 'recurringItems', recId)
              : doc(db, 'users', user.uid, 'recurringItems', recId);
          const recPayload: Record<string, unknown> = {
            ownerId: user.uid,
            title: safeMerchant,
            type: input.type,
            amount: safeAmount,
            currency: safeCurrency,
            cadence: input.recurringCadence,
            nextDueDate,
            categoryId: safeCategoryId,
            categoryName: safeCategoryName,
            status: 'active',
            paymentHandling: input.recurringPaymentHandling ?? 'manual',
            endCondition: input.recurringEndCondition ?? 'forever',
            completedPayments: 1,
            completedTotalAmount: safeAmount,
            lastPaidDate: safeDate,
            note: safeNote,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (input.recurringStartDate && isValidIsoDate(input.recurringStartDate)) {
            recPayload.startDate = input.recurringStartDate;
          }
          if (input.recurringEndDate && isValidIsoDate(input.recurringEndDate)) {
            recPayload.endDate = input.recurringEndDate;
          }
          if (input.recurringMaxPayments && input.recurringMaxPayments > 0) {
            recPayload.maxPayments = Math.round(input.recurringMaxPayments);
          }
          if (input.recurringMaxTotalAmount && input.recurringMaxTotalAmount > 0) {
            recPayload.maxTotalAmount = clampNumber(input.recurringMaxTotalAmount, 0.01, LIMITS.AMOUNT_MAX);
          }
          if (safeAccountId) recPayload.accountId = safeAccountId;
          if (safeAccountName) recPayload.accountName = safeAccountName;
          if (isShared && togetherSpace) {
            recPayload.loggedByName = loggedByName;
            recPayload.memberIds = togetherSpace.memberIds;
          }
          batch.set(recRef, recPayload);
        }

        await batch.commit();
        return builtNextTx;
      } catch (error) {
        handleCloudError(
          error,
          existingId ? OperationType.UPDATE : OperationType.CREATE,
          path
        );
        return null;
      }
    },
    [
      user,
      togetherSpace,
      currency,
      profile?.displayName,
      accounts,
      creditCards,
      transactions,
      fxRates,
      applyLedgerDeltasToBatch,
    ]
  );

  const importTransactionsBatch = useCallback(
    async (inputs: TransactionInput[], options?: BulkImportOptions): Promise<BulkImportResult> => {
      if (!user || inputs.length === 0) {
        return {importedCount: 0, createdCategoriesCount: 0, updatedAccountsCount: 0};
      }

      const loggedByName =
        clampString(profile?.displayName || user.displayName || 'You', LIMITS.DISPLAY_NAME_MAX) ||
        'You';
      const createdCatMap = new Map<string, {id: string; name: string}>();
      let createdCategoriesCount = 0;

      // 1. Optional batch-create missing categories before saving transactions
      const requestedNewCats = options?.newCategories ?? [];
      if (requestedNewCats.length > 0) {
        const existingLower = new Map<string, BudgetCategory>();
        for (const cat of categories) {
          existingLower.set(cat.name.trim().toLowerCase(), cat);
        }

        const catBatch = writeBatch(db);
        let catOps = 0;
        for (const catInput of requestedNewCats) {
          const cleanName = clampString(catInput.name, LIMITS.CATEGORY_NAME_MAX);
          if (!cleanName) continue;
          const lower = cleanName.toLowerCase();
          const already = existingLower.get(lower);
          if (already) {
            createdCatMap.set(lower, {id: already.id, name: already.name});
            continue;
          }
          if (createdCatMap.has(lower)) continue;

          const catId = makeSafeDocId('cat');
          const catRef = doc(db, 'users', user.uid, 'budgetCategories', catId);
          const cleanLimit = clampNumber(catInput.monthlyLimit ?? 0, 0, LIMITS.AMOUNT_MAX);
          catBatch.set(catRef, {
            ownerId: user.uid,
            name: cleanName,
            monthlyLimit: cleanLimit,
            color: catInput.color,
            icon: catInput.icon,
            categoryType: catInput.categoryType ?? 'expense',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          createdCatMap.set(lower, {id: catId, name: cleanName});
          catOps += 1;
        }
        if (catOps > 0) {
          options?.onProgress?.({
            completed: 0,
            total: inputs.length,
            stage: `Creating ${catOps} ${catOps === 1 ? 'category' : 'categories'}…`,
          });
          try {
            await catBatch.commit();
            createdCategoriesCount = catOps;
          } catch (error) {
            handleCloudError(error, OperationType.CREATE, `users/${user.uid}/budgetCategories`);
          }
        }
      }

      // 2. Write transactions in chunks of 150 and aggregate optional account deltas
      const CHUNK_SIZE = 150;
      const accountDeltas = new Map<string, number>();
      const cardDeltas = new Map<string, number>();
      let importedCount = 0;

      for (let start = 0; start < inputs.length; start += CHUNK_SIZE) {
        const slice = inputs.slice(start, start + CHUNK_SIZE);
        const batch = writeBatch(db);

        for (const input of slice) {
          const safeAmount = validateTransactionAmount(input.amount, {
            isAdjustment: Boolean(input.isReconciliation || input.isBalanceAdjustment),
          });
          if (safeAmount === null) continue;
          const docId = makeSafeDocId('tx');
          const safeDate = isValidIsoDate(input.date)
            ? input.date
            : getTodayISO();
          const monthKey = safeDate.slice(0, 7);

          const rawCatName = clampString(input.categoryName || '', LIMITS.CATEGORY_NAME_MAX);
          const createdMatch = rawCatName ? createdCatMap.get(rawCatName.toLowerCase()) : undefined;

          const safeCategoryId =
            input.type === 'transfer'
              ? 'transfer'
              : createdMatch
                ? createdMatch.id
                : LIMITS.ID_PATTERN.test(input.categoryId)
                  ? input.categoryId.slice(0, LIMITS.ID_MAX)
                  : input.type === 'income'
                    ? 'income'
                    : 'general';
          const safeCategoryName =
            input.type === 'transfer'
              ? 'Transfer'
              : createdMatch
                ? createdMatch.name
                : input.type === 'income'
                  ? rawCatName || 'Salary'
                  : rawCatName || 'General';

          const linkedAccount = input.accountId
            ? accounts.find((a) => a.id === input.accountId)
            : undefined;
          const linkedCard =
            !linkedAccount && input.accountId
              ? creditCards.find((c) => c.id === input.accountId)
              : undefined;
          const linkedToAccount = input.toAccountId
            ? accounts.find((a) => a.id === input.toAccountId)
            : undefined;
          const linkedToCard =
            !linkedToAccount && input.toAccountId
              ? creditCards.find((c) => c.id === input.toAccountId)
              : undefined;

          const safeAccountId = linkedAccount?.id ?? linkedCard?.id ?? '';
          const safeAccountName = linkedAccount
            ? clampString(linkedAccount.name, LIMITS.ACCOUNT_NAME_MAX)
            : linkedCard
              ? clampString(linkedCard.name, LIMITS.ACCOUNT_NAME_MAX)
              : clampString(input.accountName || '', LIMITS.ACCOUNT_NAME_MAX);
          const safeToAccountId = linkedToAccount?.id ?? linkedToCard?.id ?? '';
          const safeToAccountName = linkedToAccount
            ? clampString(linkedToAccount.name, LIMITS.ACCOUNT_NAME_MAX)
            : linkedToCard
              ? clampString(linkedToCard.name, LIMITS.ACCOUNT_NAME_MAX)
              : clampString(input.toAccountName || '', LIMITS.ACCOUNT_NAME_MAX);

          const safeCurrency: CurrencyCode =
            input.currency ?? linkedAccount?.currency ?? linkedCard?.currency ?? currency;
          const safeToCurrency: CurrencyCode | undefined =
            input.type === 'transfer'
              ? input.toCurrency ?? linkedToAccount?.currency ?? linkedToCard?.currency ?? safeCurrency
              : undefined;
          const safeToAmount: number | undefined =
            input.type === 'transfer'
              ? clampNumber(
                  typeof input.toAmount === 'number' &&
                    Number.isFinite(input.toAmount) &&
                    input.toAmount > 0
                    ? roundMoney(input.toAmount)
                    : roundMoney(
                        convertAmount(safeAmount, safeCurrency, safeToCurrency ?? safeCurrency, fxRates)
                      ),
                  0.01,
                  LIMITS.AMOUNT_MAX
                )
              : undefined;
          const safeTransferFee: number | undefined =
            input.type === 'transfer' &&
            typeof input.transferFee === 'number' &&
            Number.isFinite(input.transferFee) &&
            input.transferFee > 0
              ? clampNumber(Math.round(input.transferFee * 100) / 100, 0, LIMITS.AMOUNT_MAX)
              : undefined;
          const safeExpenseFee: number | undefined =
            input.type === 'expense' &&
            typeof input.fee === 'number' &&
            Number.isFinite(input.fee) &&
            input.fee > 0
              ? clampNumber(Math.round(input.fee * 100) / 100, 0, LIMITS.AMOUNT_MAX)
              : undefined;

          const defaultMerchant =
            input.type === 'transfer'
              ? 'Account Transfer'
              : input.type === 'income'
                ? 'Income Deposit'
                : 'Expense';
          const safeMerchant = clampString(input.merchant, LIMITS.MERCHANT_MAX) || defaultMerchant;
          const safeNote = clampString(input.note || '', LIMITS.NOTE_MAX);
          const safeTags = cleanTags(input.tags);

          const isShared = input.scope === 'together' && Boolean(togetherSpace);
          const txRef =
            isShared && togetherSpace
              ? doc(db, 'spaces', togetherSpace.id, 'transactions', docId)
              : doc(db, 'users', user.uid, 'transactions', docId);

          const optionalFields: Record<string, unknown> = {
            currency: safeCurrency,
            tags: safeTags,
            loggedByName,
          };
          if (safeAccountId) optionalFields.accountId = safeAccountId;
          if (safeAccountName) optionalFields.accountName = safeAccountName;
          if (input.isReconciliation) optionalFields.isReconciliation = true;
          if (input.type === 'expense' && safeExpenseFee !== undefined) {
            optionalFields.fee = safeExpenseFee;
          }
          if (input.type === 'transfer') {
            if (safeToAccountId) optionalFields.toAccountId = safeToAccountId;
            if (safeToAccountName) optionalFields.toAccountName = safeToAccountName;
            if (safeToAmount !== undefined) optionalFields.toAmount = safeToAmount;
            if (safeToCurrency) optionalFields.toCurrency = safeToCurrency;
            if (safeTransferFee !== undefined) optionalFields.transferFee = safeTransferFee;
          }

          if (isShared && togetherSpace) {
            batch.set(txRef, {
              ownerId: user.uid,
              memberIds: togetherSpace.memberIds,
              type: input.type,
              amount: safeAmount,
              categoryId: safeCategoryId,
              categoryName: safeCategoryName,
              merchant: safeMerchant,
              note: safeNote,
              date: safeDate,
              monthKey,
              ...optionalFields,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(txRef, {
              ownerId: user.uid,
              type: input.type,
              amount: safeAmount,
              categoryId: safeCategoryId,
              categoryName: safeCategoryName,
              merchant: safeMerchant,
              note: safeNote,
              date: safeDate,
              monthKey,
              ...optionalFields,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          if (options?.updateBalances) {
            const sourceTotal = getTransactionSourceDeduction({
              type: input.type,
              amount: safeAmount,
              fee: safeExpenseFee,
              transferFee: safeTransferFee,
            });
            if (linkedAccount && linkedAccount.ownerId === user.uid) {
              const deltaInAccCurrency = convertAmount(
                sourceTotal,
                safeCurrency,
                linkedAccount.currency,
                fxRates
              );
              const signedDelta =
                input.type === 'income' ? deltaInAccCurrency : -deltaInAccCurrency;
              accountDeltas.set(
                linkedAccount.id,
                (accountDeltas.get(linkedAccount.id) ?? 0) + signedDelta
              );
            } else if (linkedCard && linkedCard.ownerId === user.uid) {
              const deltaInCardCurrency = convertAmount(
                sourceTotal,
                safeCurrency,
                linkedCard.currency,
                fxRates
              );
              const signedCardDelta =
                input.type === 'income' ? -deltaInCardCurrency : deltaInCardCurrency;
              cardDeltas.set(
                linkedCard.id,
                (cardDeltas.get(linkedCard.id) ?? 0) + signedCardDelta
              );
            }

            if (
              input.type === 'transfer' &&
              linkedToAccount &&
              linkedToAccount.ownerId === user.uid &&
              linkedToAccount.id !== safeAccountId
            ) {
              const creditInDestCurrency =
                safeToAmount !== undefined
                  ? convertAmount(
                      safeToAmount,
                      safeToCurrency ?? linkedToAccount.currency,
                      linkedToAccount.currency,
                      fxRates
                    )
                  : convertAmount(safeAmount, safeCurrency, linkedToAccount.currency, fxRates);
              accountDeltas.set(
                linkedToAccount.id,
                (accountDeltas.get(linkedToAccount.id) ?? 0) + creditInDestCurrency
              );
            } else if (
              input.type === 'transfer' &&
              linkedToCard &&
              linkedToCard.ownerId === user.uid &&
              linkedToCard.id !== safeAccountId
            ) {
              const paymentInCardCurrency =
                safeToAmount !== undefined
                  ? convertAmount(
                      safeToAmount,
                      safeToCurrency ?? linkedToCard.currency,
                      linkedToCard.currency,
                      fxRates
                    )
                  : convertAmount(safeAmount, safeCurrency, linkedToCard.currency, fxRates);
              cardDeltas.set(
                linkedToCard.id,
                (cardDeltas.get(linkedToCard.id) ?? 0) - paymentInCardCurrency
              );
            }
          }
        }

        try {
          await batch.commit();
        } catch (error) {
          handleCloudError(error, OperationType.CREATE, `users/${user.uid}/transactions`);
        }

        importedCount += slice.length;
        options?.onProgress?.({
          completed: importedCount,
          total: inputs.length,
          stage: `Importing transactions (${importedCount} / ${inputs.length})…`,
        });
      }

      // 3. Apply single net balance update per affected account or credit card when opted in
      let updatedAccountsCount = 0;
      if (options?.updateBalances && (accountDeltas.size > 0 || cardDeltas.size > 0)) {
        options?.onProgress?.({
          completed: importedCount,
          total: inputs.length,
          stage: 'Updating account balances…',
        });
        const balBatch = writeBatch(db);
        for (const [accId, delta] of accountDeltas.entries()) {
          if (Math.abs(delta) < 0.005) continue;
          const acc = accounts.find((a) => a.id === accId);
          if (!acc || acc.ownerId !== user.uid) continue;
          const nextBal = clampNumber(
            Math.round((acc.balance + delta) * 100) / 100,
            -LIMITS.QUANTITY_MAX,
            LIMITS.QUANTITY_MAX
          );
          const accRef =
            acc.scope === 'together' && togetherSpace
              ? doc(db, 'spaces', togetherSpace.id, 'accounts', acc.id)
              : doc(db, 'users', user.uid, 'accounts', acc.id);
          balBatch.update(accRef, {balance: nextBal, updatedAt: serverTimestamp()});
          updatedAccountsCount += 1;
        }
        for (const [cardId, delta] of cardDeltas.entries()) {
          if (Math.abs(delta) < 0.005) continue;
          const card = creditCards.find((c) => c.id === cardId);
          if (!card || card.ownerId !== user.uid) continue;
          const nextCardBal = clampNumber(
            Math.round((card.statementBalance + delta) * 100) / 100,
            0,
            LIMITS.UNIT_PRICE_MAX
          );
          balBatch.update(doc(db, 'users', user.uid, 'creditCards', card.id), {
            statementBalance: nextCardBal,
            updatedAt: serverTimestamp(),
          });
          updatedAccountsCount += 1;
        }
        if (updatedAccountsCount > 0) {
          try {
            await balBatch.commit();
          } catch (error) {
            handleCloudError(error, OperationType.UPDATE, `users/${user.uid}/accounts`);
          }
        }
      }

      return {importedCount, createdCategoriesCount, updatedAccountsCount};
    },
    [user, profile?.displayName, categories, accounts, creditCards, togetherSpace, currency, fxRates]
  );

  const deleteTransaction = useCallback(
    async (tx: Transaction) => {
      if (!user) return;
      if (tx.ownerId !== user.uid) return;
      const isShared = tx.scope === 'together' && Boolean(togetherSpace);
      const path = isShared
        ? `spaces/${togetherSpace!.id}/transactions/${tx.id}`
        : `users/${user.uid}/transactions/${tx.id}`;
      const txRef = isShared
        ? doc(db, 'spaces', togetherSpace!.id, 'transactions', tx.id)
        : doc(db, 'users', user.uid, 'transactions', tx.id);

      try {
        const batch = writeBatch(db);
        batch.delete(txRef);

        const rollbackDeltas = computeTransactionBalanceDeltas({
          tx,
          direction: -1,
          accounts,
          creditCards,
          baseCurrency: currency,
          fxRates,
          ownerUid: user.uid,
        });
        applyLedgerDeltasToBatch(batch, rollbackDeltas);

        await batch.commit();
        const tombstoned = stampSoftDelete(tx);
        setDeletedTransactions((prev) => {
          const next = pruneExpiredTombstones([
            tombstoned,
            ...prev.filter((item) => item.id !== tx.id),
          ]);
          persistRecentlyDeleted(user.uid, next);
          return next;
        });
      } catch (error) {
        handleCloudError(error, OperationType.DELETE, path);
      }
    },
    [user, togetherSpace, accounts, creditCards, currency, fxRates, applyLedgerDeltasToBatch]
  );

  const restoreTransaction = useCallback(
    async (tx: Transaction) => {
      if (!user) return;
      if (tx.ownerId !== user.uid) return;
      const isShared = tx.scope === 'together' && Boolean(togetherSpace);
      const path = isShared
        ? `spaces/${togetherSpace!.id}/transactions/${tx.id}`
        : `users/${user.uid}/transactions/${tx.id}`;
      const txRef = isShared
        ? doc(db, 'spaces', togetherSpace!.id, 'transactions', tx.id)
        : doc(db, 'users', user.uid, 'transactions', tx.id);

      try {
        const cleanTx = stripDeletedTombstone(tx);
        const batch = writeBatch(db);
        const {id: _omitId, scope: _omitScope, spaceId: _omitSpaceId, ...rest} = cleanTx;
        void _omitId;
        void _omitScope;
        void _omitSpaceId;
        const payload: Record<string, unknown> = {
          ...rest,
          ownerId: user.uid,
          updatedAt: serverTimestamp(),
          createdAt: cleanTx.createdAt ?? serverTimestamp(),
        };
        if (isShared && togetherSpace) {
          payload.memberIds = togetherSpace.memberIds;
        }
        batch.set(txRef, payload);

        const restoreDeltas = computeTransactionBalanceDeltas({
          tx: cleanTx,
          direction: 1,
          accounts,
          creditCards,
          baseCurrency: currency,
          fxRates,
          ownerUid: user.uid,
        });
        applyLedgerDeltasToBatch(batch, restoreDeltas);

        await batch.commit();
        setDeletedTransactions((prev) => {
          const next = prev.filter((item) => item.id !== tx.id);
          persistRecentlyDeleted(user.uid, next);
          return next;
        });
      } catch (error) {
        handleCloudError(error, OperationType.CREATE, path);
      }
    },
    [user, togetherSpace, accounts, creditCards, currency, fxRates, applyLedgerDeltasToBatch]
  );

  const clearReceiptsOlderThanOneYear = useCallback(async (): Promise<{
    clearedCount: number;
    freedBytes: number;
  }> => {
    if (!user) return {clearedCount: 0, freedBytes: 0};
    const activeMatch = findReceiptsOlderThanOneYear(transactions);
    const deletedMatch = findReceiptsOlderThanOneYear(deletedTransactions);
    const allPaths = Array.from(
      new Set([...activeMatch.pathsToDelete, ...deletedMatch.pathsToDelete])
    );
    const totalCleared = allPaths.length;
    const totalFreedBytes = activeMatch.freedBytes + deletedMatch.freedBytes;
    if (totalCleared === 0) return {clearedCount: 0, freedBytes: 0};

    await deleteReceiptObjects({
      paths: allPaths,
      useSupabase: Boolean(isSupabaseConfigured),
    });

    if (activeMatch.affectedIds.length > 0) {
      const affectedSet = new Set(activeMatch.affectedIds);
      const batch = writeBatch(db);
      for (const tx of transactions) {
        if (!affectedSet.has(tx.id)) continue;
        if (tx.ownerId !== user.uid) continue;
        const isShared = tx.scope === 'together' && Boolean(togetherSpace);
        const txRef = isShared
          ? doc(db, 'spaces', togetherSpace!.id, 'transactions', tx.id)
          : doc(db, 'users', user.uid, 'transactions', tx.id);
        batch.update(txRef, {
          receiptPath: null,
          receiptBytes: null,
          receiptMime: null,
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (error) {
        handleCloudError(error, OperationType.UPDATE, 'transactions/clearOldReceipts');
      }
    }

    if (deletedMatch.affectedIds.length > 0) {
      const deletedSet = new Set(deletedMatch.affectedIds);
      setDeletedTransactions((prev) => {
        const next = prev.map((item) =>
          deletedSet.has(item.id) ? stripReceiptMetadata(item) : item
        );
        persistRecentlyDeleted(user.uid, next);
        return next;
      });
    }

    return {clearedCount: totalCleared, freedBytes: totalFreedBytes};
  }, [user, transactions, deletedTransactions, togetherSpace]);

  // Recurring Items
  const saveRecurringItem = useCallback(
    async (
      input: RecurringItemInput,
      existingId?: string,
      existingScope?: 'mine' | 'together'
    ) => {
      if (!user) return;
      const targetScope =
        existingScope ?? (input.scope === 'together' && togetherSpace ? 'together' : 'mine');
      const docId = existingId || makeSafeDocId('rec');
      const isShared = targetScope === 'together' && Boolean(togetherSpace);
      const path = isShared
        ? `spaces/${togetherSpace!.id}/recurringItems/${docId}`
        : `users/${user.uid}/recurringItems/${docId}`;
      const ref = isShared
        ? doc(db, 'spaces', togetherSpace!.id, 'recurringItems', docId)
        : doc(db, 'users', user.uid, 'recurringItems', docId);

      const safeTitle = clampString(input.title, LIMITS.MERCHANT_MAX) || 'Recurring Item';
      const safeAmount = clampNumber(input.amount, 0.01, LIMITS.AMOUNT_MAX);
      const safeDue = LIMITS.DATE_PATTERN.test(input.nextDueDate)
        ? input.nextDueDate
        : getTodayISO();
      const safeCatId = LIMITS.ID_PATTERN.test(input.categoryId)
        ? input.categoryId.slice(0, LIMITS.ID_MAX)
        : input.type === 'income'
          ? 'income'
          : 'general';
      const safeCatName =
        clampString(input.categoryName || (input.type === 'income' ? 'Salary' : 'General'), LIMITS.CATEGORY_NAME_MAX) ||
        'General';
      const safeNote = clampString(input.note || '', LIMITS.NOTE_MAX);
      const linkedAccount = input.accountId
        ? accounts.find((a) => a.id === input.accountId)
        : undefined;
      const linkedCard =
        !linkedAccount && input.accountId
          ? creditCards.find((c) => c.id === input.accountId)
          : undefined;
      const loggedByName =
        clampString(profile?.displayName || user.displayName || 'You', LIMITS.DISPLAY_NAME_MAX) ||
        'You';

      const resolvedAutoLog =
        typeof input.autoLog === 'boolean' ? input.autoLog : input.paymentHandling === 'auto';
      const payload: Record<string, unknown> = {
        title: safeTitle,
        type: input.type,
        amount: safeAmount,
        currency: input.currency,
        cadence: input.cadence,
        nextDueDate: safeDue,
        categoryId: safeCatId,
        categoryName: safeCatName,
        status: input.status ?? 'active',
        autoLog: resolvedAutoLog,
        paymentHandling: resolvedAutoLog ? 'auto' : 'manual',
        endCondition: input.endCondition ?? 'forever',
        note: safeNote,
        updatedAt: serverTimestamp(),
      };
      if (input.startDate !== undefined) {
        payload.startDate = LIMITS.DATE_PATTERN.test(input.startDate) ? input.startDate : '';
      }
      if (input.endDate !== undefined) {
        payload.endDate = LIMITS.DATE_PATTERN.test(input.endDate) ? input.endDate : '';
      }
      if (input.maxPayments !== undefined) {
        payload.maxPayments =
          input.maxPayments > 0 ? Math.round(clampNumber(input.maxPayments, 1, 999)) : 0;
      }
      if (input.maxTotalAmount !== undefined) {
        payload.maxTotalAmount =
          input.maxTotalAmount > 0 ? clampNumber(input.maxTotalAmount, 0.01, LIMITS.AMOUNT_MAX) : 0;
      }
      if (linkedAccount) {
        payload.accountId = linkedAccount.id;
        payload.accountName = clampString(linkedAccount.name, LIMITS.ACCOUNT_NAME_MAX);
      } else if (linkedCard) {
        payload.accountId = linkedCard.id;
        payload.accountName = clampString(linkedCard.name, LIMITS.ACCOUNT_NAME_MAX);
      } else if (input.accountId === '') {
        payload.accountId = '';
        payload.accountName = '';
      }

      try {
        if (existingId) {
          await updateDoc(ref, payload);
        } else {
          await setDoc(ref, {
            ownerId: user.uid,
            ...(isShared && togetherSpace
              ? {loggedByName, memberIds: togetherSpace.memberIds}
              : {}),
            ...payload,
            createdAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleCloudError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [user, togetherSpace, accounts, creditCards, profile?.displayName]
  );

  const deleteRecurringItem = useCallback(
    async (item: RecurringItem) => {
      if (!user || item.ownerId !== user.uid) return;
      const isShared = item.scope === 'together' && Boolean(togetherSpace);
      const path = isShared
        ? `spaces/${togetherSpace!.id}/recurringItems/${item.id}`
        : `users/${user.uid}/recurringItems/${item.id}`;
      try {
        await deleteDoc(
          isShared
            ? doc(db, 'spaces', togetherSpace!.id, 'recurringItems', item.id)
            : doc(db, 'users', user.uid, 'recurringItems', item.id)
        );
      } catch (error) {
        handleCloudError(error, OperationType.DELETE, path);
      }
    },
    [user, togetherSpace]
  );

  const markRecurringPaid = useCallback(
    async (item: RecurringItem, accountOverride?: Account): Promise<Transaction | null> => {
      if (!user) return null;
      const isShared = item.scope === 'together' && Boolean(togetherSpace);
      const today = getTodayISO();
      const nowTime = getCurrentTimeHHMM();
      const nextState = computeNextRecurringState(item);
      const txId = makeSafeDocId('tx');
      const loggedByName =
        clampString(profile?.displayName || user.displayName || 'You', LIMITS.DISPLAY_NAME_MAX) ||
        'You';
      const targetAccount =
        accountOverride ??
        (item.accountId ? accounts.find((a) => a.id === item.accountId) : undefined);
      const targetCard =
        !targetAccount && !accountOverride && item.accountId
          ? creditCards.find((c) => c.id === item.accountId)
          : undefined;

      const batch = writeBatch(db);
      const recRef = isShared
        ? doc(db, 'spaces', togetherSpace!.id, 'recurringItems', item.id)
        : doc(db, 'users', user.uid, 'recurringItems', item.id);
      batch.update(recRef, {
        nextDueDate: nextState.nextDueDate,
        completedPayments: nextState.completedPayments,
        completedTotalAmount: nextState.completedTotalAmount,
        status: nextState.status,
        lastPaidDate: today,
        lastAutoLoggedDueDate: item.nextDueDate,
        updatedAt: serverTimestamp(),
      });

      const txRef = isShared
        ? doc(db, 'spaces', togetherSpace!.id, 'transactions', txId)
        : doc(db, 'users', user.uid, 'transactions', txId);
      const txPayload: Record<string, unknown> = {
        ownerId: user.uid,
        type: item.type,
        amount: item.amount,
        categoryId: item.categoryId,
        categoryName: item.categoryName,
        merchant: item.title,
        note: item.note || `Recurring ${item.cadence}`,
        date: today,
        time: nowTime,
        monthKey: today.slice(0, 7),
        currency: item.currency,
        tags: ['recurring'],
        loggedByName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (targetAccount) {
        txPayload.accountId = targetAccount.id;
        txPayload.accountName = clampString(targetAccount.name, LIMITS.ACCOUNT_NAME_MAX);
      } else if (targetCard) {
        txPayload.accountId = targetCard.id;
        txPayload.accountName = clampString(targetCard.name, LIMITS.ACCOUNT_NAME_MAX);
      }
      if (isShared && togetherSpace) {
        txPayload.memberIds = togetherSpace.memberIds;
      }
      batch.set(txRef, txPayload);

      if (targetAccount && targetAccount.ownerId === user.uid) {
        const delta = convertAmount(item.amount, item.currency, targetAccount.currency, fxRates);
        const signed = item.type === 'income' ? delta : -delta;
        const nextBal = clampNumber(
          Math.round((targetAccount.balance + signed) * 100) / 100,
          -LIMITS.QUANTITY_MAX,
          LIMITS.QUANTITY_MAX
        );
        const accRef =
          targetAccount.scope === 'together' && togetherSpace
            ? doc(db, 'spaces', togetherSpace.id, 'accounts', targetAccount.id)
            : doc(db, 'users', user.uid, 'accounts', targetAccount.id);
        batch.update(accRef, {
          balance: nextBal,
          updatedAt: serverTimestamp(),
        });
      } else if (targetCard && targetCard.ownerId === user.uid) {
        const delta = convertAmount(item.amount, item.currency, targetCard.currency, fxRates);
        const signedCard = item.type === 'income' ? -delta : delta;
        const nextCardBal = clampNumber(
          Math.round((targetCard.statementBalance + signedCard) * 100) / 100,
          0,
          LIMITS.UNIT_PRICE_MAX
        );
        batch.update(doc(db, 'users', user.uid, 'creditCards', targetCard.id), {
          statementBalance: nextCardBal,
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
        return {
          id: txId,
          ownerId: user.uid,
          type: item.type,
          amount: item.amount,
          categoryId: item.categoryId,
          categoryName: item.categoryName,
          merchant: item.title,
          note: item.note || `Recurring ${item.cadence}`,
          date: today,
          time: nowTime,
          monthKey: today.slice(0, 7),
          accountId: targetAccount?.id ?? targetCard?.id,
          accountName: targetAccount?.name ?? targetCard?.name,
          currency: item.currency,
          tags: ['recurring'],
          loggedByName,
          scope: isShared ? 'together' : 'mine',
          ...(isShared && togetherSpace ? {spaceId: togetherSpace.id} : {}),
        };
      } catch (error) {
        handleCloudError(error, OperationType.WRITE, `recurringItems/${item.id}/pay`);
        return null;
      }
    },
    [user, togetherSpace, accounts, creditCards, profile?.displayName, fxRates]
  );

  const revertRecurringPayment = useCallback(
    async (
      item: RecurringItem,
      previousSnapshot: {
        nextDueDate: string;
        completedPayments: number;
        completedTotalAmount: number;
        status: 'active' | 'paused';
        lastPaidDate?: string;
      },
      loggedTx?: Transaction | null
    ) => {
      if (!user) return;
      const isShared = item.scope === 'together' && Boolean(togetherSpace);
      const recRef = isShared
        ? doc(db, 'spaces', togetherSpace!.id, 'recurringItems', item.id)
        : doc(db, 'users', user.uid, 'recurringItems', item.id);
      try {
        await updateDoc(recRef, {
          nextDueDate: previousSnapshot.nextDueDate,
          completedPayments: previousSnapshot.completedPayments,
          completedTotalAmount: previousSnapshot.completedTotalAmount,
          status: previousSnapshot.status,
          lastPaidDate: previousSnapshot.lastPaidDate ?? '',
          updatedAt: serverTimestamp(),
        });
        if (loggedTx) {
          await deleteTransaction(loggedTx);
        }
      } catch (error) {
        handleCloudError(error, OperationType.WRITE, `recurringItems/${item.id}/revert`);
      }
    },
    [user, togetherSpace, deleteTransaction]
  );

  // Idempotent opt-in recurring auto-log runner (fires on load and date rollover; logs each cycle at most once)
  const [autoLogPulse, setAutoLogPulse] = useState(0);
  const autoLogContextRef = useRef({
    user,
    recurringItems,
    accounts,
    creditCards,
    togetherSpace,
    displayName: profile?.displayName,
    fxRates,
  });
  autoLogContextRef.current = {
    user,
    recurringItems,
    accounts,
    creditCards,
    togetherSpace,
    displayName: profile?.displayName,
    fxRates,
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const bumpIfDateChanged = () => {
      if (document.visibilityState !== 'visible') return;
      const ctx = autoLogContextRef.current;
      if (!ctx.user) return;
      const hasActiveAutoLog = ctx.recurringItems.some(
        (item) => item.status === 'active' && isAutoLogEnabled(item) && item.ownerId === ctx.user!.uid
      );
      if (!hasActiveAutoLog) return;
      if (getTodayISO() !== lastCheckedAutoLogDateRef.current) {
        setAutoLogPulse((v) => v + 1);
      }
    };
    window.addEventListener('focus', bumpIfDateChanged);
    document.addEventListener('visibilitychange', bumpIfDateChanged);
    return () => {
      window.removeEventListener('focus', bumpIfDateChanged);
      document.removeEventListener('visibilitychange', bumpIfDateChanged);
    };
  }, []);

  useEffect(() => {
    if (!user) {
      autoDeductProcessedUidRef.current = null;
      autoDeductProcessedRef.current.clear();
      lastCheckedAutoLogDateRef.current = null;
      return;
    }
    if (dataLoading || (ALLOW_DEMO_FIXTURE && Boolean(breakUiMode))) return;

    const activeUid = user.uid;
    const cycleStorageKey = `stakd_autolog_cycles_v1:${activeUid}`;
    if (autoDeductProcessedUidRef.current !== activeUid) {
      const hydrated = new Set<string>();
      try {
        const raw = window.localStorage.getItem(cycleStorageKey);
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            for (const k of arr) {
              if (typeof k === 'string') hydrated.add(k);
            }
          }
        }
      } catch {
        // ignore storage errors
      }
      autoDeductProcessedRef.current = hydrated;
      autoDeductProcessedUidRef.current = activeUid;
      lastCheckedAutoLogDateRef.current = null;
    }

    const today = getTodayISO();
    lastCheckedAutoLogDateRef.current = today;

    const dueAutoItems = selectDueAutoLogItems({
      items: recurringItems,
      ownerId: activeUid,
      todayISO: today,
      processedCycleKeys: autoDeductProcessedRef.current,
    });
    if (dueAutoItems.length === 0) return;

    const {
      accounts: currentAccounts,
      creditCards: currentCreditCards,
      togetherSpace: currentTogetherSpace,
      displayName: currentDisplayName,
      fxRates: currentFxRates,
    } = autoLogContextRef.current;
    const nowTime = getCurrentTimeHHMM();
    const monthKey = today.slice(0, 7);
    const loggedByName =
      clampString(currentDisplayName || user.displayName || 'You', LIMITS.DISPLAY_NAME_MAX) ||
      'You';

    const accountsById = new Map<string, Account>();
    for (const acc of currentAccounts) accountsById.set(acc.id, acc);
    const cardsById = new Map<string, CreditCard>();
    for (const card of currentCreditCards) cardsById.set(card.id, card);

    const runningAccountBalances = new Map<string, {account: Account; balance: number}>();
    const runningCardBalances = new Map<string, {card: CreditCard; statementBalance: number}>();
    const pendingCycleKeys: string[] = [];
    const pendingNotices: AutoDeductNotice[] = [];
    const batch = writeBatch(db);

    for (const item of dueAutoItems) {
      const cycleKey = getRecurringCycleKey(item.id, item.nextDueDate);
      autoDeductProcessedRef.current.add(cycleKey);
      pendingCycleKeys.push(cycleKey);

      const isShared = item.scope === 'together' && Boolean(currentTogetherSpace);
      const nextState = computeNextRecurringState(item);
      const txId = makeSafeDocId('tx');
      const targetAccount = item.accountId ? accountsById.get(item.accountId) : undefined;
      const targetCard =
        !targetAccount && item.accountId ? cardsById.get(item.accountId) : undefined;

      const recRef = isShared
        ? doc(db, 'spaces', currentTogetherSpace!.id, 'recurringItems', item.id)
        : doc(db, 'users', activeUid, 'recurringItems', item.id);
      batch.update(recRef, {
        nextDueDate: nextState.nextDueDate,
        completedPayments: nextState.completedPayments,
        completedTotalAmount: nextState.completedTotalAmount,
        status: nextState.status,
        lastPaidDate: today,
        lastAutoLoggedDueDate: item.nextDueDate,
        updatedAt: serverTimestamp(),
      });

      const txRef = isShared
        ? doc(db, 'spaces', currentTogetherSpace!.id, 'transactions', txId)
        : doc(db, 'users', activeUid, 'transactions', txId);
      const txPayload: Record<string, unknown> = {
        ownerId: activeUid,
        type: item.type,
        amount: item.amount,
        categoryId: item.categoryId,
        categoryName: item.categoryName,
        merchant: item.title,
        note: item.note || `Recurring ${item.cadence}`,
        date: today,
        time: nowTime,
        monthKey,
        currency: item.currency,
        tags: ['recurring'],
        loggedByName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (targetAccount) {
        txPayload.accountId = targetAccount.id;
        txPayload.accountName = clampString(targetAccount.name, LIMITS.ACCOUNT_NAME_MAX);
      } else if (targetCard) {
        txPayload.accountId = targetCard.id;
        txPayload.accountName = clampString(targetCard.name, LIMITS.ACCOUNT_NAME_MAX);
      }
      if (isShared && currentTogetherSpace) {
        txPayload.memberIds = currentTogetherSpace.memberIds;
      }
      batch.set(txRef, txPayload);

      if (targetAccount && targetAccount.ownerId === activeUid) {
        const delta = convertAmount(item.amount, item.currency, targetAccount.currency, currentFxRates);
        const signed = item.type === 'income' ? delta : -delta;
        const currentBal =
          runningAccountBalances.get(targetAccount.id)?.balance ?? targetAccount.balance;
        const nextBal = clampNumber(
          Math.round((currentBal + signed) * 100) / 100,
          -LIMITS.QUANTITY_MAX,
          LIMITS.QUANTITY_MAX
        );
        runningAccountBalances.set(targetAccount.id, {account: targetAccount, balance: nextBal});
      } else if (targetCard && targetCard.ownerId === activeUid) {
        const delta = convertAmount(item.amount, item.currency, targetCard.currency, currentFxRates);
        const signedCard = item.type === 'income' ? -delta : delta;
        const currentCardBal =
          runningCardBalances.get(targetCard.id)?.statementBalance ?? targetCard.statementBalance;
        const nextCardBal = clampNumber(
          Math.round((currentCardBal + signedCard) * 100) / 100,
          0,
          LIMITS.UNIT_PRICE_MAX
        );
        runningCardBalances.set(targetCard.id, {card: targetCard, statementBalance: nextCardBal});
      }

      const loggedTx: Transaction = {
        id: txId,
        ownerId: activeUid,
        type: item.type,
        amount: item.amount,
        categoryId: item.categoryId,
        categoryName: item.categoryName,
        merchant: item.title,
        note: item.note || `Recurring ${item.cadence}`,
        date: today,
        time: nowTime,
        monthKey,
        accountId: targetAccount?.id ?? targetCard?.id,
        accountName: targetAccount?.name ?? targetCard?.name,
        currency: item.currency,
        tags: ['recurring'],
        loggedByName,
        scope: isShared ? 'together' : 'mine',
        ...(isShared && currentTogetherSpace ? {spaceId: currentTogetherSpace.id} : {}),
      };
      pendingNotices.push({
        id: `${item.id}_${loggedTx.id}`,
        title: item.title,
        amount: item.amount,
        currency: item.currency,
        type: item.type,
        tx: loggedTx,
      });
    }

    for (const {account, balance} of runningAccountBalances.values()) {
      const accRef =
        account.scope === 'together' && currentTogetherSpace
          ? doc(db, 'spaces', currentTogetherSpace.id, 'accounts', account.id)
          : doc(db, 'users', activeUid, 'accounts', account.id);
      batch.update(accRef, {
        balance,
        updatedAt: serverTimestamp(),
      });
    }

    for (const {card, statementBalance} of runningCardBalances.values()) {
      batch.update(doc(db, 'users', activeUid, 'creditCards', card.id), {
        statementBalance,
        updatedAt: serverTimestamp(),
      });
    }

    void (async () => {
      try {
        await batch.commit();
        if (autoDeductProcessedUidRef.current === activeUid) {
          try {
            window.localStorage.setItem(
              cycleStorageKey,
              JSON.stringify(Array.from(autoDeductProcessedRef.current).slice(-200))
            );
          } catch {
            // ignore storage errors
          }
          if (pendingNotices.length > 0) {
            const newestFirstNotices = [...pendingNotices].reverse();
            setAutoDeductedNotices((prev) =>
              [...newestFirstNotices, ...prev].slice(0, 10)
            );
          }
        }
      } catch (error) {
        if (autoDeductProcessedUidRef.current === activeUid) {
          for (const cycleKey of pendingCycleKeys) {
            autoDeductProcessedRef.current.delete(cycleKey);
          }
        }
        handleCloudError(error, OperationType.WRITE, 'recurringItems/autoLogBatch');
      }
    })();
  }, [user, dataLoading, breakUiMode, recurringItems, autoLogPulse]);

  // Goals
  const saveGoal = useCallback(
    async (input: GoalInput, existingId?: string, existingScope?: 'mine' | 'together') => {
      if (!user) return;
      const targetScope =
        existingScope ?? (input.scope === 'together' && togetherSpace ? 'together' : 'mine');
      const docId = existingId || makeSafeDocId('goal');
      const isShared = targetScope === 'together' && Boolean(togetherSpace);
      const path = isShared
        ? `spaces/${togetherSpace!.id}/goals/${docId}`
        : `users/${user.uid}/goals/${docId}`;
      const ref = isShared
        ? doc(db, 'spaces', togetherSpace!.id, 'goals', docId)
        : doc(db, 'users', user.uid, 'goals', docId);

      const safeName = clampString(input.name, LIMITS.ACCOUNT_NAME_MAX) || 'Savings Goal';
      const safeTarget = clampNumber(input.targetAmount, 1, LIMITS.QUANTITY_MAX);
      const safeCurrent = clampNumber(input.currentAmount, 0, LIMITS.QUANTITY_MAX);
      const safeDate =
        input.targetDate && LIMITS.DATE_PATTERN.test(input.targetDate) ? input.targetDate : '';
      const safeNote = clampString(input.note || '', LIMITS.NOTE_MAX);
      const ownerName =
        clampString(profile?.displayName || user.displayName || 'You', LIMITS.DISPLAY_NAME_MAX) ||
        'You';

      const payload: Record<string, unknown> = {
        name: safeName,
        targetAmount: safeTarget,
        currentAmount: safeCurrent,
        currency: input.currency,
        targetDate: safeDate,
        linkedAccountId: input.linkedAccountId ? clampString(input.linkedAccountId, LIMITS.ID_MAX) : '',
        status: input.status ?? (safeCurrent >= safeTarget ? 'completed' : 'active'),
        color: input.color,
        icon: input.icon,
        note: safeNote,
        updatedAt: serverTimestamp(),
      };

      try {
        if (existingId) {
          await updateDoc(ref, payload);
        } else {
          await setDoc(ref, {
            ownerId: user.uid,
            ...(isShared && togetherSpace
              ? {ownerName, memberIds: togetherSpace.memberIds}
              : {}),
            ...payload,
            createdAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleCloudError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [user, togetherSpace, profile?.displayName]
  );

  const deleteGoal = useCallback(
    async (goal: Goal) => {
      if (!user || goal.ownerId !== user.uid) return;
      const isShared = goal.scope === 'together' && Boolean(togetherSpace);
      const path = isShared
        ? `spaces/${togetherSpace!.id}/goals/${goal.id}`
        : `users/${user.uid}/goals/${goal.id}`;
      try {
        await deleteDoc(
          isShared
            ? doc(db, 'spaces', togetherSpace!.id, 'goals', goal.id)
            : doc(db, 'users', user.uid, 'goals', goal.id)
        );
      } catch (error) {
        handleCloudError(error, OperationType.DELETE, path);
      }
    },
    [user, togetherSpace]
  );

  const contributeToGoal = useCallback(
    async (goal: Goal, amount: number, sourceAccount?: Account) => {
      if (!user) return;
      const safeAdd = clampNumber(amount, 0.01, LIMITS.AMOUNT_MAX);
      const nextAmount = clampNumber(
        Math.round((goal.currentAmount + safeAdd) * 100) / 100,
        0,
        LIMITS.QUANTITY_MAX
      );
      const nextStatus: GoalStatus =
        goal.status === 'archived'
          ? 'archived'
          : nextAmount >= goal.targetAmount
            ? 'completed'
            : 'active';
      const isShared = goal.scope === 'together' && Boolean(togetherSpace);

      const batch = writeBatch(db);
      const goalRef = isShared
        ? doc(db, 'spaces', togetherSpace!.id, 'goals', goal.id)
        : doc(db, 'users', user.uid, 'goals', goal.id);
      batch.update(goalRef, {
        currentAmount: nextAmount,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });

      if (sourceAccount && sourceAccount.ownerId === user.uid) {
        const debitInAcc = convertAmount(safeAdd, goal.currency, sourceAccount.currency, fxRates);
        const nextBal = clampNumber(
          Math.round((sourceAccount.balance - debitInAcc) * 100) / 100,
          -LIMITS.QUANTITY_MAX,
          LIMITS.QUANTITY_MAX
        );
        const accRef =
          sourceAccount.scope === 'together' && togetherSpace
            ? doc(db, 'spaces', togetherSpace.id, 'accounts', sourceAccount.id)
            : doc(db, 'users', user.uid, 'accounts', sourceAccount.id);
        batch.update(accRef, {
          balance: nextBal,
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (error) {
        handleCloudError(error, OperationType.UPDATE, `goals/${goal.id}/contribute`);
      }
    },
    [user, togetherSpace, fxRates]
  );

  // Holdings
  const saveHolding = useCallback(
    async (input: HoldingInput, existingId?: string) => {
      if (!user) return;
      const docId = existingId || makeSafeDocId('hld');
      const path = `users/${user.uid}/holdings/${docId}`;
      const ref = doc(db, 'users', user.uid, 'holdings', docId);

      const resolvedMode: HoldingEntryMode =
        input.entryMode ??
        (input.assetClass === 'stocks' ||
        input.assetClass === 'etfs' ||
        input.assetClass === 'crypto' ||
        input.assetClass === 'gold'
          ? 'units'
          : 'lump_sum');
      const usesUnits = resolvedMode === 'units';
      const safeName = clampString(input.name, LIMITS.HOLDING_NAME_MAX) || 'Untitled Holding';
      const safeSymbol = clampString(input.symbol.toUpperCase(), LIMITS.SYMBOL_MAX);
      const safeQuantity = usesUnits
        ? clampNumber(input.quantity, 0, LIMITS.QUANTITY_MAX)
        : 1;
      const safeUnitPrice = clampNumber(input.unitPrice, 0, LIMITS.UNIT_PRICE_MAX);
      const safeCostBasis = clampNumber(input.costBasis, 0, LIMITS.QUANTITY_MAX);
      const safeCurrency: CurrencyCode = input.currency || currency;
      const safeApr = clampNumber(input.apr, 0, LIMITS.APR_MAX);
      const safeInstitution = clampString(input.institution || '', LIMITS.INSTITUTION_MAX);
      const safeNote = clampString(input.note || '', LIMITS.NOTE_MAX);
      const tierField =
        input.liquidityTier !== undefined ? {liquidityTier: input.liquidityTier} : {};
      const resolvedScope: 'mine' | 'together' =
        input.scope === 'together' && (input.spaceId || activeSpaceId) ? 'together' : 'mine';
      const resolvedSpaceId =
        resolvedScope === 'together' ? input.spaceId || activeSpaceId : undefined;

      try {
        const deductAcc =
          !existingId && input.deductAccountId
            ? accounts.find((a) => a.id === input.deductAccountId) ?? null
            : null;
        const deductCostNative =
          safeCostBasis > 0 ? safeCostBasis : usesUnits ? safeQuantity * safeUnitPrice : safeUnitPrice;

        if (deductAcc && deductCostNative > 0) {
          const batch = writeBatch(db);
          batch.set(ref, {
            ownerId: user.uid,
            assetClass: input.assetClass,
            ...tierField,
            name: safeName,
            symbol: safeSymbol,
            quantity: safeQuantity,
            unitPrice: safeUnitPrice,
            costBasis: safeCostBasis,
            currency: safeCurrency,
            entryMode: resolvedMode,
            apr: safeApr,
            institution: safeInstitution,
            note: safeNote,
            scope: resolvedScope,
            ...(resolvedSpaceId ? {spaceId: resolvedSpaceId} : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          const deductInAccCurrency = clampNumber(
            convertAmount(deductCostNative, safeCurrency, deductAcc.currency, fxRates),
            0,
            LIMITS.QUANTITY_MAX
          );
          const nextBalance = Math.round((deductAcc.balance - deductInAccCurrency) * 100) / 100;
          const accRef =
            deductAcc.scope === 'together' && deductAcc.spaceId
              ? doc(db, 'spaces', deductAcc.spaceId, 'accounts', deductAcc.id)
              : doc(db, 'users', user.uid, 'accounts', deductAcc.id);
          batch.update(accRef, {balance: nextBalance, updatedAt: serverTimestamp()});

          const today = getTodayISO();
          const txId = makeSafeDocId('tx');
          const txRef =
            deductAcc.scope === 'together' && deductAcc.spaceId
              ? doc(db, 'spaces', deductAcc.spaceId, 'transactions', txId)
              : doc(db, 'users', user.uid, 'transactions', txId);
          batch.set(txRef, {
            ownerId: user.uid,
            type: 'transfer',
            amount: deductInAccCurrency,
            categoryId: 'investment',
            categoryName: 'Investment',
            merchant: safeSymbol ? `Bought ${safeSymbol} (${safeName})` : `Bought ${safeName}`,
            note: safeInstitution ? `Portfolio buy on ${safeInstitution}` : 'Portfolio purchase',
            date: today,
            time: getCurrentTimeHHMM(),
            monthKey: today.slice(0, 7),
            accountId: deductAcc.id,
            accountName: deductAcc.name,
            currency: deductAcc.currency,
            tags: ['portfolio'],
            scope: deductAcc.scope ?? 'mine',
            ...(deductAcc.spaceId ? {spaceId: deductAcc.spaceId} : {}),
            ...(deductAcc.memberIds ? {memberIds: deductAcc.memberIds} : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } else if (existingId) {
          await updateDoc(ref, {
            assetClass: input.assetClass,
            ...tierField,
            name: safeName,
            symbol: safeSymbol,
            quantity: safeQuantity,
            unitPrice: safeUnitPrice,
            costBasis: safeCostBasis,
            currency: safeCurrency,
            entryMode: resolvedMode,
            apr: safeApr,
            institution: safeInstitution,
            note: safeNote,
            scope: resolvedScope,
            ...(resolvedSpaceId ? {spaceId: resolvedSpaceId} : {spaceId: ''}),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            ownerId: user.uid,
            assetClass: input.assetClass,
            ...tierField,
            name: safeName,
            symbol: safeSymbol,
            quantity: safeQuantity,
            unitPrice: safeUnitPrice,
            costBasis: safeCostBasis,
            currency: safeCurrency,
            entryMode: resolvedMode,
            apr: safeApr,
            institution: safeInstitution,
            note: safeNote,
            scope: resolvedScope,
            ...(resolvedSpaceId ? {spaceId: resolvedSpaceId} : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const simulatedHolding: Holding = {
          id: docId,
          ownerId: user.uid,
          assetClass: input.assetClass,
          ...(input.liquidityTier !== undefined ? {liquidityTier: input.liquidityTier} : {}),
          name: safeName,
          symbol: safeSymbol,
          quantity: safeQuantity,
          unitPrice: safeUnitPrice,
          costBasis: safeCostBasis,
          currency: safeCurrency,
          entryMode: resolvedMode,
          apr: safeApr,
          institution: safeInstitution,
          note: safeNote,
          scope: resolvedScope,
          ...(resolvedSpaceId ? {spaceId: resolvedSpaceId} : {}),
        };
        const nextHoldings = existingId
          ? holdings.map((h) => (h.id === existingId ? simulatedHolding : h))
          : [...holdings, simulatedHolding];
        await syncCurrentSnapshot(nextHoldings);
      } catch (error) {
        handleCloudError(
          error,
          existingId ? OperationType.UPDATE : OperationType.CREATE,
          path
        );
      }
    },
    [user, holdings, accounts, currency, activeSpaceId, fxRates, syncCurrentSnapshot]
  );

  const deleteHolding = useCallback(
    async (id: string) => {
      if (!user) return;
      const path = `users/${user.uid}/holdings/${id}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'holdings', id));
        const nextHoldings = holdings.filter((h) => h.id !== id);
        await syncCurrentSnapshot(nextHoldings);
      } catch (error) {
        handleCloudError(error, OperationType.DELETE, path);
      }
    },
    [user, holdings, syncCurrentSnapshot]
  );

  // Credit Cards
  const saveCreditCard = useCallback(
    async (input: CreditCardInput, existingId?: string) => {
      if (!user) return;
      const docId = existingId || makeSafeDocId('cc');
      const path = `users/${user.uid}/creditCards/${docId}`;
      const ref = doc(db, 'users', user.uid, 'creditCards', docId);
      const resolvedScope: 'mine' | 'together' =
        input.scope === 'together' && (input.spaceId || togetherSpace?.id) ? 'together' : 'mine';
      const resolvedSpaceId =
        resolvedScope === 'together' ? input.spaceId || togetherSpace?.id : undefined;
      const cleanLast4 = (input.last4 || '').replace(/\D/g, '').slice(-4);
      const cleanArtId = clampString(input.artId || '', 48);
      const cleanCustomArt =
        typeof input.customArtDataUrl === 'string' &&
        input.customArtDataUrl.startsWith('data:image/') &&
        input.customArtDataUrl.length <= 160_000
          ? input.customArtDataUrl
          : '';
      const payload = {
        name: clampString(input.name, LIMITS.ACCOUNT_NAME_MAX) || 'Credit Card',
        issuer: clampString(input.issuer || '', LIMITS.INSTITUTION_MAX),
        creditLimit: clampNumber(input.creditLimit, 0, LIMITS.UNIT_PRICE_MAX),
        statementBalance: clampNumber(input.statementBalance, 0, LIMITS.UNIT_PRICE_MAX),
        currency: input.currency,
        statementDay: Math.round(clampNumber(input.statementDay, 1, 31)),
        dueDay: Math.round(clampNumber(input.dueDay, 1, 31)),
        note: clampString(input.note || '', LIMITS.SHORT_NOTE_MAX),
        artId: cleanArtId || undefined,
        last4: cleanLast4 || undefined,
        customArtDataUrl: cleanCustomArt || undefined,
        scope: resolvedScope,
        ...(resolvedSpaceId ? {spaceId: resolvedSpaceId} : {}),
      };

      try {
        if (existingId) {
          await updateDoc(ref, {...payload, updatedAt: serverTimestamp()});
        } else {
          await setDoc(ref, {
            ownerId: user.uid,
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleCloudError(
          error,
          existingId ? OperationType.UPDATE : OperationType.CREATE,
          path
        );
      }
    },
    [user, togetherSpace?.id]
  );

  const deleteCreditCard = useCallback(
    async (id: string) => {
      if (!user) return;
      const path = `users/${user.uid}/creditCards/${id}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'creditCards', id));
      } catch (error) {
        handleCloudError(error, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const logCardCharge = useCallback(
    async (
      card: CreditCard,
      amount: number,
      merchant: string,
      categoryId?: string,
      categoryName?: string
    ) => {
      if (!user) return;
      const cleanAmt = clampNumber(amount, 0.01, LIMITS.AMOUNT_MAX);
      const nextBalance = clampNumber(
        Math.round((card.statementBalance + cleanAmt) * 100) / 100,
        0,
        LIMITS.UNIT_PRICE_MAX
      );
      const today = getTodayISO();
      const txId = makeSafeDocId('tx');

      const batch = writeBatch(db);
      batch.update(doc(db, 'users', user.uid, 'creditCards', card.id), {
        statementBalance: nextBalance,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', user.uid, 'transactions', txId), {
        ownerId: user.uid,
        type: 'expense',
        amount: cleanAmt,
        categoryId: categoryId || categories[0]?.id || 'general',
        categoryName: clampString(categoryName || categories[0]?.name || 'General', 60),
        merchant: clampString(merchant || `${card.name} Charge`, LIMITS.MERCHANT_MAX),
        note: clampString(`Charged to ${card.name}`, LIMITS.NOTE_MAX),
        date: today,
        monthKey: today.slice(0, 7),
        accountId: card.id,
        accountName: clampString(card.name, LIMITS.ACCOUNT_NAME_MAX),
        currency: card.currency,
        tags: ['card'],
        loggedByName:
          clampString(profile?.displayName || user.displayName || 'You', LIMITS.DISPLAY_NAME_MAX) ||
          'You',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (error) {
        handleCloudError(error, OperationType.WRITE, `users/${user.uid}/creditCards/${card.id}`);
      }
    },
    [user, categories, profile?.displayName]
  );

  const payCardStatement = useCallback(
    async (card: CreditCard, amount: number, sourceAccount?: Account) => {
      if (!user) return;
      const cleanAmt = clampNumber(amount, 0.01, LIMITS.AMOUNT_MAX);
      const nextBalance = Math.max(0, Math.round((card.statementBalance - cleanAmt) * 100) / 100);
      const today = getTodayISO();
      const txId = makeSafeDocId('tx');

      const batch = writeBatch(db);
      batch.update(doc(db, 'users', user.uid, 'creditCards', card.id), {
        statementBalance: nextBalance,
        updatedAt: serverTimestamp(),
      });

      if (sourceAccount && sourceAccount.ownerId === user.uid) {
        const deduct = convertAmount(cleanAmt, card.currency, sourceAccount.currency, fxRates);
        const nextAccBal = clampNumber(
          Math.round((sourceAccount.balance - deduct) * 100) / 100,
          -LIMITS.QUANTITY_MAX,
          LIMITS.QUANTITY_MAX
        );
        const accRef =
          sourceAccount.scope === 'together' && togetherSpace
            ? doc(db, 'spaces', togetherSpace.id, 'accounts', sourceAccount.id)
            : doc(db, 'users', user.uid, 'accounts', sourceAccount.id);
        batch.update(accRef, {balance: nextAccBal, updatedAt: serverTimestamp()});
      }

      if (sourceAccount) {
        const deductInSource = clampNumber(
          Math.round(convertAmount(cleanAmt, card.currency, sourceAccount.currency, fxRates) * 100) / 100,
          0.01,
          LIMITS.AMOUNT_MAX
        );
        batch.set(doc(db, 'users', user.uid, 'transactions', txId), {
          ownerId: user.uid,
          type: 'transfer',
          amount: deductInSource,
          categoryId: 'transfer',
          categoryName: 'Transfer',
          merchant: clampString(`Card Payment · ${sourceAccount.name} → ${card.name}`, LIMITS.MERCHANT_MAX),
          note: clampString(`Paid ${card.name} statement from ${sourceAccount.name}`, LIMITS.NOTE_MAX),
          date: today,
          monthKey: today.slice(0, 7),
          accountId: sourceAccount.id,
          accountName: clampString(sourceAccount.name, LIMITS.ACCOUNT_NAME_MAX),
          toAccountId: card.id,
          toAccountName: clampString(card.name, LIMITS.ACCOUNT_NAME_MAX),
          toAmount: cleanAmt,
          toCurrency: card.currency,
          currency: sourceAccount.currency,
          tags: ['card-payment'],
          loggedByName:
            clampString(profile?.displayName || user.displayName || 'You', LIMITS.DISPLAY_NAME_MAX) ||
            'You',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, 'users', user.uid, 'transactions', txId), {
          ownerId: user.uid,
          type: 'transfer',
          amount: cleanAmt,
          categoryId: 'transfer',
          categoryName: 'Transfer',
          merchant: clampString(`${card.name} Payment`, LIMITS.MERCHANT_MAX),
          note: clampString('Credit card statement payment', LIMITS.NOTE_MAX),
          date: today,
          monthKey: today.slice(0, 7),
          toAccountId: card.id,
          toAccountName: clampString(card.name, LIMITS.ACCOUNT_NAME_MAX),
          toAmount: cleanAmt,
          toCurrency: card.currency,
          currency: card.currency,
          tags: ['card-payment'],
          loggedByName:
            clampString(profile?.displayName || user.displayName || 'You', LIMITS.DISPLAY_NAME_MAX) ||
            'You',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (error) {
        handleCloudError(error, OperationType.WRITE, `users/${user.uid}/creditCards/${card.id}`);
      }
    },
    [user, fxRates, togetherSpace, profile?.displayName]
  );

  // Loans & OLA
  const saveLoan = useCallback(
    async (input: LoanInput, existingId?: string) => {
      if (!user) return;
      const docId = existingId || makeSafeDocId('loan');
      const path = `users/${user.uid}/loans/${docId}`;
      const ref = doc(db, 'users', user.uid, 'loans', docId);
      const resolvedScope: 'mine' | 'together' =
        input.scope === 'together' && (input.spaceId || togetherSpace?.id) ? 'together' : 'mine';
      const resolvedSpaceId =
        resolvedScope === 'together' ? input.spaceId || togetherSpace?.id : undefined;
      const payload = {
        name: clampString(input.name, LIMITS.ACCOUNT_NAME_MAX) || 'Loan',
        provider: clampString(input.provider || '', LIMITS.INSTITUTION_MAX),
        loanKind: input.loanKind ?? 'installment',
        remainingBalance: clampNumber(input.remainingBalance, 0, LIMITS.UNIT_PRICE_MAX),
        monthlyInstallment: clampNumber(input.monthlyInstallment, 0, LIMITS.AMOUNT_MAX),
        remainingMonths: Math.round(clampNumber(input.remainingMonths, 0, 600)),
        monthlyFeePercent: clampNumber(input.monthlyFeePercent, 0, 100),
        dueDay: Math.round(clampNumber(input.dueDay, 1, 31)),
        paymentFrequency: input.paymentFrequency ?? 'monthly',
        ...(input.paymentFrequency === 'twice_monthly'
          ? {secondDueDay: Math.round(clampNumber(input.secondDueDay ?? 30, 1, 31))}
          : {secondDueDay: 0}),
        currency: input.currency,
        note: clampString(input.note || '', LIMITS.SHORT_NOTE_MAX),
        scope: resolvedScope,
        ...(resolvedSpaceId ? {spaceId: resolvedSpaceId} : {spaceId: ''}),
      };

      try {
        if (existingId) {
          await updateDoc(ref, {...payload, updatedAt: serverTimestamp()});
        } else {
          await setDoc(ref, {
            ownerId: user.uid,
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleCloudError(
          error,
          existingId ? OperationType.UPDATE : OperationType.CREATE,
          path
        );
      }
    },
    [user, togetherSpace?.id]
  );

  const deleteLoan = useCallback(
    async (id: string) => {
      if (!user) return;
      const path = `users/${user.uid}/loans/${id}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'loans', id));
      } catch (error) {
        handleCloudError(error, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const logLoanPayment = useCallback(
    async (loan: Loan, amount: number, sourceAccount?: Account) => {
      if (!user) return;
      const cleanAmt = clampNumber(amount, 0.01, LIMITS.AMOUNT_MAX);
      const nextBal = Math.max(0, Math.round((loan.remainingBalance - cleanAmt) * 100) / 100);
      const nextMonths = nextBal <= 0 ? 0 : Math.max(0, loan.remainingMonths - 1);
      const today = getTodayISO();
      const txId = makeSafeDocId('tx');

      const batch = writeBatch(db);
      batch.update(doc(db, 'users', user.uid, 'loans', loan.id), {
        remainingBalance: nextBal,
        remainingMonths: nextMonths,
        updatedAt: serverTimestamp(),
      });

      if (sourceAccount && sourceAccount.ownerId === user.uid) {
        const deduct = convertAmount(cleanAmt, loan.currency, sourceAccount.currency, fxRates);
        const nextAccBal = clampNumber(
          Math.round((sourceAccount.balance - deduct) * 100) / 100,
          -LIMITS.QUANTITY_MAX,
          LIMITS.QUANTITY_MAX
        );
        const accRef =
          sourceAccount.scope === 'together' && togetherSpace
            ? doc(db, 'spaces', togetherSpace.id, 'accounts', sourceAccount.id)
            : doc(db, 'users', user.uid, 'accounts', sourceAccount.id);
        batch.update(accRef, {balance: nextAccBal, updatedAt: serverTimestamp()});
      }

      batch.set(doc(db, 'users', user.uid, 'transactions', txId), {
        ownerId: user.uid,
        type: 'expense',
        amount: cleanAmt,
        categoryId: categories[0]?.id || 'general',
        categoryName: 'Loan Payment',
        merchant: clampString(`${loan.name} Installment`, LIMITS.MERCHANT_MAX),
        note: clampString(
          sourceAccount ? `Paid from ${sourceAccount.name}` : `Payment to ${loan.provider || loan.name}`,
          LIMITS.NOTE_MAX
        ),
        date: today,
        monthKey: today.slice(0, 7),
        ...(sourceAccount ? {accountId: sourceAccount.id, accountName: sourceAccount.name} : {}),
        currency: loan.currency,
        tags: ['loan'],
        loggedByName:
          clampString(profile?.displayName || user.displayName || 'You', LIMITS.DISPLAY_NAME_MAX) ||
          'You',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (error) {
        handleCloudError(error, OperationType.WRITE, `users/${user.uid}/loans/${loan.id}`);
      }
    },
    [user, fxRates, togetherSpace, categories, profile?.displayName]
  );

  // Money Owed to You (Receivables / IOUs)
  const saveReceivable = useCallback(
    async (input: ReceivableInput, existingId?: string): Promise<Receivable | null> => {
      if (!user) return null;
      const docId = existingId || makeSafeDocId('iou');
      const path = `users/${user.uid}/receivables/${docId}`;
      const ref = doc(db, 'users', user.uid, 'receivables', docId);
      const safeDate = isValidIsoDate(input.date) ? input.date : getTodayISO();
      const safeDue =
        input.dueDate && isValidIsoDate(input.dueDate) ? input.dueDate : '';
      const payload = {
        personName: clampString(input.personName, LIMITS.DISPLAY_NAME_MAX) || 'Friend',
        description: clampString(input.description, LIMITS.MERCHANT_MAX) || 'Shared expense',
        amount: clampNumber(input.amount, 0.01, LIMITS.AMOUNT_MAX),
        currency: input.currency,
        date: safeDate,
        ...(safeDue ? {dueDate: safeDue} : {dueDate: ''}),
        status: input.status ?? 'open',
        note: clampString(input.note || '', LIMITS.NOTE_MAX),
      };
      try {
        if (existingId) {
          await updateDoc(ref, {...payload, updatedAt: serverTimestamp()});
        } else {
          await setDoc(ref, {
            ownerId: user.uid,
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return {
          id: docId,
          ownerId: user.uid,
          ...payload,
        };
      } catch (error) {
        handleCloudError(
          error,
          existingId ? OperationType.UPDATE : OperationType.CREATE,
          path
        );
        return null;
      }
    },
    [user]
  );

  const deleteReceivable = useCallback(
    async (id: string) => {
      if (!user) return;
      const path = `users/${user.uid}/receivables/${id}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'receivables', id));
      } catch (error) {
        handleCloudError(error, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const settleReceivable = useCallback(
    async (
      item: Receivable,
      targetAccount?: Account,
      options?: {logTransaction?: boolean}
    ): Promise<Transaction | null> => {
      if (!user) return null;
      const today = getTodayISO();
      const timeNow = getCurrentTimeHHMM();
      const shouldLog = options?.logTransaction !== false;
      const txId = shouldLog ? makeSafeDocId('tx') : '';
      const batch = writeBatch(db);

      batch.update(doc(db, 'users', user.uid, 'receivables', item.id), {
        status: 'settled' as ReceivableStatus,
        settledDate: today,
        settledAccountId: targetAccount?.id ?? '',
        settledAccountName: targetAccount?.name ?? '',
        settledTxId: txId,
        updatedAt: serverTimestamp(),
      });

      if (targetAccount && targetAccount.ownerId === user.uid) {
        const credit = convertAmount(item.amount, item.currency, targetAccount.currency, fxRates);
        const nextAccBal = clampNumber(
          Math.round((targetAccount.balance + credit) * 100) / 100,
          -LIMITS.QUANTITY_MAX,
          LIMITS.QUANTITY_MAX
        );
        const accRef =
          targetAccount.scope === 'together' && togetherSpace
            ? doc(db, 'spaces', togetherSpace.id, 'accounts', targetAccount.id)
            : doc(db, 'users', user.uid, 'accounts', targetAccount.id);
        batch.update(accRef, {balance: nextAccBal, updatedAt: serverTimestamp()});
      }

      let createdTx: Transaction | null = null;
      if (shouldLog) {
        const incomeCat = categories.find((c) => c.categoryType === 'income');
        const txData = {
          ownerId: user.uid,
          type: 'income' as const,
          amount: item.amount,
          categoryId: incomeCat?.id || 'income',
          categoryName: 'Reimbursement',
          merchant: clampString(`${item.personName} (${item.description})`, LIMITS.MERCHANT_MAX),
          note: clampString(
            targetAccount
              ? `Settled IOU to ${targetAccount.name}`
              : `Settled IOU from ${item.personName}`,
            LIMITS.NOTE_MAX
          ),
          date: today,
          time: timeNow,
          monthKey: today.slice(0, 7),
          ...(targetAccount ? {accountId: targetAccount.id, accountName: targetAccount.name} : {}),
          currency: item.currency,
          tags: ['iou'],
          loggedByName:
            clampString(profile?.displayName || user.displayName || 'You', LIMITS.DISPLAY_NAME_MAX) ||
            'You',
        };
        batch.set(doc(db, 'users', user.uid, 'transactions', txId), {
          ...txData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        createdTx = {id: txId, ...txData};
      }

      try {
        await batch.commit();
        return createdTx;
      } catch (error) {
        handleCloudError(error, OperationType.WRITE, `users/${user.uid}/receivables/${item.id}`);
        return null;
      }
    },
    [user, fxRates, togetherSpace, categories, profile?.displayName]
  );

  const reopenReceivable = useCallback(
    async (item: Receivable, settledTx?: Transaction | null) => {
      if (!user) return;
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', user.uid, 'receivables', item.id), {
        status: 'open' as ReceivableStatus,
        settledDate: '',
        settledAccountId: '',
        settledAccountName: '',
        settledTxId: '',
        updatedAt: serverTimestamp(),
      });
      const accId = settledTx?.accountId || item.settledAccountId;
      if (accId) {
        const acc = accounts.find((a) => a.id === accId && a.ownerId === user.uid);
        if (acc) {
          const reverseAmt = convertAmount(item.amount, item.currency, acc.currency, fxRates);
          const nextBal = clampNumber(
            Math.round((acc.balance - reverseAmt) * 100) / 100,
            -LIMITS.QUANTITY_MAX,
            LIMITS.QUANTITY_MAX
          );
          const accRef =
            acc.scope === 'together' && togetherSpace
              ? doc(db, 'spaces', togetherSpace.id, 'accounts', acc.id)
              : doc(db, 'users', user.uid, 'accounts', acc.id);
          batch.update(accRef, {balance: nextBal, updatedAt: serverTimestamp()});
        }
      }
      const txId = settledTx?.id || item.settledTxId;
      if (txId) {
        batch.delete(doc(db, 'users', user.uid, 'transactions', txId));
      }
      try {
        await batch.commit();
      } catch (error) {
        handleCloudError(error, OperationType.WRITE, `users/${user.uid}/receivables/${item.id}`);
      }
    },
    [user, accounts, fxRates, togetherSpace]
  );

  // Insurance Policies
  const saveInsurancePolicy = useCallback(
    async (input: InsurancePolicyInput, existingId?: string) => {
      if (!user) return;
      const docId = existingId || makeSafeDocId('ins');
      const path = `users/${user.uid}/insurancePolicies/${docId}`;
      const ref = doc(db, 'users', user.uid, 'insurancePolicies', docId);
      const safeRenewal = LIMITS.DATE_PATTERN.test(input.renewalDate)
        ? input.renewalDate
        : getTodayISO();
      const resolvedScope: 'mine' | 'together' =
        input.scope === 'together' && (input.spaceId || togetherSpace?.id) ? 'together' : 'mine';
      const resolvedSpaceId =
        resolvedScope === 'together' ? input.spaceId || togetherSpace?.id : undefined;
      const payload = {
        name: clampString(input.name, LIMITS.ACCOUNT_NAME_MAX) || 'Insurance Policy',
        provider: clampString(input.provider || '', LIMITS.INSTITUTION_MAX),
        policyType: input.policyType,
        coverageAmount: clampNumber(input.coverageAmount, 0, 100_000_000_000),
        premiumAmount: clampNumber(input.premiumAmount, 0, LIMITS.AMOUNT_MAX),
        cycle: input.cycle,
        renewalDate: safeRenewal,
        currency: input.currency,
        note: clampString(input.note || '', LIMITS.SHORT_NOTE_MAX),
        scope: resolvedScope,
        ...(resolvedSpaceId ? {spaceId: resolvedSpaceId} : {}),
      };

      try {
        if (existingId) {
          await updateDoc(ref, {...payload, updatedAt: serverTimestamp()});
        } else {
          await setDoc(ref, {
            ownerId: user.uid,
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleCloudError(
          error,
          existingId ? OperationType.UPDATE : OperationType.CREATE,
          path
        );
      }
    },
    [user, togetherSpace?.id]
  );

  const deleteInsurancePolicy = useCallback(
    async (id: string) => {
      if (!user) return;
      const path = `users/${user.uid}/insurancePolicies/${id}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'insurancePolicies', id));
      } catch (error) {
        handleCloudError(error, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const logInsurancePremium = useCallback(
    async (policy: InsurancePolicy, sourceAccount?: Account) => {
      if (!user || policy.premiumAmount <= 0) return;
      const today = getTodayISO();
      const txId = makeSafeDocId('tx');
      const batch = writeBatch(db);

      if (sourceAccount && sourceAccount.ownerId === user.uid) {
        const deduct = convertAmount(
          policy.premiumAmount,
          policy.currency,
          sourceAccount.currency,
          fxRates
        );
        const nextAccBal = clampNumber(
          Math.round((sourceAccount.balance - deduct) * 100) / 100,
          -LIMITS.QUANTITY_MAX,
          LIMITS.QUANTITY_MAX
        );
        const accRef =
          sourceAccount.scope === 'together' && togetherSpace
            ? doc(db, 'spaces', togetherSpace.id, 'accounts', sourceAccount.id)
            : doc(db, 'users', user.uid, 'accounts', sourceAccount.id);
        batch.update(accRef, {balance: nextAccBal, updatedAt: serverTimestamp()});
      }

      batch.set(doc(db, 'users', user.uid, 'transactions', txId), {
        ownerId: user.uid,
        type: 'expense',
        amount: policy.premiumAmount,
        categoryId: categories[0]?.id || 'general',
        categoryName: 'Insurance',
        merchant: clampString(`${policy.name} Premium`, LIMITS.MERCHANT_MAX),
        note: clampString(
          `${policy.provider || 'Policy'} (${policy.cycle})`,
          LIMITS.NOTE_MAX
        ),
        date: today,
        monthKey: today.slice(0, 7),
        ...(sourceAccount ? {accountId: sourceAccount.id, accountName: sourceAccount.name} : {}),
        currency: policy.currency,
        tags: ['insurance'],
        loggedByName:
          clampString(profile?.displayName || user.displayName || 'You', LIMITS.DISPLAY_NAME_MAX) ||
          'You',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (error) {
        handleCloudError(
          error,
          OperationType.WRITE,
          `users/${user.uid}/insurancePolicies/${policy.id}`
        );
      }
    },
    [user, fxRates, togetherSpace, categories, profile?.displayName]
  );

  // Forex Positions
  const saveForexPosition = useCallback(
    async (input: ForexPositionInput, existingId?: string) => {
      if (!user) return;
      const docId = existingId || makeSafeDocId('fx');
      const path = `users/${user.uid}/forexPositions/${docId}`;
      const ref = doc(db, 'users', user.uid, 'forexPositions', docId);
      const resolvedScope: 'mine' | 'together' =
        input.scope === 'together' && (input.spaceId || togetherSpace?.id) ? 'together' : 'mine';
      const resolvedSpaceId =
        resolvedScope === 'together' ? input.spaceId || togetherSpace?.id : undefined;
      const payload = {
        foreignCurrency: input.foreignCurrency,
        quoteCurrency: input.quoteCurrency,
        amount: clampNumber(input.amount, 0, LIMITS.QUANTITY_MAX),
        entryRate: clampNumber(input.entryRate, 0.000001, 10_000_000),
        location: clampString(input.location || '', LIMITS.INSTITUTION_MAX),
        note: clampString(input.note || '', LIMITS.SHORT_NOTE_MAX),
        scope: resolvedScope,
        ...(resolvedSpaceId ? {spaceId: resolvedSpaceId} : {}),
      };

      try {
        if (existingId) {
          await updateDoc(ref, {...payload, updatedAt: serverTimestamp()});
        } else {
          await setDoc(ref, {
            ownerId: user.uid,
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleCloudError(
          error,
          existingId ? OperationType.UPDATE : OperationType.CREATE,
          path
        );
      }
    },
    [user, togetherSpace?.id]
  );

  const deleteForexPosition = useCallback(
    async (id: string) => {
      if (!user) return;
      const path = `users/${user.uid}/forexPositions/${id}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'forexPositions', id));
      } catch (error) {
        handleCloudError(error, OperationType.DELETE, path);
      }
    },
    [user]
  );

  // Multi-Member Shared Spaces (Partner, Family, Friends, Trips, Groups)
  // Passing 'mine' switches cleanly into personal-only mode while preserving joinedSpaceIds.
  const setActiveSpace = useCallback(
    async (nextSpaceId: string) => {
      setLocalActiveSpaceId(nextSpaceId);
      try {
        window.localStorage.setItem(LOCAL_ACTIVE_SPACE_KEY, nextSpaceId);
      } catch {
        // ignore storage restrictions
      }
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              activeSpaceId: nextSpaceId,
              ...(nextSpaceId !== 'mine' ? {togetherSpaceId: nextSpaceId} : {}),
            }
          : prev
      );
      if (!user) return;
      queueProfilePatch(user.uid, {
        activeSpaceId: nextSpaceId,
        ...(nextSpaceId !== 'mine' ? {togetherSpaceId: nextSpaceId} : {}),
      });
    },
    [user, queueProfilePatch]
  );

  const createTogetherSpace = useCallback(
    async (spaceName?: string, expiry: InviteExpiryPreset = '7d'): Promise<TogetherSpace | null> => {
      if (!user) return null;
      const existingJoined = Array.from(
        new Set([
          ...(profile?.joinedSpaceIds ?? []),
          ...(profile?.togetherSpaceId ? [profile.togetherSpaceId] : []),
          ...spaces.map((s) => s.id),
        ])
      ).filter(Boolean);
      if (existingJoined.length >= LIMITS.MAX_JOINED_SPACES) {
        return null;
      }

      const newSpaceId = makeSafeDocId('spc');
      const inviteCode = makeInviteCode();
      const inviteExpiresAt = computeInviteExpiresAt(expiry);
      const myName =
        clampString(profile?.displayName || user.displayName || 'You', LIMITS.DISPLAY_NAME_MAX) ||
        'You';
      const cleanName = clampString(spaceName || 'Shared Space', 60) || 'Shared Space';
      const nextJoined = [...existingJoined, newSpaceId].slice(0, LIMITS.MAX_JOINED_SPACES);

      const batch = writeBatch(db);
      batch.set(doc(db, 'spaces', newSpaceId), {
        name: cleanName,
        createdBy: user.uid,
        memberIds: [user.uid],
        memberNames: {[user.uid]: myName},
        memberRoles: {[user.uid]: 'owner' as SpaceRole},
        primaryCurrency: currency,
        inviteCode,
        inviteExpiresAt,
        inviteRevoked: false,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', user.uid), {
        joinedSpaceIds: nextJoined,
        activeSpaceId: newSpaceId,
        togetherSpaceId: newSpaceId,
        updatedAt: serverTimestamp(),
      });

      try {
        cancelPendingProfilePatch(['activeSpaceId', 'togetherSpaceId']);
        await batch.commit();
        writeLocalInviteMeta(newSpaceId, {
          inviteCode,
          inviteExpiresAt,
          inviteRevoked: false,
        });
        setLocalActiveSpaceId(newSpaceId);
        return {
          id: newSpaceId,
          name: cleanName,
          createdBy: user.uid,
          memberIds: [user.uid],
          memberNames: {[user.uid]: myName},
          memberRoles: {[user.uid]: 'owner'},
          primaryCurrency: currency,
          inviteCode,
          inviteExpiresAt,
          inviteRevoked: false,
          status: 'active',
        };
      } catch (error) {
        handleCloudError(error, OperationType.CREATE, `spaces/${newSpaceId}`);
        return null;
      }
    },
    [
      user,
      profile?.displayName,
      profile?.joinedSpaceIds,
      profile?.togetherSpaceId,
      spaces,
      currency,
      cancelPendingProfilePatch,
    ]
  );

  const regenerateSpaceInvite = useCallback(
    async (
      targetSpaceId: string,
      expiry: InviteExpiryPreset
    ): Promise<{ok: boolean; inviteCode?: string; inviteExpiresAt?: string | null; error?: string}> => {
      if (!user) return {ok: false, error: 'Please sign in first.'};
      const newCode = makeInviteCode();
      const expiresAt = computeInviteExpiresAt(expiry);
      try {
        const res = await manageSpaceInviteRpc({
          spaceId: targetSpaceId,
          action: 'regenerate',
          newCode,
          expiresAt,
        });
        if (res.ok) {
          const finalCode = res.inviteCode || newCode;
          const finalExp = res.inviteExpiresAt !== undefined ? res.inviteExpiresAt : expiresAt;
          writeLocalInviteMeta(targetSpaceId, {
            inviteCode: finalCode,
            inviteExpiresAt: finalExp,
            inviteRevoked: false,
          });
          setSpaces((prev) =>
            prev.map((s) =>
              s.id === targetSpaceId
                ? {...s, inviteCode: finalCode, inviteExpiresAt: finalExp, inviteRevoked: false}
                : s
            )
          );
          return {ok: true, inviteCode: finalCode, inviteExpiresAt: finalExp};
        }
        return {
          ok: false,
          error: res.usedFallback
            ? 'Server invite controls are not enabled yet. Apply the latest Supabase migration and try again.'
            : res.error || 'Could not regenerate invite link.',
        };
      } catch (error) {
        handleCloudError(error, OperationType.UPDATE, `spaces/${targetSpaceId}/invite`);
        return {ok: false, error: 'Could not regenerate invite link.'};
      }
    },
    [user]
  );

  const revokeSpaceInvite = useCallback(
    async (targetSpaceId: string): Promise<{ok: boolean; error?: string}> => {
      if (!user) return {ok: false, error: 'Please sign in first.'};
      try {
        const res = await manageSpaceInviteRpc({
          spaceId: targetSpaceId,
          action: 'revoke',
        });
        if (res.ok) {
          writeLocalInviteMeta(targetSpaceId, {
            inviteCode: '',
            inviteExpiresAt: null,
            inviteRevoked: true,
          });
          setSpaces((prev) =>
            prev.map((s) =>
              s.id === targetSpaceId
                ? {...s, inviteCode: '', inviteExpiresAt: null, inviteRevoked: true}
                : s
            )
          );
          return {ok: true};
        }
        return {
          ok: false,
          error: res.usedFallback
            ? 'Server invite controls are not enabled yet. Apply the latest Supabase migration and try again.'
            : res.error || 'Could not revoke invite link.',
        };
      } catch (error) {
        handleCloudError(error, OperationType.UPDATE, `spaces/${targetSpaceId}/invite`);
        return {ok: false, error: 'Could not revoke invite link.'};
      }
    },
    [user]
  );

  const joinTogetherSpace = useCallback(
    async (rawSpaceId: string, rawCode: string): Promise<{ok: boolean; error?: string}> => {
      if (!user) return {ok: false, error: 'Please sign in first.'};
      const cleanSpaceId = rawSpaceId.trim();
      const cleanCode = rawCode.trim().toUpperCase();
      if (!cleanSpaceId || !LIMITS.ID_PATTERN.test(cleanSpaceId)) {
        return {ok: false, error: 'Enter a valid Space ID.'};
      }
      if (cleanCode.length < 6) {
        return {ok: false, error: 'Enter the 6-character invite code.'};
      }

      const myName =
        clampString(profile?.displayName || user.displayName || 'Member', LIMITS.DISPLAY_NAME_MAX) ||
        'Member';

      try {
        const res = await joinTogetherSpaceRpc(cleanSpaceId, cleanCode, myName, user.uid);
        if (!res.ok) {
          return {ok: false, error: res.error || 'Could not join this shared space.'};
        }
        setLocalActiveSpaceId(cleanSpaceId);
        dismissPendingInvite();
        return {ok: true};
      } catch (error) {
        handleCloudError(error, OperationType.UPDATE, `spaces/${cleanSpaceId}`);
        return {ok: false, error: 'Could not join this shared space.'};
      }
    },
    [user, profile?.displayName, dismissPendingInvite]
  );

  const renameTogetherSpace = useCallback(
    async (targetSpaceId: string, newName: string) => {
      if (!user) return;
      const cleanName = clampString(newName, 60);
      if (!cleanName) return;
      try {
        await updateDoc(doc(db, 'spaces', targetSpaceId), {
          name: cleanName,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleCloudError(error, OperationType.UPDATE, `spaces/${targetSpaceId}`);
      }
    },
    [user]
  );

  const leaveTogetherSpace = useCallback(
    async (targetSpaceId?: string) => {
      if (!user) return;
      const currentSpace = targetSpaceId
        ? spaces.find((s) => s.id === targetSpaceId) ?? null
        : togetherSpace;
      if (!currentSpace) return;

      const remainingSpaceIds = spaces
        .map((s) => s.id)
        .filter((id) => id !== currentSpace.id);
      const nextActive = remainingSpaceIds[0] || '';

      try {
        const batch = writeBatch(db);
        if (currentSpace.createdBy === user.uid && currentSpace.memberIds.length === 1) {
          batch.delete(doc(db, 'spaces', currentSpace.id));
        } else if (currentSpace.createdBy !== user.uid) {
          const nextMembers = currentSpace.memberIds.filter((id) => id !== user.uid);
          const nextNames = {...currentSpace.memberNames};
          delete nextNames[user.uid];
          const nextRoles = {...(currentSpace.memberRoles ?? {})};
          delete nextRoles[user.uid];
          batch.update(doc(db, 'spaces', currentSpace.id), {
            memberIds: nextMembers,
            memberNames: nextNames,
            memberRoles: nextRoles,
            updatedAt: serverTimestamp(),
          });
        }

        batch.update(doc(db, 'users', user.uid), {
          joinedSpaceIds: remainingSpaceIds,
          activeSpaceId: nextActive,
          togetherSpaceId: nextActive,
          updatedAt: serverTimestamp(),
        });
        cancelPendingProfilePatch(['activeSpaceId', 'togetherSpaceId']);
        await batch.commit();
        setLocalActiveSpaceId(nextActive);
      } catch (error) {
        handleCloudError(error, OperationType.UPDATE, `spaces/${currentSpace.id}/leave`);
      }
    },
    [user, spaces, togetherSpace, cancelPendingProfilePatch]
  );

  // Seed Sample Data (PH PHP defaults)
  const seedSampleData = useCallback(async () => {
    if (!user) return;
    const uid = user.uid;
    const currentMonth = getCurrentMonthKey();
    const myName =
      clampString(profile?.displayName || user.displayName || 'You', LIMITS.DISPLAY_NAME_MAX) ||
      'You';
    const batch = writeBatch(db);

    for (const grp of SAMPLE_CATEGORY_GROUPS) {
      batch.set(doc(db, 'users', uid, 'categoryGroups', grp.id), {
        ownerId: uid,
        name: grp.name,
        groupType: grp.groupType,
        color: grp.color,
        icon: grp.icon,
        sortOrder: grp.sortOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const acc of SAMPLE_ACCOUNTS) {
      batch.set(doc(db, 'users', uid, 'accounts', acc.id), {
        ownerId: uid,
        name: acc.name,
        preset: acc.preset,
        accountType: acc.accountType,
        currency: acc.currency,
        balance: acc.balance,
        institution: acc.institution,
        color: acc.color,
        note: acc.note,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const pkt of SAMPLE_POCKETS) {
      batch.set(doc(db, 'users', uid, 'pockets', pkt.id), {
        ownerId: uid,
        accountId: pkt.accountId,
        name: pkt.name,
        balance: pkt.balance,
        targetAmount: pkt.targetAmount,
        note: pkt.note,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const cat of SAMPLE_CATEGORIES) {
      batch.set(doc(db, 'users', uid, 'budgetCategories', cat.id), {
        ownerId: uid,
        name: cat.name,
        monthlyLimit: cat.monthlyLimit,
        color: cat.color,
        icon: cat.icon,
        groupId: cat.groupId,
        categoryType: cat.categoryType,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const seedTodayISO = getTodayISO();
    for (const tx of SAMPLE_TRANSACTIONS) {
      const date = resolveSeedTransactionDate(tx.dayOffset, seedTodayISO);
      const payload: Record<string, unknown> = {
        ownerId: uid,
        type: tx.type,
        amount: tx.amount,
        categoryId: tx.categoryId,
        categoryName: tx.categoryName,
        merchant: tx.merchant,
        note: tx.note,
        date,
        monthKey: date.slice(0, 7),
        accountId: tx.accountId,
        accountName: tx.accountName,
        currency: tx.currency,
        tags: tx.tags,
        loggedByName: myName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (tx.toAccountId) payload.toAccountId = tx.toAccountId;
      if (tx.toAccountName) payload.toAccountName = tx.toAccountName;
      if (tx.toAmount !== undefined) payload.toAmount = tx.toAmount;
      if (tx.toCurrency) payload.toCurrency = tx.toCurrency;
      batch.set(doc(db, 'users', uid, 'transactions', tx.id), payload);
    }

    for (const rec of SAMPLE_RECURRING) {
      const dayStr = String(rec.dayOfMonth).padStart(2, '0');
      batch.set(doc(db, 'users', uid, 'recurringItems', rec.id), {
        ownerId: uid,
        title: rec.title,
        type: rec.type,
        amount: rec.amount,
        currency: rec.currency,
        cadence: rec.cadence,
        nextDueDate: `${currentMonth}-${dayStr}`,
        categoryId: rec.categoryId,
        categoryName: rec.categoryName,
        accountId: rec.accountId,
        accountName: rec.accountName,
        status: 'active',
        note: rec.note,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const g of SAMPLE_GOALS) {
      const targetMonth = shiftMonthKey(currentMonth, g.monthsAhead);
      batch.set(doc(db, 'users', uid, 'goals', g.id), {
        ownerId: uid,
        name: g.name,
        targetAmount: g.targetAmount,
        currentAmount: g.currentAmount,
        currency: g.currency,
        targetDate: `${targetMonth}-01`,
        linkedAccountId: g.linkedAccountId ?? '',
        status: g.status,
        color: g.color,
        icon: g.icon,
        note: g.note,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    let holdingAssets = 0;
    let holdingLiab = 0;
    for (const h of SAMPLE_HOLDINGS) {
      const val = convertToBase(getHoldingMarketValue(h), h.currency ?? currency);
      if (h.assetClass === 'debt') holdingLiab += val;
      else holdingAssets += val;

      batch.set(doc(db, 'users', uid, 'holdings', h.id), {
        ownerId: uid,
        assetClass: h.assetClass,
        name: h.name,
        symbol: h.symbol,
        quantity: h.quantity,
        unitPrice: h.unitPrice,
        costBasis: h.costBasis,
        currency: h.currency ?? currency,
        entryMode:
          h.entryMode ??
          (h.assetClass === 'stocks' || h.assetClass === 'etfs' || h.assetClass === 'crypto'
            ? 'units'
            : 'lump_sum'),
        apr: h.apr,
        institution: h.institution,
        note: h.note,
        scope: 'mine',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const cc of SAMPLE_CREDIT_CARDS) {
      batch.set(doc(db, 'users', uid, 'creditCards', cc.id), {
        ownerId: uid,
        name: cc.name,
        issuer: cc.issuer,
        creditLimit: cc.creditLimit,
        statementBalance: cc.statementBalance,
        currency: cc.currency,
        statementDay: cc.statementDay,
        dueDay: cc.dueDay,
        note: cc.note,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const loan of SAMPLE_LOANS) {
      batch.set(doc(db, 'users', uid, 'loans', loan.id), {
        ownerId: uid,
        name: loan.name,
        provider: loan.provider,
        remainingBalance: loan.remainingBalance,
        monthlyInstallment: loan.monthlyInstallment,
        remainingMonths: loan.remainingMonths,
        monthlyFeePercent: loan.monthlyFeePercent,
        dueDay: loan.dueDay,
        currency: loan.currency,
        note: loan.note,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const ins of SAMPLE_INSURANCE) {
      batch.set(doc(db, 'users', uid, 'insurancePolicies', ins.id), {
        ownerId: uid,
        name: ins.name,
        provider: ins.provider,
        policyType: ins.policyType,
        coverageAmount: ins.coverageAmount,
        premiumAmount: ins.premiumAmount,
        cycle: ins.cycle,
        renewalDate: ins.renewalDate,
        currency: ins.currency,
        note: ins.note,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const fx of SAMPLE_FOREX) {
      batch.set(doc(db, 'users', uid, 'forexPositions', fx.id), {
        ownerId: uid,
        foreignCurrency: fx.foreignCurrency,
        quoteCurrency: fx.quoteCurrency,
        amount: fx.amount,
        entryRate: fx.entryRate,
        location: fx.location,
        note: fx.note,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const snap of buildHistoricalSnapshots()) {
      batch.set(doc(db, 'users', uid, 'snapshots', snap.monthKey), {
        ownerId: uid,
        monthKey: snap.monthKey,
        totalAssets: snap.totalAssets,
        totalLiabilities: snap.totalLiabilities,
        netWorth: snap.netWorth,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const sampleAccTotal =
      SAMPLE_ACCOUNTS.reduce((s, a) => s + a.balance, 0) +
      SAMPLE_POCKETS.reduce((s, p) => s + p.balance, 0);
    const sampleCardDebt = SAMPLE_CREDIT_CARDS.reduce((s, c) => s + c.statementBalance, 0);
    const sampleLoanDebt = SAMPLE_LOANS.reduce((s, l) => s + l.remainingBalance, 0);
    const currentAssets = sampleAccTotal + holdingAssets;
    const currentLiabilities = holdingLiab + sampleCardDebt + sampleLoanDebt;

    batch.set(doc(db, 'users', uid, 'snapshots', currentMonth), {
      ownerId: uid,
      monthKey: currentMonth,
      totalAssets: Math.round(currentAssets * 100) / 100,
      totalLiabilities: Math.round(currentLiabilities * 100) / 100,
      netWorth: Math.round((currentAssets - currentLiabilities) * 100) / 100,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'users', uid), {
      currency: 'PHP',
      onboardingComplete: true,
      defaultSavingsTargetMode: 'percent',
      defaultSavingsTargetValue: 25,
      enabledModules: ['credit_cards', 'loans', 'insurance'],
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (error) {
      handleCloudError(error, OperationType.WRITE, `users/${uid}/seed`);
    }
  }, [user, profile?.displayName]);

  const seedStarterCategories = useCallback(async (): Promise<{
    addedGroups: number;
    addedCategories: number;
  }> => {
    if (!user) return {addedGroups: 0, addedCategories: 0};
    const uid = user.uid;
    const existingGroupIds = new Set(categoryGroups.map((g) => g.id));
    const existingGroupNames = new Map<string, string>();
    for (const g of categoryGroups) {
      existingGroupNames.set(g.name.trim().toLowerCase(), g.id);
    }

    const existingCatIds = new Set(categories.map((c) => c.id));
    const existingCatNames = new Set(categories.map((c) => c.name.trim().toLowerCase()));

    const batch = writeBatch(db);
    let addedGroups = 0;
    let addedCategories = 0;
    const targetGroupIdMap = new Map<string, string>();

    for (const grp of STARTER_CATEGORY_GROUPS) {
      const existingByName = existingGroupNames.get(grp.name.trim().toLowerCase());
      if (existingGroupIds.has(grp.id) || existingByName) {
        targetGroupIdMap.set(grp.id, existingGroupIds.has(grp.id) ? grp.id : existingByName!);
        continue;
      }
      targetGroupIdMap.set(grp.id, grp.id);
      batch.set(doc(db, 'users', uid, 'categoryGroups', grp.id), {
        ownerId: uid,
        name: grp.name,
        groupType: grp.groupType,
        color: grp.color,
        icon: grp.icon,
        sortOrder: grp.sortOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      addedGroups += 1;
    }

    for (const cat of STARTER_CATEGORIES) {
      if (existingCatIds.has(cat.id) || existingCatNames.has(cat.name.trim().toLowerCase())) {
        continue;
      }
      batch.set(doc(db, 'users', uid, 'budgetCategories', cat.id), {
        ownerId: uid,
        name: cat.name,
        monthlyLimit: cat.monthlyLimit,
        color: cat.color,
        icon: cat.icon,
        groupId: targetGroupIdMap.get(cat.groupId) ?? cat.groupId,
        categoryType: cat.categoryType,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      addedCategories += 1;
    }

    if (addedGroups === 0 && addedCategories === 0) {
      return {addedGroups: 0, addedCategories: 0};
    }

    try {
      await batch.commit();
    } catch (error) {
      handleCloudError(error, OperationType.WRITE, `users/${uid}/starter_categories`);
    }
    return {addedGroups, addedCategories};
  }, [user, categoryGroups, categories]);

  const completeOnboardingSetup = useCallback(
    async (input: OnboardingSetupInput) => {
      if (!user) return;
      const uid = user.uid;
      const batch = writeBatch(db);
      const pinnedCategoryIds = input.commuteStyle
        ? getPinnedStarterCategoryIds(input.commuteStyle)
        : undefined;

      const enabledMods = Array.from(new Set(input.enabledModules));
      const allModuleKeys: TrackModuleKey[] = [
        'investments',
        'credit_cards',
        'loans',
        'insurance',
      ];
      const disabledMods = allModuleKeys.filter((m) => !enabledMods.includes(m));

      const cleanDisplayName =
        clampString(input.displayName, LIMITS.DISPLAY_NAME_MAX) || 'stakd Member';
      const nowIso = new Date().toISOString();

      // Optimistically apply onboarding setup immediately so the tap path never blocks on network writes.
      setProfile((prev) => ({
        ...(prev ?? {
          uid,
          displayName: cleanDisplayName,
          currency: input.currency,
          theme: localTheme,
          onboardingComplete: Boolean(input.onboardingComplete),
        }),
        displayName: cleanDisplayName,
        nameConfirmed: true,
        currency: input.currency,
        paydaySchedule: input.paydaySchedule,
        enabledModules: enabledMods,
        disabledModules: disabledMods,
        ...(input.commuteStyle ? {commuteStyle: input.commuteStyle} : {}),
        ...(pinnedCategoryIds ? {pinnedCategoryIds} : {}),
        onboardingComplete: Boolean(input.onboardingComplete),
      }));

      const seededGroupsToAppend: CategoryGroup[] = [];
      const seededCategoriesToAppend: BudgetCategory[] = [];
      const seededAccountsToAppend: Account[] = [];

      batch.update(doc(db, 'users', uid), {
        displayName: cleanDisplayName,
        nameConfirmed: true,
        currency: input.currency,
        paydaySchedule: input.paydaySchedule,
        enabledModules: enabledMods,
        disabledModules: disabledMods,
        ...(input.commuteStyle ? {commuteStyle: input.commuteStyle} : {}),
        ...(pinnedCategoryIds ? {pinnedCategoryIds} : {}),
        onboardingComplete: Boolean(input.onboardingComplete),
        updatedAt: serverTimestamp(),
      });

      let writeOps = 1;
      if (input.seedCategories !== false) {
        const existingGroupIds = new Set(categoryGroups.map((g) => g.id));
        const existingGroupNames = new Map(
          categoryGroups.map((g) => [g.name.trim().toLowerCase(), g.id])
        );
        const existingCatIds = new Set(categories.map((c) => c.id));
        const existingCatNames = new Set(categories.map((c) => c.name.trim().toLowerCase()));
        const targetGroupIdMap = new Map<string, string>();

        for (const grp of STARTER_CATEGORY_GROUPS) {
          const byName = existingGroupNames.get(grp.name.trim().toLowerCase());
          if (existingGroupIds.has(grp.id) || byName) {
            targetGroupIdMap.set(grp.id, existingGroupIds.has(grp.id) ? grp.id : byName!);
            continue;
          }
          targetGroupIdMap.set(grp.id, grp.id);
          seededGroupsToAppend.push({
            id: grp.id,
            ownerId: uid,
            name: grp.name,
            groupType: grp.groupType,
            color: grp.color,
            icon: grp.icon,
            sortOrder: grp.sortOrder,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
          batch.set(doc(db, 'users', uid, 'categoryGroups', grp.id), {
            ownerId: uid,
            name: grp.name,
            groupType: grp.groupType,
            color: grp.color,
            icon: grp.icon,
            sortOrder: grp.sortOrder,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          writeOps += 1;
        }

        for (const cat of STARTER_CATEGORIES) {
          if (existingCatIds.has(cat.id) || existingCatNames.has(cat.name.trim().toLowerCase())) {
            continue;
          }
          const resolvedGroupId = targetGroupIdMap.get(cat.groupId) ?? cat.groupId;
          seededCategoriesToAppend.push({
            id: cat.id,
            ownerId: uid,
            name: cat.name,
            monthlyLimit: cat.monthlyLimit,
            color: cat.color,
            icon: cat.icon,
            groupId: resolvedGroupId,
            categoryType: cat.categoryType,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
          batch.set(doc(db, 'users', uid, 'budgetCategories', cat.id), {
            ownerId: uid,
            name: cat.name,
            monthlyLimit: cat.monthlyLimit,
            color: cat.color,
            icon: cat.icon,
            groupId: resolvedGroupId,
            categoryType: cat.categoryType,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          writeOps += 1;
        }
      }

      const existingAccountNames = new Set(
        personalAccounts.map((a) => a.name.trim().toLowerCase())
      );
      for (const acc of input.starterAccounts) {
        const cleanName = clampString(acc.name, LIMITS.ACCOUNT_NAME_MAX);
        if (!cleanName || existingAccountNames.has(cleanName.toLowerCase())) continue;
        existingAccountNames.add(cleanName.toLowerCase());
        const accId = makeSafeDocId('acc');
        const safeBal = clampNumber(acc.balance || 0, -LIMITS.QUANTITY_MAX, LIMITS.QUANTITY_MAX);
        const safeLow =
          acc.lowBalanceThreshold === undefined
            ? undefined
            : acc.lowBalanceThreshold === null
              ? null
              : clampNumber(acc.lowBalanceThreshold, 0, LIMITS.AMOUNT_MAX);
        seededAccountsToAppend.push({
          id: accId,
          ownerId: uid,
          name: cleanName,
          preset: acc.preset || 'custom',
          accountType: acc.accountType,
          currency: input.currency,
          balance: safeBal,
          ...(safeLow !== undefined ? {lowBalanceThreshold: safeLow} : {}),
          institution: clampString(acc.institution || '', LIMITS.INSTITUTION_MAX),
          color: acc.color,
          note: clampString(acc.note || '', LIMITS.NOTE_MAX),
          scope: 'mine',
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        batch.set(doc(db, 'users', uid, 'accounts', accId), {
          ownerId: uid,
          name: cleanName,
          preset: acc.preset || 'custom',
          accountType: acc.accountType,
          currency: input.currency,
          balance: safeBal,
          ...(safeLow !== undefined ? {lowBalanceThreshold: safeLow} : {}),
          institution: clampString(acc.institution || '', LIMITS.INSTITUTION_MAX),
          color: acc.color,
          note: clampString(acc.note || '', LIMITS.NOTE_MAX),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        writeOps += 1;
      }

      if (seededGroupsToAppend.length > 0) {
        setCategoryGroups((prev) => [...prev, ...seededGroupsToAppend]);
      }
      if (seededCategoriesToAppend.length > 0) {
        setCategories((prev) => [...prev, ...seededCategoriesToAppend]);
      }
      if (seededAccountsToAppend.length > 0) {
        setPersonalAccounts((prev) => [...prev, ...seededAccountsToAppend]);
      }

      if (writeOps > 0) {
        // Defer Supabase seeding off the UI tap path so onboarding closes instantaneously
        void Promise.resolve().then(() =>
          batch.commit().catch((error) => {
            handleCloudError(error, OperationType.WRITE, `users/${uid}/onboarding_setup`);
          })
        );
      }
    },
    [user, categoryGroups, categories, personalAccounts]
  );

  const normalizeRoutineInput = (routine: RoutinePreset): RoutinePreset => {
    const cleanId =
      routine.id && LIMITS.ID_PATTERN.test(routine.id)
        ? routine.id.slice(0, LIMITS.ID_MAX)
        : makeSafeDocId('rtn');
    const cleanLegs = (routine.legs ?? [])
      .slice(0, MAX_ROUTINE_LEGS)
      .map((leg, idx) => {
        const amt = clampNumber(leg.amount, 0, LIMITS.AMOUNT_MAX);
        return {
          id: leg.id && LIMITS.ID_PATTERN.test(leg.id) ? leg.id.slice(0, LIMITS.ID_MAX) : `leg_${idx + 1}`,
          label: clampString(leg.label || 'Stop', LIMITS.MERCHANT_MAX) || 'Stop',
          amount: Math.round(amt * 100) / 100,
          categoryId: leg.categoryId || categories.find((c) => c.categoryType !== 'income')?.id || 'other',
          ...(leg.accountId ? {accountId: leg.accountId} : {}),
          ...(leg.tags && leg.tags.length > 0 ? {tags: cleanTags(leg.tags)} : {}),
        };
      })
      .filter((leg) => leg.amount > 0);

    return {
      id: cleanId,
      name: clampString(routine.name || 'Daily Routine', LIMITS.CATEGORY_NAME_MAX) || 'Daily Routine',
      icon: routine.icon || 'bus',
      color: routine.color || 'sky',
      legs: cleanLegs,
    };
  };

  const saveRoutinePreset = useCallback(
    async (routine: RoutinePreset) => {
      const normalized = normalizeRoutineInput(routine);
      if (normalized.legs.length === 0) return;
      const existing = profile?.routines ?? [];
      const existsIdx = existing.findIndex((r) => r.id === normalized.id);
      const next =
        existsIdx >= 0
          ? existing.map((r, i) => (i === existsIdx ? normalized : r))
          : [...existing, normalized].slice(0, MAX_ROUTINES);
      await updatePreferences({routines: next});
    },
    [profile?.routines, categories, updatePreferences]
  );

  const deleteRoutinePreset = useCallback(
    async (routineId: string) => {
      const existing = profile?.routines ?? [];
      const next = existing.filter((r) => r.id !== routineId);
      await updatePreferences({routines: next});
    },
    [profile?.routines, updatePreferences]
  );

  const reorderRoutines = useCallback(
    async (orderedIds: string[]) => {
      const existing = profile?.routines ?? [];
      if (existing.length < 2 || orderedIds.length === 0) return;
      const byId = new Map(existing.map((r) => [r.id, r]));
      const next: RoutinePreset[] = [];
      for (const id of orderedIds) {
        const found = byId.get(id);
        if (found) {
          next.push(found);
          byId.delete(id);
        }
      }
      for (const rest of byId.values()) next.push(rest);
      await updatePreferences({routines: next});
    },
    [profile?.routines, updatePreferences]
  );

  const logRoutinePreset = useCallback(
    async (
      routine: RoutinePreset,
      options?: {date?: string; scope?: 'mine' | 'together'}
    ): Promise<{
      count: number;
      total: number;
      createdTransactions?: Transaction[];
      scope?: 'mine' | 'together';
      spaceName?: string;
    }> => {
      if (!user) return {count: 0, total: 0, createdTransactions: [], scope: 'mine'};
      const targetScope: 'mine' | 'together' =
        options?.scope === 'together' && togetherSpace
          ? 'together'
          : options?.scope === 'mine'
            ? 'mine'
            : togetherSpace
              ? 'together'
              : 'mine';
      const safeDate =
        options?.date && LIMITS.DATE_PATTERN.test(options.date) ? options.date : getTodayISO();
      const loggedByName =
        clampString(profile?.displayName || user.displayName || 'You', LIMITS.DISPLAY_NAME_MAX) ||
        'You';

      const {drafts, total} = buildRoutineTransactions({
        routine,
        categories,
        accounts,
        defaultCurrency: currency,
        date: safeDate,
        scope: targetScope,
        ownerId: user.uid,
        spaceId: togetherSpace?.id,
        memberIds: togetherSpace?.memberIds,
        loggedByName,
      });
      if (drafts.length === 0) {
        return {
          count: 0,
          total: 0,
          createdTransactions: [],
          scope: targetScope,
          spaceName: targetScope === 'together' ? togetherSpace?.name : undefined,
        };
      }

      const isShared = targetScope === 'together' && Boolean(togetherSpace);
      const batch = writeBatch(db);
      const deductionByAccountId = new Map<string, number>();
      const createdTransactions: Transaction[] = [];
      const nowTime = getCurrentTimeHHMM();
      const nowMs = Date.now();

      for (let i = 0; i < drafts.length; i += 1) {
        const draft = drafts[i];
        const docId = makeSafeDocId('tx');
        const txRef = isShared
          ? doc(db, 'spaces', togetherSpace!.id, 'transactions', docId)
          : doc(db, 'users', user.uid, 'transactions', docId);
        const safeTags = cleanTags(draft.tags);
        const legIso = new Date(nowMs + (drafts.length - i)).toISOString();
        const optionalFields: Record<string, unknown> = {
          currency: draft.currency,
          tags: safeTags,
          loggedByName,
          time: nowTime,
        };
        if (draft.accountId) optionalFields.accountId = draft.accountId;
        if (draft.accountName) optionalFields.accountName = draft.accountName;

        const cleanMerchant = clampString(draft.merchant, LIMITS.MERCHANT_MAX) || 'Expense';
        const cleanNote = clampString(draft.note, LIMITS.NOTE_MAX);
        const baseDoc = {
          ownerId: user.uid,
          type: 'expense' as const,
          amount: draft.amount,
          categoryId: draft.categoryId,
          categoryName: draft.categoryName,
          merchant: cleanMerchant,
          note: cleanNote,
          date: draft.date,
          monthKey: draft.date.slice(0, 7),
          ...optionalFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        createdTransactions.push({
          id: docId,
          ownerId: user.uid,
          type: 'expense',
          amount: draft.amount,
          categoryId: draft.categoryId,
          categoryName: draft.categoryName,
          merchant: cleanMerchant,
          note: cleanNote,
          date: draft.date,
          time: nowTime,
          monthKey: draft.date.slice(0, 7),
          accountId: draft.accountId,
          accountName: draft.accountName,
          currency: draft.currency,
          tags: safeTags,
          loggedByName,
          scope: targetScope,
          ...(isShared && togetherSpace
            ? {spaceId: togetherSpace.id, memberIds: togetherSpace.memberIds}
            : {}),
          createdAt: legIso,
          updatedAt: legIso,
        });
        if (isShared && togetherSpace) {
          batch.set(txRef, {...baseDoc, memberIds: togetherSpace.memberIds});
        } else {
          batch.set(txRef, baseDoc);
        }

        if (draft.accountId) {
          const linkedAcc = accounts.find((a) => a.id === draft.accountId);
          if (linkedAcc && linkedAcc.ownerId === user.uid) {
            const deltaInAccCurrency = convertAmount(
              draft.amount,
              draft.currency,
              linkedAcc.currency,
              fxRates
            );
            deductionByAccountId.set(
              linkedAcc.id,
              (deductionByAccountId.get(linkedAcc.id) ?? 0) + deltaInAccCurrency
            );
          }
        }
      }

      for (const [accId, totalDeduction] of deductionByAccountId.entries()) {
        const linkedAcc = accounts.find((a) => a.id === accId);
        if (!linkedAcc) continue;
        const nextBal = clampNumber(
          Math.round((linkedAcc.balance - totalDeduction) * 100) / 100,
          -LIMITS.QUANTITY_MAX,
          LIMITS.QUANTITY_MAX
        );
        const accRef =
          linkedAcc.scope === 'together' && togetherSpace
            ? doc(db, 'spaces', togetherSpace.id, 'accounts', linkedAcc.id)
            : doc(db, 'users', user.uid, 'accounts', linkedAcc.id);
        batch.update(accRef, {
          balance: nextBal,
          updatedAt: serverTimestamp(),
        });
      }

      // Optimistic local update so 1-tap routine logs feel instant
      if (isShared) {
        setSharedTransactions((prev) =>
          [...createdTransactions, ...prev].sort(compareTransactionsDesc)
        );
      } else {
        setPersonalTransactions((prev) =>
          [...createdTransactions, ...prev].sort(compareTransactionsDesc)
        );
      }
      if (deductionByAccountId.size > 0) {
        setPersonalAccounts((prev) =>
          prev.map((acc) => {
            const d = deductionByAccountId.get(acc.id);
            return d ? {...acc, balance: Math.round((acc.balance - d) * 100) / 100} : acc;
          })
        );
        setSharedAccounts((prev) =>
          prev.map((acc) => {
            const d = deductionByAccountId.get(acc.id);
            return d ? {...acc, balance: Math.round((acc.balance - d) * 100) / 100} : acc;
          })
        );
      }

      void batch.commit().catch((error) => {
        handleCloudError(error, OperationType.WRITE, `users/${user.uid}/routine_log`);
      });

      return {
        count: drafts.length,
        total,
        createdTransactions,
        scope: targetScope,
        spaceName: isShared ? togetherSpace?.name : undefined,
      };
    },
    [user, profile?.displayName, togetherSpace, categories, accounts, currency, fxRates]
  );

  const savePaydaySplitPlan = useCallback(
    async (plan: PaydaySplitPlan) => {
      await updatePreferences({paydaySplitPlan: normalizePaydaySplitPlan(plan)});
    },
    [updatePreferences]
  );

  const executePaydaySplit = useCallback(
    async (input: ExecutePaydaySplitInput): Promise<ExecutePaydaySplitResult> => {
      if (!user) {
        return {
          loggedIncome: false,
          transfersCount: 0,
          pocketsCount: 0,
          goalsCount: 0,
          allocatedTotal: 0,
        };
      }
      const plan = buildPaydaySplitExecution({
        ownerId: user.uid,
        input,
        personalAccounts,
        pockets,
        personalGoals,
        categories,
        fxRates,
      });

      const batch = writeBatch(db);
      for (const tx of plan.transactions) {
        const {id: txId, ...txData} = tx;
        batch.set(doc(db, 'users', user.uid, 'transactions', txId), {
          ...txData,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        });
      }
      for (const [accId, delta] of plan.accountDeltas.entries()) {
        if (Math.abs(delta) < 0.005) continue;
        const acc = personalAccounts.find((a) => a.id === accId);
        if (!acc) continue;
        batch.update(doc(db, 'users', user.uid, 'accounts', accId), {
          balance: Math.round((acc.balance + delta) * 100) / 100,
          updatedAt: serverTimestamp(),
        });
      }
      for (const [pocketId, delta] of plan.pocketDeltas.entries()) {
        if (Math.abs(delta) < 0.005) continue;
        const pocket = pockets.find((p) => p.id === pocketId);
        if (!pocket) continue;
        batch.update(doc(db, 'users', user.uid, 'pockets', pocketId), {
          balance: Math.round((pocket.balance + delta) * 100) / 100,
          updatedAt: serverTimestamp(),
        });
      }
      for (const [goalId, delta] of plan.goalDeltas.entries()) {
        if (Math.abs(delta) < 0.005) continue;
        const goal = personalGoals.find((g) => g.id === goalId);
        if (!goal) continue;
        const nextAmount = clampNumber(
          Math.round((goal.currentAmount + delta) * 100) / 100,
          0,
          LIMITS.QUANTITY_MAX
        );
        const nextStatus: GoalStatus =
          goal.status === 'archived'
            ? 'archived'
            : nextAmount >= goal.targetAmount
              ? 'completed'
              : 'active';
        batch.update(doc(db, 'users', user.uid, 'goals', goalId), {
          currentAmount: nextAmount,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'users', user.uid), {
        paydaySplitPlan: plan.normalizedPlan,
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (error) {
        handleCloudError(error, OperationType.WRITE, `users/${user.uid}`);
      }

      return {
        loggedIncome: plan.loggedIncome,
        transfersCount: plan.transfersCount,
        pocketsCount: plan.pocketsCount,
        goalsCount: plan.goalsCount,
        allocatedTotal: plan.allocatedTotal,
      };
    },
    [user, personalAccounts, pockets, personalGoals, categories, fxRates]
  );

  const clearAllData = useCallback(async () => {
    if (!user) return;
    const uid = user.uid;
    const subcollections = [
      'accounts',
      'pockets',
      'categoryGroups',
      'budgetCategories',
      'transactions',
      'recurringItems',
      'goals',
      'holdings',
      'snapshots',
      'savingsTargets',
      'creditCards',
      'loans',
      'receivables',
      'insurancePolicies',
      'forexPositions',
    ];
    try {
      const batch = writeBatch(db);
      const snaps = await Promise.all(
        subcollections.map((colName) =>
          getDocs(query(collection(db, `users/${uid}/${colName}`), where('ownerId', '==', uid)))
        )
      );
      for (const snap of snaps) {
        snap.docs.forEach((d) => batch.delete(d.ref));
      }
      batch.update(doc(db, 'users', uid), {
        defaultSavingsTargetMode: 'fixed',
        defaultSavingsTargetValue: 0,
        enabledModules: [],
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleCloudError(error, OperationType.DELETE, `users/${uid}/clearAll`);
    }
  }, [user]);

  const deleteMyAccount = useCallback(async (): Promise<{ok: boolean; error?: string}> => {
    if (!user) return {ok: false, error: 'Not signed in.'};
    const uid = user.uid;

    try {
      const rpcRes = await deleteMyAccountRpc();
      if (!rpcRes.ok && !rpcRes.usedFallback) {
        return {ok: false, error: rpcRes.error || 'Could not delete account right now.'};
      }
      cancelPendingProfilePatch();

      if (rpcRes.usedFallback) {
        const receiptPaths = [
          ...transactions.map((t) => t.receiptPath || ''),
          ...deletedTransactionsRef.current.map((t) => t.receiptPath || ''),
        ].filter(Boolean);
        if (receiptPaths.length > 0) {
          await deleteReceiptObjects({
            paths: receiptPaths,
            useSupabase: Boolean(isSupabaseConfigured),
          });
        }
        for (const sp of spaces) {
          try {
            await leaveTogetherSpace(sp.id);
          } catch {
            // continue cleanup
          }
        }
        await clearAllData();
        try {
          await deleteDoc(doc(db, 'users', uid));
        } catch {
          // ignore if already removed
        }
      }

      explicitSignOutRef.current = true;
      lastLocalHydratedUidRef.current = null;
      await wipeLocalDeviceData({
        resetCache: () => resetStoreCache({clearLocalStorage: true}),
      });
      if (supabase) {
        try {
          await signOutWithScope(supabase.auth, 'local');
        } catch {
          // Account may already be removed server-side; clear client state below
        }
      }
      setUser(null);
      setProfile(null);
      setProfileReady(false);
      setDeletedTransactions([]);
      return {ok: true};
    } catch (error) {
      handleCloudError(error, OperationType.DELETE, `users/${uid}/deleteAccount`);
      return {ok: false, error: 'Could not delete account right now. Please try again.'};
    }
  }, [user, transactions, spaces, leaveTogetherSpace, clearAllData, cancelPendingProfilePatch]);

  const value = useMemo<FinanceContextValue>(
    () => ({
      user,
      authLoading,
      dataLoading,
      profile,
      accounts,
      personalAccounts,
      sharedAccounts,
      pockets,
      categoryGroups,
      categories,
      transactions,
      personalTransactions,
      sharedTransactions,
      deletedTransactions,
      recurringItems,
      personalRecurringItems,
      sharedRecurringItems,
      goals,
      personalGoals,
      sharedGoals,
      holdings,
      snapshots,
      savingsTargets,
      creditCards,
      loans,
      receivables,
      insurancePolicies,
      forexPositions,
      spaces,
      activeSpaceId,
      togetherSpace,
      spaceMembers,
      partnerName,
      pendingInvite,
      dismissPendingInvite,
      currency,
      dateFormat,
      theme,
      themePreference,
      privacyMode,
      showSafeToSpend,
      accentColor,
      enabledModules,
      disabledModules,
      activeModules,
      investmentsEnabled,
      paydaySchedule,
      fxRates,
      usdToPhp,
      fxIsLive,
      convertToBase,
      authError,
      isPublicDemo: false,
      enterPublicDemo,
      exitPublicDemo,
      signInWithGoogle,
      signInWithGoogleToken,
      signInWithMagicLink,
      signOutUser,
      signOutAllDevices,
      toggleTheme,
      togglePrivacyMode,
      toggleModule,
      updatePreferences,
      saveDefaultSavingsTarget,
      saveMonthSavingsTarget,
      clearMonthSavingsTarget,
      saveCategoryGroup,
      deleteCategoryGroup,
      reorderCategoryGroups,
      saveCategory,
      deleteCategory,
      reorderCategories,
      saveTransaction,
      importTransactionsBatch,
      deleteTransaction,
      restoreTransaction,
      permanentlyDeleteTransaction,
      emptyRecentlyDeleted,
      clearReceiptsOlderThanOneYear,
      saveRecurringItem,
      deleteRecurringItem,
      markRecurringPaid,
      revertRecurringPayment,
      autoDeductedNotices,
      dismissAutoDeductedNotice,
      saveGoal,
      deleteGoal,
      contributeToGoal,
      saveAccount,
      reconcileAccountBalance,
      archiveAccount,
      deleteAccount,
      reorderAccounts,
      toggleAccountExcludeFromTotal,
      updateAccountQr,
      savePocket,
      transferPocketFunds,
      closePocketAndRefund,
      saveHolding,
      deleteHolding,
      saveCreditCard,
      deleteCreditCard,
      logCardCharge,
      payCardStatement,
      saveLoan,
      deleteLoan,
      logLoanPayment,
      saveReceivable,
      deleteReceivable,
      settleReceivable,
      reopenReceivable,
      saveInsurancePolicy,
      deleteInsurancePolicy,
      logInsurancePremium,
      saveForexPosition,
      deleteForexPosition,
      setActiveSpace,
      createTogetherSpace,
      joinTogetherSpace,
      regenerateSpaceInvite,
      revokeSpaceInvite,
      renameTogetherSpace,
      leaveTogetherSpace,
      deleteMyAccount,
      seedSampleData,
      seedStarterCategories,
      completeOnboardingSetup,
      saveRoutinePreset,
      deleteRoutinePreset,
      reorderRoutines,
      logRoutinePreset,
      savePaydaySplitPlan,
      executePaydaySplit,
      clearAllData,
    }),
    [
      user,
      authLoading,
      dataLoading,
      profile,
      accounts,
      personalAccounts,
      sharedAccounts,
      pockets,
      categoryGroups,
      categories,
      transactions,
      personalTransactions,
      sharedTransactions,
      deletedTransactions,
      recurringItems,
      personalRecurringItems,
      sharedRecurringItems,
      goals,
      personalGoals,
      sharedGoals,
      holdings,
      snapshots,
      savingsTargets,
      creditCards,
      loans,
      receivables,
      insurancePolicies,
      forexPositions,
      spaces,
      activeSpaceId,
      togetherSpace,
      spaceMembers,
      partnerName,
      pendingInvite,
      dismissPendingInvite,
      currency,
      dateFormat,
      theme,
      themePreference,
      privacyMode,
      showSafeToSpend,
      accentColor,
      enabledModules,
      disabledModules,
      activeModules,
      investmentsEnabled,
      paydaySchedule,
      fxRates,
      usdToPhp,
      fxIsLive,
      convertToBase,
      authError,
      enterPublicDemo,
      exitPublicDemo,
      signInWithGoogle,
      signInWithGoogleToken,
      signInWithMagicLink,
      signOutUser,
      signOutAllDevices,
      toggleTheme,
      togglePrivacyMode,
      toggleModule,
      updatePreferences,
      saveDefaultSavingsTarget,
      saveMonthSavingsTarget,
      clearMonthSavingsTarget,
      saveCategoryGroup,
      deleteCategoryGroup,
      reorderCategoryGroups,
      saveCategory,
      deleteCategory,
      reorderCategories,
      saveTransaction,
      importTransactionsBatch,
      deleteTransaction,
      restoreTransaction,
      permanentlyDeleteTransaction,
      emptyRecentlyDeleted,
      clearReceiptsOlderThanOneYear,
      saveRecurringItem,
      deleteRecurringItem,
      markRecurringPaid,
      revertRecurringPayment,
      autoDeductedNotices,
      dismissAutoDeductedNotice,
      saveGoal,
      deleteGoal,
      contributeToGoal,
      saveAccount,
      reconcileAccountBalance,
      archiveAccount,
      deleteAccount,
      reorderAccounts,
      toggleAccountExcludeFromTotal,
      updateAccountQr,
      savePocket,
      transferPocketFunds,
      closePocketAndRefund,
      saveHolding,
      deleteHolding,
      saveCreditCard,
      deleteCreditCard,
      logCardCharge,
      payCardStatement,
      saveLoan,
      deleteLoan,
      logLoanPayment,
      saveReceivable,
      deleteReceivable,
      settleReceivable,
      reopenReceivable,
      saveInsurancePolicy,
      deleteInsurancePolicy,
      logInsurancePremium,
      saveForexPosition,
      deleteForexPosition,
      setActiveSpace,
      createTogetherSpace,
      joinTogetherSpace,
      regenerateSpaceInvite,
      revokeSpaceInvite,
      renameTogetherSpace,
      leaveTogetherSpace,
      deleteMyAccount,
      seedSampleData,
      seedStarterCategories,
      completeOnboardingSetup,
      saveRoutinePreset,
      deleteRoutinePreset,
      reorderRoutines,
      logRoutinePreset,
      savePaydaySplitPlan,
      executePaydaySplit,
      clearAllData,
    ]
  );

  const devFixture = useMemo(() => {
    if (isDevFixtureActive && breakUiMode) return buildBreakUiFixture(breakUiMode);
    if (isPublicDemo) return buildBreakUiFixture('demo');
    return null;
  }, [isDevFixtureActive, breakUiMode, isPublicDemo]);

  const effectiveValue = useMemo<FinanceContextValue>(() => {
    if (!isSandboxActive || !devFixture) return value;
    const effectiveSpaces = devSpacesOverride ?? devFixture.spaces;
    const chosenSpaceId =
      devActiveSpaceId === 'mine'
        ? ''
        : devActiveSpaceId && effectiveSpaces.some((s) => s.id === devActiveSpaceId)
          ? devActiveSpaceId
          : devFixture.activeSpaceId;
    const chosenSpace =
      devActiveSpaceId === 'mine'
        ? null
        : effectiveSpaces.find((s) => s.id === chosenSpaceId) ?? effectiveSpaces[0] ?? null;
    const chosenMembers: SpaceMemberInfo[] = chosenSpace
      ? chosenSpace.memberIds.map((id) => ({
          uid: id,
          name: chosenSpace.memberNames?.[id] || (id === devFixture.user.uid ? 'You' : 'Member'),
          role:
            chosenSpace.memberRoles?.[id] ||
            (id === chosenSpace.createdBy ? 'owner' : 'member'),
          isMe: id === devFixture.user.uid,
        }))
      : [];
    const others = chosenMembers.filter((m) => !m.isMe).map((m) => m.name);
    const computedPartner =
      others.length === 0 ? null : others.length === 1 ? others[0] : `${others[0]} +${others.length - 1}`;

    const effectiveAccounts = sortAccountsByOrder(
      chosenSpace
        ? devAccountsOverride ?? devFixture.accounts
        : (devAccountsOverride ?? devFixture.accounts).filter((a) => a.scope !== 'together')
    );
    const effectivePockets = devPocketsOverride ?? devFixture.pockets;
    const effectiveGoals = chosenSpace
      ? devGoalsOverride ?? devFixture.goals
      : (devGoalsOverride ?? devFixture.goals).filter((g) => g.scope !== 'together');
    const effectiveHoldings = devHoldingsOverride ?? devFixture.holdings;
    const effectiveCategoryGroups = applyCategoryGroupOrder(
      devCategoryGroupsOverride ?? devFixture.categoryGroups
    );
    const effectiveCategories = applyCategoryOrder(
      devCategoriesOverride ?? devFixture.categories
    );
    const effectiveTransactions = chosenSpace
      ? devTransactionsOverride ?? devFixture.transactions
      : (devTransactionsOverride ?? devFixture.transactions).filter((t) => t.scope !== 'together');
    const effectiveRecurringItems = chosenSpace
      ? devRecurringOverride ?? devFixture.recurringItems
      : (devRecurringOverride ?? devFixture.recurringItems).filter((r) => r.scope !== 'together');
    const effectiveLoans = devLoansOverride ?? devFixture.loans;
    const effectiveCreditCards = devCreditCardsOverride ?? devFixture.creditCards;
    const effectiveReceivables = devReceivablesOverride ?? devFixture.receivables ?? [];
    const effectiveEnabledMods = devEnabledModulesOverride ?? devFixture.enabledModules;
    const effectiveDisabledMods = devDisabledModulesOverride ?? (devFixture.profile.disabledModules ?? []);
    const devHasInvestments =
      effectiveHoldings.some((h) => h.assetClass !== 'cash' && h.assetClass !== 'debt') ||
      effectiveAccounts.some((a) => a.accountType === 'stocks' || a.accountType === 'crypto');
    const devInvestmentsEnabled =
      effectiveEnabledMods.includes('investments') ||
      (devHasInvestments && !effectiveDisabledMods.includes('investments'));
    const effectiveActiveMods = Array.from(
      new Set<TrackModuleKey>([
        ...devFixture.activeModules.filter((m) => m !== 'investments'),
        ...effectiveEnabledMods.filter((m) => m !== 'investments'),
        ...(devInvestmentsEnabled ? (['investments'] as TrackModuleKey[]) : []),
      ])
    );
    const effectivePayday = devPaydayScheduleOverride ?? devFixture.profile.paydaySchedule ?? DEFAULT_PAYDAY_SCHEDULE;
    const effectiveDevCurrency = devProfilePatchOverride?.currency ?? devFixture.currency;

    return {
      ...value,
      user: devFixture.user,
      authLoading: false,
      dataLoading: false,
      profile: {
        ...devFixture.profile,
        ...devProfilePatchOverride,
        theme: devTheme,
        dateFormat: devDateFormat,
        showSafeToSpend: devShowSafeToSpend,
        accentColor: normalizeHexColor(devAccentColor),
        enabledModules: effectiveEnabledMods,
        disabledModules: effectiveDisabledMods,
        paydaySchedule: effectivePayday,
      },
      accounts: effectiveAccounts,
      personalAccounts: effectiveAccounts.filter((a) => a.scope !== 'together'),
      sharedAccounts: effectiveAccounts.filter((a) => a.scope === 'together'),
      pockets: effectivePockets,
      categoryGroups: effectiveCategoryGroups,
      categories: effectiveCategories,
      transactions: effectiveTransactions,
      personalTransactions: effectiveTransactions.filter((t) => t.scope !== 'together'),
      sharedTransactions: effectiveTransactions.filter((t) => t.scope === 'together'),
      deletedTransactions: devDeletedTransactions,
      recurringItems: effectiveRecurringItems,
      personalRecurringItems: effectiveRecurringItems.filter((r) => r.scope !== 'together'),
      sharedRecurringItems: effectiveRecurringItems.filter((r) => r.scope === 'together'),
      loans: effectiveLoans,
      receivables: effectiveReceivables,
      goals: effectiveGoals,
      personalGoals: effectiveGoals.filter((g) => g.scope !== 'together'),
      sharedGoals: effectiveGoals.filter((g) => g.scope === 'together'),
      holdings: effectiveHoldings,
      snapshots: devFixture.snapshots,
      savingsTargets: devFixture.savingsTargets,
      creditCards: effectiveCreditCards,
      insurancePolicies: devFixture.insurancePolicies,
      forexPositions: devFixture.forexPositions,
      spaces: effectiveSpaces,
      activeSpaceId: chosenSpaceId,
      togetherSpace: chosenSpace,
      spaceMembers: chosenMembers,
      partnerName: computedPartner,
      currency: effectiveDevCurrency,
      dateFormat: devDateFormat,
      theme: effectiveTheme,
      themePreference: effectiveThemePreference,
      privacyMode: false,
      showSafeToSpend: devShowSafeToSpend,
      accentColor: normalizeHexColor(devAccentColor),
      enabledModules: effectiveEnabledMods,
      disabledModules: effectiveDisabledMods,
      activeModules: effectiveActiveMods,
      investmentsEnabled: devInvestmentsEnabled,
      paydaySchedule: effectivePayday,
      isPublicDemo,
      enterPublicDemo,
      exitPublicDemo,
      signOutUser: async () => {
        if (isPublicDemo) {
          exitPublicDemo({openSignIn: true});
          return;
        }
        handleChangeBreakUiMode(null);
      },
      signOutAllDevices: async () => {
        if (isPublicDemo) {
          exitPublicDemo({openSignIn: true});
          return;
        }
        handleChangeBreakUiMode(null);
      },
      convertToBase: (amount: number, from: CurrencyCode) =>
        convertAmount(amount, from, effectiveDevCurrency, fxRates),
      toggleTheme: async () => {
        setDevTheme(effectiveTheme === 'dark' ? 'light' : 'dark');
      },
      togglePrivacyMode: async () => {
        setDevPrivacy((prev) => !prev);
      },
      toggleModule: async (moduleKey) => {
        if (moduleKey === 'investments') {
          if (devInvestmentsEnabled) {
            setDevEnabledModulesOverride(effectiveEnabledMods.filter((m) => m !== 'investments'));
            setDevDisabledModulesOverride(Array.from(new Set([...effectiveDisabledMods, 'investments'])));
          } else {
            setDevEnabledModulesOverride(Array.from(new Set([...effectiveEnabledMods, 'investments'])));
            setDevDisabledModulesOverride(effectiveDisabledMods.filter((m) => m !== 'investments'));
          }
          return;
        }
        const exists = effectiveEnabledMods.includes(moduleKey);
        setDevEnabledModulesOverride(
          exists
            ? effectiveEnabledMods.filter((m) => m !== moduleKey)
            : [...effectiveEnabledMods, moduleKey]
        );
      },
      updatePreferences: async (patch) => {
        if (patch.theme) setDevTheme(patch.theme);
        if (patch.dateFormat) {
          setActiveDateFormat(patch.dateFormat);
          setDevDateFormat(patch.dateFormat);
        }
        if (typeof patch.privacyMode === 'boolean') setDevPrivacy(patch.privacyMode);
        if (typeof patch.showSafeToSpend === 'boolean') {
          setDevShowSafeToSpend(patch.showSafeToSpend);
        }
        if (typeof patch.accentColor === 'string') {
          setDevAccentColor(normalizeHexColor(patch.accentColor));
        }
        if (patch.enabledModules) setDevEnabledModulesOverride(patch.enabledModules);
        if (patch.disabledModules) setDevDisabledModulesOverride(patch.disabledModules);
        if (patch.paydaySchedule) setDevPaydayScheduleOverride(patch.paydaySchedule);
        if (
          patch.displayName !== undefined ||
          patch.currency !== undefined ||
          patch.commuteStyle !== undefined ||
          patch.pinnedCategoryIds !== undefined ||
          patch.routines !== undefined ||
          patch.monthlyNetIncome !== undefined ||
          patch.workHoursPerMonth !== undefined ||
          patch.hourlyRate !== undefined ||
          patch.showHoursOfWork !== undefined ||
          patch.paydaySplitPlan !== undefined ||
          patch.notificationPrefs !== undefined
        ) {
          setDevProfilePatchOverride((prev) => ({
            ...prev,
            ...(patch.displayName !== undefined ? {displayName: patch.displayName} : {}),
            ...(patch.currency !== undefined ? {currency: patch.currency} : {}),
            ...(patch.commuteStyle !== undefined ? {commuteStyle: patch.commuteStyle} : {}),
            ...(patch.pinnedCategoryIds !== undefined
              ? {pinnedCategoryIds: patch.pinnedCategoryIds}
              : {}),
            ...(patch.routines !== undefined ? {routines: patch.routines.slice(0, MAX_ROUTINES)} : {}),
            ...(patch.monthlyNetIncome !== undefined
              ? {monthlyNetIncome: patch.monthlyNetIncome}
              : {}),
            ...(patch.workHoursPerMonth !== undefined
              ? {workHoursPerMonth: patch.workHoursPerMonth}
              : {}),
            ...(patch.hourlyRate !== undefined ? {hourlyRate: patch.hourlyRate} : {}),
            ...(patch.showHoursOfWork !== undefined ? {showHoursOfWork: patch.showHoursOfWork} : {}),
            ...(patch.paydaySplitPlan !== undefined
              ? {paydaySplitPlan: normalizePaydaySplitPlan(patch.paydaySplitPlan)}
              : {}),
            ...(patch.notificationPrefs !== undefined
              ? {
                  notificationPrefs: {
                    ...(prev?.notificationPrefs ?? devFixture.profile.notificationPrefs ?? {}),
                    ...patch.notificationPrefs,
                  },
                }
              : {}),
          }));
        }
      },
      reorderCategoryGroups: async (orderedIds) => {
        const orderMap = {...readOrderMap(LOCAL_GROUP_ORDER_KEY)};
        orderedIds.forEach((id, idx) => {
          orderMap[id] = idx;
        });
        writeOrderMap(LOCAL_GROUP_ORDER_KEY, orderMap);
        setDevCategoryGroupsOverride(
          applyCategoryGroupOrder(
            effectiveCategoryGroups.map((g) =>
              typeof orderMap[g.id] === 'number' ? {...g, sortOrder: orderMap[g.id]} : g
            )
          )
        );
      },
      reorderCategories: async (orderedIds) => {
        const orderMap = {...readOrderMap(LOCAL_CAT_ORDER_KEY)};
        orderedIds.forEach((id, idx) => {
          orderMap[id] = idx;
        });
        writeOrderMap(LOCAL_CAT_ORDER_KEY, orderMap);
        setDevCategoriesOverride(
          applyCategoryOrder(
            effectiveCategories.map((c) =>
              typeof orderMap[c.id] === 'number' ? {...c, sortOrder: orderMap[c.id]} : c
            )
          )
        );
      },
      saveCategory: async (input, existingId) => {
        const docId = existingId || makeSafeDocId('cat');
        const created: BudgetCategory = {
          id: docId,
          ownerId: devFixture.user.uid,
          name: clampString(input.name, LIMITS.CATEGORY_NAME_MAX) || 'General',
          monthlyLimit: clampNumber(input.monthlyLimit ?? 0, 0, LIMITS.AMOUNT_MAX),
          color: input.color,
          icon: input.icon,
          ...(input.groupId ? {groupId: input.groupId} : {}),
          categoryType: input.categoryType ?? 'expense',
        };
        if (existingId) {
          setDevCategoriesOverride(
            effectiveCategories.map((c) => (c.id === existingId ? created : c))
          );
        } else {
          setDevCategoriesOverride([...effectiveCategories, created]);
        }
        return created;
      },
      saveLoan: async (input, existingId) => {
        const docId = existingId || makeSafeDocId('loan');
        const resolvedScope: 'mine' | 'together' =
          input.scope === 'together' && (input.spaceId || chosenSpaceId) ? 'together' : 'mine';
        const resolvedSpaceId =
          resolvedScope === 'together' ? input.spaceId || chosenSpaceId : undefined;
        const nextLoan: Loan = {
          id: docId,
          ownerId: devFixture.user.uid,
          name: clampString(input.name, LIMITS.ACCOUNT_NAME_MAX) || 'Loan',
          provider: clampString(input.provider || '', LIMITS.INSTITUTION_MAX),
          loanKind: input.loanKind ?? 'installment',
          remainingBalance: clampNumber(input.remainingBalance, 0, LIMITS.UNIT_PRICE_MAX),
          monthlyInstallment: clampNumber(input.monthlyInstallment, 0, LIMITS.AMOUNT_MAX),
          remainingMonths: Math.round(clampNumber(input.remainingMonths, 0, 600)),
          monthlyFeePercent: clampNumber(input.monthlyFeePercent, 0, 100),
          dueDay: Math.round(clampNumber(input.dueDay, 1, 31)),
          paymentFrequency: input.paymentFrequency ?? 'monthly',
          ...(input.paymentFrequency === 'twice_monthly'
            ? {secondDueDay: Math.round(clampNumber(input.secondDueDay ?? 30, 1, 31))}
            : {}),
          currency: input.currency,
          note: clampString(input.note || '', LIMITS.SHORT_NOTE_MAX),
          scope: resolvedScope,
          ...(resolvedSpaceId ? {spaceId: resolvedSpaceId} : {}),
        };
        if (existingId) {
          setDevLoansOverride(effectiveLoans.map((l) => (l.id === existingId ? nextLoan : l)));
        } else {
          setDevLoansOverride([nextLoan, ...effectiveLoans]);
        }
      },
      saveRecurringItem: async (input, existingId) => {
        const docId = existingId || makeSafeDocId('rec');
        const nextItem: RecurringItem = {
          id: docId,
          ownerId: devFixture.user.uid,
          title: clampString(input.title, LIMITS.MERCHANT_MAX) || 'Recurring Item',
          type: input.type,
          amount: clampNumber(input.amount, 0.01, LIMITS.AMOUNT_MAX),
          currency: input.currency,
          cadence: input.cadence,
          nextDueDate: input.nextDueDate,
          categoryId: input.categoryId,
          categoryName: input.categoryName,
          accountId: input.accountId,
          accountName: input.accountName,
          status: input.status ?? 'active',
          autoLog:
            typeof input.autoLog === 'boolean' ? input.autoLog : input.paymentHandling === 'auto',
          paymentHandling:
            (typeof input.autoLog === 'boolean' ? input.autoLog : input.paymentHandling === 'auto')
              ? 'auto'
              : 'manual',
          startDate: input.startDate,
          endCondition: input.endCondition ?? 'forever',
          endDate: input.endDate,
          maxPayments: input.maxPayments,
          maxTotalAmount: input.maxTotalAmount,
          note: input.note,
          scope: input.scope ?? 'mine',
        };
        if (existingId) {
          setDevRecurringOverride(
            effectiveRecurringItems.map((r) => (r.id === existingId ? {...r, ...nextItem} : r))
          );
        } else {
          setDevRecurringOverride([nextItem, ...effectiveRecurringItems]);
        }
      },
      markRecurringPaid: async (item, accountOverride) => {
        const today = getTodayISO();
        const nowTime = getCurrentTimeHHMM();
        const nextState = computeNextRecurringState(item);
        const targetAcc =
          accountOverride ??
          (item.accountId ? effectiveAccounts.find((a) => a.id === item.accountId) : undefined);
        const loggedTx: Transaction = {
          id: makeSafeDocId('tx'),
          ownerId: devFixture.user.uid,
          type: item.type,
          amount: item.amount,
          categoryId: item.categoryId,
          categoryName: item.categoryName,
          merchant: item.title,
          note: item.note || `Recurring ${item.cadence}`,
          date: today,
          time: nowTime,
          monthKey: today.slice(0, 7),
          accountId: targetAcc?.id,
          accountName: targetAcc?.name,
          currency: item.currency,
          tags: ['recurring'],
          scope: item.scope ?? 'mine',
        };
        setDevRecurringOverride(
          effectiveRecurringItems.map((r) =>
            r.id === item.id
              ? {
                  ...r,
                  nextDueDate: nextState.nextDueDate,
                  completedPayments: nextState.completedPayments,
                  completedTotalAmount: nextState.completedTotalAmount,
                  status: nextState.status,
                  lastPaidDate: today,
                  lastAutoLoggedDueDate: item.nextDueDate,
                }
              : r
          )
        );
        setDevTransactionsOverride((prev) =>
          [loggedTx, ...(prev ?? devFixture.transactions)].sort(compareTransactionsDesc)
        );
        if (targetAcc) {
          const delta = convertAmount(item.amount, item.currency, targetAcc.currency, fxRates);
          const signed = item.type === 'income' ? delta : -delta;
          setDevAccountsOverride((prev) =>
            (prev ?? devFixture.accounts).map((a) =>
              a.id === targetAcc.id ? {...a, balance: Math.round((a.balance + signed) * 100) / 100} : a
            )
          );
        }
        return loggedTx;
      },
      revertRecurringPayment: async (item, previousSnapshot, loggedTx) => {
        setDevRecurringOverride((prev) =>
          (prev ?? devFixture.recurringItems).map((r) =>
            r.id === item.id
              ? {
                  ...r,
                  nextDueDate: previousSnapshot.nextDueDate,
                  completedPayments: previousSnapshot.completedPayments,
                  completedTotalAmount: previousSnapshot.completedTotalAmount,
                  status: previousSnapshot.status,
                  lastPaidDate: previousSnapshot.lastPaidDate ?? '',
                }
              : r
          )
        );
        if (loggedTx) {
          setDevTransactionsOverride((prev) =>
            (prev ?? devFixture.transactions).filter((t) => t.id !== loggedTx.id)
          );
          if (loggedTx.accountId) {
            setDevAccountsOverride((prev) =>
              (prev ?? devFixture.accounts).map((a) => {
                if (a.id !== loggedTx.accountId) return a;
                const delta = convertAmount(
                  loggedTx.amount,
                  loggedTx.currency ?? effectiveDevCurrency,
                  a.currency,
                  fxRates
                );
                const rev = loggedTx.type === 'income' ? -delta : delta;
                return {...a, balance: Math.round((a.balance + rev) * 100) / 100};
              })
            );
          }
        }
      },
      saveAccount: async (input, existingId) => {
        const list = [...effectiveAccounts];
        const resolvedExclude =
          input.excludeFromSafeToSpend !== undefined
            ? input.excludeFromSafeToSpend
            : !existingId && input.accountType === 'stored_value'
              ? true
              : undefined;
        if (existingId) {
          setDevAccountsOverride(
            list.map((a) =>
              a.id === existingId
                ? {
                    ...a,
                    name: input.name,
                    preset: input.preset,
                    accountType: input.accountType,
                    ...(input.liquidityTier !== undefined ? {liquidityTier: input.liquidityTier} : {}),
                    ...(input.lowBalanceThreshold !== undefined
                      ? {lowBalanceThreshold: input.lowBalanceThreshold}
                      : {}),
                    ...(input.interestRatePa !== undefined
                      ? {
                          interestRatePa:
                            input.interestRatePa === null
                              ? null
                              : Math.round(clampNumber(input.interestRatePa, 0, 100) * 100) / 100,
                        }
                      : {}),
                    ...(resolvedExclude !== undefined
                      ? {excludeFromSafeToSpend: resolvedExclude}
                      : {}),
                    ...(input.archived !== undefined ? {archived: input.archived} : {}),
                    currency: input.currency,
                    balance: roundMoney(input.balance),
                    institution: input.institution,
                    color: input.color,
                    note: input.note,
                  }
                : a
            )
          );
        } else {
          setDevAccountsOverride([
            ...list,
            {
              id: makeSafeDocId('acc'),
              ownerId: devFixture.user.uid,
              name: input.name,
              preset: input.preset,
              accountType: input.accountType,
              ...(input.liquidityTier !== undefined ? {liquidityTier: input.liquidityTier} : {}),
              ...(input.lowBalanceThreshold !== undefined
                ? {lowBalanceThreshold: input.lowBalanceThreshold}
                : {}),
              ...(input.interestRatePa !== undefined
                ? {
                    interestRatePa:
                      input.interestRatePa === null
                        ? null
                        : Math.round(clampNumber(input.interestRatePa, 0, 100) * 100) / 100,
                  }
                : {}),
              ...(resolvedExclude !== undefined
                ? {excludeFromSafeToSpend: resolvedExclude}
                : {}),
              ...(input.archived !== undefined ? {archived: input.archived} : {}),
              currency: input.currency,
              balance: roundMoney(input.balance),
              institution: input.institution,
              color: input.color,
              note: input.note,
              scope: input.scope ?? 'mine',
            },
          ]);
        }
      },
      archiveAccount: async (account, archived) => {
        setDevAccountsOverride((prev) =>
          (prev ?? devFixture.accounts).map((a) =>
            a.id === account.id
              ? {
                  ...a,
                  archived,
                  archivedAt: archived ? new Date().toISOString() : undefined,
                }
              : a
          )
        );
      },
      deleteAccount: async (account) => {
        if (account.qrPath) {
          void deleteReceiptObjects({paths: [account.qrPath], useSupabase: false});
        }
        setDevAccountsOverride((prev) =>
          (prev ?? devFixture.accounts).filter((a) => a.id !== account.id)
        );
        setDevPocketsOverride((prev) =>
          (prev ?? devFixture.pockets).filter((p) => p.accountId !== account.id)
        );
      },
      reorderAccounts: async (orderedIds) => {
        const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));
        setDevAccountsOverride((prev) =>
          sortAccountsByOrder(
            (prev ?? devFixture.accounts).map((a) =>
              orderMap.has(a.id) ? {...a, sortOrder: orderMap.get(a.id)!} : a
            )
          )
        );
      },
      toggleAccountExcludeFromTotal: async (account, exclude) => {
        setDevAccountsOverride((prev) =>
          (prev ?? devFixture.accounts).map((a) =>
            a.id === account.id ? {...a, excludeFromTotal: exclude} : a
          )
        );
      },
      updateAccountQr: async (account, qr) => {
        const prevQrPath = account.qrPath;
        setDevAccountsOverride((prev) =>
          (prev ?? devFixture.accounts).map((a) => {
            if (a.id !== account.id) return a;
            if (!qr) {
              const {qrPath: _p, qrBytes: _b, qrMime: _m, ...rest} = a;
              void _p;
              void _b;
              void _m;
              return rest;
            }
            return {
              ...a,
              qrPath: qr.qrPath,
              qrBytes: qr.qrBytes,
              qrMime: qr.qrMime,
            };
          })
        );
        if (prevQrPath && prevQrPath !== qr?.qrPath) {
          void deleteReceiptObjects({paths: [prevQrPath], useSupabase: false});
        }
      },
      reconcileAccountBalance: async (account, actualTotalBalance, note, options) => {
        const cleanActual = validateActualBalance(actualTotalBalance);
        if (cleanActual === null) return {delta: 0};
        const accountPocketsTotal =
          account.scope !== 'together'
            ? effectivePockets
                .filter((p) => p.accountId === account.id)
                .reduce((sum, p) => sum + p.balance, 0)
            : 0;
        const {delta, nextSpendableBalance} = computeAccountReconciliation({
          spendableBalance: account.balance,
          pocketsTotal: accountPocketsTotal,
          actualTotal: cleanActual,
        });
        if (Math.abs(delta) < 0.005) return {delta: 0};
        const existingInterestCat = effectiveCategories.find((c) => {
          const norm = c.name.trim().toLowerCase();
          return norm === 'interest' || norm === 'interest earned';
        });
        const classification = buildReconcileClassification({
          delta,
          requestedMode: options?.mode,
          accountName: account.name,
          existingInterestCategory: existingInterestCat
            ? {id: existingInterestCat.id, name: existingInterestCat.name}
            : null,
        });
        const today = getTodayISO();
        const nowTime = getCurrentTimeHHMM();
        const nowIso = new Date().toISOString();
        const fxSnap = buildHistoricalFxSnapshot({
          amount: Math.abs(delta),
          txCurrency: account.currency,
          baseCurrency: effectiveDevCurrency,
          fxRates,
        });
        setDevAccountsOverride((prev) =>
          (prev ?? devFixture.accounts).map((a) =>
            a.id === account.id ? {...a, balance: nextSpendableBalance} : a
          )
        );
        if (classification.effectiveMode === 'interest' && !existingInterestCat) {
          setDevCategoriesOverride((prev) => {
            const list = prev ?? devFixture.categories;
            if (list.some((c) => c.id === classification.categoryId)) return list;
            return [
              ...list,
              {
                id: classification.categoryId,
                ownerId: devFixture.user.uid,
                name: classification.categoryName,
                monthlyLimit: 0,
                color: 'sky',
                icon: 'sparkles',
                categoryType: 'income',
              },
            ];
          });
        }
        const defaultNote =
          classification.effectiveMode === 'interest'
            ? `Interest earned on ${account.name}`
            : 'Reconciled balance to match reality';
        setDevTransactionsOverride((prev) =>
          [
            {
              id: makeSafeDocId(classification.effectiveMode === 'interest' ? 'int' : 'recadj'),
              ownerId: devFixture.user.uid,
              type: classification.type as TransactionType,
              isReconciliation: classification.isReconciliation,
              isBalanceAdjustment: classification.isBalanceAdjustment,
              amount: roundMoney(Math.abs(delta)),
              categoryId: classification.categoryId,
              categoryName: classification.categoryName,
              merchant: classification.merchant,
              note: note?.trim() || defaultNote,
              date: today,
              time: nowTime,
              monthKey: today.slice(0, 7),
              accountId: account.id,
              accountName: account.name,
              currency: account.currency,
              ...fxSnap,
              tags: classification.tags,
              scope: account.scope ?? 'mine',
              createdAt: nowIso,
              updatedAt: nowIso,
            },
            ...(prev ?? devFixture.transactions),
          ].sort(compareTransactionsDesc)
        );
        return {delta, mode: classification.effectiveMode};
      },
      saveTransaction: async (input, existingId) => {
        const applyDemoLedgerDeltas = (deltas: LedgerBalanceDeltas) => {
          if (deltas.accountDeltasCents.size > 0) {
            setDevAccountsOverride((prev) =>
              (prev ?? devFixture.accounts).map((a) => {
                const dc = deltas.accountDeltasCents.get(a.id) ?? 0;
                if (dc === 0) return a;
                return {...a, balance: fromCents(toCents(a.balance) + dc)};
              })
            );
          }
          if (deltas.cardDeltasCents.size > 0) {
            setDevCreditCardsOverride((prev) =>
              (prev ?? devFixture.creditCards).map((c) => {
                const dc = deltas.cardDeltasCents.get(c.id) ?? 0;
                if (dc === 0) return c;
                return {
                  ...c,
                  statementBalance: fromCents(Math.max(0, toCents(c.statementBalance) + dc)),
                };
              })
            );
          }
        };

        const existingTx = existingId
          ? effectiveTransactions.find((t) => t.id === existingId)
          : undefined;
        const safeAmount = validateTransactionAmount(input.amount, {
          isAdjustment: Boolean(input.isReconciliation || input.isBalanceAdjustment),
        });
        if (safeAmount === null) return null;
        const safeCurrency = input.currency ?? effectiveDevCurrency;
        const hasExplicitFxOverride =
          (typeof input.baseAmountSnapshot === 'number' &&
            Number.isFinite(input.baseAmountSnapshot) &&
            input.baseAmountSnapshot > 0) ||
          (typeof input.fxRateAtTx === 'number' &&
            Number.isFinite(input.fxRateAtTx) &&
            input.fxRateAtTx > 0);
        const canPreserveExistingFx =
          Boolean(existingTx) &&
          !hasExplicitFxOverride &&
          safeCurrency !== effectiveDevCurrency &&
          (existingTx?.currency ?? effectiveDevCurrency) === safeCurrency &&
          existingTx?.baseCurrencyAtTx === effectiveDevCurrency &&
          typeof existingTx?.fxRateAtTx === 'number' &&
          existingTx.fxRateAtTx > 0;
        const fxSnap = canPreserveExistingFx
          ? buildHistoricalFxSnapshot({
              amount: safeAmount,
              txCurrency: safeCurrency,
              baseCurrency: effectiveDevCurrency,
              fxRates,
              manualFxRate: existingTx!.fxRateAtTx,
              manualBaseAmount:
                toCents(existingTx!.amount) === toCents(safeAmount)
                  ? existingTx!.baseAmountSnapshot
                  : undefined,
              fxRateSource: existingTx!.fxRateSource ?? 'live',
            })
          : buildHistoricalFxSnapshot({
              amount: safeAmount,
              txCurrency: safeCurrency,
              baseCurrency: effectiveDevCurrency,
              fxRates,
              manualFxRate: input.fxRateAtTx,
              manualBaseAmount: input.baseAmountSnapshot,
              fxRateSource: input.fxRateSource,
            });

        const cashbackAmt =
          input.type === 'expense' && input.cashback && input.cashback > 0
            ? roundMoney(input.cashback)
            : 0;
        const cbAccId = cashbackAmt > 0 ? input.cashbackAccountId || input.accountId : undefined;
        const cbAcc = cbAccId ? effectiveAccounts.find((a) => a.id === cbAccId) : undefined;
        const isAdj = Boolean(input.isReconciliation || input.isBalanceAdjustment);
        const devResolvedReceiptPath =
          input.receiptPath === null
            ? undefined
            : typeof input.receiptPath === 'string' && input.receiptPath.trim()
              ? input.receiptPath.trim()
              : existingTx?.receiptPath;
        const devResolvedReceiptBytes =
          input.receiptPath === null
            ? undefined
            : typeof input.receiptBytes === 'number' && input.receiptBytes > 0
              ? input.receiptBytes
              : existingTx?.receiptBytes;
        const devResolvedReceiptMime =
          input.receiptPath === null
            ? undefined
            : typeof input.receiptMime === 'string' && input.receiptMime.trim()
              ? input.receiptMime.trim()
              : existingTx?.receiptMime;
        const devTxNowIso = new Date().toISOString();
        const nextTx: Transaction = {
          id: existingId || makeSafeDocId('tx'),
          ownerId: devFixture.user.uid,
          type: input.type,
          amount: safeAmount,
          ...(input.type === 'expense' && input.fee && input.fee > 0
            ? {fee: roundMoney(input.fee)}
            : {}),
          ...(input.type === 'transfer' && input.transferFee && input.transferFee > 0
            ? {transferFee: roundMoney(input.transferFee)}
            : {}),
          ...(cashbackAmt > 0
            ? {
                cashback: cashbackAmt,
                ...(cbAcc ? {cashbackAccountId: cbAcc.id, cashbackAccountName: cbAcc.name} : {}),
              }
            : {}),
          ...(input.paymentMethod ? {paymentMethod: input.paymentMethod} : {}),
          ...(isAdj ? {isReconciliation: true, isBalanceAdjustment: true} : {}),
          ...fxSnap,
          categoryId: input.categoryId,
          categoryName: input.categoryName,
          merchant: input.merchant,
          note: input.note,
          date: input.date,
          time: input.time || existingTx?.time || getCurrentTimeHHMM(),
          monthKey: input.date.slice(0, 7),
          accountId: input.accountId,
          accountName: input.accountName,
          ...(input.type === 'transfer'
            ? {
                toAccountId: input.toAccountId,
                toAccountName: input.toAccountName,
                toAmount: input.toAmount,
                toCurrency: input.toCurrency,
              }
            : {}),
          currency: safeCurrency,
          tags: input.tags,
          scope: input.scope ?? existingTx?.scope ?? 'mine',
          ...(devResolvedReceiptPath
            ? {
                receiptPath: devResolvedReceiptPath,
                ...(devResolvedReceiptBytes !== undefined
                  ? {receiptBytes: devResolvedReceiptBytes}
                  : {}),
                ...(devResolvedReceiptMime ? {receiptMime: devResolvedReceiptMime} : {}),
              }
            : {}),
          createdAt: existingTx?.createdAt ?? devTxNowIso,
          updatedAt: devTxNowIso,
        };

        if (existingId) {
          setDevTransactionsOverride((prev) =>
            (prev ?? devFixture.transactions)
              .map((t) => (t.id === existingId ? nextTx : t))
              .sort(compareTransactionsDesc)
          );
          if (existingTx) {
            const editDeltas = computeTransactionEditDeltas({
              oldTx: existingTx,
              newTx: nextTx,
              accounts: effectiveAccounts,
              creditCards: effectiveCreditCards,
              baseCurrency: effectiveDevCurrency,
              fxRates,
            });
            applyDemoLedgerDeltas(editDeltas);
          }
          return nextTx;
        }

        setDevTransactionsOverride((prev) =>
          [nextTx, ...(prev ?? devFixture.transactions)].sort(compareTransactionsDesc)
        );
        const createDeltas = computeTransactionBalanceDeltas({
          tx: nextTx,
          direction: 1,
          accounts: effectiveAccounts,
          creditCards: effectiveCreditCards,
          baseCurrency: effectiveDevCurrency,
          fxRates,
        });
        applyDemoLedgerDeltas(createDeltas);
        return nextTx;
      },
      deleteTransaction: async (tx) => {
        setDevTransactionsOverride((prev) =>
          (prev ?? devFixture.transactions).filter((t) => t.id !== tx.id)
        );
        const tombstoned = stampSoftDelete(tx);
        setDevDeletedTransactions((prev) => {
          const next = pruneExpiredTombstones([
            tombstoned,
            ...prev.filter((item) => item.id !== tx.id),
          ]);
          if (breakUiMode) persistRecentlyDeleted(`dev_${breakUiMode}`, next);
          return next;
        });
        const rollbackDeltas = computeTransactionBalanceDeltas({
          tx,
          direction: -1,
          accounts: effectiveAccounts,
          creditCards: effectiveCreditCards,
          baseCurrency: effectiveDevCurrency,
          fxRates,
        });
        if (rollbackDeltas.accountDeltasCents.size > 0) {
          setDevAccountsOverride((prev) =>
            (prev ?? devFixture.accounts).map((a) => {
              const dc = rollbackDeltas.accountDeltasCents.get(a.id) ?? 0;
              if (dc === 0) return a;
              return {...a, balance: fromCents(toCents(a.balance) + dc)};
            })
          );
        }
        if (rollbackDeltas.cardDeltasCents.size > 0) {
          setDevCreditCardsOverride((prev) =>
            (prev ?? devFixture.creditCards).map((c) => {
              const dc = rollbackDeltas.cardDeltasCents.get(c.id) ?? 0;
              if (dc === 0) return c;
              return {
                ...c,
                statementBalance: fromCents(Math.max(0, toCents(c.statementBalance) + dc)),
              };
            })
          );
        }
      },
      restoreTransaction: async (tx) => {
        const cleanTx = stripDeletedTombstone(tx);
        setDevTransactionsOverride((prev) => {
          const list = prev ?? devFixture.transactions;
          if (list.some((t) => t.id === cleanTx.id)) return list;
          return [cleanTx, ...list].sort(compareTransactionsDesc);
        });
        setDevDeletedTransactions((prev) => {
          const next = prev.filter((item) => item.id !== cleanTx.id);
          if (breakUiMode) persistRecentlyDeleted(`dev_${breakUiMode}`, next);
          return next;
        });
        const restoreDeltas = computeTransactionBalanceDeltas({
          tx: cleanTx,
          direction: 1,
          accounts: effectiveAccounts,
          creditCards: effectiveCreditCards,
          baseCurrency: effectiveDevCurrency,
          fxRates,
        });
        if (restoreDeltas.accountDeltasCents.size > 0) {
          setDevAccountsOverride((prev) =>
            (prev ?? devFixture.accounts).map((a) => {
              const dc = restoreDeltas.accountDeltasCents.get(a.id) ?? 0;
              if (dc === 0) return a;
              return {...a, balance: fromCents(toCents(a.balance) + dc)};
            })
          );
        }
        if (restoreDeltas.cardDeltasCents.size > 0) {
          setDevCreditCardsOverride((prev) =>
            (prev ?? devFixture.creditCards).map((c) => {
              const dc = restoreDeltas.cardDeltasCents.get(c.id) ?? 0;
              if (dc === 0) return c;
              return {
                ...c,
                statementBalance: fromCents(Math.max(0, toCents(c.statementBalance) + dc)),
              };
            })
          );
        }
      },
      permanentlyDeleteTransaction: async (txId) => {
        const removedPath = devDeletedTransactionsRef.current.find(
          (item) => item.id === txId
        )?.receiptPath;
        setDevDeletedTransactions((prev) => {
          const next = prev.filter((item) => item.id !== txId);
          if (breakUiMode) persistRecentlyDeleted(`dev_${breakUiMode}`, next);
          return next;
        });
        if (removedPath) {
          await deleteReceiptObjects({paths: [removedPath], useSupabase: false});
        }
      },
      emptyRecentlyDeleted: async () => {
        const pathsToDelete = devDeletedTransactionsRef.current
          .map((item) => item.receiptPath || '')
          .filter(Boolean);
        setDevDeletedTransactions([]);
        if (breakUiMode) persistRecentlyDeleted(`dev_${breakUiMode}`, []);
        if (pathsToDelete.length > 0) {
          await deleteReceiptObjects({paths: pathsToDelete, useSupabase: false});
        }
      },
      clearReceiptsOlderThanOneYear: async () => {
        const activeList = devTransactionsOverride ?? devFixture.transactions;
        const activeMatch = findReceiptsOlderThanOneYear(activeList);
        const deletedMatch = findReceiptsOlderThanOneYear(devDeletedTransactions);
        const allPaths = Array.from(
          new Set([...activeMatch.pathsToDelete, ...deletedMatch.pathsToDelete])
        );
        if (allPaths.length === 0) return {clearedCount: 0, freedBytes: 0};
        await deleteReceiptObjects({paths: allPaths, useSupabase: false});

        if (activeMatch.affectedIds.length > 0) {
          const affectedSet = new Set(activeMatch.affectedIds);
          setDevTransactionsOverride((prev) =>
            (prev ?? devFixture.transactions).map((tx) =>
              affectedSet.has(tx.id) ? stripReceiptMetadata(tx) : tx
            )
          );
        }
        if (deletedMatch.affectedIds.length > 0) {
          const deletedSet = new Set(deletedMatch.affectedIds);
          setDevDeletedTransactions((prev) => {
            const next = prev.map((tx) =>
              deletedSet.has(tx.id) ? stripReceiptMetadata(tx) : tx
            );
            if (breakUiMode) persistRecentlyDeleted(`dev_${breakUiMode}`, next);
            return next;
          });
        }
        return {
          clearedCount: allPaths.length,
          freedBytes: activeMatch.freedBytes + deletedMatch.freedBytes,
        };
      },
      importTransactionsBatch: async (inputs, options) => {
        if (inputs.length === 0) {
          return {importedCount: 0, createdCategoriesCount: 0, updatedAccountsCount: 0};
        }
        const createdCatMap = new Map<string, {id: string; name: string}>();
        const nextCategories = [...effectiveCategories];
        let createdCategoriesCount = 0;

        for (const catInput of options?.newCategories ?? []) {
          const cleanName = clampString(catInput.name, LIMITS.CATEGORY_NAME_MAX);
          if (!cleanName) continue;
          const lower = cleanName.toLowerCase();
          const existing = nextCategories.find((c) => c.name.trim().toLowerCase() === lower);
          if (existing) {
            createdCatMap.set(lower, {id: existing.id, name: existing.name});
            continue;
          }
          const catId = makeSafeDocId('cat');
          const createdCat: BudgetCategory = {
            id: catId,
            ownerId: devFixture.user.uid,
            name: cleanName,
            monthlyLimit: clampNumber(catInput.monthlyLimit ?? 0, 0, LIMITS.AMOUNT_MAX),
            color: catInput.color,
            icon: catInput.icon,
            categoryType: catInput.categoryType ?? 'expense',
          };
          nextCategories.push(createdCat);
          createdCatMap.set(lower, {id: catId, name: cleanName});
          createdCategoriesCount += 1;
        }
        if (createdCategoriesCount > 0) {
          setDevCategoriesOverride(nextCategories);
        }

        const accountDeltas = new Map<string, number>();
        const newTxs: Transaction[] = inputs.map((input) => {
          const matchedCreated = input.categoryName
            ? createdCatMap.get(input.categoryName.trim().toLowerCase())
            : undefined;
          const feeDeduct =
            input.type === 'expense'
              ? input.fee && input.fee > 0
                ? input.fee
                : 0
              : input.type === 'transfer' && input.transferFee && input.transferFee > 0
                ? input.transferFee
                : 0;
          const txCurrency = input.currency ?? devFixture.currency;

          if (options?.updateBalances && input.accountId) {
            const acc = effectiveAccounts.find((a) => a.id === input.accountId);
            if (acc) {
              const sourceTotal = input.amount + feeDeduct;
              const converted = convertAmount(sourceTotal, txCurrency, acc.currency, fxRates);
              const signedDelta = input.type === 'income' ? converted : -converted;
              accountDeltas.set(acc.id, (accountDeltas.get(acc.id) ?? 0) + signedDelta);
            }
            if (input.type === 'transfer' && input.toAccountId) {
              const destAcc = effectiveAccounts.find((a) => a.id === input.toAccountId);
              if (destAcc) {
                const credit = convertAmount(
                  input.toAmount ?? input.amount,
                  input.toCurrency ?? txCurrency,
                  destAcc.currency,
                  fxRates
                );
                accountDeltas.set(destAcc.id, (accountDeltas.get(destAcc.id) ?? 0) + credit);
              }
            }
          }

          return {
            id: makeSafeDocId('tx'),
            ownerId: devFixture.user.uid,
            type: input.type,
            amount: input.amount,
            ...(input.type === 'expense' && input.fee && input.fee > 0 ? {fee: input.fee} : {}),
            ...(input.type === 'transfer' && input.transferFee && input.transferFee > 0
              ? {transferFee: input.transferFee}
              : {}),
            ...(input.isReconciliation ? {isReconciliation: true} : {}),
            categoryId: matchedCreated?.id ?? input.categoryId,
            categoryName: matchedCreated?.name ?? input.categoryName,
            merchant: input.merchant,
            note: input.note,
            date: input.date,
            monthKey: input.date.slice(0, 7),
            accountId: input.accountId,
            accountName: input.accountName,
            toAccountId: input.toAccountId,
            toAccountName: input.toAccountName,
            currency: txCurrency,
            tags: input.tags,
            scope: input.scope ?? 'mine',
          };
        });

        setDevTransactionsOverride((prev) =>
          [...newTxs.reverse(), ...(prev ?? devFixture.transactions)].sort(compareTransactionsDesc)
        );
        let updatedAccountsCount = 0;
        if (options?.updateBalances && accountDeltas.size > 0) {
          setDevAccountsOverride((prev) =>
            (prev ?? devFixture.accounts).map((a) => {
              const d = accountDeltas.get(a.id) ?? 0;
              if (Math.abs(d) < 0.005) return a;
              updatedAccountsCount += 1;
              return {...a, balance: Math.round((a.balance + d) * 100) / 100};
            })
          );
        }
        options?.onProgress?.({
          completed: inputs.length,
          total: inputs.length,
          stage: `Imported ${inputs.length} ${inputs.length === 1 ? 'transaction' : 'transactions'}`,
        });
        return {
          importedCount: inputs.length,
          createdCategoriesCount,
          updatedAccountsCount,
        };
      },
      seedStarterCategories: async () => {
        const nextGroups = [...effectiveCategoryGroups];
        const nextCats = [...effectiveCategories];
        const grpIds = new Set(nextGroups.map((g) => g.id));
        const grpNames = new Map(nextGroups.map((g) => [g.name.trim().toLowerCase(), g.id]));
        let addedGroups = 0;
        const targetGroupIdMap = new Map<string, string>();
        for (const grp of STARTER_CATEGORY_GROUPS) {
          const byName = grpNames.get(grp.name.trim().toLowerCase());
          if (grpIds.has(grp.id) || byName) {
            targetGroupIdMap.set(grp.id, grpIds.has(grp.id) ? grp.id : byName!);
            continue;
          }
          targetGroupIdMap.set(grp.id, grp.id);
          nextGroups.push({...grp, ownerId: devFixture.user.uid});
          grpIds.add(grp.id);
          grpNames.set(grp.name.trim().toLowerCase(), grp.id);
          addedGroups += 1;
        }

        const catIds = new Set(nextCats.map((c) => c.id));
        const catNames = new Set(nextCats.map((c) => c.name.trim().toLowerCase()));
        let addedCategories = 0;
        for (const cat of STARTER_CATEGORIES) {
          if (catIds.has(cat.id) || catNames.has(cat.name.trim().toLowerCase())) continue;
          nextCats.push({
            ...cat,
            ownerId: devFixture.user.uid,
            groupId: targetGroupIdMap.get(cat.groupId) ?? cat.groupId,
          });
          catIds.add(cat.id);
          catNames.add(cat.name.trim().toLowerCase());
          addedCategories += 1;
        }

        if (addedGroups > 0) setDevCategoryGroupsOverride(nextGroups);
        if (addedCategories > 0) setDevCategoriesOverride(nextCats);
        return {addedGroups, addedCategories};
      },
      completeOnboardingSetup: async (input) => {
        const allModuleKeys: TrackModuleKey[] = [
          'investments',
          'credit_cards',
          'loans',
          'insurance',
        ];
        const enabledMods = Array.from(new Set(input.enabledModules));
        const disabledMods = allModuleKeys.filter((m) => !enabledMods.includes(m));
        const pinnedCategoryIds = input.commuteStyle
          ? getPinnedStarterCategoryIds(input.commuteStyle)
          : undefined;

        setDevEnabledModulesOverride(enabledMods);
        setDevDisabledModulesOverride(disabledMods);
        setDevPaydayScheduleOverride(input.paydaySchedule);
        setDevProfilePatchOverride((prev) => ({
          ...prev,
          displayName: clampString(input.displayName, LIMITS.DISPLAY_NAME_MAX) || 'stakd Member',
          nameConfirmed: true,
          currency: input.currency,
          onboardingComplete: Boolean(input.onboardingComplete),
          ...(input.commuteStyle ? {commuteStyle: input.commuteStyle} : {}),
          ...(pinnedCategoryIds ? {pinnedCategoryIds} : {}),
        }));

        if (input.seedCategories !== false) {
          const nextGroups = [...effectiveCategoryGroups];
          const nextCats = [...effectiveCategories];
          const grpIds = new Set(nextGroups.map((g) => g.id));
          const grpNames = new Map(nextGroups.map((g) => [g.name.trim().toLowerCase(), g.id]));
          const targetGroupIdMap = new Map<string, string>();
          for (const grp of STARTER_CATEGORY_GROUPS) {
            const byName = grpNames.get(grp.name.trim().toLowerCase());
            if (grpIds.has(grp.id) || byName) {
              targetGroupIdMap.set(grp.id, grpIds.has(grp.id) ? grp.id : byName!);
              continue;
            }
            targetGroupIdMap.set(grp.id, grp.id);
            nextGroups.push({...grp, ownerId: devFixture.user.uid});
            grpIds.add(grp.id);
          }
          const catIds = new Set(nextCats.map((c) => c.id));
          const catNames = new Set(nextCats.map((c) => c.name.trim().toLowerCase()));
          for (const cat of STARTER_CATEGORIES) {
            if (catIds.has(cat.id) || catNames.has(cat.name.trim().toLowerCase())) continue;
            nextCats.push({
              ...cat,
              ownerId: devFixture.user.uid,
              groupId: targetGroupIdMap.get(cat.groupId) ?? cat.groupId,
            });
            catIds.add(cat.id);
          }
          setDevCategoryGroupsOverride(nextGroups);
          setDevCategoriesOverride(nextCats);
        }

        if (input.starterAccounts.length > 0) {
          const existingNames = new Set(
            effectiveAccounts.map((a) => a.name.trim().toLowerCase())
          );
          const createdAccounts: Account[] = [];
          for (const acc of input.starterAccounts) {
            const cleanName = clampString(acc.name, LIMITS.ACCOUNT_NAME_MAX);
            if (!cleanName || existingNames.has(cleanName.toLowerCase())) continue;
            existingNames.add(cleanName.toLowerCase());
            createdAccounts.push({
              id: makeSafeDocId('acc'),
              ownerId: devFixture.user.uid,
              name: cleanName,
              preset: acc.preset || 'custom',
              accountType: acc.accountType,
              currency: input.currency,
              balance: clampNumber(acc.balance || 0, -LIMITS.QUANTITY_MAX, LIMITS.QUANTITY_MAX),
              ...(acc.lowBalanceThreshold !== undefined
                ? {lowBalanceThreshold: acc.lowBalanceThreshold}
                : {}),
              institution: acc.institution,
              color: acc.color,
              note: acc.note,
              scope: 'mine',
            });
          }
          if (createdAccounts.length > 0) {
            setDevAccountsOverride([...effectiveAccounts, ...createdAccounts]);
          }
        }
      },
      saveRoutinePreset: async (routine) => {
        const current = devProfilePatchOverride?.routines ?? devFixture.profile.routines ?? [];
        const cleanId = routine.id || makeSafeDocId('rtn');
        const cleanLegs = routine.legs
          .slice(0, MAX_ROUTINE_LEGS)
          .filter((l) => Number.isFinite(l.amount) && l.amount > 0);
        if (cleanLegs.length === 0) return;
        const normalized: RoutinePreset = {
          ...routine,
          id: cleanId,
          legs: cleanLegs,
        };
        const exists = current.some((r) => r.id === cleanId);
        const next = exists
          ? current.map((r) => (r.id === cleanId ? normalized : r))
          : [...current, normalized].slice(0, MAX_ROUTINES);
        setDevProfilePatchOverride((prev) => ({...prev, routines: next}));
      },
      deleteRoutinePreset: async (routineId) => {
        const current = devProfilePatchOverride?.routines ?? devFixture.profile.routines ?? [];
        setDevProfilePatchOverride((prev) => ({
          ...prev,
          routines: current.filter((r) => r.id !== routineId),
        }));
      },
      reorderRoutines: async (orderedIds) => {
        const current = devProfilePatchOverride?.routines ?? devFixture.profile.routines ?? [];
        const byId = new Map(current.map((r) => [r.id, r]));
        const next: RoutinePreset[] = [];
        for (const id of orderedIds) {
          const found = byId.get(id);
          if (found) {
            next.push(found);
            byId.delete(id);
          }
        }
        for (const rest of byId.values()) next.push(rest);
        setDevProfilePatchOverride((prev) => ({...prev, routines: next}));
      },
      logRoutinePreset: async (routine, options) => {
        const targetScope: 'mine' | 'together' =
          options?.scope === 'together' && chosenSpace
            ? 'together'
            : options?.scope === 'mine'
              ? 'mine'
              : chosenSpace
                ? 'together'
                : 'mine';
        const safeDate =
          options?.date && LIMITS.DATE_PATTERN.test(options.date) ? options.date : getTodayISO();
        const {drafts, total} = buildRoutineTransactions({
          routine,
          categories: effectiveCategories,
          accounts: effectiveAccounts,
          defaultCurrency: effectiveDevCurrency,
          date: safeDate,
          scope: targetScope,
          ownerId: devFixture.user.uid,
          spaceId: chosenSpace?.id,
          memberIds: chosenSpace?.memberIds,
          loggedByName: devProfilePatchOverride?.displayName ?? devFixture.profile.displayName,
        });
        if (drafts.length === 0) {
          return {
            count: 0,
            total: 0,
            createdTransactions: [],
            scope: targetScope,
            spaceName: targetScope === 'together' ? chosenSpace?.name : undefined,
          };
        }

        const nowTime = getCurrentTimeHHMM();
        const nowMs = Date.now();
        const deductionByAccId = new Map<string, number>();
        const newTransactions: Transaction[] = drafts.map((draft, i) => {
          const legIso = new Date(nowMs + (drafts.length - i)).toISOString();
          if (draft.accountId) {
            const linkedAcc = effectiveAccounts.find((a) => a.id === draft.accountId);
            if (linkedAcc) {
              const delta = convertAmount(draft.amount, draft.currency, linkedAcc.currency, fxRates);
              deductionByAccId.set(
                linkedAcc.id,
                (deductionByAccId.get(linkedAcc.id) ?? 0) + delta
              );
            }
          }
          return {
            id: makeSafeDocId('tx'),
            ownerId: devFixture.user.uid,
            type: 'expense',
            amount: draft.amount,
            categoryId: draft.categoryId,
            categoryName: draft.categoryName,
            merchant: draft.merchant,
            note: draft.note,
            date: draft.date,
            time: nowTime,
            monthKey: draft.date.slice(0, 7),
            accountId: draft.accountId,
            accountName: draft.accountName,
            currency: draft.currency,
            tags: draft.tags,
            loggedByName: draft.loggedByName,
            scope: targetScope,
            spaceId: draft.spaceId,
            memberIds: draft.memberIds,
            createdAt: legIso,
            updatedAt: legIso,
          };
        });

        setDevTransactionsOverride((prev) =>
          [...newTransactions, ...(prev ?? devFixture.transactions)].sort(compareTransactionsDesc)
        );
        if (deductionByAccId.size > 0) {
          setDevAccountsOverride((prev) =>
            (prev ?? devFixture.accounts).map((acc) => {
              const deduct = deductionByAccId.get(acc.id);
              if (!deduct) return acc;
              return {
                ...acc,
                balance: Math.round((acc.balance - deduct) * 100) / 100,
              };
            })
          );
        }
        return {
          count: drafts.length,
          total,
          createdTransactions: newTransactions,
          scope: targetScope,
          spaceName: targetScope === 'together' ? chosenSpace?.name : undefined,
        };
      },
      savePaydaySplitPlan: async (plan) => {
        setDevProfilePatchOverride((prev) => ({
          ...prev,
          paydaySplitPlan: normalizePaydaySplitPlan(plan),
        }));
      },
      executePaydaySplit: async (input) => {
        const personalAccs = effectiveAccounts.filter((a) => a.scope !== 'together');
        const personalGls = effectiveGoals.filter((g) => g.scope !== 'together');
        const plan = buildPaydaySplitExecution({
          ownerId: devFixture.user.uid,
          input,
          personalAccounts: personalAccs,
          pockets: effectivePockets,
          personalGoals: personalGls,
          categories: effectiveCategories,
          fxRates,
        });

        if (plan.transactions.length > 0) {
          setDevTransactionsOverride((prev) =>
            [...plan.transactions.reverse(), ...(prev ?? devFixture.transactions)].sort(
              compareTransactionsDesc
            )
          );
        }
        if (plan.accountDeltas.size > 0) {
          setDevAccountsOverride((prev) =>
            (prev ?? devFixture.accounts).map((acc) => {
              const delta = plan.accountDeltas.get(acc.id);
              if (!delta || Math.abs(delta) < 0.005) return acc;
              return {
                ...acc,
                balance: Math.round((acc.balance + delta) * 100) / 100,
              };
            })
          );
        }
        if (plan.pocketDeltas.size > 0) {
          setDevPocketsOverride(
            effectivePockets.map((p) => {
              const delta = plan.pocketDeltas.get(p.id);
              if (!delta || Math.abs(delta) < 0.005) return p;
              return {
                ...p,
                balance: Math.round((p.balance + delta) * 100) / 100,
              };
            })
          );
        }
        if (plan.goalDeltas.size > 0) {
          setDevGoalsOverride(
            effectiveGoals.map((g) => {
              const delta = plan.goalDeltas.get(g.id);
              if (!delta || Math.abs(delta) < 0.005) return g;
              const nextCurrent = clampNumber(
                Math.round((g.currentAmount + delta) * 100) / 100,
                0,
                LIMITS.QUANTITY_MAX
              );
              const nextStatus: GoalStatus =
                g.status === 'archived'
                  ? 'archived'
                  : nextCurrent >= g.targetAmount
                    ? 'completed'
                    : 'active';
              return {
                ...g,
                currentAmount: nextCurrent,
                status: nextStatus,
              };
            })
          );
        }
        setDevProfilePatchOverride((prev) => ({
          ...prev,
          paydaySplitPlan: plan.normalizedPlan,
        }));

        return {
          loggedIncome: plan.loggedIncome,
          transfersCount: plan.transfersCount,
          pocketsCount: plan.pocketsCount,
          goalsCount: plan.goalsCount,
          allocatedTotal: plan.allocatedTotal,
        };
      },
      setActiveSpace: async (spaceId: string) => {
        setDevActiveSpaceId(spaceId);
      },
      saveReceivable: async (input, existingId) => {
        const docId = existingId || makeSafeDocId('iou');
        const created: Receivable = {
          id: docId,
          ownerId: devFixture.user.uid,
          personName: clampString(input.personName, LIMITS.DISPLAY_NAME_MAX) || 'Friend',
          description: clampString(input.description, LIMITS.MERCHANT_MAX) || 'Shared expense',
          amount: clampNumber(input.amount, 0.01, LIMITS.AMOUNT_MAX),
          currency: input.currency,
          date: LIMITS.DATE_PATTERN.test(input.date) ? input.date : getTodayISO(),
          dueDate: input.dueDate && LIMITS.DATE_PATTERN.test(input.dueDate) ? input.dueDate : '',
          status: input.status ?? 'open',
          note: clampString(input.note || '', LIMITS.NOTE_MAX),
        };
        setDevReceivablesOverride((prev) => {
          const base = prev ?? devFixture.receivables ?? [];
          return existingId
            ? base.map((r) => (r.id === existingId ? {...r, ...created} : r))
            : [created, ...base];
        });
        return created;
      },
      deleteReceivable: async (id) => {
        setDevReceivablesOverride((prev) =>
          (prev ?? devFixture.receivables ?? []).filter((r) => r.id !== id)
        );
      },
      settleReceivable: async (item, targetAccount, options) => {
        const today = getTodayISO();
        const shouldLog = options?.logTransaction !== false;
        const txId = shouldLog ? makeSafeDocId('tx') : '';
        setDevReceivablesOverride((prev) =>
          (prev ?? devFixture.receivables ?? []).map((r) =>
            r.id === item.id
              ? {
                  ...r,
                  status: 'settled',
                  settledDate: today,
                  settledAccountId: targetAccount?.id ?? '',
                  settledAccountName: targetAccount?.name ?? '',
                  settledTxId: txId,
                }
              : r
          )
        );
        if (targetAccount) {
          const credit = convertAmount(item.amount, item.currency, targetAccount.currency, fxRates);
          setDevAccountsOverride((prev) =>
            (prev ?? devFixture.accounts).map((acc) =>
              acc.id === targetAccount.id
                ? {...acc, balance: Math.round((acc.balance + credit) * 100) / 100}
                : acc
            )
          );
        }
        if (shouldLog) {
          const incomeCat = effectiveCategories.find((c) => c.categoryType === 'income');
          const createdTx: Transaction = {
            id: txId,
            ownerId: devFixture.user.uid,
            type: 'income',
            amount: item.amount,
            categoryId: incomeCat?.id || 'income',
            categoryName: 'Reimbursement',
            merchant: `${item.personName} (${item.description})`,
            note: targetAccount
              ? `Settled IOU to ${targetAccount.name}`
              : `Settled IOU from ${item.personName}`,
            date: today,
            time: getCurrentTimeHHMM(),
            monthKey: today.slice(0, 7),
            accountId: targetAccount?.id,
            accountName: targetAccount?.name,
            currency: item.currency,
            tags: ['iou'],
            scope: 'mine',
          };
          setDevTransactionsOverride((prev) => [createdTx, ...(prev ?? devFixture.transactions)]);
          return createdTx;
        }
        return null;
      },
      reopenReceivable: async (item, settledTx) => {
        setDevReceivablesOverride((prev) =>
          (prev ?? devFixture.receivables ?? []).map((r) =>
            r.id === item.id
              ? {
                  ...r,
                  status: 'open',
                  settledDate: '',
                  settledAccountId: '',
                  settledAccountName: '',
                  settledTxId: '',
                }
              : r
          )
        );
        const accId = settledTx?.accountId || item.settledAccountId;
        if (accId) {
          const acc = effectiveAccounts.find((a) => a.id === accId);
          if (acc) {
            const rev = convertAmount(item.amount, item.currency, acc.currency, fxRates);
            setDevAccountsOverride((prev) =>
              (prev ?? devFixture.accounts).map((a) =>
                a.id === accId ? {...a, balance: Math.round((a.balance - rev) * 100) / 100} : a
              )
            );
          }
        }
        const txId = settledTx?.id || item.settledTxId;
        if (txId) {
          setDevTransactionsOverride((prev) =>
            (prev ?? devFixture.transactions).filter((t) => t.id !== txId)
          );
        }
      },
      saveHolding: async (input, existingId) => {
        const docId = existingId || makeSafeDocId('hld');
        const resolvedMode: HoldingEntryMode =
          input.entryMode ??
          (input.assetClass === 'stocks' ||
          input.assetClass === 'etfs' ||
          input.assetClass === 'crypto' ||
          input.assetClass === 'gold'
            ? 'units'
            : 'lump_sum');
        const usesUnits = resolvedMode === 'units';
        const safeQty = usesUnits ? clampNumber(input.quantity, 0, LIMITS.QUANTITY_MAX) : 1;
        const safeUnit = clampNumber(input.unitPrice, 0, LIMITS.UNIT_PRICE_MAX);
        const safeCost = clampNumber(input.costBasis, 0, LIMITS.QUANTITY_MAX);
        const safeCurr = input.currency || effectiveDevCurrency;
        const resolvedScope: 'mine' | 'together' =
          input.scope === 'together' && (input.spaceId || chosenSpaceId) ? 'together' : 'mine';
        const resolvedSpaceId =
          resolvedScope === 'together' ? input.spaceId || chosenSpaceId : undefined;
        const nextHolding: Holding = {
          id: docId,
          ownerId: devFixture.user.uid,
          assetClass: input.assetClass,
          ...(input.liquidityTier !== undefined ? {liquidityTier: input.liquidityTier} : {}),
          name: clampString(input.name, LIMITS.HOLDING_NAME_MAX) || 'Untitled Holding',
          symbol: clampString(input.symbol.toUpperCase(), LIMITS.SYMBOL_MAX),
          quantity: safeQty,
          unitPrice: safeUnit,
          costBasis: safeCost,
          currency: safeCurr,
          entryMode: resolvedMode,
          apr: clampNumber(input.apr, 0, LIMITS.APR_MAX),
          institution: clampString(input.institution || '', LIMITS.INSTITUTION_MAX),
          note: clampString(input.note || '', LIMITS.NOTE_MAX),
          scope: resolvedScope,
          ...(resolvedSpaceId ? {spaceId: resolvedSpaceId} : {}),
        };
        setDevHoldingsOverride((prev) => {
          const base = prev ?? devFixture.holdings;
          return existingId
            ? base.map((h) => (h.id === existingId ? {...h, ...nextHolding} : h))
            : [nextHolding, ...base];
        });
        if (!existingId && input.deductAccountId) {
          const deductAcc = effectiveAccounts.find((a) => a.id === input.deductAccountId);
          const costNative = safeCost > 0 ? safeCost : usesUnits ? safeQty * safeUnit : safeUnit;
          if (deductAcc && costNative > 0) {
            const deductAmt = convertAmount(costNative, safeCurr, deductAcc.currency, fxRates);
            setDevAccountsOverride((prev) =>
              (prev ?? devFixture.accounts).map((a) =>
                a.id === deductAcc.id
                  ? {...a, balance: Math.round((a.balance - deductAmt) * 100) / 100}
                  : a
              )
            );
            const today = getTodayISO();
            const buyTx: Transaction = {
              id: makeSafeDocId('tx'),
              ownerId: devFixture.user.uid,
              type: 'transfer',
              amount: Math.round(deductAmt * 100) / 100,
              categoryId: 'investment',
              categoryName: 'Investment',
              merchant: nextHolding.symbol
                ? `Bought ${nextHolding.symbol} (${nextHolding.name})`
                : `Bought ${nextHolding.name}`,
              note: nextHolding.institution
                ? `Portfolio buy on ${nextHolding.institution}`
                : 'Portfolio purchase',
              date: today,
              time: getCurrentTimeHHMM(),
              monthKey: today.slice(0, 7),
              accountId: deductAcc.id,
              accountName: deductAcc.name,
              currency: deductAcc.currency,
              tags: ['portfolio'],
              scope: deductAcc.scope ?? 'mine',
            };
            setDevTransactionsOverride((prev) => [buyTx, ...(prev ?? devFixture.transactions)]);
          }
        }
      },
      deleteHolding: async (id) => {
        setDevHoldingsOverride((prev) => (prev ?? devFixture.holdings).filter((h) => h.id !== id));
      },
      createTogetherSpace: async (spaceName, expiry = '7d') => {
        const newSpaceId = makeSafeDocId('spc');
        const created: TogetherSpace = {
          id: newSpaceId,
          name: clampString(spaceName || 'Shared Space', 60) || 'Shared Space',
          createdBy: devFixture.user.uid,
          memberIds: [devFixture.user.uid],
          memberNames: {[devFixture.user.uid]: devFixture.profile.displayName || 'You'},
          memberRoles: {[devFixture.user.uid]: 'owner'},
          primaryCurrency: effectiveDevCurrency,
          inviteCode: makeInviteCode(),
          inviteExpiresAt: computeInviteExpiresAt(expiry),
          inviteRevoked: false,
          status: 'active',
        };
        setDevSpacesOverride([...effectiveSpaces, created]);
        setDevActiveSpaceId(newSpaceId);
        return created;
      },
      regenerateSpaceInvite: async (targetSpaceId, expiry) => {
        const newCode = makeInviteCode();
        const expiresAt = computeInviteExpiresAt(expiry);
        setDevSpacesOverride(
          effectiveSpaces.map((s) =>
            s.id === targetSpaceId
              ? {...s, inviteCode: newCode, inviteExpiresAt: expiresAt, inviteRevoked: false}
              : s
          )
        );
        return {ok: true, inviteCode: newCode, inviteExpiresAt: expiresAt};
      },
      revokeSpaceInvite: async (targetSpaceId) => {
        setDevSpacesOverride(
          effectiveSpaces.map((s) =>
            s.id === targetSpaceId
              ? {...s, inviteCode: '', inviteExpiresAt: null, inviteRevoked: true}
              : s
          )
        );
        return {ok: true};
      },
      joinTogetherSpace: async (rawSpaceId, rawCode) => {
        const cleanSpaceId = rawSpaceId.trim();
        const cleanCode = rawCode.trim().toUpperCase();
        const matched = effectiveSpaces.find((s) => s.id === cleanSpaceId);
        if (!matched) {
          return {
            ok: false,
            error: 'This invite link has expired or was revoked. Ask the space owner for a new one.',
          };
        }
        if (isSpaceInviteExpired(matched) || matched.inviteCode.toUpperCase() !== cleanCode) {
          return {
            ok: false,
            error: 'This invite link has expired or was revoked. Ask the space owner for a new one.',
          };
        }
        setDevActiveSpaceId(matched.id);
        dismissPendingInvite();
        return {ok: true};
      },
      deleteMyAccount: async () => {
        if (isPublicDemo) {
          exitPublicDemo({openSignIn: true});
          return {ok: true};
        }
        return {ok: true};
      },
    };
  }, [
    value,
    isSandboxActive,
    isPublicDemo,
    enterPublicDemo,
    exitPublicDemo,
    handleChangeBreakUiMode,
    devFixture,
    devTheme,
    devDateFormat,
    devShowSafeToSpend,
    devAccentColor,
    devActiveSpaceId,
    devEnabledModulesOverride,
    devDisabledModulesOverride,
    devPaydayScheduleOverride,
    devAccountsOverride,
    devPocketsOverride,
    devGoalsOverride,
    devHoldingsOverride,
    devSpacesOverride,
    devCategoryGroupsOverride,
    devCategoriesOverride,
    devProfilePatchOverride,
    devTransactionsOverride,
    devDeletedTransactions,
    breakUiMode,
    devRecurringOverride,
    devLoansOverride,
    devCreditCardsOverride,
    devReceivablesOverride,
    fxRates,
    effectiveTheme,
    effectiveThemePreference,
    dismissPendingInvite,
  ]);

  // Permanently stable action dispatchers (zero re-render churn on ledger/UI updates)
  const liveActionsRef = useRef<FinanceContextValue>(effectiveValue);
  liveActionsRef.current = effectiveValue;

  const stableActions = useMemo<FinanceActionsContextValue>(() => {
    const out = {} as Record<string, (...args: unknown[]) => unknown>;
    for (const key of FINANCE_ACTION_KEYS) {
      out[key as string] = (...args: unknown[]) => {
        const fn = liveActionsRef.current[key] as (...a: unknown[]) => unknown;
        return fn(...args);
      };
    }
    return out as unknown as FinanceActionsContextValue;
  }, []);

  const resolvedPrivacyMode = isSandboxActive && devFixture ? devPrivacy : privacyMode;

  const privacyValue = useMemo<PrivacyContextValue>(
    () => ({
      privacyMode: resolvedPrivacyMode,
      togglePrivacyMode: stableActions.togglePrivacyMode,
    }),
    [resolvedPrivacyMode, stableActions]
  );

  const combinedFinanceValue = useMemo<FinanceContextValue>(
    () =>
      effectiveValue.privacyMode === resolvedPrivacyMode
        ? effectiveValue
        : {...effectiveValue, privacyMode: resolvedPrivacyMode},
    [effectiveValue, resolvedPrivacyMode]
  );

  const uiValue = useMemo<FinanceUIContextValue>(
    () => ({
      currency: effectiveValue.currency,
      dateFormat: effectiveValue.dateFormat,
      theme: effectiveValue.theme,
      themePreference: effectiveValue.themePreference,
      showSafeToSpend: effectiveValue.showSafeToSpend,
      accentColor: effectiveValue.accentColor,
      activeSpaceId: effectiveValue.activeSpaceId,
      togetherSpace: effectiveValue.togetherSpace,
      spaceMembers: effectiveValue.spaceMembers,
      partnerName: effectiveValue.partnerName,
      enabledModules: effectiveValue.enabledModules,
      disabledModules: effectiveValue.disabledModules,
      activeModules: effectiveValue.activeModules,
      investmentsEnabled: effectiveValue.investmentsEnabled,
      paydaySchedule: effectiveValue.paydaySchedule,
      fxRates: effectiveValue.fxRates,
      usdToPhp: effectiveValue.usdToPhp,
      fxIsLive: effectiveValue.fxIsLive,
      convertToBase: effectiveValue.convertToBase,
    }),
    [
      effectiveValue.currency,
      effectiveValue.dateFormat,
      effectiveValue.theme,
      effectiveValue.themePreference,
      effectiveValue.showSafeToSpend,
      effectiveValue.accentColor,
      effectiveValue.activeSpaceId,
      effectiveValue.togetherSpace,
      effectiveValue.spaceMembers,
      effectiveValue.partnerName,
      effectiveValue.enabledModules,
      effectiveValue.disabledModules,
      effectiveValue.activeModules,
      effectiveValue.investmentsEnabled,
      effectiveValue.paydaySchedule,
      effectiveValue.fxRates,
      effectiveValue.usdToPhp,
      effectiveValue.fxIsLive,
      effectiveValue.convertToBase,
    ]
  );

  const authValue = useMemo<FinanceAuthContextValue>(
    () => ({
      user: effectiveValue.user,
      authLoading: effectiveValue.authLoading,
      dataLoading: effectiveValue.dataLoading,
      profile: effectiveValue.profile,
      spaces: effectiveValue.spaces,
      pendingInvite: effectiveValue.pendingInvite,
      authError: effectiveValue.authError,
      autoDeductedNotices: effectiveValue.autoDeductedNotices,
      isPublicDemo: effectiveValue.isPublicDemo,
    }),
    [
      effectiveValue.user,
      effectiveValue.authLoading,
      effectiveValue.dataLoading,
      effectiveValue.profile,
      effectiveValue.spaces,
      effectiveValue.pendingInvite,
      effectiveValue.authError,
      effectiveValue.autoDeductedNotices,
      effectiveValue.isPublicDemo,
    ]
  );

  const ledgerValue = useMemo<FinanceLedgerContextValue>(
    () => ({
      accounts: effectiveValue.accounts,
      personalAccounts: effectiveValue.personalAccounts,
      sharedAccounts: effectiveValue.sharedAccounts,
      pockets: effectiveValue.pockets,
      categoryGroups: effectiveValue.categoryGroups,
      categories: effectiveValue.categories,
      transactions: effectiveValue.transactions,
      personalTransactions: effectiveValue.personalTransactions,
      sharedTransactions: effectiveValue.sharedTransactions,
      deletedTransactions: effectiveValue.deletedTransactions,
      recurringItems: effectiveValue.recurringItems,
      personalRecurringItems: effectiveValue.personalRecurringItems,
      sharedRecurringItems: effectiveValue.sharedRecurringItems,
      goals: effectiveValue.goals,
      personalGoals: effectiveValue.personalGoals,
      sharedGoals: effectiveValue.sharedGoals,
      holdings: effectiveValue.holdings,
      snapshots: effectiveValue.snapshots,
      savingsTargets: effectiveValue.savingsTargets,
      creditCards: effectiveValue.creditCards,
      loans: effectiveValue.loans,
      receivables: effectiveValue.receivables,
      insurancePolicies: effectiveValue.insurancePolicies,
      forexPositions: effectiveValue.forexPositions,
    }),
    [
      effectiveValue.accounts,
      effectiveValue.personalAccounts,
      effectiveValue.sharedAccounts,
      effectiveValue.pockets,
      effectiveValue.categoryGroups,
      effectiveValue.categories,
      effectiveValue.transactions,
      effectiveValue.personalTransactions,
      effectiveValue.sharedTransactions,
      effectiveValue.deletedTransactions,
      effectiveValue.recurringItems,
      effectiveValue.personalRecurringItems,
      effectiveValue.sharedRecurringItems,
      effectiveValue.goals,
      effectiveValue.personalGoals,
      effectiveValue.sharedGoals,
      effectiveValue.holdings,
      effectiveValue.snapshots,
      effectiveValue.savingsTargets,
      effectiveValue.creditCards,
      effectiveValue.loans,
      effectiveValue.receivables,
      effectiveValue.insurancePolicies,
      effectiveValue.forexPositions,
    ]
  );

  return (
    <FinanceActionsContext.Provider value={stableActions}>
      <FinanceAuthContext.Provider value={authValue}>
        <FinanceUIContext.Provider value={uiValue}>
          <FinanceLedgerContext.Provider value={ledgerValue}>
            <PrivacyContext.Provider value={privacyValue}>
              <FinanceContext.Provider value={combinedFinanceValue}>
                {children}
                {LazyBreakUiToggle && !isPublicDemo && (
                  <Suspense fallback={null}>
                    <LazyBreakUiToggle mode={breakUiMode} onChange={handleChangeBreakUiMode} />
                  </Suspense>
                )}
              </FinanceContext.Provider>
            </PrivacyContext.Provider>
          </FinanceLedgerContext.Provider>
        </FinanceUIContext.Provider>
      </FinanceAuthContext.Provider>
    </FinanceActionsContext.Provider>
  );
};

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider');
  return ctx;
}

export function usePrivacyMode(): PrivacyContextValue {
  const ctx = useContext(PrivacyContext);
  if (!ctx) throw new Error('usePrivacyMode must be used inside FinanceProvider');
  return ctx;
}

export function useFinanceUI(): FinanceUIContextValue {
  const ctx = useContext(FinanceUIContext);
  if (!ctx) throw new Error('useFinanceUI must be used inside FinanceProvider');
  return ctx;
}

export function useFinanceAuth(): FinanceAuthContextValue {
  const ctx = useContext(FinanceAuthContext);
  if (!ctx) throw new Error('useFinanceAuth must be used inside FinanceProvider');
  return ctx;
}

export function useFinanceLedger(): FinanceLedgerContextValue {
  const ctx = useContext(FinanceLedgerContext);
  if (!ctx) throw new Error('useFinanceLedger must be used inside FinanceProvider');
  return ctx;
}

export function useFinanceActions(): FinanceActionsContextValue {
  const ctx = useContext(FinanceActionsContext);
  if (!ctx) throw new Error('useFinanceActions must be used inside FinanceProvider');
  return ctx;
}
