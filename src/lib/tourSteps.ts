import {
  ArrowLeftRight,
  Eye,
  Moon,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Wallet,
  type AppIcon,
} from '../components/icons';
import type {NavTab} from '../types/finance';

export type TourActionType =
  | 'quick-entry'
  | 'add-account'
  | 'track-more'
  | 'toggle-privacy'
  | 'toggle-theme'
  | 'command-palette';

export interface LiveTourStep {
  id: string;
  tab?: NavTab;
  desktopSelector: string;
  mobileSelector: string;
  title: string;
  buttonLabel: string;
  body: string;
  tip: string;
  shortcut?: string;
  actionLabel?: string;
  actionType?: TourActionType;
  pausesTourOnAction?: boolean;
  icon: AppIcon;
}

export const LIVE_TOUR_STEPS: LiveTourStep[] = [
  {
    id: 'quick-entry',
    tab: 'overview',
    desktopSelector: '[data-tour="quick-entry"]',
    mobileSelector: '[data-tour="mobile-quick-entry"]',
    title: 'New Entry',
    buttonLabel: 'New Entry',
    body: 'Log expenses, income, or transfers in one line or by tapping category tiles. Type "245 coffee gotyme", "145+85 lunch", or "+58k payroll bpi" and stakd parses the rest.',
    tip: 'Works with 160+ world currencies and #tags. Try it live — the tour resumes automatically when you finish.',
    shortcut: 'N',
    actionLabel: 'Try New Entry',
    actionType: 'quick-entry',
    pausesTourOnAction: true,
    icon: Sparkles,
  },
  {
    id: 'accounts',
    tab: 'accounts',
    desktopSelector: '[data-tour="nav-accounts"]',
    mobileSelector: '[data-tour="mobile-nav-accounts"]',
    title: 'Accounts & Pockets',
    buttonLabel: 'Accounts',
    body: 'Organize local banks (BPI, GoTyme, SeaBank), e-wallets (GCash, Maya), and cash, then split any account into goal-based Savings Pockets.',
    tip: 'Spendable cash stays separate from pocketed savings.',
    actionLabel: 'Add an Account',
    actionType: 'add-account',
    pausesTourOnAction: true,
    icon: Wallet,
  },
  {
    id: 'budget',
    tab: 'budget',
    desktopSelector: '[data-tour="nav-budget"]',
    mobileSelector: '[data-tour="mobile-nav-more"]',
    title: 'Monthly Budget & Pace',
    buttonLabel: 'Budget',
    body: 'Set a savings-first monthly goal and monitor category allowances against a live month-pace marker so you catch overspending early.',
    tip: 'Tap any category card to adjust its monthly limit anytime.',
    icon: SlidersHorizontal,
  },
  {
    id: 'transactions',
    tab: 'transactions',
    desktopSelector: '[data-tour="nav-transactions"]',
    mobileSelector: '[data-tour="mobile-nav-transactions"]',
    title: 'Transactions & Calendar',
    buttonLabel: 'Transactions',
    body: 'Browse your day-grouped ledger, switch to the monthly cashflow calendar, or filter by account, category, #tag, and Together space.',
    tip: 'Tap any transaction row to edit details or delete with instant undo.',
    icon: ArrowLeftRight,
  },
  {
    id: 'privacy',
    desktopSelector: '[data-tour="privacy-toggle"]',
    mobileSelector: '[data-tour="mobile-privacy-toggle"]',
    title: 'Privacy Mode',
    buttonLabel: 'Hide Balances',
    body: 'Checking your money in public? Tap this eye button to mask every balance and chart total as ••••• in one tap.',
    tip: 'Tap "Test Privacy Mode" below to see your numbers hide and reveal live.',
    shortcut: 'H',
    actionLabel: 'Test Privacy Mode',
    actionType: 'toggle-privacy',
    pausesTourOnAction: false,
    icon: Eye,
  },
  {
    id: 'track-more',
    tab: 'overview',
    desktopSelector: '[data-tour="track-more"]',
    mobileSelector: '[data-tour="mobile-nav-more"]',
    title: 'Track More & Quick Jump',
    buttonLabel: 'Track More',
    body: 'Keep your sidebar calm. Enable Credit Cards, Loans & OLA Payoff, Insurance, or Forex Lots only when you need them, or press ⌘K to jump anywhere.',
    tip: 'Hiding a module never deletes your saved data if you turn it back on later.',
    shortcut: '⌘K',
    actionLabel: 'Open Track More',
    actionType: 'track-more',
    pausesTourOnAction: true,
    icon: Plus,
  },
  {
    id: 'theme',
    tab: 'settings',
    desktopSelector: '[data-tour="theme-toggle"]',
    mobileSelector: '[data-tour="mobile-theme-toggle"]',
    title: 'Together, Settings & Theme',
    buttonLabel: 'Appearance & Settings',
    body: 'Create or join shared Together spaces with a partner, change your base currency or name, export backups, and switch between light and dark mode.',
    tip: 'You can replay this tour or jump to any step anytime under Settings → Tutorial.',
    actionLabel: 'Switch Theme',
    actionType: 'toggle-theme',
    pausesTourOnAction: false,
    icon: Moon,
  },
];
