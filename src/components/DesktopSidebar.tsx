import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Banknote,
  BarChart3,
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
  Search,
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
import {Tooltip} from './Tooltip';
import {useFinanceLedger} from '../context/FinanceContext';
import {getInitials} from '../lib/format';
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
  userDisplayName: string;
  userSubtitle?: string;
  onNavigate: (tab: NavTab) => void;
  onPrefetchTab?: (tab: NavTab) => void;
  onPrefetchQuickEntry?: () => void;
  onOpenQuickEntry: () => void;
  onOpenSpaceSwitcher: () => void;
  onToggleTheme: () => void;
  onOpenTrackMore: () => void;
  onOpenCommandPalette?: () => void;
}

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
    <span className="inline-flex h-4.5 min-w-[18px] shrink-0 items-center justify-center rounded-full bg-cf-pos-soft px-1.5 text-[10px] font-bold tabular-nums text-cf-pos">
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
  userDisplayName,
  userSubtitle,
  onNavigate,
  onPrefetchTab,
  onPrefetchQuickEntry,
  onOpenQuickEntry,
  onOpenSpaceSwitcher,
  onToggleTheme,
  onOpenTrackMore,
  onOpenCommandPalette,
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
    `no-press w-full min-h-[38px] pointer-coarse:min-h-[42px] flex items-center justify-between gap-2 rounded-xl border px-2.5 text-[13px] font-medium ${
      active
        ? 'border-transparent bg-primary text-primary-foreground dark:bg-[#9B87F5]/[0.16] dark:text-[#D6CBFF] dark:border-[#C4B5FD]/30'
        : 'border-transparent text-[#4A4858] dark:text-[#B0AEB9] hover:bg-[#F4F3FB] dark:hover:bg-white/[0.05] hover:text-[#1E1D26] dark:hover:text-[#F4F4F6]'
    }`;

  return (
    <aside
      aria-label="Desktop navigation"
      data-desktop-sidebar
      className="hidden lg:flex lg:flex-col fixed inset-y-0 left-0 z-30 w-[240px] shrink-0 bg-white dark:bg-[var(--surface-card)] border-r border-[#ECEBF5] dark:border-[var(--border-subtle)]"
    >
      {/* Top Section: Brand + Space Switcher + Primary CTA */}
      <div className="shrink-0 px-3.5 pt-4 pb-3 space-y-2.5 border-b border-[rgba(23,21,46,0.08)] dark:border-white/[0.06]">
        <div className="flex items-center px-0.5">
          <button
            type="button"
            onClick={() => onNavigate('overview')}
            className="flex items-center gap-2.5 shrink-0 text-left rounded-xl focus-visible:outline-none"
          >
            <StakdMark className="h-7 w-7 shrink-0" />
            <span className="flex flex-col leading-none">
              <span className="font-display text-[17px] font-medium tracking-[-0.02em] text-[#1E1D26] dark:text-[#F4F4F6]">
                stakd
              </span>
              <span
                data-brand-beta-tag
                className="mt-0.5 text-[10px] font-medium lowercase tracking-[0.04em] text-[#7A778C] dark:text-[#8E8C9B]"
              >
                beta
              </span>
            </span>
          </button>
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
          className="w-full min-h-[36px] pointer-coarse:min-h-[42px] flex items-center justify-between gap-2 rounded-xl border border-[#ECEBF5] dark:border-[var(--border-subtle)] bg-[#F8F8FC] dark:bg-[var(--surface-recessed)] px-2.5 text-xs font-medium text-[#1E1D26] dark:text-[#E5E3F5] hover:border-brand-ink/40 transition-colors"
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
          onPointerEnter={() => onPrefetchQuickEntry?.()}
          onFocus={() => onPrefetchQuickEntry?.()}
          onClick={onOpenQuickEntry}
          className="btn-primary w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold whitespace-nowrap"
        >
          <Plus className="h-4 w-4" weight="bold" />
          <span>Log Entry</span>
        </button>

        {onOpenCommandPalette && (
          <button
            type="button"
            data-trigger="command-palette"
            onClick={() => {
              triggerHaptic('selection');
              onOpenCommandPalette();
            }}
            className="w-full min-h-[34px] pointer-coarse:min-h-[40px] flex items-center justify-between gap-2 rounded-xl border border-[#ECEBF5] dark:border-[var(--border-subtle)] bg-[#F8F8FC]/85 dark:bg-[var(--surface-recessed)] px-2.5 text-xs text-[#6E6C7A] dark:text-[#8E89A8] hover:border-brand-ink/35 hover:text-[#1E1D26] dark:hover:text-[#E5E3F5] transition-colors"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <Search className="h-3.5 w-3.5 shrink-0 opacity-75" />
              <span className="truncate">Quick jump…</span>
            </span>
            <kbd className="shrink-0 rounded-md border border-[#E2E0EC] dark:border-white/[0.1] bg-white dark:bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#5E5B70] dark:text-[#B4B0C8]">
              ⌘K
            </kbd>
          </button>
        )}
      </div>

      {/* Scrollable Navigation Groups: Core · Plan & Tools · Track More */}
      <nav
        aria-label="Primary navigation"
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3.5 space-y-5"
        style={{
          WebkitMaskImage:
            'linear-gradient(to bottom, #000 0%, #000 calc(100% - 14px), transparent 100%)',
          maskImage:
            'linear-gradient(to bottom, #000 0%, #000 calc(100% - 14px), transparent 100%)',
        }}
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
                    className={`h-[18px] w-[18px] shrink-0 ${
                      item.active ? 'text-brand-ink' : 'text-[#6D6982] dark:text-[#9A9AA3]'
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
              className="rounded-md px-1.5 py-0.5 pointer-coarse:min-h-[40px] pointer-coarse:px-2.5 text-[11px] font-medium text-[#76728C] dark:text-[#9A9AA3] hover:text-brand-ink dark:hover:text-[#D5CFFF] hover:bg-[#F3F2F8] dark:hover:bg-white/[0.06] transition-colors"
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
                      className={`h-[18px] w-[18px] shrink-0 ${
                        active ? 'text-brand-ink' : 'text-[#6D6982] dark:text-[#9A9AA3]'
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
              className="rounded-md px-1.5 py-0.5 pointer-coarse:min-h-[40px] pointer-coarse:px-2.5 text-[11px] font-medium text-[#76728C] dark:text-[#9A9AA3] hover:text-brand-ink dark:hover:text-[#D5CFFF] hover:bg-[#F3F2F8] dark:hover:bg-white/[0.06] transition-colors"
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
                      className={`h-[18px] w-[18px] shrink-0 ${
                        active ? 'text-brand-ink' : 'text-[#6D6982] dark:text-[#9A9AA3]'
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

      {/* Grounded Profile & Controls Footer */}
      <div className="shrink-0 p-2.5 border-t border-[rgba(23,21,46,0.08)] dark:border-[var(--border-subtle)] bg-white dark:bg-[var(--surface-card)]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-tour="nav-settings"
            data-sidebar-nav="settings"
            onPointerEnter={() => onPrefetchTab?.('settings')}
            onClick={() => onNavigate('settings')}
            aria-current={activeTab === 'settings' ? 'page' : undefined}
            aria-label={`Open Settings for ${userDisplayName}`}
            className={`no-press flex-1 min-w-0 flex items-center gap-2.5 rounded-xl border px-2 py-1.5 text-left transition-colors ${
              activeTab === 'settings'
                ? 'border-transparent bg-primary text-primary-foreground dark:bg-[#9B87F5]/[0.16] dark:text-[#D6CBFF] dark:border-[#C4B5FD]/30'
                : 'border-transparent text-[#1E1D26] dark:text-[#F4F4F6] hover:bg-[#F4F3FB] dark:hover:bg-white/[0.05]'
            }`}
          >
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold bg-[#EAE6FF] text-[#3B3080] dark:bg-[#252336] dark:text-[#DDD8FF] border border-brand-ink/10 dark:border-white/[0.08]"
            >
              {getInitials(userDisplayName)}
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[13px] font-medium">
                {userDisplayName}
              </span>
              <span className="block truncate text-[11px] text-[#6E6C7A] dark:text-[#8E89A8]">
                {userSubtitle || 'Settings'}
              </span>
            </span>
          </button>

          <Tooltip
            label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            side="top"
          >
            <button
              type="button"
              data-sidebar-theme-btn
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="inline-flex h-9 w-9 pointer-coarse:h-10 pointer-coarse:w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5F4FA] dark:bg-[var(--surface-recessed)] border border-[var(--border-subtle)] text-[#4A4858] dark:text-[#D9D6EC] hover:bg-accent hover:text-brand-ink dark:hover:bg-[var(--surface-elevated)]"
            >
              <span className="icon-morph-stack">
                <span data-hidden={theme === 'dark' ? undefined : 'true'}>
                  <Sun className="h-4 w-4" />
                </span>
                <span data-hidden={theme === 'dark' ? 'true' : undefined}>
                  <Moon className="h-4 w-4" />
                </span>
              </span>
            </button>
          </Tooltip>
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
                  className={`flex items-center justify-between gap-2 rounded-[10px] px-2 py-1.5 transition-colors ${
                    isHidden
                      ? 'bg-[#F8F7FC]/60 dark:bg-white/[0.02] opacity-60'
                      : 'bg-[#F8F7FC] dark:bg-[var(--surface-recessed)]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-brand-ink" />
                    <span className="truncate text-xs font-medium text-[#141224] dark:text-[#F3F2FA]">
                      {item.label}
                    </span>
                  </span>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <Tooltip label={`Move ${item.label} up`} disabled={idx === 0}>
                      <button
                        type="button"
                        data-move-up={item.key}
                        disabled={idx === 0}
                        onClick={() => moveTool(item.key, -1)}
                        aria-label={`Move ${item.label} up`}
                        className="flex h-7 w-7 pointer-coarse:h-10 pointer-coarse:w-10 items-center justify-center rounded-[6px] text-[#514E66] dark:text-[#9AA8B6] hover:bg-white dark:hover:bg-[var(--surface-elevated)] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                    </Tooltip>
                    <Tooltip label={`Move ${item.label} down`} disabled={idx === orderedTools.length - 1}>
                      <button
                        type="button"
                        data-move-down={item.key}
                        disabled={idx === orderedTools.length - 1}
                        onClick={() => moveTool(item.key, 1)}
                        aria-label={`Move ${item.label} down`}
                        className="flex h-7 w-7 pointer-coarse:h-10 pointer-coarse:w-10 items-center justify-center rounded-[6px] text-[#514E66] dark:text-[#9AA8B6] hover:bg-white dark:hover:bg-[var(--surface-elevated)] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </Tooltip>
                    <Tooltip label={isHidden ? `Show ${item.label}` : `Hide ${item.label}`}>
                      <button
                        type="button"
                        data-toggle-visibility={item.key}
                        aria-pressed={!isHidden}
                        aria-label={isHidden ? `Show ${item.label}` : `Hide ${item.label}`}
                        onClick={() => toggleToolVisibility(item.key)}
                        className={`flex h-7 w-7 pointer-coarse:h-10 pointer-coarse:w-10 items-center justify-center rounded-[6px] ${
                          isHidden
                            ? 'text-[#9A95B2] hover:text-brand-ink hover:bg-white dark:hover:bg-[var(--surface-elevated)]'
                            : 'text-brand-ink bg-accent/70 hover:bg-accent'
                        }`}
                      >
                        {isHidden ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </Tooltip>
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
