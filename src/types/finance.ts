import type {Timestamp} from 'firebase/firestore';

export type CurrencyCode = (typeof CURRENCIES)[number]['code'];

export type ThemeMode = 'light' | 'dark';
export type TransactionType = 'income' | 'expense' | 'transfer';
export type AssetClass = 'stocks' | 'crypto' | 'cash' | 'real_estate' | 'debt';
export type SavingsTargetMode = 'fixed' | 'percent';
export type AccountType = 'bank' | 'ewallet' | 'cash' | 'crypto' | 'stocks';
export type TrackModuleKey = 'credit_cards' | 'loans' | 'insurance' | 'forex';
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
export type GoalStatus = 'active' | 'completed' | 'archived';
export type SpaceRole = 'owner' | 'member';

export type CategoryColor =
  | 'sage'
  | 'sky'
  | 'amber'
  | 'rose'
  | 'indigo'
  | 'teal'
  | 'slate'
  | 'plum';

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
  | 'layers';

export type NavTab =
  | 'overview'
  | 'portfolio'
  | 'accounts'
  | 'budget'
  | 'goals'
  | 'transactions'
  | 'recurring'
  | 'insights'
  | 'categories'
  | 'credit_cards'
  | 'loans'
  | 'insurance'
  | 'forex'
  | 'settings';

export interface UserProfile {
  uid: string;
  displayName: string;
  currency: CurrencyCode;
  theme: ThemeMode;
  onboardingComplete: boolean;
  defaultSavingsTargetMode?: SavingsTargetMode;
  defaultSavingsTargetValue?: number;
  privacyMode?: boolean;
  enabledModules?: TrackModuleKey[];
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
  currency: CurrencyCode;
  balance: number;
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
  monthKey: string; // YYYY-MM
  accountId?: string;
  accountName?: string;
  toAccountId?: string;
  toAccountName?: string;
  toAmount?: number;
  toCurrency?: CurrencyCode;
  currency?: CurrencyCode;
  tags?: string[];
  loggedByName?: string;
  scope?: 'mine' | 'together';
  spaceId?: string;
  memberIds?: string[];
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
  note: string;
  loggedByName?: string;
  scope?: 'mine' | 'together';
  spaceId?: string;
  memberIds?: string[];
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
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Holding {
  id: string;
  ownerId: string;
  assetClass: AssetClass;
  name: string;
  symbol: string;
  quantity: number;
  unitPrice: number;
  costBasis: number;
  apr: number;
  institution: string;
  note: string;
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
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Loan {
  id: string;
  ownerId: string;
  name: string;
  provider: string;
  remainingBalance: number;
  monthlyInstallment: number;
  remainingMonths: number;
  monthlyFeePercent: number;
  dueDay: number;
  currency: CurrencyCode;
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
  status: 'pending' | 'active';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

// Validation limits synchronized verbatim with firebase-blueprint.json & firestore.rules
export const LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DISPLAY_NAME_MAX: 100,
  ACCOUNT_NAME_MAX: 80,
  CATEGORY_NAME_MAX: 60,
  MERCHANT_MAX: 100,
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
    id: 'maya',
    name: 'Maya',
    institution: 'Maya Bank',
    accountType: 'ewallet',
    color: 'sage',
    keywords: ['maya', 'paymaya'],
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
    id: 'maribank',
    name: 'MariBank',
    institution: 'MariBank PH',
    accountType: 'bank',
    color: 'amber',
    keywords: ['maribank', 'mari bank'],
  },
  {
    id: 'seabank',
    name: 'SeaBank',
    institution: 'SeaBank PH',
    accountType: 'bank',
    color: 'amber',
    keywords: ['seabank', 'sea bank'],
  },
  {
    id: 'bpi',
    name: 'BPI',
    institution: 'Bank of the Philippine Islands',
    accountType: 'bank',
    color: 'rose',
    keywords: ['bpi'],
  },
  {
    id: 'unionbank',
    name: 'UnionBank',
    institution: 'UnionBank PH',
    accountType: 'bank',
    color: 'amber',
    keywords: ['unionbank', 'ub'],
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
    id: 'metrobank',
    name: 'Metrobank',
    institution: 'Metrobank',
    accountType: 'bank',
    color: 'sky',
    keywords: ['metrobank', 'mbtc'],
  },
  {
    id: 'rcbc',
    name: 'RCBC',
    institution: 'RCBC',
    accountType: 'bank',
    color: 'sky',
    keywords: ['rcbc'],
  },
  {
    id: 'securitybank',
    name: 'Security Bank',
    institution: 'Security Bank',
    accountType: 'bank',
    color: 'teal',
    keywords: ['security bank', 'secbank'],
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
    id: 'crypto',
    name: 'Crypto Portfolio',
    institution: 'Exchange / Cold Vault',
    accountType: 'crypto',
    color: 'indigo',
    keywords: ['crypto', 'binance', 'coins'],
  },
  {
    id: 'stocks',
    name: 'Stock Equities',
    institution: 'Brokerage',
    accountType: 'stocks',
    color: 'plum',
    keywords: ['stocks', 'equities', 'col', 'dragonfi', 'ibkr'],
  },
];

export const OLA_LOAN_PRESETS: {
  name: string;
  provider: string;
  typicalFeePct: number;
}[] = [
  {name: 'GLoan', provider: 'GCash', typicalFeePct: 2.59},
  {name: 'GGives', provider: 'GCash', typicalFeePct: 2.99},
  {name: 'GCredit', provider: 'GCash', typicalFeePct: 3.99},
  {name: 'Maya Credit', provider: 'Maya', typicalFeePct: 3.99},
  {name: 'SPayLater', provider: 'Shopee', typicalFeePct: 3.5},
  {name: 'SLoan', provider: 'Shopee', typicalFeePct: 3.95},
  {name: 'Billease', provider: 'Billease', typicalFeePct: 3.49},
  {name: 'Tala', provider: 'Tala', typicalFeePct: 4.5},
  {name: 'Home Credit', provider: 'Home Credit', typicalFeePct: 2.9},
  {name: 'Atome', provider: 'Atome', typicalFeePct: 2.5},
  {name: 'JuanHand', provider: 'JuanHand', typicalFeePct: 4.9},
  {name: 'LazPayLater', provider: 'Lazada', typicalFeePct: 3.5},
];

export const TRACK_MODULES: {
  key: TrackModuleKey;
  label: string;
  description: string;
}[] = [
  {
    key: 'credit_cards',
    label: 'Credit Cards',
    description: 'Track limits, utilization %, statement due days, and pay statements from accounts.',
  },
  {
    key: 'loans',
    label: 'Loans & OLA Payoff',
    description: 'Philippine OLA & loan presets, fee-priority ranking, and extra payment simulator.',
  },
  {
    key: 'insurance',
    label: 'Insurance',
    description: 'Life, HMO/health, auto, property, and travel policies with renewal tracking.',
  },
  {
    key: 'forex',
    label: 'Forex Positions',
    description: 'Foreign cash holdings comparing entry exchange rates against live FX rates.',
  },
];

export const ASSET_CLASS_META: Record<
  AssetClass,
  {
    label: string;
    shortLabel: string;
    chartColor: string;
    softBg: string;
    softText: string;
    isLiability: boolean;
    usesUnits: boolean;
  }
> = {
  stocks: {
    label: 'Stocks & ETFs',
    shortLabel: 'Stocks',
    chartColor: '#1F7A5A',
    softBg: 'bg-[#EAF5F0] dark:bg-[#132C23]',
    softText: 'text-[#1F7A5A] dark:text-[#4ADEA8]',
    isLiability: false,
    usesUnits: true,
  },
  crypto: {
    label: 'Crypto & Digital',
    shortLabel: 'Crypto',
    chartColor: '#5B6CE2',
    softBg: 'bg-[#EEF0FD] dark:bg-[#1E2342]',
    softText: 'text-[#4C5BD4] dark:text-[#A5B1FC]',
    isLiability: false,
    usesUnits: true,
  },
  cash: {
    label: 'Cash & Savings',
    shortLabel: 'Cash',
    chartColor: '#2E8B9E',
    softBg: 'bg-[#E9F5F7] dark:bg-[#162E34]',
    softText: 'text-[#257485] dark:text-[#7FD1E2]',
    isLiability: false,
    usesUnits: false,
  },
  real_estate: {
    label: 'Real Estate & Custom',
    shortLabel: 'Property',
    chartColor: '#C58A3A',
    softBg: 'bg-[#FAF3E6] dark:bg-[#332717]',
    softText: 'text-[#B87318] dark:text-[#F0B95B]',
    isLiability: false,
    usesUnits: false,
  },
  debt: {
    label: 'Debts & Liabilities',
    shortLabel: 'Debts',
    chartColor: '#C84050',
    softBg: 'bg-[#FCEEEF] dark:bg-[#32171D]',
    softText: 'text-[#C84050] dark:text-[#F87D8A]',
    isLiability: true,
    usesUnits: false,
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
    bar: 'bg-[#8E56AC] dark:bg-[#B884D4]',
    hex: '#8E56AC',
  },
};

export function getHoldingMarketValue(
  holding: Pick<Holding, 'assetClass' | 'quantity' | 'unitPrice'>
): number {
  if (holding.assetClass === 'stocks' || holding.assetClass === 'crypto') {
    return holding.quantity * holding.unitPrice;
  }
  return holding.unitPrice;
}
