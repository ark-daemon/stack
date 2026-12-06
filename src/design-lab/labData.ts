import type {AccountType, CategoryColor, CategoryIconKey} from '../types/finance';

export interface LabAccount {
  id: string;
  name: string;
  institution: string;
  type: AccountType;
  balance: number;
  pockets?: number;
  color: CategoryColor;
  tint: string;
  changeLabel: string;
}

export interface LabRoutine {
  id: string;
  name: string;
  subtitle: string;
  total: number;
  legs: number;
  icon: CategoryIconKey;
  accountName: string;
}

export interface LabBill {
  id: string;
  name: string;
  dueLabel: string;
  amount: number;
  accountName: string;
  urgent?: boolean;
}

export interface LabReceivable {
  id: string;
  person: string;
  reason: string;
  amount: number;
  ageLabel: string;
}

export interface LabTransaction {
  id: string;
  merchant: string;
  category: string;
  categoryIcon: CategoryIconKey;
  categoryColor: CategoryColor;
  accountId: string;
  accountName: string;
  amount: number;
  type: 'expense' | 'income' | 'transfer';
  timeLabel: string;
  dayGroup: 'Today' | 'Yesterday';
  note?: string;
  tags?: string[];
  cashback?: number;
}

export type PulseScenario = 'morning' | 'payday' | 'bill_due' | 'quiet';

export interface LabVariantProps {
  showSafeToSpend: boolean;
  hideBalances: boolean;
  isMobile: boolean;
  onAction: (message: string) => void;
  onToggleHideBalances?: () => void;
  pulseScenario?: PulseScenario;
  initialWalletsExpanded?: boolean;
}

export const LAB_SUMMARY = {
  userName: 'Alex',
  dateLabel: 'Sunday, Dec 6',
  spaceName: 'Personal',
  netWorth: 1241356.96,
  netWorthDelta: 48290,
  netWorthPct: '+4.0%',
  liquidCash: 265850,
  investments: 994506.96,
  debt: 19000,
  safeToSpend: 245486,
  billsBeforePayday: 20364,
  paydayLabel: 'Dec 15 (9d left)',
  incomeMonth: 104000,
  expensesMonth: 38945,
  netMonth: 65055,
  savingsRate: 62.6,
  cashbackMonth: 418.45,
  paceVsLastMonth: '14% lower than last month',
};

export const LAB_NET_WORTH_SERIES = [
  {month: 'Jul', value: 985000},
  {month: 'Aug', value: 1042000},
  {month: 'Sep', value: 1089500},
  {month: 'Oct', value: 1138000},
  {month: 'Nov', value: 1193066},
  {month: 'Dec', value: 1241356},
];

export const LAB_DAILY_SPEND_14D = [
  {day: '23', amount: 1450},
  {day: '24', amount: 820},
  {day: '25', amount: 3200},
  {day: '26', amount: 640},
  {day: '27', amount: 2150},
  {day: '28', amount: 1890},
  {day: '29', amount: 4100},
  {day: '30', amount: 950},
  {day: '1', amount: 1240},
  {day: '2', amount: 2890},
  {day: '3', amount: 710},
  {day: '4', amount: 3600},
  {day: '5', amount: 4820},
  {day: '6', amount: 1120},
];

export const LAB_ACCOUNTS: LabAccount[] = [
  {
    id: 'gotyme',
    name: 'GoTyme Bank',
    institution: 'GoTyme',
    type: 'bank',
    balance: 118420,
    pockets: 42000,
    color: 'teal',
    tint: 'bg-white dark:bg-[#14121F]',
    changeLabel: '+₱12,400 this mo',
  },
  {
    id: 'bpi',
    name: 'BPI Payroll',
    institution: 'BPI',
    type: 'bank',
    balance: 89650,
    color: 'rose',
    tint: 'bg-white dark:bg-[#14121F]',
    changeLabel: 'Next payday Dec 15',
  },
  {
    id: 'gcash',
    name: 'GCash',
    institution: 'GCash',
    type: 'ewallet',
    balance: 24180,
    color: 'sky',
    tint: 'bg-white dark:bg-[#14121F]',
    changeLabel: '3 payments today',
  },
  {
    id: 'maya',
    name: 'Maya Savings',
    institution: 'Maya',
    type: 'ewallet',
    balance: 33600,
    color: 'emerald',
    tint: 'bg-white dark:bg-[#14121F]',
    changeLabel: '6% p.a. boosted',
  },
];

export const LAB_ROUTINES: LabRoutine[] = [
  {
    id: 'commute',
    name: 'Workday Commute',
    subtitle: 'MRT + Jeep + Coffee',
    total: 265,
    legs: 3,
    icon: 'bus',
    accountName: 'GCash',
  },
  {
    id: 'coffee',
    name: 'Morning Coffee',
    subtitle: 'Pickup Coffee latte',
    total: 145,
    legs: 1,
    icon: 'coffee',
    accountName: 'GoTyme Bank',
  },
  {
    id: 'gym',
    name: 'Gym & Post-Meal',
    subtitle: 'Day pass + protein bowl',
    total: 420,
    legs: 2,
    icon: 'dumbbell',
    accountName: 'Maya Savings',
  },
];

export const LAB_BILLS: LabBill[] = [
  {
    id: 'rent',
    name: 'Condo Rent & Dues',
    dueLabel: 'Due in 2 days',
    amount: 18500,
    accountName: 'BPI Payroll',
    urgent: true,
  },
  {
    id: 'fiber',
    name: 'PLDT Fiber 1699',
    dueLabel: 'Due Dec 11',
    amount: 1699,
    accountName: 'GoTyme Bank',
  },
  {
    id: 'spotify',
    name: 'Spotify Family',
    dueLabel: 'Due Dec 14',
    amount: 165,
    accountName: 'GCash',
  },
];

export const LAB_RECEIVABLES: LabReceivable[] = [
  {id: 'r1', person: 'Bea', reason: 'Samgyup dinner split', amount: 1120, ageLabel: '3d ago'},
  {id: 'r2', person: 'Mark', reason: 'Grab car airport ride', amount: 550, ageLabel: '5d ago'},
];

export const LAB_TRANSACTIONS: LabTransaction[] = [
  {
    id: 't1',
    merchant: 'GrabFood',
    category: 'Dining Out',
    categoryIcon: 'utensils',
    categoryColor: 'amber',
    accountId: 'gcash',
    accountName: 'GCash',
    amount: 485,
    type: 'expense',
    timeLabel: '12:35 PM',
    dayGroup: 'Today',
    note: 'Chicken teriyaki bowl + delivery',
    tags: ['lunch', 'delivery'],
    cashback: 14.55,
  },
  {
    id: 't2',
    merchant: 'Pickup Coffee',
    category: 'Coffee & Drinks',
    categoryIcon: 'coffee',
    categoryColor: 'violet',
    accountId: 'gotyme',
    accountName: 'GoTyme Bank',
    amount: 245,
    type: 'expense',
    timeLabel: '9:18 AM',
    dayGroup: 'Today',
    note: 'Iced spanish latte via QR Ph',
    tags: ['coffee'],
    cashback: 4.9,
  },
  {
    id: 't3',
    merchant: 'SM Marketplace',
    category: 'Groceries',
    categoryIcon: 'shopping-cart',
    categoryColor: 'emerald',
    accountId: 'gotyme',
    accountName: 'GoTyme Bank',
    amount: 3920,
    type: 'expense',
    timeLabel: '6:14 PM',
    dayGroup: 'Yesterday',
    note: 'Weekly veggies, meat, oat milk',
    tags: ['groceries', 'home'],
  },
  {
    id: 't4',
    merchant: 'Salary Payout',
    category: 'Salary',
    categoryIcon: 'briefcase',
    categoryColor: 'teal',
    accountId: 'bpi',
    accountName: 'BPI Payroll',
    amount: 52000,
    type: 'income',
    timeLabel: '9:00 AM',
    dayGroup: 'Yesterday',
    tags: ['payroll'],
  },
  {
    id: 't5',
    merchant: 'Mercury Drug',
    category: 'Health',
    categoryIcon: 'pill',
    categoryColor: 'sky',
    accountId: 'maya',
    accountName: 'Maya Savings',
    amount: 640,
    type: 'expense',
    timeLabel: '3:42 PM',
    dayGroup: 'Yesterday',
    tags: ['essentials'],
  },
];

export function formatPeso(amount: number, hide = false, compact = false): string {
  if (hide) return '₱••••••';
  if (compact) {
    const abs = Math.abs(amount);
    if (abs >= 1_000_000) return `₱${(amount / 1_000_000).toFixed(2)}M`;
    if (abs >= 1_000) return `₱${(amount / 1_000).toFixed(1)}K`;
  }
  return `₱${amount.toLocaleString('en-PH', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}
