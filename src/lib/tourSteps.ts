import {
  ArrowLeftRight,
  Clock,
  Compass,
  Moon,
  Plus,
  Sparkles,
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
    title: 'Safe to Spend',
    buttonLabel: 'Safe to Spend',
    body: 'See what you can spend today without touching upcoming bills before payday. Ready Cash tracks your liquid wallets, while Safe to Spend subtracts bills due soon.',
    tip: 'Tap Ready Cash or Net Worth at the top of this card to switch views anytime.',
    icon: Sparkles,
  },
  {
    id: 'quick-entry',
    tab: 'overview',
    desktopSelector: '[data-tour="quick-entry"]',
    mobileSelector: '[data-tour="mobile-quick-entry"]',
    title: 'Fast Entry & Add Another',
    buttonLabel: 'Fast Entry',
    body: 'Type "485 GrabFood" or quick math like "120+45", then tap Save. Open More options to toggle Add another for logging receipts back-to-back, tag QR / Card / Transfer, or attach a receipt photo.',
    tip: 'Add another keeps New Entry open after saving so you can clear a stack of receipts fast.',
    shortcut: 'N',
    actionLabel: 'Try New Entry',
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
    buttonLabel: '1-Tap Routines',
    body: 'Bundle repeat trips like Beep + ride or your daily coffee run into a single tap—even across multiple wallets or legs.',
    tip: 'Tap Manage to customize your routines anytime. Every 1-tap log includes instant Undo.',
    icon: Zap,
  },
  {
    id: 'activity',
    tab: 'transactions',
    desktopSelector: '[data-activity-kpi-bar]',
    mobileSelector: '[data-activity-kpi-bar]',
    title: 'Tap vs. Swipe on Activity',
    buttonLabel: 'Activity',
    body: 'Tap any transaction row on Home, Activity, or a Wallet to open the full receipt and breakdown. Swipe left on a row whenever you want to Edit or Delete fast.',
    tip: 'Search works across merchants, #tags, notes, wallets, and payment labels like QR or Card.',
    icon: ArrowLeftRight,
  },
  {
    id: 'work-hrs',
    tab: 'overview',
    desktopSelector: '[data-overview-recent-activity]',
    mobileSelector: '[data-overview-recent-activity]',
    title: 'Work hrs Mode',
    buttonLabel: 'Work hrs',
    body: 'Turn on Work hrs inside New Entry → More options to see what a purchase actually costs in hours of your time based on your monthly income.',
    tip: 'Enter your monthly take-home and work hours once—Stakd converts amounts automatically.',
    icon: Clock,
  },
  {
    id: 'wallets',
    tab: 'accounts',
    desktopSelector: '[data-wallets-check-balance-btn]',
    mobileSelector: '[data-wallets-check-balance-btn]',
    title: 'Wallets & Check Balance',
    buttonLabel: 'Wallets',
    body: 'Track banks, e-wallets, cash, and Savings Pockets in one place. Tap any wallet for its stats and history, or use Check balance to match real balances in seconds.',
    tip: 'Balance updates adjust your wallet cleanly without skewing your spending totals.',
    actionLabel: 'Add a Wallet',
    actionType: 'add-account',
    pausesTourOnAction: true,
    icon: Wallet,
  },
  {
    id: 'more-tools',
    tab: 'overview',
    desktopSelector: '[data-sidebar-manage-modules-btn]',
    mobileSelector: '[data-tour="mobile-nav-more"]',
    title: 'More (Plan & Track More)',
    buttonLabel: 'More Hub',
    body: 'Find Budgets, Goals, Bills & Routines, To Collect, and Stats in one hub—plus opt-in Track More modules like Credit Cards, Portfolio, Loans, and Insurance.',
    tip: 'Turn on only the extra modules you actually use so Stakd stays clean and uncluttered.',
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
    title: 'Personalize & Replay Anytime',
    buttonLabel: 'Settings',
    body: 'Switch Dark or Light Mode, choose Blue & Coral or Red & Green cashflow colors, set your payday schedule, and export backups anytime.',
    tip: 'Replay this walkthrough whenever you want under Settings → Tutorial.',
    actionLabel: 'Switch Theme',
    actionType: 'toggle-theme',
    pausesTourOnAction: false,
    icon: Moon,
  },
];
