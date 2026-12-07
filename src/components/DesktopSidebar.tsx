import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Banknote,
  BarChart3,
  Bell,
  ChevronDown,
  CreditCard,
  Eye,
  EyeOff,
  Globe2,
  Home,
  Landmark,
  Moon,
  Plus,
  Repeat,
  RotateCcw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Tag,
  Target,
  TrendingUp,
  User,
  Users,
  Wallet,
  type AppIcon,
} from './icons';
import {StakdMark} from './StakdMark';
import {FloatingPopover} from './FloatingPopover';
import {useFinanceActions, useFinanceLedger, usePrivacyMode} from '../context/FinanceContext';
import {useNotificationAlertCount} from '../lib/notificationAlerts';
import {triggerHaptic} from '../lib/haptics';
import type {NavTab, TogetherSpace, TrackModuleKey} from '../types/finance';

export type SidebarToolKey = 'budget' | 'goals' | 'receivables' | 'insights' | 'categories';

interface SidebarToolMeta {
  key: SidebarToolKey;
  label: string;
  icon: AppIcon;
}

const DEFAULT_SIDEBAR_TOOLS: SidebarToolMeta[] = [
  {key: 'budget', label: 'Budget', icon: SlidersHorizontal},
  {key: 'goals', label: 'Goals', icon: Target},
  {key: 'receivables', label: 'Owed to You', icon: Banknote},
  {key: 'insights', label: 'Insights', icon: BarChart3},
  {key: 'categories', label: 'Categories', icon: Tag},
];

const DEFAULT_TOOL_ORDER: SidebarToolKey[] = DEFAULT_SIDEBAR_TOOLS.map((t) => t.key);
const VALID_TOOL_KEYS = new Set<string>(DEFAULT_TOOL_ORDER);
export const DESKTOP_SIDEBAR_PREFS_KEY = 'stakd_desktop_sidebar_prefs_v1';

interface SidebarPrefs {
  order: SidebarToolKey[];
  hidden: SidebarToolKey[];
}

const MODULE_META: Record<TrackModuleKey, {label: string; icon: AppIcon}> = {
  investments: {label: 'Portfolio', icon: TrendingUp},
  credit_cards: {label: 'Credit Cards', icon: CreditCard},
  loans: {label: 'Loans & OLA', icon: Landmark},
  insurance: {label: 'Insurance', icon: ShieldCheck},
  forex: {label: 'Forex', icon: Globe2},
};

function readSidebarPrefs(): SidebarPrefs {
  if (typeof window === 'undefined') {
    return {order: [...DEFAULT_TOOL_ORDER], hidden: []};
  }
  try {
    const raw = window.localStorage.getItem(DESKTOP_SIDEBAR_PREFS_KEY);
    if (!raw) return {order: [...DEFAULT_TOOL_ORDER], hidden: []};
    const parsed = JSON.parse(raw) as {order?: unknown; hidden?: unknown};
    const seen = new Set<SidebarToolKey>();
    const order: SidebarToolKey[] = [];
    if (Array.isArray(parsed.order)) {
      for (const item of parsed.order) {
        if (typeof item === 'string' && VALID_TOOL_KEYS.has(item) && !seen.has(item as SidebarToolKey)) {
          seen.add(item as SidebarToolKey);
          order.push(item as SidebarToolKey);
        }
      }
    }
    for (const fallbackKey of DEFAULT_TOOL_ORDER) {
      if (!seen.has(fallbackKey)) {
        seen.add(fallbackKey);
        order.push(fallbackKey);
      }
    }
    const hidden: SidebarToolKey[] = [];
    if (Array.isArray(parsed.hidden)) {
      for (const item of parsed.hidden) {
        if (typeof item === 'string' && VALID_TOOL_KEYS.has(item) && !hidden.includes(item as SidebarToolKey)) {
          hidden.push(item as SidebarToolKey);
        }
      }
    }
    return {order, hidden};
  } catch {
    return {order: [...DEFAULT_TOOL_ORDER], hidden: []};
  }
}

export interface DesktopSidebarProps {
  activeTab: NavTab;
  isWalletsTabActive: boolean;
  togetherSpace: TogetherSpace | null;
  theme: 'light' | 'dark';
  activeModules: TrackModuleKey[];
  onNavigate: (tab: NavTab) => void;
  onPrefetchTab?: (tab: NavTab) => void;
  onOpenQuickEntry: () => void;
  onOpenSpaceSwitcher: () => void;
  onOpenNotifications: () => void;
  onToggleTheme: () => void;
  onOpenTrackMore: () => void;
}

const SidebarPrivacyToggle: React.FC = React.memo(() => {
  const {privacyMode, togglePrivacyMode} = usePrivacyMode();
  return (
    <button
      type="button"
      data-tour="privacy-toggle"
      onClick={() => {
        triggerHaptic('selection');
        void togglePrivacyMode();
      }}
      aria-label={privacyMode ? 'Show balances' : 'Hide balances'}
      title={privacyMode ? 'Show balances (H)' : 'Hide balances (H)'}
      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#514E66] dark:text-[#B4AFCC] hover:bg-[#F3F2F8] dark:hover:bg-white/[0.08] hover:text-[#141224] dark:hover:text-white transition-colors"
    >
      {privacyMode ? (
        <EyeOff className="h-[17px] w-[17px]" />
      ) : (
        <Eye className="h-[17px] w-[17px]" />
      )}
    </button>
  );
});

const SidebarNotificationBell: React.FC<{onOpenNotifications: () => void}> = React.memo(
  ({onOpenNotifications}) => {
    const notificationAlertCount = useNotificationAlertCount();
    return (
      <button
        type="button"
        data-tour="notifications-bell"
        onClick={() => {
          triggerHaptic('selection');
          onOpenNotifications();
        }}
        aria-label="Open notifications"
        title="Notifications"
        className="relative inline-flex h-8 w-8 items-center justify-center rounded-full text-[#514E66] dark:text-[#B4AFCC] hover:bg-[#F3F2F8] dark:hover:bg-white/[0.08] hover:text-[#141224] dark:hover:text-white transition-colors"
      >
        <Bell className="h-[17px] w-[17px]" />
        {notificationAlertCount > 0 && (
          <span className="absolute top-0.5 right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C84050] px-1 text-[9px] font-bold tabular-nums text-white ring-2 ring-white dark:ring-[#14121F]">
            {notificationAlertCount > 9 ? '9+' : notificationAlertCount}
          </span>
        )}
      </button>
    );
  }
);

const SidebarDueSoonBadge: React.FC = React.memo(() => {
  const {recurringItems} = useFinanceLedger();
  const count = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() + 3);
    const cutoffISO = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(
      cutoff.getDate()
    ).padStart(2, '0')}`;
    let total = 0;
    for (const item of recurringItems) {
      if (item.status === 'active' && item.nextDueDate <= cutoffISO) total += 1;
    }
    return total;
  }, [recurringItems]);
  if (count <= 0) return null;
  return (
    <span className="inline-flex h-4.5 min-w-[18px] shrink-0 items-center justify-center rounded-full bg-[#FCEEEF] dark:bg-[#3A1E24] px-1.5 text-[10px] font-bold tabular-nums text-[#C84050] dark:text-[#F87D8A]">
      {count}
    </span>
  );
});

const SidebarOpenReceivablesBadge: React.FC = React.memo(() => {
  const {receivables} = useFinanceLedger();
  const count = useMemo(() => {
    let total = 0;
    for (const r of receivables) {
      if (r.status === 'open') total += 1;
    }
    return total;
  }, [receivables]);
  if (count <= 0) return null;
  return (
    <span className="inline-flex h-4.5 min-w-[18px] shrink-0 items-center justify-center rounded-full bg-[#E9F7F1] dark:bg-[#143428] px-1.5 text-[10px] font-bold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
      {count}
    </span>
  );
});

export const DesktopSidebar: React.FC<DesktopSidebarProps> = React.memo(({
  activeTab,
  isWalletsTabActive,
  togetherSpace,
  theme,
  activeModules,
  onNavigate,
  onPrefetchTab,
  onOpenQuickEntry,
  onOpenSpaceSwitcher,
  onOpenNotifications,
  onToggleTheme,
  onOpenTrackMore,
}) => {
  const [prefs, setPrefs] = useState<SidebarPrefs>(readSidebarPrefs);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const customizeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(DESKTOP_SIDEBAR_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage quota errors
    }
  }, [prefs]);

  const toolMetaMap = useMemo(() => {
    const map = new Map<SidebarToolKey, SidebarToolMeta>();
    for (const item of DEFAULT_SIDEBAR_TOOLS) map.set(item.key, item);
    return map;
  }, []);

  const orderedTools = useMemo(
    () => prefs.order.map((k) => toolMetaMap.get(k)!).filter(Boolean),
    [prefs.order, toolMetaMap]
  );

  const hiddenSet = useMemo(() => new Set<SidebarToolKey>(prefs.hidden), [prefs.hidden]);

  const visibleTools = useMemo(
    () => orderedTools.filter((item) => !hiddenSet.has(item.key)),
    [orderedTools, hiddenSet]
  );

  const isCustomized = useMemo(() => {
    if (prefs.hidden.length > 0) return true;
    return prefs.order.some((k, idx) => k !== DEFAULT_TOOL_ORDER[idx]);
  }, [prefs]);

  const toggleToolVisibility = useCallback((key: SidebarToolKey) => {
    triggerHaptic('selection');
    setPrefs((prev) => {
      const exists = prev.hidden.includes(key);
      return {
        ...prev,
        hidden: exists ? prev.hidden.filter((k) => k !== key) : [...prev.hidden, key],
      };
    });
  }, []);

  const moveTool = useCallback((key: SidebarToolKey, direction: -1 | 1) => {
    triggerHaptic('selection');
    setPrefs((prev) => {
      const idx = prev.order.indexOf(key);
      const target = idx + direction;
      if (idx < 0 || target < 0 || target >= prev.order.length) return prev;
      const nextOrder = [...prev.order];
      const [moved] = nextOrder.splice(idx, 1);
      nextOrder.splice(target, 0, moved);
      return {...prev, order: nextOrder};
    });
  }, []);

  const resetPrefs = useCallback(() => {
    triggerHaptic('selection');
    setPrefs({order: [...DEFAULT_TOOL_ORDER], hidden: []});
  }, []);

  const coreItems: {
    id: string;
    label: string;
    tab: NavTab;
    icon: AppIcon;
    active: boolean;
    hasDueBadge?: boolean;
  }[] = [
    {id: 'overview', label: 'Overview', tab: 'overview', icon: Home, active: activeTab === 'overview'},
    {id: 'wallets', label: 'Wallets', tab: 'accounts', icon: Wallet, active: isWalletsTabActive},
    {id: 'activity', label: 'Activity', tab: 'transactions', icon: ArrowLeftRight, active: activeTab === 'transactions'},
    {
      id: 'bills',
      label: 'Bills & Routines',
      tab: 'recurring',
      icon: Repeat,
      active: activeTab === 'recurring',
      hasDueBadge: true,
    },
  ];

  const navItemClass = (active: boolean) =>
    `no-press w-full min-h-[38px] flex items-center justify-between gap-2 rounded-xl px-2.5 text-[13px] font-medium transition-colors duration-120 ${
      active
        ? 'bg-accent text-brand-ink'
        : 'text-[#4A4858] dark:text-[#B4AFCC] hover:bg-[#F4F3FB] dark:hover:bg-white/[0.06] hover:text-[#1E1D26] dark:hover:text-[#F3F2FA]'
    }`;

  return (
    <aside
      aria-label="Desktop navigation"
      data-desktop-sidebar
      className="hidden lg:flex lg:flex-col fixed inset-y-0 left-0 z-30 w-[240px] shrink-0 bg-white dark:bg-[#14121F] border-r border-[#ECEBF5] dark:border-white/[0.08]"
    >
      {/* Top Section: Brand + Minimal Utility Icons + Space Switcher + Primary CTA */}
      <div className="shrink-0 px-3.5 pt-4 pb-3 space-y-2.5 border-b border-[#ECEBF5] dark:border-white/[0.06]">
        <div className="flex items-center justify-between gap-1.5 px-0.5">
          <button
            type="button"
            onClick={() => onNavigate('overview')}
            className="flex items-center gap-2 shrink-0 text-left rounded-xl focus-visible:outline-none"
          >
            <StakdMark className="h-7 w-7 shrink-0" />
            <span className="font-display text-[17px] font-semibold tracking-[-0.02em] text-[#1E1D26] dark:text-[#F2F1FA]">
              stakd
            </span>
          </button>

          {/* Minimal Utility Cluster: Privacy Eye + Notifications Bell (zero full-width top bar) */}
          <div className="flex items-center gap-0.5 shrink-0">
            <SidebarPrivacyToggle />
            <SidebarNotificationBell onOpenNotifications={onOpenNotifications} />
          </div>
        </div>

        {/* Scalable Space Switcher Pill */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic('selection');
            onOpenSpaceSwitcher();
          }}
          aria-label="Switch active space"
          title={togetherSpace ? togetherSpace.name : 'Personal (Just Me)'}
          className="w-full min-h-[36px] flex items-center justify-between gap-2 rounded-xl border border-[#ECEBF5] dark:border-white/[0.1] bg-[#F8F8FC] dark:bg-[#0F0D18] px-2.5 text-xs font-medium text-[#1E1D26] dark:text-[#E5E3F5] hover:border-brand-ink/40 transition-colors"
        >
          <span className="flex items-center gap-2 min-w-0">
            {togetherSpace ? (
              <Users className="h-3.5 w-3.5 shrink-0 text-brand-ink" />
            ) : (
              <User className="h-3.5 w-3.5 shrink-0 text-brand-ink" />
            )}
            <span className="truncate">
              {togetherSpace ? togetherSpace.name : 'Personal (Just Me)'}
            </span>
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
        </button>

        {/* Full-Width Soft Lilac Log Entry Pill CTA */}
        <button
          type="button"
          data-trigger="quick-entry"
          data-tour="quick-entry"
          onClick={onOpenQuickEntry}
          className="btn-primary w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold whitespace-nowrap"
        >
          <Plus className="h-4 w-4" weight="bold" />
          <span>Log Entry</span>
        </button>
      </div>

      {/* Scrollable Navigation Groups: Core · Plan & Tools · Track More */}
      <nav
        aria-label="Primary navigation"
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3.5 space-y-5"
      >
        {/* Group 1: Core */}
        <div className="space-y-0.5">
          <p className="px-2.5 pb-1 text-[11px] font-semibold text-[#76728C] dark:text-[#7E7998]">
            Core
          </p>
          {coreItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                data-tour={`nav-${item.tab}`}
                data-sidebar-nav={item.tab}
                onPointerEnter={() => onPrefetchTab?.(item.tab)}
                onClick={() => onNavigate(item.tab)}
                aria-current={item.active ? 'page' : undefined}
                className={navItemClass(item.active)}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`h-[17px] w-[17px] shrink-0 ${
                      item.active ? 'text-brand-ink' : 'text-[#6D6982] dark:text-[#8E89A8]'
                    }`}
                    weight={item.active ? 'fill' : 'regular'}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.hasDueBadge && <SidebarDueSoonBadge />}
              </button>
            );
          })}
        </div>

        {/* Group 2: Plan & Tools (with Customize popover for Hide & Reorder) */}
        <div className="space-y-0.5" data-sidebar-tools-group>
          <div className="flex items-center justify-between px-2.5 pb-1">
            <p className="text-[11px] font-semibold text-[#76728C] dark:text-[#7E7998]">
              Plan &amp; Tools
            </p>
            <button
              ref={customizeBtnRef}
              type="button"
              data-sidebar-customize-btn
              aria-expanded={customizeOpen}
              onClick={() => {
                triggerHaptic('selection');
                setCustomizeOpen((v) => !v);
              }}
              className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#76728C] dark:text-[#8E89A8] hover:text-brand-ink dark:hover:text-[#D4D4FC] hover:bg-[#F3F2F8] dark:hover:bg-white/[0.06] transition-colors"
            >
              Customize
            </button>
          </div>

          {visibleTools.length > 0 ? (
            visibleTools.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  data-sidebar-nav={item.key}
                  onPointerEnter={() => onPrefetchTab?.(item.key)}
                  onClick={() => onNavigate(item.key)}
                  aria-current={active ? 'page' : undefined}
                  className={navItemClass(active)}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`h-[17px] w-[17px] shrink-0 ${
                        active ? 'text-brand-ink' : 'text-[#6D6982] dark:text-[#8E89A8]'
                      }`}
                      weight={active ? 'fill' : 'regular'}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.key === 'receivables' && <SidebarOpenReceivablesBadge />}
                </button>
              );
            })
          ) : (
            <button
              type="button"
              onClick={() => setCustomizeOpen(true)}
              className="w-full rounded-xl border border-dashed border-[#D8D4EA] dark:border-white/[0.12] px-3 py-2 text-left text-xs text-[#76728C] dark:text-[#8E89A8] hover:border-brand-ink/40 hover:text-brand-ink transition-colors"
            >
              All tools hidden · Customize
            </button>
          )}
        </div>

        {/* Group 3: Track More (Dynamic Enabled Modules + Manage) */}
        <div className="space-y-0.5" data-sidebar-modules-group>
          <div className="flex items-center justify-between px-2.5 pb-1">
            <p className="text-[11px] font-semibold text-[#76728C] dark:text-[#7E7998]">
              Track More
            </p>
            <button
              type="button"
              data-sidebar-manage-modules-btn
              onClick={() => {
                triggerHaptic('selection');
                onOpenTrackMore();
              }}
              className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#76728C] dark:text-[#8E89A8] hover:text-brand-ink dark:hover:text-[#D4D4FC] hover:bg-[#F3F2F8] dark:hover:bg-white/[0.06] transition-colors"
            >
              Manage
            </button>
          </div>

          {activeModules.length > 0 ? (
            activeModules.map((modKey) => {
              const meta = MODULE_META[modKey];
              const Icon = meta.icon;
              const active = activeTab === modKey;
              return (
                <button
                  key={modKey}
                  type="button"
                  data-sidebar-nav={modKey}
                  onPointerEnter={() => onPrefetchTab?.(modKey)}
                  onClick={() => onNavigate(modKey)}
                  aria-current={active ? 'page' : undefined}
                  className={navItemClass(active)}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`h-[17px] w-[17px] shrink-0 ${
                        active ? 'text-brand-ink' : 'text-[#6D6982] dark:text-[#8E89A8]'
                      }`}
                      weight={active ? 'fill' : 'regular'}
                    />
                    <span className="truncate">{meta.label}</span>
                  </span>
                </button>
              );
            })
          ) : (
            <button
              type="button"
              onClick={onOpenTrackMore}
              className="w-full min-h-[36px] flex items-center gap-2 rounded-xl border border-dashed border-[#D8D4EA] dark:border-white/[0.12] px-2.5 text-xs font-medium text-[#514E66] dark:text-[#A39EB8] hover:border-brand-ink/40 hover:text-brand-ink transition-colors"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Enable modules</span>
            </button>
          )}
        </div>
      </nav>

      {/* Sticky Footer: Dark Mode + Settings */}
      <div className="shrink-0 p-3 border-t border-[#15102A]/[0.06] dark:border-white/[0.07] bg-white dark:bg-[#14121F]">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-sidebar-theme-btn
            onClick={onToggleTheme}
            className="min-h-[38px] flex items-center justify-center gap-1.5 rounded-xl bg-[#F5F4FA] dark:bg-[#0F0D18] border border-[#15102A]/[0.05] dark:border-white/[0.06] px-2.5 text-xs font-medium text-[#34364A] dark:text-[#D9D6EC] hover:bg-[#ECEAF6] dark:hover:bg-[#1C192B] transition-colors whitespace-nowrap"
          >
            {theme === 'dark' ? (
              <Sun className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Moon className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{theme === 'dark' ? 'Light' : 'Dark Mode'}</span>
          </button>

          <button
            type="button"
            data-tour="nav-settings"
            data-sidebar-nav="settings"
            onPointerEnter={() => onPrefetchTab?.('settings')}
            onClick={() => onNavigate('settings')}
            aria-current={activeTab === 'settings' ? 'page' : undefined}
            className={`min-h-[38px] flex items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'settings'
                ? 'bg-accent text-brand-ink font-semibold border border-brand-ink/20'
                : 'bg-[#F5F4FA] dark:bg-[#0F0D18] border border-[#15102A]/[0.05] dark:border-white/[0.06] text-[#34364A] dark:text-[#D9D6EC] hover:bg-[#ECEAF6] dark:hover:bg-[#1C192B]'
            }`}
          >
            <Settings
              className="h-3.5 w-3.5 shrink-0"
              weight={activeTab === 'settings' ? 'fill' : 'regular'}
            />
            <span>Settings</span>
          </button>
        </div>
      </div>

      {/* Customize Sidebar Popover (Hide & Reorder Plan & Tools) */}
      <FloatingPopover
        open={customizeOpen}
        anchorRef={customizeBtnRef}
        onClose={() => setCustomizeOpen(false)}
        align="left"
        minWidth={264}
        maxWidth={290}
      >
        <div data-sidebar-customize-popover className="p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#15102A]/[0.06] dark:border-white/[0.06]">
            <div>
              <p className="text-xs font-semibold text-[#141224] dark:text-[#F3F2FA]">
                Customize Plan &amp; Tools
              </p>
              <p className="text-[11px] text-[#76728C] dark:text-[#8E89A8]">
                Hide or reorder sidebar links
              </p>
            </div>
            {isCustomized && (
              <button
                type="button"
                data-sidebar-customize-reset
                onClick={resetPrefs}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-brand-ink hover:bg-accent/70 transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            )}
          </div>

          <div className="space-y-1">
            {orderedTools.map((item, idx) => {
              const Icon = item.icon;
              const isHidden = hiddenSet.has(item.key);
              return (
                <div
                  key={item.key}
                  data-customize-row={item.key}
                  className={`flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 transition-colors ${
                    isHidden
                      ? 'bg-[#F8F7FC]/60 dark:bg-white/[0.02] opacity-60'
                      : 'bg-[#F8F7FC] dark:bg-[#0F0D18]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-brand-ink" />
                    <span className="truncate text-xs font-medium text-[#141224] dark:text-[#F3F2FA]">
                      {item.label}
                    </span>
                  </span>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      data-move-up={item.key}
                      disabled={idx === 0}
                      onClick={() => moveTool(item.key, -1)}
                      aria-label={`Move ${item.label} up`}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-[#514E66] dark:text-[#9AA8B6] hover:bg-white dark:hover:bg-[#1C192B] disabled:opacity-30 transition-colors"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      data-move-down={item.key}
                      disabled={idx === orderedTools.length - 1}
                      onClick={() => moveTool(item.key, 1)}
                      aria-label={`Move ${item.label} down`}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-[#514E66] dark:text-[#9AA8B6] hover:bg-white dark:hover:bg-[#1C192B] disabled:opacity-30 transition-colors"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      data-toggle-visibility={item.key}
                      aria-pressed={!isHidden}
                      aria-label={isHidden ? `Show ${item.label}` : `Hide ${item.label}`}
                      onClick={() => toggleToolVisibility(item.key)}
                      className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                        isHidden
                          ? 'text-[#9A95B2] hover:text-brand-ink hover:bg-white dark:hover:bg-[#1C192B]'
                          : 'text-brand-ink bg-accent/70 hover:bg-accent'
                      }`}
                    >
                      {isHidden ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </FloatingPopover>
    </aside>
  );
});
