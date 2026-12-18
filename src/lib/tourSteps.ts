import {
  ArrowLeftRight,
  Compass,
  Moon,
  Plus,
  Sparkles,
  Users,
  Wallet,
  Zap,
  type AppIcon,
} from '../components/icons';
import type {NavTab} from '../types/finance';

export type TourActionType =
  | 'quick-entry'
  | 'add-account'
  | 'track-more'
  | 'toggle-privacy'
  | 'toggle-theme'
  | 'open-notifications';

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
    id: 'safe-to-spend',
    tab: 'overview',
    desktopSelector: '[data-overview-hero-card]',
    mobileSelector: '[data-overview-hero-card]',
    title: 'Welcome & Safe to Spend',
    buttonLabel: 'Home Hero',
    body: 'Ready Cash shows what you can spend today, while Safe to Spend sets aside upcoming bills until your next payday.',
    tip: 'Switch between Ready Cash and Net Worth right at the top of this card anytime.',
    icon: Sparkles,
  },
  {
    id: 'quick-entry',
    tab: 'overview',
    desktopSelector: '[data-tour="quick-entry"]',
    mobileSelector: '[data-tour="mobile-quick-entry"]',
    title: 'Zero-Scroll + Quick Entry',
    buttonLabel: 'Log Entry',
    body: 'Type naturally like "245 coffee" or "145+85 lunch", pick a 1-tap category, add # tags at the top, and tap Save right beside your wallet.',
    tip: 'Open More options only when you need date, time, notes, payment method, or cashback.',
    shortcut: 'N',
    actionLabel: 'Try Log Entry',
    actionType: 'quick-entry',
    pausesTourOnAction: true,
    icon: Plus,
  },
  {
    id: 'routines',
    tab: 'overview',
    desktopSelector: '[data-tour="overview-routines-desktop"]',
    mobileSelector: '[data-tour="overview-routines-mobile"]',
    title: '1-Tap Routines',
    buttonLabel: 'Routines',
    body: 'Log everyday habits like your commute, coffee run, or gym pass in a single tap—even multi-leg trips.',
    tip: 'Select Manage to customize routines anytime, and every run supports instant Undo.',
    icon: Zap,
  },
  {
    id: 'wallets',
    tab: 'accounts',
    desktopSelector: '[data-wallets-check-balance-btn]',
    mobileSelector: '[data-wallets-check-balance-btn]',
    title: 'Wallets, Check Balance & Net Worth',
    buttonLabel: 'Wallets',
    body: 'Keep your banks, e-wallets, cash, and Savings Pockets in one view. Use Check balance to match real balances fast or switch to Net Worth at the top.',
    tip: 'Tap any wallet card to expand its Savings Pockets or edit details.',
    actionLabel: 'Add a Wallet',
    actionType: 'add-account',
    pausesTourOnAction: true,
    icon: Wallet,
  },
  {
    id: 'activity',
    tab: 'transactions',
    desktopSelector: '[data-activity-kpi-bar]',
    mobileSelector: '[data-activity-kpi-bar]',
    title: 'Activity, Calendar & Filters',
    buttonLabel: 'Activity',
    body: 'Track net flow, search or filter transactions, and inspect daily totals on the calendar.',
    tip: 'Select ⋮ on any transaction row (on Home or Activity) to edit, duplicate, or delete it.',
    icon: ArrowLeftRight,
  },
  {
    id: 'spaces',
    tab: 'overview',
    desktopSelector: '[data-tour="desktop-space-switcher"]',
    mobileSelector: '[data-tour="mobile-space-switcher"]',
    title: 'Shared Spaces',
    buttonLabel: 'Spaces',
    body: 'Switch between Personal (Just Me) and shared spaces with a partner, household, or trip group.',
    tip: 'Your personal wallets stay private even when you join a shared space.',
    icon: Users,
  },
  {
    id: 'more-tools',
    tab: 'overview',
    desktopSelector: '[data-sidebar-manage-modules-btn]',
    mobileSelector: '[data-tour="mobile-nav-more"]',
    title: 'More (Plan & Tools)',
    buttonLabel: 'More Hub',
    body: 'Open Budget, Goals, Bills & Routines, Owed to You, Insights, and opt-in Track More modules like Portfolio, Credit Cards, Loans, and Insurance.',
    tip: 'Tap More on mobile for a full-screen hub of your planning tools, and tap Customize to pick extra modules.',
    actionLabel: 'Open Track More',
    actionType: 'track-more',
    pausesTourOnAction: true,
    icon: Compass,
  },
  {
    id: 'settings-replay',
    tab: 'settings',
    desktopSelector: '[data-tour="nav-settings"]',
    mobileSelector: '[data-tour="settings-tabs"]',
    title: 'Settings & Replay Anytime',
    buttonLabel: 'Settings',
    body: 'Switch Light or Dark Mode, pick Blue & Coral or Red & Green cashflow colors, set your payday schedule, and export backups.',
    tip: 'Replay this walkthrough anytime under Settings → Tutorial.',
    actionLabel: 'Switch Theme',
    actionType: 'toggle-theme',
    pausesTourOnAction: false,
    icon: Moon,
  },
];
