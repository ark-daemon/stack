import {
  ArrowLeftRight,
  Bell,
  Eye,
  Moon,
  Plus,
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
  | 'open-notifications'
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
    title: 'Fast Entry & Cashback',
    buttonLabel: 'New Entry',
    body: 'Tap the lilac + button to log expenses, income, or transfers with the built-in keypad, searchable category dropdown (+ inline new category), exact time, and instant cashback rebates.',
    tip: 'Use Today/Yest chips, see your live before-and-after balance, or swipe down to close.',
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
    title: 'Accounts: List & Cards',
    buttonLabel: 'Accounts',
    body: 'Track banks (BPI, GoTyme, MariBank, SeaBank), e-wallets (GCash, Maya), and cash in compact List or visual Cards view, with separate Savings Pockets.',
    tip: 'Tap the eye icon right next to your total balance anytime to mask amounts silently.',
    actionLabel: 'Add an Account',
    actionType: 'add-account',
    pausesTourOnAction: true,
    icon: Wallet,
  },
  {
    id: 'transactions',
    tab: 'transactions',
    desktopSelector: '[data-tour="nav-transactions"]',
    mobileSelector: '[data-tour="mobile-nav-transactions"]',
    title: 'Today Ledger & Details',
    buttonLabel: 'Ledger',
    body: 'Opens on Today by default with 7 Days, Month, and All filters, List or Cards view, exact timestamps, cashback badges, and split red (−) & green (+) daily totals.',
    tip: 'Tap any entry to read full details and notes first, or delete/duplicate with 1-tap Undo.',
    icon: ArrowLeftRight,
  },
  {
    id: 'privacy',
    tab: 'portfolio',
    desktopSelector: '[data-tour="networth-privacy-toggle"]',
    mobileSelector: '[data-tour="networth-privacy-toggle"]',
    title: 'Net Worth & Silent Privacy',
    buttonLabel: 'Net Worth & Privacy',
    body: 'View your net worth over 1W, 1M, 3M, 6M, YTD, 1Y, or All time. Tap the eye button right inside Net Worth (or Home) to hide balances without a noisy popup.',
    tip: 'Tap "Test Privacy Mode" below to mask and reveal your numbers live.',
    shortcut: 'H',
    actionLabel: 'Test Privacy Mode',
    actionType: 'toggle-privacy',
    pausesTourOnAction: false,
    icon: Eye,
  },
  {
    id: 'notifications',
    tab: 'overview',
    desktopSelector: '[data-tour="notifications-bell"]',
    mobileSelector: '[data-tour="mobile-notifications-bell"]',
    title: 'Alerts & Outside-App Push',
    buttonLabel: 'Notifications',
    body: 'Check bills due soon, twice-monthly loan dates, low balances, budget alerts, and auto-deducted bills with 1-tap Mark Paid or Undo.',
    tip: 'Enable Device Push Alerts in Settings (or after Add to Home Screen on iPhone) to get lock-screen reminders.',
    actionLabel: 'Open Alerts',
    actionType: 'open-notifications',
    pausesTourOnAction: true,
    icon: Bell,
  },
  {
    id: 'track-more',
    tab: 'overview',
    desktopSelector: '[data-tour="track-more"]',
    mobileSelector: '[data-tour="mobile-nav-more"]',
    title: 'More Tools, Recurring & Loans',
    buttonLabel: 'More & Modules',
    body: 'Open Budgets, Goals, Categories (Parent → Subcategories), Recurring (Auto-deduct or Manual mark with End Conditions), Credit Cards, and 1× or 2×/month Loans.',
    tip: 'Hiding an optional module keeps navigation calm and never deletes your saved records.',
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
    title: 'Spaces, Compact Settings & Theme',
    buttonLabel: 'Spaces & Settings',
    body: 'Switch between Mine and shared Spaces at the top bar, customize alerts and date-range CSV exports inside collapsible Settings, or switch Light and Dark purple themes.',
    tip: 'Replay this tour or jump to any step anytime under Settings → Tutorial.',
    actionLabel: 'Switch Theme',
    actionType: 'toggle-theme',
    pausesTourOnAction: false,
    icon: Moon,
  },
];
