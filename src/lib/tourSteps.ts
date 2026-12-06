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
    title: 'Log Entry in 3 Seconds',
    buttonLabel: 'Log Entry',
    body: 'Tap the lilac + button to type naturally (like "245 pickup coffee gotyme" or "baht 105 snacks"), use inline math, get automatic category suggestions, and trigger 1-Tap Routines.',
    tip: 'Swipe down on mobile sheets to dismiss, or tap Today/Yest chips to backdate quickly.',
    shortcut: 'N',
    actionLabel: 'Try Log Entry',
    actionType: 'quick-entry',
    pausesTourOnAction: true,
    icon: Sparkles,
  },
  {
    id: 'accounts',
    tab: 'accounts',
    desktopSelector: '[data-tour="nav-accounts"]',
    mobileSelector: '[data-tour="mobile-nav-accounts"]',
    title: 'Wallets & Savings Pockets',
    buttonLabel: 'Wallets',
    body: 'Track PH and global banks, e-wallets, and cash in List or Cards view with Compact or Comfortable density, plus separate Savings Pockets inside any account.',
    tip: 'Switch between Accounts and Net Worth right at the top of Wallets.',
    actionLabel: 'Add a Wallet',
    actionType: 'add-account',
    pausesTourOnAction: true,
    icon: Wallet,
  },
  {
    id: 'transactions',
    tab: 'transactions',
    desktopSelector: '[data-tour="nav-transactions"]',
    mobileSelector: '[data-tour="mobile-nav-transactions"]',
    title: 'Activity & Cashflow Calendar',
    buttonLabel: 'Activity',
    body: 'Browse entries grouped strictly by day with a spacious Cashflow Calendar, inline #tags, Note previews, and a Details-first drawer with 1-tap Undo on delete.',
    tip: 'Tap the Note icon on any row to peek at the memo without leaving the list.',
    icon: ArrowLeftRight,
  },
  {
    id: 'privacy',
    tab: 'portfolio',
    desktopSelector: '[data-tour="networth-privacy-toggle"]',
    mobileSelector: '[data-tour="networth-privacy-toggle"]',
    title: 'Net Worth & Global Privacy Eye',
    buttonLabel: 'Net Worth & Privacy',
    body: 'Review Liquid, Marketable, and Locked wealth across 1W to All time. Tap the eye icon in the top bar anytime to mask every balance as •••• while commuting.',
    tip: 'Press H on desktop or tap the eye icon to toggle Privacy Mode silently.',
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
    title: 'Alerts & Bill Reminders',
    buttonLabel: 'Notifications',
    body: 'Stay ahead of recurring bills due this cutoff, twice-monthly loan dates, low balances, budget alerts, and auto-deducted entries with 1-tap Mark Paid or Undo.',
    tip: 'Enable Device Alerts in Settings to get lock-screen reminders on your phone.',
    actionLabel: 'Open Alerts',
    actionType: 'open-notifications',
    pausesTourOnAction: true,
    icon: Bell,
  },
  {
    id: 'track-more',
    tab: 'overview',
    desktopSelector: '[data-sidebar-manage-modules-btn]',
    mobileSelector: '[data-tour="mobile-nav-more"]',
    title: 'Plan & Tools + Track More',
    buttonLabel: 'Tools & Modules',
    body: 'Jump to Budget, Goals, Owed to You, Insights, and Categories in one click from the desktop sidebar (or the mobile More hub), and toggle optional modules like Portfolio, Credit Cards, Loans & OLA, Insurance, or Forex.',
    tip: 'Use Customize in the desktop sidebar to hide or reorder Plan & Tools links anytime.',
    actionLabel: 'Open Track More',
    actionType: 'track-more',
    pausesTourOnAction: true,
    icon: Plus,
  },
  {
    id: 'theme',
    tab: 'settings',
    desktopSelector: '[data-tour="nav-settings"]',
    mobileSelector: '[data-tour="mobile-nav-more"]',
    title: 'Spaces, Date Formats & Customization',
    buttonLabel: 'Settings & Theme',
    body: 'Switch back to Personal (Just Me) or manage expiring shared space invite links, pick a custom accent color or Date Format, and export date-range CSV or JSON backups.',
    tip: 'Replay this tour or browse visual guides anytime under Settings → Tutorial.',
    actionLabel: 'Switch Theme',
    actionType: 'toggle-theme',
    pausesTourOnAction: false,
    icon: Moon,
  },
];
