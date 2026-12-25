export type Timestamp = string;

export const APP_STAGE_LABEL = 'Beta · v0.9';

export type CurrencyCode = (typeof CURRENCIES)[number]['code'];

export type ThemeMode = 'system' | 'light' | 'dark';
export type DateFormatPreference = 'words' | 'dmy' | 'mdy' | 'iso';
export type InviteExpiryPreset = '24h' | '7d' | '30d' | 'never';
export type TransactionType = 'income' | 'expense' | 'transfer';
export type PortfolioAssetClass =
  | 'stocks'
  | 'etfs'
  | 'crypto'
  | 'fixed_income'
  | 'govt_savings'
  | 'real_estate'
  | 'vehicles'
  | 'gold'
  | 'business'
  | 'other';
export type AssetClass = PortfolioAssetClass | 'cash' | 'debt';
export type HoldingEntryMode = 'units' | 'lump_sum';
export type SavingsTargetMode = 'fixed' | 'percent';
export type AccountType = 'bank' | 'ewallet' | 'cash' | 'stored_value' | 'crypto' | 'stocks';
export type LiquidityTier = 'liquid' | 'marketable' | 'locked';
export type PaydaySchedulePreset = '15_30' | '1_15' | 'monthly' | 'biweekly' | 'irregular';
export type CommuteStyle = 'commute' | 'drive' | 'both' | 'wfh';

export interface RoutineLeg {
  id: string;
  label: string;
  amount: number;
  categoryId: string;
  accountId?: string;
  tags?: string[];
}

export interface RoutinePreset {
  id: string;
  name: string;
  icon: CategoryIconKey;
  color: CategoryColor;
  legs: RoutineLeg[];
  createdAt?: Timestamp;
}

export type PaydaySplitTargetKind = 'transfer' | 'pocket' | 'goal' | 'keep';
export type PaydaySplitMode = 'percent' | 'fixed';

export interface PaydaySplitItem {
  id: string;
  label: string;
  kind: PaydaySplitTargetKind;
  mode: PaydaySplitMode;
  value: number;
  targetAccountId?: string;
  targetPocketId?: string;
  targetGoalId?: string;
  note?: string;
  enabled?: boolean;
}

export interface PaydaySplitPlan {
  sourceAccountId?: string;
  lastPayAmount?: number;
  lastSplitDate?: string;
  items: PaydaySplitItem[];
}
export interface PaydaySchedule {
  preset: PaydaySchedulePreset;
  dayOfMonth?: number; // 1..31, used when preset === 'monthly'
}
export type TrackModuleKey = 'investments' | 'credit_cards' | 'loans' | 'insurance';
export type ScopeFilter = 'all' | 'mine' | 'together';
export type InsurancePolicyType = 'life' | 'health' | 'auto' | 'property' | 'travel';
export type BillingCycle = 'monthly' | 'quarterly' | 'semiannual' | 'yearly';
export type RecurringCadence =
  | 'daily'
  | 'weekly'
  | 'biweekly'
  | 'twice_monthly'
  | 'monthly'
  | 'quarterly'
  | 'semiannual'
  | 'yearly';
export type RecurringPaymentHandling = 'auto' | 'manual';
export type RecurringEndCondition = 'forever' | 'until_date' | 'payments' | 'total';
export type LoanPaymentFrequency = 'monthly' | 'twice_monthly';
export type GoalStatus = 'active' | 'completed' | 'archived';
export type ReceivableStatus = 'open' | 'settled';
export type ReconcileBalanceMode = 'adjustment' | 'interest';

export interface NotificationPrefs {
  billsDue?: boolean;
  loansDue?: boolean;
  lowBalance?: boolean;
  budgetAlerts?: boolean;
  autoDeduct?: boolean;
  pushEnabled?: boolean;
}
export type SpaceRole = 'owner' | 'member';

export type CategoryColor =
  | 'sage'
  | 'sky'
  | 'amber'
  | 'rose'
  | 'indigo'
  | 'teal'
  | 'slate'
  | 'plum'
  | 'coral'
  | 'emerald'
  | 'cyan'
  | 'violet'
  | 'magenta'
  | 'ochre'
  | 'olive'
  | 'cobalt';

export type CategoryIconKey =
  | 'home'
  | 'utensils'
  | 'car'
  | 'shopping-bag'
  | 'heart'
  | 'sparkles'
  | 'zap'
  | 'plane'
  | 'coffee'
  | 'briefcase'
  | 'gift'
  | 'layers'
  | 'shopping-cart'
  | 'pizza'
  | 'bus'
  | 'fuel'
  | 'smartphone'
  | 'wifi'
  | 'tv'
  | 'gamepad-2'
  | 'music'
  | 'dumbbell'
  | 'stethoscope'
  | 'pill'
  | 'graduation-cap'
  | 'book-open'
  | 'paw-print'
  | 'baby'
  | 'shirt'
  | 'scissors'
  | 'wrench'
  | 'building-2'
  | 'credit-card'
  | 'landmark'
  | 'piggy-bank'
  | 'trending-up'
  | 'shield'
  | 'ticket'
  | 'camera'
  | 'wallet'
  | (string & {});

export type NavTab =
  | 'overview'
  | 'portfolio'
  | 'investments'
  | 'accounts'
  | 'budget'
  | 'goals'
  | 'transactions'
  | 'recurring'
  | 'insights'
  | 'categories'
  | 'credit_cards'
  | 'loans'
  | 'receivables'
  | 'insurance'
  | 'more'
  | 'settings';

export interface UserProfile {
  uid: string;
  displayName: string;
  nameConfirmed?: boolean;
  currency: CurrencyCode;
  theme: ThemeMode;
  dateFormat?: DateFormatPreference;
  onboardingComplete: boolean;
  defaultSavingsTargetMode?: SavingsTargetMode;
  defaultSavingsTargetValue?: number;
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
  togetherSpaceId?: string;
  joinedSpaceIds?: string[];
  activeSpaceId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Account {
  id: string;
  ownerId: string;
  name: string;
  preset: string;
  accountType: AccountType;
  liquidityTier?: LiquidityTier | null;
  currency: CurrencyCode;
  balance: number;
  /** Optional annual interest rate (% p.a., 0–100). Display-only estimate after 20% PH tax; never auto-posts entries. */
  interestRatePa?: number | null;
  lowBalanceThreshold?: number | null;
  excludeFromSafeToSpend?: boolean;
  /** Excludes this wallet from Wallets Hub total and Ready Cash / Safe-to-Spend without altering history. */
  excludeFromTotal?: boolean;
  /** Deterministic user-defined display order in Wallets Hub. */
  sortOrder?: number;
  /** Optional private Payment QR photo metadata (stored in transaction-receipts bucket + local IndexedDB). */
  qrPath?: string;
  qrBytes?: number;
  qrMime?: string;
  archived?: boolean;
  archivedAt?: Timestamp;
  institution: string;
  color: CategoryColor;
  note: string;
  scope?: 'mine' | 'together';
  spaceId?: string;
  ownerName?: string;
  memberIds?: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Pocket {
  id: string;
  ownerId: string;
  accountId: string;
  name: string;
  balance: number;
  targetAmount: number;
  note: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CategoryGroup {
  id: string;
  ownerId: string;
  name: string;
  groupType: 'expense' | 'income';
  color: CategoryColor;
  icon: CategoryIconKey;
  sortOrder: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BudgetCategory {
  id: string;
  ownerId: string;
  name: string;
  monthlyLimit: number;
  color: CategoryColor;
  icon: CategoryIconKey;
  groupId?: string;
  categoryType?: 'expense' | 'income';
  sortOrder?: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Transaction {
  id: string;
  ownerId: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  categoryName: string;
  merchant: string;
  note: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm (24h local time)
  monthKey: string; // YYYY-MM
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
  fxRateSource?: 'live' | 'manual' | 'implied';
  tags?: string[];
  loggedByName?: string;
  scope?: 'mine' | 'together';
  spaceId?: string;
  memberIds?: string[];
  /** Optional single receipt photo attachment metadata (stored in Supabase Storage or local IndexedDB). */
  receiptPath?: string;
  receiptBytes?: number;
  receiptMime?: string;
  /** Soft-delete tombstone ISO timestamp (kept for 30 days in Settings -> Recently Deleted). */
  deletedAt?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RecurringItem {
  id: string;
  ownerId: string;
  title: string;
  type: 'expense' | 'income';
  amount: number;
  currency: CurrencyCode;
  cadence: RecurringCadence;
  nextDueDate: string; // YYYY-MM-DD
  categoryId: string;
  categoryName: string;
  accountId?: string;
  accountName?: string;
  status: 'active' | 'paused';
  lastPaidDate?: string;
  /** Opt-in per-recurring auto-log on due date (strictly false by default). */
  autoLog?: boolean;
  /** Deterministic cycle guard (YYYY-MM-DD of the last due date auto-logged). */
  lastAutoLoggedDueDate?: string;
  paymentHandling?: RecurringPaymentHandling;
  startDate?: string; // YYYY-MM-DD
  endCondition?: RecurringEndCondition;
  endDate?: string; // YYYY-MM-DD
  maxPayments?: number;
  maxTotalAmount?: number;
  completedPayments?: number;
  completedTotalAmount?: number;
  note: string;
  loggedByName?: string;
  scope?: 'mine' | 'together';
  spaceId?: string;
  memberIds?: string[];
  /** Optional single receipt photo attachment metadata (stored in Supabase Storage or local IndexedDB). */
  receiptPath?: string;
  receiptBytes?: number;
  receiptMime?: string;
  /** Soft-delete tombstone ISO timestamp (kept for 30 days in Settings -> Recently Deleted). */
  deletedAt?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Goal {
  id: string;
  ownerId: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  currency: CurrencyCode;
  targetDate?: string; // YYYY-MM-DD or ''
  linkedAccountId?: string;
  status: GoalStatus;
  color: CategoryColor;
  icon: CategoryIconKey;
  note: string;
  ownerName?: string;
  scope?: 'mine' | 'together';
  spaceId?: string;
  memberIds?: string[];
  /** Optional single receipt photo attachment metadata (stored in Supabase Storage or local IndexedDB). */
  receiptPath?: string;
  receiptBytes?: number;
  receiptMime?: string;
  /** Soft-delete tombstone ISO timestamp (kept for 30 days in Settings -> Recently Deleted). */
  deletedAt?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Holding {
  id: string;
  ownerId: string;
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
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface NetWorthSnapshot {
  id: string;
  ownerId: string;
  monthKey: string; // YYYY-MM
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SavingsTarget {
  id: string;
  ownerId: string;
  monthKey: string; // YYYY-MM
  mode: SavingsTargetMode;
  value: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CreditCard {
  id: string;
  ownerId: string;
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
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type LoanKind = 'installment' | 'revolving' | 'short_term';

export interface Loan {
  id: string;
  ownerId: string;
  name: string;
  provider: string;
  loanKind?: LoanKind;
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
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Receivable {
  id: string;
  ownerId: string;
  personName: string;
  description: string;
  amount: number;
  currency: CurrencyCode;
  date: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  status: ReceivableStatus;
  settledDate?: string;
  settledAccountId?: string;
  settledAccountName?: string;
  settledTxId?: string;
  note: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface InsurancePolicy {
  id: string;
  ownerId: string;
  name: string;
  provider: string;
  policyType: InsurancePolicyType;
  coverageAmount: number;
  premiumAmount: number;
  cycle: BillingCycle;
  renewalDate: string; // YYYY-MM-DD
  currency: CurrencyCode;
  note: string;
  scope?: 'mine' | 'together';
  spaceId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ForexPosition {
  id: string;
  ownerId: string;
  foreignCurrency: CurrencyCode;
  quoteCurrency: CurrencyCode;
  amount: number;
  entryRate: number;
  location: string;
  note: string;
  scope?: 'mine' | 'together';
  spaceId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TogetherSpace {
  id: string;
  name: string;
  createdBy: string;
  memberIds: string[];
  memberNames: Record<string, string>;
  memberRoles?: Record<string, SpaceRole>;
  primaryCurrency?: CurrencyCode;
  inviteCode: string;
  inviteExpiresAt?: string | null;
  inviteRevoked?: boolean;
  status: 'pending' | 'active';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

// Validation limits synchronized with supabase/schema.sql
export const LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DISPLAY_NAME_MAX: 100,
  ACCOUNT_NAME_MAX: 80,
  CATEGORY_NAME_MAX: 60,
  MERCHANT_MAX: 100,
  SPACE_NAME_MAX: 60,
  HOLDING_NAME_MAX: 100,
  SYMBOL_MAX: 20,
  INSTITUTION_MAX: 80,
  NOTE_MAX: 240,
  SHORT_NOTE_MAX: 200,
  DATE_PATTERN: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  MONTH_PATTERN: /^[0-9]{4}-[0-9]{2}$/,
  AMOUNT_MAX: 100_000_000,
  QUANTITY_MAX: 1_000_000_000_000,
  UNIT_PRICE_MAX: 1_000_000_000,
  APR_MAX: 100,
  MAX_TAGS: 5,
  TAG_MAX: 32,
  MAX_JOINED_SPACES: 10,
  MAX_SPACE_MEMBERS: 20,
} as const;

export const RECURRING_CADENCE_META: Record<
  RecurringCadence,
  {label: string; shortLabel: string; monthlyMultiplier: number}
> = {
  daily: {label: 'Daily', shortLabel: 'Daily', monthlyMultiplier: 30.417},
  weekly: {label: 'Weekly', shortLabel: 'Weekly', monthlyMultiplier: 4.333},
  biweekly: {label: 'Every 2 weeks', shortLabel: 'Bi-weekly', monthlyMultiplier: 2.167},
  twice_monthly: {label: 'Twice monthly', shortLabel: '2× / mo', monthlyMultiplier: 2},
  monthly: {label: 'Monthly', shortLabel: 'Monthly', monthlyMultiplier: 1},
  quarterly: {label: 'Quarterly', shortLabel: 'Quarterly', monthlyMultiplier: 1 / 3},
  semiannual: {label: 'Every 6 months', shortLabel: 'Semi-annual', monthlyMultiplier: 1 / 6},
  yearly: {label: 'Yearly', shortLabel: 'Yearly', monthlyMultiplier: 1 / 12},
};

export interface CurrencyMeta {
  code: string;
  label: string;
  symbol: string;
  zeroDecimal?: boolean;
}

// Comprehensive ISO 4217 world currencies (160+) plus USDT. Popular currencies pinned first, then alphabetical.
export const CURRENCIES = [
  // Popular & regional quick-access currencies
  {code: 'PHP', label: 'Philippine Peso', symbol: '₱'},
  {code: 'USD', label: 'US Dollar', symbol: '$'},
  {code: 'EUR', label: 'Euro', symbol: '€'},
  {code: 'GBP', label: 'British Pound', symbol: '£'},
  {code: 'JPY', label: 'Japanese Yen', symbol: '¥', zeroDecimal: true},
  {code: 'SGD', label: 'Singapore Dollar', symbol: 'S$'},
  {code: 'AUD', label: 'Australian Dollar', symbol: 'A$'},
  {code: 'CAD', label: 'Canadian Dollar', symbol: 'CA$'},
  {code: 'CHF', label: 'Swiss Franc', symbol: 'CHF'},
  {code: 'CNY', label: 'Chinese Yuan', symbol: '¥'},
  {code: 'HKD', label: 'Hong Kong Dollar', symbol: 'HK$'},
  {code: 'KRW', label: 'South Korean Won', symbol: '₩', zeroDecimal: true},
  {code: 'TWD', label: 'New Taiwan Dollar', symbol: 'NT$'},
  {code: 'THB', label: 'Thai Baht', symbol: '฿'},
  {code: 'VND', label: 'Vietnamese Dong', symbol: '₫', zeroDecimal: true},
  {code: 'MYR', label: 'Malaysian Ringgit', symbol: 'RM'},
  {code: 'IDR', label: 'Indonesian Rupiah', symbol: 'Rp', zeroDecimal: true},
  {code: 'INR', label: 'Indian Rupee', symbol: '₹'},
  {code: 'AED', label: 'UAE Dirham', symbol: 'AED'},
  {code: 'SAR', label: 'Saudi Riyal', symbol: 'SAR'},
  {code: 'NZD', label: 'New Zealand Dollar', symbol: 'NZ$'},
  {code: 'BRL', label: 'Brazilian Real', symbol: 'R$'},
  {code: 'MXN', label: 'Mexican Peso', symbol: 'MX$'},
  {code: 'ZAR', label: 'South African Rand', symbol: 'R'},
  {code: 'USDT', label: 'Tether USD', symbol: 'USDT '},

  // All remaining ISO 4217 world currencies (A–Z)
  {code: 'AFN', label: 'Afghan Afghani', symbol: '؋'},
  {code: 'ALL', label: 'Albanian Lek', symbol: 'L'},
  {code: 'AMD', label: 'Armenian Dram', symbol: '֏'},
  {code: 'ANG', label: 'Netherlands Antillean Guilder', symbol: 'ƒ'},
  {code: 'AOA', label: 'Angolan Kwanza', symbol: 'Kz'},
  {code: 'ARS', label: 'Argentine Peso', symbol: 'AR$'},
  {code: 'AWG', label: 'Aruban Florin', symbol: 'ƒ'},
  {code: 'AZN', label: 'Azerbaijani Manat', symbol: '₼'},
  {code: 'BAM', label: 'Bosnia-Herzegovina Convertible Mark', symbol: 'KM'},
  {code: 'BBD', label: 'Barbadian Dollar', symbol: 'Bds$'},
  {code: 'BDT', label: 'Bangladeshi Taka', symbol: '৳'},
  {code: 'BGN', label: 'Bulgarian Lev', symbol: 'лв'},
  {code: 'BHD', label: 'Bahraini Dinar', symbol: 'BD'},
  {code: 'BIF', label: 'Burundian Franc', symbol: 'FBu', zeroDecimal: true},
  {code: 'BMD', label: 'Bermudian Dollar', symbol: 'BD$'},
  {code: 'BND', label: 'Brunei Dollar', symbol: 'B$'},
  {code: 'BOB', label: 'Bolivian Boliviano', symbol: 'Bs'},
  {code: 'BSD', label: 'Bahamian Dollar', symbol: 'B$'},
  {code: 'BTN', label: 'Bhutanese Ngultrum', symbol: 'Nu.'},
  {code: 'BWP', label: 'Botswanan Pula', symbol: 'P'},
  {code: 'BYN', label: 'Belarusian Ruble', symbol: 'Br'},
  {code: 'BZD', label: 'Belize Dollar', symbol: 'BZ$'},
  {code: 'CDF', label: 'Congolese Franc', symbol: 'FC'},
  {code: 'CLP', label: 'Chilean Peso', symbol: 'CL$', zeroDecimal: true},
  {code: 'COP', label: 'Colombian Peso', symbol: 'CO$'},
  {code: 'CRC', label: 'Costa Rican Colón', symbol: '₡'},
  {code: 'CUP', label: 'Cuban Peso', symbol: '₱'},
  {code: 'CVE', label: 'Cape Verdean Escudo', symbol: '$'},
  {code: 'CZK', label: 'Czech Koruna', symbol: 'Kč'},
  {code: 'DJF', label: 'Djiboutian Franc', symbol: 'Fdj', zeroDecimal: true},
  {code: 'DKK', label: 'Danish Krone', symbol: 'kr'},
  {code: 'DOP', label: 'Dominican Peso', symbol: 'RD$'},
  {code: 'DZD', label: 'Algerian Dinar', symbol: 'DA'},
  {code: 'EGP', label: 'Egyptian Pound', symbol: 'E£'},
  {code: 'ERN', label: 'Eritrean Nakfa', symbol: 'Nfk'},
  {code: 'ETB', label: 'Ethiopian Birr', symbol: 'Br'},
  {code: 'FJD', label: 'Fijian Dollar', symbol: 'FJ$'},
  {code: 'FKP', label: 'Falkland Islands Pound', symbol: '£'},
  {code: 'FOK', label: 'Faroese Króna', symbol: 'kr'},
  {code: 'GEL', label: 'Georgian Lari', symbol: '₾'},
  {code: 'GGP', label: 'Guernsey Pound', symbol: '£'},
  {code: 'GHS', label: 'Ghanaian Cedi', symbol: '₵'},
  {code: 'GIP', label: 'Gibraltar Pound', symbol: '£'},
  {code: 'GMD', label: 'Gambian Dalasi', symbol: 'D'},
  {code: 'GNF', label: 'Guinean Franc', symbol: 'FG', zeroDecimal: true},
  {code: 'GTQ', label: 'Guatemalan Quetzal', symbol: 'Q'},
  {code: 'GYD', label: 'Guyanaese Dollar', symbol: 'GY$'},
  {code: 'HNL', label: 'Honduran Lempira', symbol: 'L'},
  {code: 'HRK', label: 'Croatian Kuna', symbol: 'kn'},
  {code: 'HTG', label: 'Haitian Gourde', symbol: 'G'},
  {code: 'HUF', label: 'Hungarian Forint', symbol: 'Ft', zeroDecimal: true},
  {code: 'ILS', label: 'Israeli New Shekel', symbol: '₪'},
  {code: 'IMP', label: 'Manx Pound', symbol: '£'},
  {code: 'IQD', label: 'Iraqi Dinar', symbol: 'IQD', zeroDecimal: true},
  {code: 'IRR', label: 'Iranian Rial', symbol: '﷼', zeroDecimal: true},
  {code: 'ISK', label: 'Icelandic Króna', symbol: 'kr', zeroDecimal: true},
  {code: 'JEP', label: 'Jersey Pound', symbol: '£'},
  {code: 'JMD', label: 'Jamaican Dollar', symbol: 'J$'},
  {code: 'JOD', label: 'Jordanian Dinar', symbol: 'JD'},
  {code: 'KES', label: 'Kenyan Shilling', symbol: 'KSh'},
  {code: 'KGS', label: 'Kyrgystani Som', symbol: 'с'},
  {code: 'KHR', label: 'Cambodian Riel', symbol: '៛'},
  {code: 'KID', label: 'Kiribati Dollar', symbol: '$'},
  {code: 'KMF', label: 'Comorian Franc', symbol: 'CF', zeroDecimal: true},
  {code: 'KWD', label: 'Kuwaiti Dinar', symbol: 'KD'},
  {code: 'KYD', label: 'Cayman Islands Dollar', symbol: 'CI$'},
  {code: 'KZT', label: 'Kazakhstani Tenge', symbol: '₸'},
  {code: 'LAK', label: 'Laotian Kip', symbol: '₭'},
  {code: 'LBP', label: 'Lebanese Pound', symbol: 'L£'},
  {code: 'LKR', label: 'Sri Lankan Rupee', symbol: 'Rs'},
  {code: 'LRD', label: 'Liberian Dollar', symbol: 'L$'},
  {code: 'LSL', label: 'Lesotho Loti', symbol: 'L'},
  {code: 'LYD', label: 'Libyan Dinar', symbol: 'LD'},
  {code: 'MAD', label: 'Moroccan Dirham', symbol: 'MAD'},
  {code: 'MDL', label: 'Moldovan Leu', symbol: 'L'},
  {code: 'MGA', label: 'Malagasy Ariary', symbol: 'Ar', zeroDecimal: true},
  {code: 'MKD', label: 'Macedonian Denar', symbol: 'ден'},
  {code: 'MMK', label: 'Myanmar Kyat', symbol: 'K'},
  {code: 'MNT', label: 'Mongolian Tugrik', symbol: '₮'},
  {code: 'MOP', label: 'Macanese Pataca', symbol: 'MOP$'},
  {code: 'MRU', label: 'Mauritanian Ouguiya', symbol: 'UM'},
  {code: 'MUR', label: 'Mauritian Rupee', symbol: '₨'},
  {code: 'MVR', label: 'Maldivian Rufiyaa', symbol: 'Rf'},
  {code: 'MWK', label: 'Malawian Kwacha', symbol: 'MK'},
  {code: 'MZN', label: 'Mozambican Metical', symbol: 'MT'},
  {code: 'NAD', label: 'Namibian Dollar', symbol: 'N$'},
  {code: 'NGN', label: 'Nigerian Naira', symbol: '₦'},
  {code: 'NIO', label: 'Nicaraguan Córdoba', symbol: 'C$'},
  {code: 'NOK', label: 'Norwegian Krone', symbol: 'kr'},
  {code: 'NPR', label: 'Nepalese Rupee', symbol: '₨'},
  {code: 'OMR', label: 'Omani Rial', symbol: 'OMR'},
  {code: 'PAB', label: 'Panamanian Balboa', symbol: 'B/.'},
  {code: 'PEN', label: 'Peruvian Sol', symbol: 'S/'},
  {code: 'PGK', label: 'Papua New Guinean Kina', symbol: 'K'},
  {code: 'PKR', label: 'Pakistani Rupee', symbol: '₨'},
  {code: 'PLN', label: 'Polish Zloty', symbol: 'zł'},
  {code: 'PYG', label: 'Paraguayan Guarani', symbol: '₲', zeroDecimal: true},
  {code: 'QAR', label: 'Qatari Riyal', symbol: 'QR'},
  {code: 'RON', label: 'Romanian Leu', symbol: 'lei'},
  {code: 'RSD', label: 'Serbian Dinar', symbol: 'дин.'},
  {code: 'RUB', label: 'Russian Ruble', symbol: '₽'},
  {code: 'RWF', label: 'Rwandan Franc', symbol: 'FRw', zeroDecimal: true},
  {code: 'SBD', label: 'Solomon Islands Dollar', symbol: 'SI$'},
  {code: 'SCR', label: 'Seychellois Rupee', symbol: '₨'},
  {code: 'SDG', label: 'Sudanese Pound', symbol: 'SDG'},
  {code: 'SEK', label: 'Swedish Krona', symbol: 'kr'},
  {code: 'SHP', label: 'Saint Helena Pound', symbol: '£'},
  {code: 'SLE', label: 'Sierra Leonean Leone', symbol: 'Le'},
  {code: 'SOS', label: 'Somali Shilling', symbol: 'Sh'},
  {code: 'SRD', label: 'Surinamese Dollar', symbol: 'SR$'},
  {code: 'SSP', label: 'South Sudanese Pound', symbol: '£'},
  {code: 'STN', label: 'São Tomé & Príncipe Dobra', symbol: 'Db'},
  {code: 'SYP', label: 'Syrian Pound', symbol: '£S'},
  {code: 'SZL', label: 'Swazi Lilangeni', symbol: 'E'},
  {code: 'TJS', label: 'Tajikistani Somoni', symbol: 'SM'},
  {code: 'TMT', label: 'Turkmenistani Manat', symbol: 'T'},
  {code: 'TND', label: 'Tunisian Dinar', symbol: 'DT'},
  {code: 'TOP', label: 'Tongan Paʻanga', symbol: 'T$'},
  {code: 'TRY', label: 'Turkish Lira', symbol: '₺'},
  {code: 'TTD', label: 'Trinidad & Tobago Dollar', symbol: 'TT$'},
  {code: 'TVD', label: 'Tuvaluan Dollar', symbol: '$'},
  {code: 'TZS', label: 'Tanzanian Shilling', symbol: 'TSh'},
  {code: 'UAH', label: 'Ukrainian Hryvnia', symbol: '₴'},
  {code: 'UGX', label: 'Ugandan Shilling', symbol: 'USh', zeroDecimal: true},
  {code: 'UYU', label: 'Uruguayan Peso', symbol: '$U'},
  {code: 'UZS', label: 'Uzbekistani Som', symbol: 'soʻm'},
  {code: 'VES', label: 'Venezuelan Bolívar', symbol: 'Bs.S'},
  {code: 'VUV', label: 'Vanuatu Vatu', symbol: 'VT', zeroDecimal: true},
  {code: 'WST', label: 'Samoan Tala', symbol: 'WS$'},
  {code: 'XAF', label: 'Central African CFA Franc', symbol: 'FCFA', zeroDecimal: true},
  {code: 'XCD', label: 'East Caribbean Dollar', symbol: 'EC$'},
  {code: 'XOF', label: 'West African CFA Franc', symbol: 'CFA', zeroDecimal: true},
  {code: 'XPF', label: 'CFP Franc', symbol: '₣', zeroDecimal: true},
  {code: 'YER', label: 'Yemeni Rial', symbol: '﷼'},
  {code: 'ZMW', label: 'Zambian Kwacha', symbol: 'ZK'},
  {code: 'ZWL', label: 'Zimbabwean Dollar', symbol: 'Z$'},
] as const;

export const CURRENCY_CODES: CurrencyCode[] = CURRENCIES.map((c) => c.code);

export const POPULAR_CURRENCY_CODES: CurrencyCode[] = [
  'PHP',
  'USD',
  'EUR',
  'GBP',
  'JPY',
  'SGD',
  'AUD',
  'CAD',
  'CHF',
  'CNY',
  'HKD',
  'KRW',
  'TWD',
  'THB',
  'VND',
  'MYR',
  'IDR',
  'INR',
  'AED',
  'USDT',
];

export const DOLLAR_CURRENCIES: CurrencyCode[] = ['USD', 'AUD', 'CAD', 'HKD', 'SGD', 'TWD', 'NZD', 'MXN'];

export interface AccountPreset {
  id: string;
  name: string;
  institution: string;
  accountType: AccountType;
  color: CategoryColor;
  keywords: string[];
}

export const ACCOUNT_PRESETS: AccountPreset[] = [
  {
    id: 'gotyme',
    name: 'GoTyme Bank',
    institution: 'GoTyme Bank',
    accountType: 'bank',
    color: 'teal',
    keywords: ['gotyme', 'go tyme'],
  },
  {
    id: 'gcash',
    name: 'GCash',
    institution: 'GCash',
    accountType: 'ewallet',
    color: 'sky',
    keywords: ['gcash', 'g-cash'],
  },
  {
    id: 'maya',
    name: 'Maya',
    institution: 'Maya Bank',
    accountType: 'ewallet',
    color: 'sage',
    keywords: ['maya', 'paymaya'],
  },
  {
    id: 'maribank',
    name: 'MariBank',
    institution: 'MariBank',
    accountType: 'bank',
    color: 'coral',
    keywords: ['maribank', 'mari bank', 'seabank', 'sea bank'],
  },
  {
    id: 'bpi',
    name: 'BPI',
    institution: 'Bank of the Philippine Islands',
    accountType: 'bank',
    color: 'rose',
    keywords: ['bpi', 'robinsons bank', 'rbank', 'vybe'],
  },
  {
    id: 'bdo',
    name: 'BDO',
    institution: 'BDO Unibank',
    accountType: 'bank',
    color: 'indigo',
    keywords: ['bdo'],
  },
  {
    id: 'wise',
    name: 'Wise',
    institution: 'Wise',
    accountType: 'ewallet',
    color: 'sage',
    keywords: ['wise', 'transferwise'],
  },
  {
    id: 'cash',
    name: 'Physical Cash',
    institution: 'Wallet',
    accountType: 'cash',
    color: 'slate',
    keywords: ['cash', 'wallet'],
  },
  {
    id: 'beep',
    name: 'Beep Card',
    institution: 'AF Payments (LRT / MRT / Bus)',
    accountType: 'stored_value',
    color: 'indigo',
    keywords: ['beep', 'mrt', 'lrt', 'carousel', 'p2p', 'transit'],
  },
  {
    id: 'autosweep',
    name: 'Autosweep RFID',
    institution: 'San Miguel Tollways (SLEX / Skyway)',
    accountType: 'stored_value',
    color: 'emerald',
    keywords: ['autosweep', 'slex', 'skyway', 'naiax', 'tplex', 'rfid', 'toll'],
  },
  {
    id: 'easytrip',
    name: 'Easytrip RFID',
    institution: 'Metro Pacific Tollways (NLEX / CALAX)',
    accountType: 'stored_value',
    color: 'sky',
    keywords: ['easytrip', 'nlex', 'sctex', 'calax', 'cavitex', 'rfid', 'toll'],
  },
  {
    id: 'stored_value_generic',
    name: 'Stored Value / Load Card',
    institution: 'Prepaid / Load Card',
    accountType: 'stored_value',
    color: 'plum',
    keywords: ['stored value', 'prepaid', 'load card', 'rfid', 'transit', 'toll'],
  },
];

export type InstitutionDirectoryGroup =
  | 'PH Digital & E-Wallets'
  | 'PH Banks'
  | 'Transit & Toll Cards'
  | 'Global Banks & Wallets'
  | 'Brokerages, Crypto & Funds'
  | 'Cash';

export interface InstitutionDirectoryItem {
  id: string;
  name: string;
  institution: string;
  group: InstitutionDirectoryGroup;
  accountType: AccountType;
  color: CategoryColor;
  keywords: string[];
}

export const INSTITUTION_DIRECTORY: InstitutionDirectoryItem[] = [
  // PH Digital & E-Wallets
  {
    id: 'gotyme',
    name: 'GoTyme Bank',
    institution: 'GoTyme Bank',
    group: 'PH Digital & E-Wallets',
    accountType: 'bank',
    color: 'teal',
    keywords: ['gotyme', 'go tyme', 'robinsons'],
  },
  {
    id: 'maribank',
    name: 'MariBank',
    institution: 'MariBank',
    group: 'PH Digital & E-Wallets',
    accountType: 'bank',
    color: 'coral',
    keywords: ['maribank', 'mari bank', 'seabank', 'sea bank', 'shopee'],
  },
  {
    id: 'gcash',
    name: 'GCash',
    institution: 'GCash',
    group: 'PH Digital & E-Wallets',
    accountType: 'ewallet',
    color: 'sky',
    keywords: ['gcash', 'g-cash', 'gsave'],
  },
  {
    id: 'maya',
    name: 'Maya',
    institution: 'Maya Bank',
    group: 'PH Digital & E-Wallets',
    accountType: 'ewallet',
    color: 'sage',
    keywords: ['maya', 'paymaya', 'maya bank'],
  },
  {
    id: 'cimb',
    name: 'CIMB Bank PH',
    institution: 'CIMB Bank Philippines',
    group: 'PH Digital & E-Wallets',
    accountType: 'bank',
    color: 'rose',
    keywords: ['cimb', 'gsave', 'upsave'],
  },
  {
    id: 'tonik',
    name: 'Tonik Digital Bank',
    institution: 'Tonik Digital Bank',
    group: 'PH Digital & E-Wallets',
    accountType: 'bank',
    color: 'plum',
    keywords: ['tonik', 'stash'],
  },
  {
    id: 'unobank',
    name: 'UNO Digital Bank',
    institution: 'UNOBank',
    group: 'PH Digital & E-Wallets',
    accountType: 'bank',
    color: 'coral',
    keywords: ['uno', 'unobank', 'uno digital'],
  },
  {
    id: 'uniondigital',
    name: 'UnionDigital Bank',
    institution: 'UnionDigital Bank',
    group: 'PH Digital & E-Wallets',
    accountType: 'bank',
    color: 'amber',
    keywords: ['uniondigital', 'union digital', 'ud'],
  },
  {
    id: 'ofbank',
    name: 'OFBank',
    institution: 'Overseas Filipino Bank',
    group: 'PH Digital & E-Wallets',
    accountType: 'bank',
    color: 'emerald',
    keywords: ['ofbank', 'overseas filipino bank', 'ofw'],
  },
  {
    id: 'ownbank',
    name: 'OwnBank',
    institution: 'OwnBank',
    group: 'PH Digital & E-Wallets',
    accountType: 'bank',
    color: 'cobalt',
    keywords: ['ownbank', 'own bank'],
  },
  {
    id: 'salmon',
    name: 'Salmon Bank',
    institution: 'Salmon Bank',
    group: 'PH Digital & E-Wallets',
    accountType: 'bank',
    color: 'coral',
    keywords: ['salmon', 'salmon bank', 'rural bank of sta rosa'],
  },
  {
    id: 'netbank',
    name: 'Netbank Mobile',
    institution: 'Netbank',
    group: 'PH Digital & E-Wallets',
    accountType: 'bank',
    color: 'sky',
    keywords: ['netbank', 'netbank mobile'],
  },
  {
    id: 'billease',
    name: 'BillEase Bank',
    institution: 'BillEase Bank',
    group: 'PH Digital & E-Wallets',
    accountType: 'bank',
    color: 'cobalt',
    keywords: ['billease', 'billease bank', 'first digital'],
  },
  {
    id: 'komo',
    name: 'Komo',
    institution: 'Komo by EastWest',
    group: 'PH Digital & E-Wallets',
    accountType: 'bank',
    color: 'violet',
    keywords: ['komo', 'eastwest'],
  },
  {
    id: 'diskartech',
    name: 'DiskarTech',
    institution: 'DiskarTech by RCBC',
    group: 'PH Digital & E-Wallets',
    accountType: 'bank',
    color: 'cyan',
    keywords: ['diskartech', 'rcbc'],
  },
  {
    id: 'banko',
    name: 'BanKo',
    institution: 'BPI Direct BanKo',
    group: 'PH Digital & E-Wallets',
    accountType: 'bank',
    color: 'rose',
    keywords: ['banko', 'bpi banko', 'legazpi savings', 'todo savings'],
  },
  {
    id: 'vybe',
    name: 'VYBE by BPI',
    institution: 'BPI VYBE',
    group: 'PH Digital & E-Wallets',
    accountType: 'ewallet',
    color: 'rose',
    keywords: ['vybe', 'bpi vybe'],
  },
  {
    id: 'shopeepay',
    name: 'ShopeePay',
    institution: 'ShopeePay',
    group: 'PH Digital & E-Wallets',
    accountType: 'ewallet',
    color: 'coral',
    keywords: ['shopeepay', 'shopee'],
  },
  {
    id: 'grabpay',
    name: 'GrabPay',
    institution: 'GrabPay',
    group: 'PH Digital & E-Wallets',
    accountType: 'ewallet',
    color: 'emerald',
    keywords: ['grabpay', 'grab pay'],
  },
  {
    id: 'palawanpay',
    name: 'PalawanPay',
    institution: 'PalawanPay',
    group: 'PH Digital & E-Wallets',
    accountType: 'ewallet',
    color: 'emerald',
    keywords: ['palawanpay', 'palawan pay', 'palawan pawnshop'],
  },

  // PH Traditional Banks
  {
    id: 'bpi',
    name: 'BPI',
    institution: 'Bank of the Philippine Islands',
    group: 'PH Banks',
    accountType: 'bank',
    color: 'rose',
    keywords: ['bpi', 'vybe', 'robinsons bank', 'rbank'],
  },
  {
    id: 'bdo',
    name: 'BDO',
    institution: 'BDO Unibank',
    group: 'PH Banks',
    accountType: 'bank',
    color: 'indigo',
    keywords: ['bdo', 'unibank'],
  },
  {
    id: 'metrobank',
    name: 'Metrobank',
    institution: 'Metrobank',
    group: 'PH Banks',
    accountType: 'bank',
    color: 'sky',
    keywords: ['metrobank', 'mbtc'],
  },
  {
    id: 'unionbank',
    name: 'UnionBank',
    institution: 'UnionBank of the Philippines',
    group: 'PH Banks',
    accountType: 'bank',
    color: 'amber',
    keywords: ['unionbank', 'ub', 'ubp', 'citi', 'citibank'],
  },
  {
    id: 'securitybank',
    name: 'Security Bank',
    institution: 'Security Bank',
    group: 'PH Banks',
    accountType: 'bank',
    color: 'teal',
    keywords: ['security bank', 'secbank'],
  },
  {
    id: 'rcbc',
    name: 'RCBC',
    institution: 'RCBC',
    group: 'PH Banks',
    accountType: 'bank',
    color: 'cobalt',
    keywords: ['rcbc', 'pulz'],
  },
  {
    id: 'chinabank',
    name: 'Chinabank',
    institution: 'China Banking Corporation',
    group: 'PH Banks',
    accountType: 'bank',
    color: 'rose',
    keywords: ['chinabank', 'cbc'],
  },
  {
    id: 'pnb',
    name: 'PNB',
    institution: 'Philippine National Bank',
    group: 'PH Banks',
    accountType: 'bank',
    color: 'indigo',
    keywords: ['pnb', 'philippine national bank'],
  },
  {
    id: 'landbank',
    name: 'LANDBANK',
    institution: 'Land Bank of the Philippines',
    group: 'PH Banks',
    accountType: 'bank',
    color: 'emerald',
    keywords: ['landbank', 'lbp', 'ucpb'],
  },
  {
    id: 'eastwest',
    name: 'EastWest Bank',
    institution: 'EastWest Bank',
    group: 'PH Banks',
    accountType: 'bank',
    color: 'plum',
    keywords: ['eastwest', 'east west'],
  },
  {
    id: 'psbank',
    name: 'PSBank',
    institution: 'Philippine Savings Bank',
    group: 'PH Banks',
    accountType: 'bank',
    color: 'cobalt',
    keywords: ['psbank', 'ps bank'],
  },
  {
    id: 'aub',
    name: 'AUB',
    institution: 'Asia United Bank',
    group: 'PH Banks',
    accountType: 'bank',
    color: 'rose',
    keywords: ['aub', 'asia united bank', 'hellomoney'],
  },
  {
    id: 'bankcom',
    name: 'Bank of Commerce',
    institution: 'Bank of Commerce',
    group: 'PH Banks',
    accountType: 'bank',
    color: 'rose',
    keywords: ['bank of commerce', 'bankcom'],
  },
  {
    id: 'pbcom',
    name: 'PBCom',
    institution: 'Philippine Bank of Communications',
    group: 'PH Banks',
    accountType: 'bank',
    color: 'rose',
    keywords: ['pbcom', 'philippine bank of communications'],
  },
  {
    id: 'maybank',
    name: 'Maybank PH',
    institution: 'Maybank Philippines',
    group: 'PH Banks',
    accountType: 'bank',
    color: 'amber',
    keywords: ['maybank', 'maybank ph', 'isave'],
  },
  {
    id: 'hsbc',
    name: 'HSBC PH',
    institution: 'HSBC Philippines',
    group: 'PH Banks',
    accountType: 'bank',
    color: 'rose',
    keywords: ['hsbc', 'hsbc ph'],
  },
  {
    id: 'sterling',
    name: 'Sterling Bank of Asia',
    institution: 'Sterling Bank of Asia',
    group: 'PH Banks',
    accountType: 'bank',
    color: 'cobalt',
    keywords: ['sterling', 'sterling bank', 'sterling bank of asia'],
  },

  // Global Banks & Wallets
  {
    id: 'wise',
    name: 'Wise',
    institution: 'Wise',
    group: 'Global Banks & Wallets',
    accountType: 'ewallet',
    color: 'sage',
    keywords: ['wise', 'transferwise'],
  },
  {
    id: 'paypal',
    name: 'PayPal',
    institution: 'PayPal',
    group: 'Global Banks & Wallets',
    accountType: 'ewallet',
    color: 'cobalt',
    keywords: ['paypal'],
  },
  {
    id: 'payoneer',
    name: 'Payoneer',
    institution: 'Payoneer',
    group: 'Global Banks & Wallets',
    accountType: 'ewallet',
    color: 'coral',
    keywords: ['payoneer'],
  },
  {
    id: 'revolut',
    name: 'Revolut',
    institution: 'Revolut',
    group: 'Global Banks & Wallets',
    accountType: 'ewallet',
    color: 'slate',
    keywords: ['revolut'],
  },
  {
    id: 'airwallex',
    name: 'Airwallex',
    institution: 'Airwallex',
    group: 'Global Banks & Wallets',
    accountType: 'ewallet',
    color: 'violet',
    keywords: ['airwallex', 'fx', 'payroll', 'multi-currency'],
  },
  {
    id: 'deel',
    name: 'Deel',
    institution: 'Deel',
    group: 'Global Banks & Wallets',
    accountType: 'ewallet',
    color: 'indigo',
    keywords: ['deel', 'payroll', 'remote', 'contractor'],
  },
  {
    id: 'mercury',
    name: 'Mercury',
    institution: 'Mercury Bank',
    group: 'Global Banks & Wallets',
    accountType: 'bank',
    color: 'slate',
    keywords: ['mercury', 'startup', 'us bank'],
  },
  {
    id: 'stripe',
    name: 'Stripe',
    institution: 'Stripe',
    group: 'Global Banks & Wallets',
    accountType: 'ewallet',
    color: 'violet',
    keywords: ['stripe', 'payout', 'payments'],
  },
  {
    id: 'remitly',
    name: 'Remitly',
    institution: 'Remitly',
    group: 'Global Banks & Wallets',
    accountType: 'ewallet',
    color: 'cobalt',
    keywords: ['remitly', 'remittance', 'ofw'],
  },
  {
    id: 'worldremit',
    name: 'WorldRemit',
    institution: 'WorldRemit',
    group: 'Global Banks & Wallets',
    accountType: 'ewallet',
    color: 'plum',
    keywords: ['worldremit', 'world remit', 'remittance', 'ofw'],
  },
  {
    id: 'westernunion',
    name: 'Western Union',
    institution: 'Western Union',
    group: 'Global Banks & Wallets',
    accountType: 'ewallet',
    color: 'amber',
    keywords: ['western union', 'remittance'],
  },
  {
    id: 'chase',
    name: 'Chase',
    institution: 'JPMorgan Chase',
    group: 'Global Banks & Wallets',
    accountType: 'bank',
    color: 'cobalt',
    keywords: ['chase', 'jpmorgan', 'usa', 'us bank'],
  },
  {
    id: 'bofa',
    name: 'Bank of America',
    institution: 'Bank of America',
    group: 'Global Banks & Wallets',
    accountType: 'bank',
    color: 'rose',
    keywords: ['bank of america', 'bofa'],
  },
  {
    id: 'wells_fargo',
    name: 'Wells Fargo',
    institution: 'Wells Fargo',
    group: 'Global Banks & Wallets',
    accountType: 'bank',
    color: 'amber',
    keywords: ['wells fargo'],
  },
  {
    id: 'capitalone',
    name: 'Capital One',
    institution: 'Capital One',
    group: 'Global Banks & Wallets',
    accountType: 'bank',
    color: 'cobalt',
    keywords: ['capital one', 'us bank'],
  },
  {
    id: 'amex',
    name: 'American Express',
    institution: 'American Express (Amex)',
    group: 'Global Banks & Wallets',
    accountType: 'bank',
    color: 'sky',
    keywords: ['amex', 'american express', 'card'],
  },
  {
    id: 'citibank',
    name: 'Citi',
    institution: 'Citibank',
    group: 'Global Banks & Wallets',
    accountType: 'bank',
    color: 'sky',
    keywords: ['citi', 'citibank'],
  },
  {
    id: 'hsbc_global',
    name: 'HSBC',
    institution: 'HSBC',
    group: 'Global Banks & Wallets',
    accountType: 'bank',
    color: 'rose',
    keywords: ['hsbc', 'global'],
  },
  {
    id: 'scb',
    name: 'Standard Chartered',
    institution: 'Standard Chartered',
    group: 'Global Banks & Wallets',
    accountType: 'bank',
    color: 'teal',
    keywords: ['standard chartered', 'scb'],
  },
  {
    id: 'barclays',
    name: 'Barclays',
    institution: 'Barclays',
    group: 'Global Banks & Wallets',
    accountType: 'bank',
    color: 'sky',
    keywords: ['barclays', 'uk'],
  },
  {
    id: 'dbs',
    name: 'DBS / POSB',
    institution: 'DBS Bank',
    group: 'Global Banks & Wallets',
    accountType: 'bank',
    color: 'rose',
    keywords: ['dbs', 'posb', 'singapore'],
  },
  {
    id: 'ocbc',
    name: 'OCBC',
    institution: 'OCBC Bank',
    group: 'Global Banks & Wallets',
    accountType: 'bank',
    color: 'coral',
    keywords: ['ocbc', 'singapore'],
  },
  {
    id: 'uob',
    name: 'UOB',
    institution: 'United Overseas Bank',
    group: 'Global Banks & Wallets',
    accountType: 'bank',
    color: 'indigo',
    keywords: ['uob', 'singapore'],
  },
  {
    id: 'mufg',
    name: 'MUFG',
    institution: 'MUFG Bank',
    group: 'Global Banks & Wallets',
    accountType: 'bank',
    color: 'rose',
    keywords: ['mufg', 'japan', 'tokyo'],
  },
  {
    id: 'commbank',
    name: 'CommBank',
    institution: 'Commonwealth Bank',
    group: 'Global Banks & Wallets',
    accountType: 'bank',
    color: 'amber',
    keywords: ['commbank', 'cba', 'commonwealth bank', 'australia'],
  },
  {
    id: 'monzo',
    name: 'Monzo',
    institution: 'Monzo Bank',
    group: 'Global Banks & Wallets',
    accountType: 'bank',
    color: 'coral',
    keywords: ['monzo', 'uk'],
  },
  {
    id: 'starling',
    name: 'Starling Bank',
    institution: 'Starling Bank',
    group: 'Global Banks & Wallets',
    accountType: 'bank',
    color: 'teal',
    keywords: ['starling', 'uk'],
  },
  {
    id: 'n26',
    name: 'N26',
    institution: 'N26 Bank',
    group: 'Global Banks & Wallets',
    accountType: 'bank',
    color: 'cyan',
    keywords: ['n26', 'europe', 'eu'],
  },
  {
    id: 'cashapp',
    name: 'Cash App',
    institution: 'Cash App',
    group: 'Global Banks & Wallets',
    accountType: 'ewallet',
    color: 'emerald',
    keywords: ['cashapp', 'cash app'],
  },
  {
    id: 'venmo',
    name: 'Venmo',
    institution: 'Venmo',
    group: 'Global Banks & Wallets',
    accountType: 'ewallet',
    color: 'sky',
    keywords: ['venmo'],
  },
  {
    id: 'alipay',
    name: 'Alipay',
    institution: 'Alipay',
    group: 'Global Banks & Wallets',
    accountType: 'ewallet',
    color: 'sky',
    keywords: ['alipay'],
  },
  {
    id: 'wechatpay',
    name: 'WeChat Pay',
    institution: 'WeChat Pay',
    group: 'Global Banks & Wallets',
    accountType: 'ewallet',
    color: 'emerald',
    keywords: ['wechat', 'wechat pay'],
  },

  // Brokerages, Crypto & Funds
  {
    id: 'pagibig',
    name: 'Pag-IBIG MP2',
    institution: 'Pag-IBIG Fund',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'bank',
    color: 'ochre',
    keywords: ['pagibig', 'pag-ibig', 'mp2'],
  },
  {
    id: 'col',
    name: 'COL Financial',
    institution: 'COL Financial',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'emerald',
    keywords: ['col', 'col financial', 'pse'],
  },
  {
    id: 'firstmetrosec',
    name: 'FirstMetroSec',
    institution: 'FirstMetroSec',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'cobalt',
    keywords: ['firstmetrosec', 'first metro', 'metrobank', 'pse'],
  },
  {
    id: 'dragonfi',
    name: 'DragonFi',
    institution: 'DragonFi Securities',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'rose',
    keywords: ['dragonfi', 'pse'],
  },
  {
    id: 'bdosec',
    name: 'BDO Securities',
    institution: 'BDO Securities',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'indigo',
    keywords: ['bdo securities', 'bdo sec', 'pse'],
  },
  {
    id: 'bpitrade',
    name: 'BPI Trade',
    institution: 'BPI Trade',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'rose',
    keywords: ['bpi trade', 'bpitrade', 'pse'],
  },
  {
    id: 'aaaequities',
    name: 'AAA Equities',
    institution: 'AAA Equities',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'sky',
    keywords: ['aaa', 'aaa equities', 'pse'],
  },
  {
    id: 'gotrade',
    name: 'GoTrade',
    institution: 'GoTrade',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'violet',
    keywords: ['gotrade', 'us stocks'],
  },
  {
    id: 'ibkr',
    name: 'Interactive Brokers',
    institution: 'Interactive Brokers (IBKR)',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'rose',
    keywords: ['ibkr', 'interactive brokers'],
  },
  {
    id: 'invesko',
    name: 'Invesko',
    institution: 'Invesko',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'violet',
    keywords: ['invesko', 'us stocks'],
  },
  {
    id: 'atram',
    name: 'ATRAM',
    institution: 'ATRAM',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'indigo',
    keywords: ['atram', 'uitf', 'funds'],
  },
  {
    id: 'seedbox',
    name: 'Seedbox',
    institution: 'Seedbox',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'emerald',
    keywords: ['seedbox', 'uitf', 'mutual fund'],
  },
  {
    id: 'schwab',
    name: 'Charles Schwab',
    institution: 'Charles Schwab',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'sky',
    keywords: ['schwab', 'charles schwab'],
  },
  {
    id: 'fidelity',
    name: 'Fidelity',
    institution: 'Fidelity Investments',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'olive',
    keywords: ['fidelity'],
  },
  {
    id: 'vanguard',
    name: 'Vanguard',
    institution: 'Vanguard',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'rose',
    keywords: ['vanguard'],
  },
  {
    id: 'robinhood',
    name: 'Robinhood',
    institution: 'Robinhood',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'emerald',
    keywords: ['robinhood', 'us stocks'],
  },
  {
    id: 'etoro',
    name: 'eToro',
    institution: 'eToro',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'emerald',
    keywords: ['etoro', 'e-toro', 'global'],
  },
  {
    id: 'trading212',
    name: 'Trading 212',
    institution: 'Trading 212',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'sky',
    keywords: ['trading 212', 'trading212', 't212'],
  },
  {
    id: 'webull',
    name: 'Webull',
    institution: 'Webull',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'cobalt',
    keywords: ['webull', 'us stocks'],
  },
  {
    id: 'moomoo',
    name: 'Moomoo',
    institution: 'Moomoo',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'coral',
    keywords: ['moomoo', 'futu', 'us stocks', 'singapore'],
  },
  {
    id: 'tigerbrokers',
    name: 'Tiger Brokers',
    institution: 'Tiger Brokers',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'stocks',
    color: 'amber',
    keywords: ['tiger brokers', 'tiger', 'singapore'],
  },
  {
    id: 'coinsph',
    name: 'Coins.ph',
    institution: 'Coins.ph',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'crypto',
    color: 'cobalt',
    keywords: ['coins', 'coins.ph', 'coins pro'],
  },
  {
    id: 'pdax',
    name: 'PDAX',
    institution: 'PDAX',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'crypto',
    color: 'emerald',
    keywords: ['pdax', 'crypto'],
  },
  {
    id: 'kraken',
    name: 'Kraken',
    institution: 'Kraken',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'crypto',
    color: 'violet',
    keywords: ['kraken', 'crypto'],
  },
  {
    id: 'bybit',
    name: 'Bybit',
    institution: 'Bybit',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'crypto',
    color: 'amber',
    keywords: ['bybit', 'crypto'],
  },
  {
    id: 'okx',
    name: 'OKX',
    institution: 'OKX',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'crypto',
    color: 'slate',
    keywords: ['okx', 'okex', 'crypto'],
  },
  {
    id: 'bitget',
    name: 'Bitget',
    institution: 'Bitget',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'crypto',
    color: 'cyan',
    keywords: ['bitget', 'crypto'],
  },
  {
    id: 'cryptocom',
    name: 'Crypto.com',
    institution: 'Crypto.com',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'crypto',
    color: 'indigo',
    keywords: ['crypto.com', 'cro', 'crypto'],
  },
  {
    id: 'binance',
    name: 'Binance',
    institution: 'Binance',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'crypto',
    color: 'amber',
    keywords: ['binance', 'crypto'],
  },
  {
    id: 'bingx',
    name: 'BingX',
    institution: 'BingX',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'crypto',
    color: 'cobalt',
    keywords: ['bingx', 'crypto'],
  },
  {
    id: 'hyperliquid',
    name: 'Hyperliquid',
    institution: 'Hyperliquid',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'crypto',
    color: 'teal',
    keywords: ['hyperliquid', 'hl', 'perp', 'crypto'],
  },
  {
    id: 'phantom',
    name: 'Phantom',
    institution: 'Phantom Wallet',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'crypto',
    color: 'violet',
    keywords: ['phantom', 'solana', 'sol', 'wallet', 'crypto'],
  },
  {
    id: 'metamask',
    name: 'MetaMask',
    institution: 'MetaMask',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'crypto',
    color: 'coral',
    keywords: ['metamask', 'wallet', 'eth', 'crypto'],
  },
  {
    id: 'ledger',
    name: 'Ledger',
    institution: 'Ledger',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'crypto',
    color: 'slate',
    keywords: ['ledger', 'cold wallet', 'hardware', 'crypto'],
  },
  {
    id: 'trezor',
    name: 'Trezor',
    institution: 'Trezor',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'crypto',
    color: 'emerald',
    keywords: ['trezor', 'cold wallet', 'hardware', 'crypto'],
  },
  {
    id: 'coinbase',
    name: 'Coinbase',
    institution: 'Coinbase',
    group: 'Brokerages, Crypto & Funds',
    accountType: 'crypto',
    color: 'cobalt',
    keywords: ['coinbase', 'crypto'],
  },

  // Cash
  {
    id: 'cash',
    name: 'Physical Cash',
    institution: 'Cash Wallet',
    group: 'Cash',
    accountType: 'cash',
    color: 'slate',
    keywords: ['cash', 'wallet', 'petty cash'],
  },

  // Transit & Toll Cards
  {
    id: 'beep',
    name: 'Beep Card',
    institution: 'AF Payments (MRT / LRT / BGC Bus)',
    group: 'Transit & Toll Cards',
    accountType: 'stored_value',
    color: 'indigo',
    keywords: ['beep', 'mrt', 'lrt', 'bgc bus', 'transit'],
  },
  {
    id: 'autosweep',
    name: 'Autosweep RFID',
    institution: 'San Miguel Tollways (SLEX / Skyway / NAIAX)',
    group: 'Transit & Toll Cards',
    accountType: 'stored_value',
    color: 'emerald',
    keywords: ['autosweep', 'slex', 'skyway', 'naiax', 'tplex', 'star', 'rfid', 'toll'],
  },
  {
    id: 'easytrip',
    name: 'Easytrip RFID',
    institution: 'Metro Pacific Tollways (NLEX / SCTEX / CAVITEX)',
    group: 'Transit & Toll Cards',
    accountType: 'stored_value',
    color: 'sky',
    keywords: ['easytrip', 'nlex', 'sctex', 'cavitex', 'calax', 'rfid', 'toll'],
  },
  {
    id: 'filipay',
    name: 'FILIPAY Card',
    institution: 'FILIPAY Transport Card',
    group: 'Transit & Toll Cards',
    accountType: 'stored_value',
    color: 'teal',
    keywords: ['filipay', 'modern jeep', 'e-jeep', 'transit'],
  },
  {
    id: 'suica',
    name: 'Suica / PASMO',
    institution: 'JR East / Tokyo IC Card',
    group: 'Transit & Toll Cards',
    accountType: 'stored_value',
    color: 'emerald',
    keywords: ['suica', 'pasmo', 'icoca', 'ic card', 'japan'],
  },
  {
    id: 'ezlink',
    name: 'EZ-Link / SimplyGo',
    institution: 'TransitLink Singapore',
    group: 'Transit & Toll Cards',
    accountType: 'stored_value',
    color: 'violet',
    keywords: ['ez-link', 'ezlink', 'simplygo', 'singapore', 'mrt'],
  },
  {
    id: 'stored_value_generic',
    name: 'Stored Value / Load Card',
    institution: 'Prepaid / Load Card',
    group: 'Transit & Toll Cards',
    accountType: 'stored_value',
    color: 'plum',
    keywords: ['stored value', 'prepaid', 'load card', 'rfid', 'transit', 'toll'],
  },
];

export interface OlaLoanPreset {
  name: string;
  shortLabel?: string;
  provider: string;
  loanKind: LoanKind;
  paymentFrequency: LoanPaymentFrequency;
  defaultMonths: number;
  typicalFeePct: number;
  termsHint: string;
  keywords?: string[];
}

export const OLA_LOAN_PRESETS: OlaLoanPreset[] = [
  {
    name: 'GLoan',
    provider: 'GCash',
    loanKind: 'installment',
    paymentFrequency: 'monthly',
    defaultMonths: 6,
    typicalFeePct: 2.59,
    termsHint: 'Monthly · 6–12 mos · 1.59%–6.99%/mo + 3%–5% upfront fee',
    keywords: ['gloan', 'gcash', 'fuse'],
  },
  {
    name: 'GGives',
    provider: 'GCash',
    loanKind: 'installment',
    paymentFrequency: 'monthly',
    defaultMonths: 6,
    typicalFeePct: 2.99,
    termsHint: 'Monthly · 6–12 mos · 0%–5.49%/mo',
    keywords: ['ggives', 'gcash', 'bnpl'],
  },
  {
    name: 'GCredit',
    provider: 'GCash',
    loanKind: 'revolving',
    paymentFrequency: 'monthly',
    defaultMonths: 0,
    typicalFeePct: 5.0,
    termsHint: 'Revolving Credit Line · 45-day cycle · 5%–7%/mo prorated daily',
    keywords: ['gcredit', 'gcash', 'cimb'],
  },
  {
    name: 'Maya Credit',
    shortLabel: 'Maya Credit',
    provider: 'Maya',
    loanKind: 'revolving',
    paymentFrequency: 'monthly',
    defaultMonths: 0,
    typicalFeePct: 3.99,
    termsHint: 'Revolving Credit Line · 30-day cycle · 3.99% service fee + DST',
    keywords: ['maya credit', 'maya easy credit', 'paymaya'],
  },
  {
    name: 'SPayLater',
    provider: 'Shopee',
    loanKind: 'installment',
    paymentFrequency: 'monthly',
    defaultMonths: 3,
    typicalFeePct: 2.5,
    termsHint: 'Monthly (1/3/6/12 mos) · 0%–5%/mo + processing fee',
    keywords: ['spaylater', 'shopee', 'seabank', 'maribank'],
  },
  {
    name: 'SLoan',
    provider: 'Shopee',
    loanKind: 'installment',
    paymentFrequency: 'monthly',
    defaultMonths: 6,
    typicalFeePct: 3.5,
    termsHint: 'Monthly · 3–12 mos · typical 3.5%/mo',
    keywords: ['sloan', 'shopee', 'seabank', 'maribank'],
  },
  {
    name: 'BillEase',
    provider: 'BillEase',
    loanKind: 'installment',
    paymentFrequency: 'monthly',
    defaultMonths: 6,
    typicalFeePct: 3.49,
    termsHint: 'Monthly or 2×/mo · typical 3.49%/mo',
    keywords: ['billease', 'bnpl'],
  },
  {
    name: 'Maya Easy Credit',
    provider: 'Maya',
    loanKind: 'revolving',
    paymentFrequency: 'monthly',
    defaultMonths: 0,
    typicalFeePct: 3.99,
    termsHint: 'Revolving Credit Line · 30-day cycle · 3.99% service fee + DST',
    keywords: ['maya easy credit', 'maya credit', 'paymaya'],
  },
  {
    name: 'LazPayLater',
    provider: 'Lazada/CIMB',
    loanKind: 'installment',
    paymentFrequency: 'monthly',
    defaultMonths: 3,
    typicalFeePct: 2.5,
    termsHint: 'Monthly (1/3/6/9/12 mos) · 1%–5%/mo + DST',
    keywords: ['lazpaylater', 'lazada', 'cimb'],
  },
  {
    name: 'Atome',
    provider: 'Atome',
    loanKind: 'installment',
    paymentFrequency: 'monthly',
    defaultMonths: 3,
    typicalFeePct: 0,
    termsHint: '3-month BNPL default · 0% interest (₱300 late fee)',
    keywords: ['atome', 'atome card', 'bnpl'],
  },
  {
    name: 'Home Credit',
    provider: 'Home Credit',
    loanKind: 'installment',
    paymentFrequency: 'monthly',
    defaultMonths: 12,
    typicalFeePct: 3.0,
    termsHint: 'Monthly · 6–24 mos · typical 3.0%/mo',
    keywords: ['home credit', 'qwarta'],
  },
  {
    name: 'SB Finance',
    provider: 'SB Finance',
    loanKind: 'installment',
    paymentFrequency: 'monthly',
    defaultMonths: 12,
    typicalFeePct: 2.0,
    termsHint: 'Monthly · 12–36 mos · Security Bank personal & salary loans',
    keywords: ['sb finance', 'security bank', 'zuki', 'car4cash'],
  },
  {
    name: 'Tala',
    provider: 'Tala',
    loanKind: 'short_term',
    paymentFrequency: 'monthly',
    defaultMonths: 2,
    typicalFeePct: 12.0,
    termsHint: 'Short-term (30–61 days) · ~0.43%/day (~12%/mo)',
    keywords: ['tala', 'ola'],
  },
  {
    name: 'Salmon Credit',
    provider: 'Salmon',
    loanKind: 'revolving',
    paymentFrequency: 'monthly',
    defaultMonths: 0,
    typicalFeePct: 3.5,
    termsHint: 'Revolving credit line · flexible repayment schedule',
    keywords: ['salmon', 'salmon credit'],
  },
  {
    name: 'Cashalo',
    provider: 'Cashalo',
    loanKind: 'short_term',
    paymentFrequency: 'monthly',
    defaultMonths: 3,
    typicalFeePct: 5.0,
    termsHint: 'Short-term cash loan · editable monthly fee %',
    keywords: ['cashalo', 'ola'],
  },
  {
    name: 'JuanHand',
    provider: 'JuanHand',
    loanKind: 'short_term',
    paymentFrequency: 'monthly',
    defaultMonths: 3,
    typicalFeePct: 4.5,
    termsHint: 'Short-term (1–3 mos) · editable monthly rate',
    keywords: ['juanhand', 'ola'],
  },
  {
    name: 'Revi Credit',
    provider: 'CIMB Bank PH',
    loanKind: 'revolving',
    paymentFrequency: 'monthly',
    defaultMonths: 0,
    typicalFeePct: 3.0,
    termsHint: 'Revolving Credit Line by CIMB · 1%–5%/mo',
    keywords: ['revi', 'revi credit', 'cimb'],
  },
];

export interface InsuranceProviderPreset {
  provider: string;
  defaultPolicyName: string;
  policyType: InsurancePolicyType;
  group: 'Life / VUL' | 'HMO' | 'Car / Non-Life';
  defaultCycle: BillingCycle;
  keywords?: string[];
}

export const PH_INSURANCE_PRESETS: InsuranceProviderPreset[] = [
  // Life / VUL
  {provider: 'Sun Life', defaultPolicyName: 'Sun Life VUL / Term', policyType: 'life', group: 'Life / VUL', defaultCycle: 'quarterly', keywords: ['sun life', 'sunlife']},
  {provider: 'Pru Life UK', defaultPolicyName: 'Pru Life UK VUL', policyType: 'life', group: 'Life / VUL', defaultCycle: 'monthly', keywords: ['pru life', 'prulife']},
  {provider: 'AIA Philippines', defaultPolicyName: 'AIA Critical Protect', policyType: 'life', group: 'Life / VUL', defaultCycle: 'quarterly', keywords: ['aia', 'philam', 'philam life']},
  {provider: 'AXA Philippines', defaultPolicyName: 'AXA Life / Health', policyType: 'life', group: 'Life / VUL', defaultCycle: 'quarterly', keywords: ['axa', 'metrobank']},
  {provider: 'Manulife', defaultPolicyName: 'Manulife Plan', policyType: 'life', group: 'Life / VUL', defaultCycle: 'quarterly', keywords: ['manulife']},
  {provider: 'InLife', defaultPolicyName: 'InLife Protection', policyType: 'life', group: 'Life / VUL', defaultCycle: 'quarterly', keywords: ['inlife', 'insular life']},
  {provider: 'FWD', defaultPolicyName: 'FWD Life / Health', policyType: 'life', group: 'Life / VUL', defaultCycle: 'monthly', keywords: ['fwd']},
  {provider: 'Allianz PNB Life', defaultPolicyName: 'Allianz PNB Life', policyType: 'life', group: 'Life / VUL', defaultCycle: 'quarterly', keywords: ['allianz', 'pnb']},
  {provider: 'BDO Life', defaultPolicyName: 'BDO Life Plan', policyType: 'life', group: 'Life / VUL', defaultCycle: 'quarterly', keywords: ['bdo life', 'bdo']},
  {provider: 'BPI AIA', defaultPolicyName: 'BPI AIA Life', policyType: 'life', group: 'Life / VUL', defaultCycle: 'quarterly', keywords: ['bpi aia', 'bpi-philam', 'bpi philam']},
  {provider: 'Singlife Philippines', defaultPolicyName: 'Singlife Protect', policyType: 'life', group: 'Life / VUL', defaultCycle: 'monthly', keywords: ['singlife', 'gcash']},
  {provider: 'Cocolife', defaultPolicyName: 'Cocolife Plan', policyType: 'life', group: 'Life / VUL', defaultCycle: 'quarterly', keywords: ['cocolife']},
  // HMO & Health
  {provider: 'Maxicare', defaultPolicyName: 'Maxicare HMO', policyType: 'health', group: 'HMO', defaultCycle: 'yearly', keywords: ['maxicare', 'hmo']},
  {provider: 'Intellicare', defaultPolicyName: 'Intellicare HMO', policyType: 'health', group: 'HMO', defaultCycle: 'yearly', keywords: ['intellicare', 'hmo']},
  {provider: 'MediCard', defaultPolicyName: 'MediCard HMO', policyType: 'health', group: 'HMO', defaultCycle: 'yearly', keywords: ['medicard', 'aia', 'hmo']},
  {provider: 'PhilCare', defaultPolicyName: 'PhilCare HMO', policyType: 'health', group: 'HMO', defaultCycle: 'yearly', keywords: ['philcare', 'hmo']},
  {provider: 'Avega', defaultPolicyName: 'Avega HMO', policyType: 'health', group: 'HMO', defaultCycle: 'yearly', keywords: ['avega', 'intellicare', 'hmo']},
  {provider: 'Etiqa', defaultPolicyName: 'Etiqa HMO / Health', policyType: 'health', group: 'HMO', defaultCycle: 'yearly', keywords: ['etiqa', 'asianlife', 'hmo']},
  {provider: 'Pacific Cross', defaultPolicyName: 'Pacific Cross Medical', policyType: 'health', group: 'HMO', defaultCycle: 'yearly', keywords: ['pacific cross', 'medical', 'travel']},
  {provider: 'iCare', defaultPolicyName: 'iCare HMO', policyType: 'health', group: 'HMO', defaultCycle: 'yearly', keywords: ['icare', 'insular health', 'hmo']},
  {provider: 'PhilHealth', defaultPolicyName: 'PhilHealth Contribution', policyType: 'health', group: 'HMO', defaultCycle: 'monthly', keywords: ['philhealth', 'phil health', 'govt']},
  {provider: 'SSS', defaultPolicyName: 'SSS Contribution', policyType: 'life', group: 'HMO', defaultCycle: 'monthly', keywords: ['sss', 'social security', 'govt']},
  // Car / Non-Life
  {provider: 'Oona Insurance', defaultPolicyName: 'Oona Auto / Travel', policyType: 'auto', group: 'Car / Non-Life', defaultCycle: 'yearly', keywords: ['oona', 'mapfre', 'mapfre insular', 'travel', 'car']},
  {provider: 'Pioneer', defaultPolicyName: 'Pioneer Auto / Non-Life', policyType: 'auto', group: 'Car / Non-Life', defaultCycle: 'yearly', keywords: ['pioneer']},
  {provider: 'PGA', defaultPolicyName: 'PGA Comprehensive Car', policyType: 'auto', group: 'Car / Non-Life', defaultCycle: 'yearly', keywords: ['pga', 'prudential guarantee']},
  {provider: 'Malayan', defaultPolicyName: 'Malayan Auto / Home', policyType: 'auto', group: 'Car / Non-Life', defaultCycle: 'yearly', keywords: ['malayan']},
  {provider: 'Standard Insurance', defaultPolicyName: 'Standard Auto Insurance', policyType: 'auto', group: 'Car / Non-Life', defaultCycle: 'yearly', keywords: ['standard insurance']},
  {provider: 'Stronghold', defaultPolicyName: 'Stronghold CTPL / Auto', policyType: 'auto', group: 'Car / Non-Life', defaultCycle: 'yearly', keywords: ['stronghold', 'ctpl']},
  {provider: 'BPI/MS', defaultPolicyName: 'BPI/MS Motor / Non-Life', policyType: 'auto', group: 'Car / Non-Life', defaultCycle: 'yearly', keywords: ['bpi/ms', 'bpims', 'bpi ms']},
];

export const TRACK_MODULES: {
  key: TrackModuleKey;
  label: string;
  description: string;
}[] = [
  {
    key: 'investments',
    label: 'Portfolio',
    description: 'Track stocks, ETFs, crypto, MP2, bonds, real estate & other holdings with live P&L.',
  },
  {
    key: 'credit_cards',
    label: 'Credit Cards',
    description: 'Track limits, utilization %, statement due days, and pay statements from accounts.',
  },
  {
    key: 'loans',
    label: 'Loans',
    description: 'Philippine OLA & loan presets, fee-priority ranking, and extra payment simulator.',
  },
  {
    key: 'insurance',
    label: 'Insurance',
    description: 'Life, HMO/health, auto, property, and travel policies with renewal tracking.',
  },
];

export const PORTFOLIO_ASSET_CLASSES: PortfolioAssetClass[] = [
  'stocks',
  'etfs',
  'crypto',
  'fixed_income',
  'govt_savings',
  'real_estate',
  'vehicles',
  'gold',
  'business',
  'other',
];

export const ASSET_CLASS_META: Record<
  AssetClass,
  {
    label: string;
    shortLabel: string;
    description: string;
    chartColor: string;
    softBg: string;
    softText: string;
    isLiability: boolean;
    usesUnits: boolean;
    defaultTier: LiquidityTier;
  }
> = {
  stocks: {
    label: 'Stocks',
    shortLabel: 'Stocks',
    description: 'Individual PH & US equities',
    chartColor: '#1F7A5A',
    softBg: 'bg-[#EAF5F0] dark:bg-[#132C23]',
    softText: 'text-[#1F7A5A] dark:text-[#4ADEA8]',
    isLiability: false,
    usesUnits: true,
    defaultTier: 'marketable',
  },
  etfs: {
    label: 'ETFs & Funds',
    shortLabel: 'ETFs & Funds',
    description: 'UITFs, Mutual Funds, Index ETFs',
    chartColor: '#2E7FB5',
    softBg: 'bg-[#EAF3FA] dark:bg-[#172B3B]',
    softText: 'text-[#2A6F9E] dark:text-[#7EC4F2]',
    isLiability: false,
    usesUnits: true,
    defaultTier: 'marketable',
  },
  crypto: {
    label: 'Crypto',
    shortLabel: 'Crypto',
    description: 'Bitcoin, altcoins & digital assets',
    chartColor: '#7A73C4',
    softBg: 'bg-[#EFEBFD] dark:bg-[#241B47]',
    softText: 'text-[#5F5296] dark:text-[#C5B9FA]',
    isLiability: false,
    usesUnits: true,
    defaultTier: 'marketable',
  },
  fixed_income: {
    label: 'Fixed Income & Bonds',
    shortLabel: 'Bonds & TD',
    description: 'RTBs, T-Bills, Time Deposits',
    chartColor: '#217A7E',
    softBg: 'bg-[#E9F5F5] dark:bg-[#152E30]',
    softText: 'text-[#217A7E] dark:text-[#74CFD3]',
    isLiability: false,
    usesUnits: false,
    defaultTier: 'locked',
  },
  govt_savings: {
    label: "Gov't Savings",
    shortLabel: "Gov't Savings",
    description: 'Pag-IBIG MP2, SSS WISP',
    chartColor: '#C48228',
    softBg: 'bg-[#FAF2E5] dark:bg-[#332615]',
    softText: 'text-[#B87318] dark:text-[#F0B95B]',
    isLiability: false,
    usesUnits: false,
    defaultTier: 'locked',
  },
  real_estate: {
    label: 'Real Estate',
    shortLabel: 'Real Estate',
    description: 'Condo, home, land & rentals',
    chartColor: '#D96444',
    softBg: 'bg-[#FDEEE9] dark:bg-[#362018]',
    softText: 'text-[#C65232] dark:text-[#F49477]',
    isLiability: false,
    usesUnits: false,
    defaultTier: 'locked',
  },
  vehicles: {
    label: 'Vehicles',
    shortLabel: 'Vehicles',
    description: 'Cars, motorcycles & resale value',
    chartColor: '#5C6B7A',
    softBg: 'bg-[#EEF1F5] dark:bg-[#222B35]',
    softText: 'text-[#4B5866] dark:text-[#B1BDCB]',
    isLiability: false,
    usesUnits: false,
    defaultTier: 'locked',
  },
  gold: {
    label: 'Gold & Commodities',
    shortLabel: 'Gold & Metals',
    description: 'Gold bars, jewelry & commodities',
    chartColor: '#AF7320',
    softBg: 'bg-[#F8F1E3] dark:bg-[#302514]',
    softText: 'text-[#9C6316] dark:text-[#E5AE58]',
    isLiability: false,
    usesUnits: true,
    defaultTier: 'marketable',
  },
  business: {
    label: 'Business / Equity',
    shortLabel: 'Business',
    description: 'Private business stakes & equity',
    chartColor: '#8E56AC',
    softBg: 'bg-[#F5EEF8] dark:bg-[#2E1F36]',
    softText: 'text-[#81499E] dark:text-[#CFA0E8]',
    isLiability: false,
    usesUnits: false,
    defaultTier: 'locked',
  },
  other: {
    label: 'Other',
    shortLabel: 'Other',
    description: 'Collectibles, watches & custom assets',
    chartColor: '#69822E',
    softBg: 'bg-[#EFF3E6] dark:bg-[#232A16]',
    softText: 'text-[#5A7026] dark:text-[#B5D169]',
    isLiability: false,
    usesUnits: false,
    defaultTier: 'locked',
  },
  cash: {
    label: 'Cash & Savings',
    shortLabel: 'Cash',
    description: 'Savings & liquid cash reserves',
    chartColor: '#2E8B9E',
    softBg: 'bg-[#E9F5F7] dark:bg-[#162E34]',
    softText: 'text-[#257485] dark:text-[#7FD1E2]',
    isLiability: false,
    usesUnits: false,
    defaultTier: 'liquid',
  },
  debt: {
    label: 'Debts & Liabilities',
    shortLabel: 'Debts',
    description: 'Mortgages & tracked liabilities',
    chartColor: '#C84050',
    softBg: 'bg-[#FCEEEF] dark:bg-[#32171D]',
    softText: 'text-[#C84050] dark:text-[#F87D8A]',
    isLiability: true,
    usesUnits: false,
    defaultTier: 'locked',
  },
};

export const CATEGORY_COLOR_META: Record<
  CategoryColor,
  {label: string; bg: string; text: string; bar: string; hex: string}
> = {
  sage: {
    label: 'Sage',
    bg: 'bg-[#EAF5F0] dark:bg-[#132C23]',
    text: 'text-[#1F7A5A] dark:text-[#4ADEA8]',
    bar: 'bg-[#1F7A5A] dark:bg-[#4ADEA8]',
    hex: '#1F7A5A',
  },
  sky: {
    label: 'Sky',
    bg: 'bg-[#EAF3FA] dark:bg-[#172B3B]',
    text: 'text-[#2A6F9E] dark:text-[#7EC4F2]',
    bar: 'bg-[#2E7FB5] dark:bg-[#5BAEE3]',
    hex: '#2E7FB5',
  },
  amber: {
    label: 'Amber',
    bg: 'bg-[#FAF2E5] dark:bg-[#332615]',
    text: 'text-[#B87318] dark:text-[#F0B95B]',
    bar: 'bg-[#C48228] dark:bg-[#F0B95B]',
    hex: '#C48228',
  },
  rose: {
    label: 'Rose',
    bg: 'bg-[#FCEEEF] dark:bg-[#32171D]',
    text: 'text-[#C84050] dark:text-[#F87D8A]',
    bar: 'bg-[#C84050] dark:bg-[#F87D8A]',
    hex: '#C84050',
  },
  indigo: {
    label: 'Indigo',
    bg: 'bg-[#EEF0FD] dark:bg-[#1E2342]',
    text: 'text-[#4C5BD4] dark:text-[#A5B1FC]',
    bar: 'bg-[#5B6CE2] dark:bg-[#8290F7]',
    hex: '#5B6CE2',
  },
  teal: {
    label: 'Teal',
    bg: 'bg-[#E9F5F5] dark:bg-[#152E30]',
    text: 'text-[#217A7E] dark:text-[#74CFD3]',
    bar: 'bg-[#288B90] dark:bg-[#54B8BD]',
    hex: '#288B90',
  },
  slate: {
    label: 'Slate',
    bg: 'bg-[#EEF1F5] dark:bg-[#222B35]',
    text: 'text-[#4B5866] dark:text-[#B1BDCB]',
    bar: 'bg-[#5C6B7A] dark:bg-[#8D9CAB]',
    hex: '#5C6B7A',
  },
  plum: {
    label: 'Plum',
    bg: 'bg-[#F5EEF8] dark:bg-[#2E1F36]',
    text: 'text-[#81499E] dark:text-[#CFA0E8]',
    bar: 'bg-[#9E7CC2] dark:bg-[#B884D4]',
    hex: '#9E7CC2',
  },
  coral: {
    label: 'Coral',
    bg: 'bg-[#FDEEE9] dark:bg-[#362018]',
    text: 'text-[#C65232] dark:text-[#F49477]',
    bar: 'bg-[#D96444] dark:bg-[#EE8265]',
    hex: '#D96444',
  },
  emerald: {
    label: 'Emerald',
    bg: 'bg-[#E6F6EF] dark:bg-[#102E22]',
    text: 'text-[#147A50] dark:text-[#4AE09E]',
    bar: 'bg-[#198E5E] dark:bg-[#3FCF91]',
    hex: '#198E5E',
  },
  cyan: {
    label: 'Cyan',
    bg: 'bg-[#E6F5FA] dark:bg-[#112C35]',
    text: 'text-[#0E7490] dark:text-[#67D4F0]',
    bar: 'bg-[#1488A8] dark:bg-[#49C2E2]',
    hex: '#1488A8',
  },
  violet: {
    label: 'Violet',
    bg: 'bg-[#F1EDFD] dark:bg-[#241E3F]',
    text: 'text-[#6646C4] dark:text-[#B9A4FA]',
    bar: 'bg-[#8B7BE0] dark:bg-[#A896F4]',
    hex: '#8B7BE0',
  },
  magenta: {
    label: 'Magenta',
    bg: 'bg-[#FCECF5] dark:bg-[#35182B]',
    text: 'text-[#B53478] dark:text-[#F28BC1]',
    bar: 'bg-[#C44589] dark:bg-[#E46DAC]',
    hex: '#C44589',
  },
  ochre: {
    label: 'Ochre',
    bg: 'bg-[#F8F1E3] dark:bg-[#302514]',
    text: 'text-[#9C6316] dark:text-[#E5AE58]',
    bar: 'bg-[#AF7320] dark:bg-[#D89B42]',
    hex: '#AF7320',
  },
  olive: {
    label: 'Olive',
    bg: 'bg-[#EFF3E6] dark:bg-[#232A16]',
    text: 'text-[#5A7026] dark:text-[#B5D169]',
    bar: 'bg-[#69822E] dark:bg-[#9EBA54]',
    hex: '#69822E',
  },
  cobalt: {
    label: 'Cobalt',
    bg: 'bg-[#EBF0FC] dark:bg-[#19223B]',
    text: 'text-[#2B57B8] dark:text-[#7DA8FA]',
    bar: 'bg-[#3666CE] dark:bg-[#6191F2]',
    hex: '#3666CE',
  },
};

/**
 * Curated 12-swatch accent palette for UI color pickers (2 balanced rows of 6).
 * Omits near-duplicate green (emerald vs sage) and amber (ochre vs amber) hues while keeping
 * CATEGORY_COLOR_META intact for backwards compatibility with saved user data.
 */
export const ACCENT_TONE_PICKER_KEYS: CategoryColor[] = [
  'sage',
  'teal',
  'sky',
  'cobalt',
  'indigo',
  'violet',
  'plum',
  'magenta',
  'rose',
  'coral',
  'amber',
  'slate',
];

export function getHoldingMarketValue(
  holding: Pick<Holding, 'assetClass' | 'quantity' | 'unitPrice' | 'entryMode'>
): number {
  if (holding.entryMode === 'lump_sum') {
    return holding.unitPrice;
  }
  if (holding.entryMode === 'units') {
    return holding.quantity * holding.unitPrice;
  }
  const meta = ASSET_CLASS_META[holding.assetClass];
  if (meta?.usesUnits) {
    return holding.quantity * holding.unitPrice;
  }
  return holding.unitPrice;
}
