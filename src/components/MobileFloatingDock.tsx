import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  BookOpen,
  Camera,
  ChevronLeft,
  ChevronRight,
  Home,
  PieChart,
  Plus,
  Settings as SettingsIcon,
  Trash2,
  Zap,
} from 'lucide-react';
import { cn, formatCurrency } from '../lib/utils';
import { triggerHaptic } from '../lib/haptics';
import {
  deleteQuickTemplate,
  loadQuickTemplates,
  type QuickTemplate,
} from '../domain/entryConfig';
import { type ParsedQuickEntry } from '../services/parser';
import { type EntryModalLaunchMode } from './ManualEntryModal';

type MobileTab = 'dashboard' | 'ledger' | 'budgets' | 'settings';

interface MobileFloatingDockProps {
  activeTab: MobileTab;
  isSettingsOpen: boolean;
  onSelectTab: (tab: 'dashboard' | 'ledger' | 'budgets') => void;
  onOpenSettings: () => void;
  onLaunchEntry: (
    mode: EntryModalLaunchMode,
    prefill?: Partial<ParsedQuickEntry> | null
  ) => void;
}

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Home', icon: Home },
  { id: 'ledger', label: 'Ledger', icon: BookOpen },
  { id: 'budgets', label: 'Budgets', icon: PieChart },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
] as const;

/**
 * Floating mobile navigation pill dock + detached circular "+" Quick-Action Menu button.
 * Matches Liquid Glass geometry with GPU-gliding active highlight and thumb-anchored menu.
 */
export const MobileFloatingDock: React.FC<MobileFloatingDockProps> = ({
  activeTab,
  isSettingsOpen,
  onSelectTab,
  onOpenSettings,
  onLaunchEntry,
}) => {
  const activeKey: MobileTab = isSettingsOpen ? 'settings' : activeTab;

  const dockRef = useRef<HTMLElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const holdTimerRef = useRef<number | null>(null);
  const didLongPressRef = useRef(false);

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [templateView, setTemplateView] = useState<'expense' | 'income' | null>(
    null
  );
  const [templates, setTemplates] = useState<QuickTemplate[]>([]);

  const [pill, setPill] = useState<{
    left: number;
    width: number;
    ready: boolean;
    animate: boolean;
  }>({
    left: 0,
    width: 0,
    ready: false,
    animate: false,
  });

  const measureActive = useCallback(() => {
    const dock = dockRef.current;
    const activeBtn = btnRefs.current[activeKey];
    if (!dock || !activeBtn) return;

    const nextLeft = activeBtn.offsetLeft;
    const nextWidth = activeBtn.offsetWidth;
    setPill((prev) => {
      if (prev.left === nextLeft && prev.width === nextWidth && prev.ready) {
        return prev;
      }
      return {
        left: nextLeft,
        width: nextWidth,
        ready: true,
        animate: prev.ready,
      };
    });
  }, [activeKey]);

  useLayoutEffect(() => {
    measureActive();
  }, [measureActive]);

  useLayoutEffect(() => {
    const dock = dockRef.current;
    if (!dock || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => measureActive());
    observer.observe(dock);
    return () => observer.disconnect();
  }, [measureActive]);

  useEffect(() => {
    if (isMenuOpen) {
      setTemplates(loadQuickTemplates());
    } else {
      setTemplateView(null);
    }
  }, [isMenuOpen]);

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const startHoldForTemplates = (type: 'expense' | 'income') => {
    clearHoldTimer();
    didLongPressRef.current = false;
    holdTimerRef.current = window.setTimeout(() => {
      didLongPressRef.current = true;
      triggerHaptic('snap');
      setTemplateView(type);
    }, 360);
  };

  const launchAction = (
    mode: EntryModalLaunchMode,
    prefill?: Partial<ParsedQuickEntry> | null
  ) => {
    setIsMenuOpen(false);
    setTemplateView(null);
    onLaunchEntry(mode, prefill);
  };

  const filteredTemplates = templateView
    ? templates.filter((t) => t.type === templateView)
    : [];

  return (
    <>
      {/* Backdrop scrim when "+" Quick-Action Menu is open */}
      {isMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-30 bg-black/30 backdrop-blur-[1px] emil-modal-backdrop"
          onClick={() => setIsMenuOpen(false)}
        />
      )}

      {/* Thumb-Anchored Floating Action Popover Menu (above the "+" button) */}
      {isMenuOpen && (
        <div
          role="menu"
          aria-label="New transaction options"
          className="lg:hidden fixed right-[max(0.75rem,env(safe-area-inset-right,0px))] bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-40 w-[264px] max-w-[calc(100vw-1.5rem)] apple-glass-popover rounded-[24px] p-2 shadow-2xl apple-popover-bottom-right"
        >
          {templateView ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between px-2 py-1.5 border-b border-[var(--border-subtle)]/70">
                <button
                  type="button"
                  onClick={() => setTemplateView(null)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF] touch-manipulation py-1 px-1"
                >
                  <ChevronLeft className="size-3.5" />
                  <span>Back</span>
                </button>
                <span className="text-xs font-bold text-[var(--text-primary)] capitalize">
                  {templateView} Templates
                </span>
              </div>

              {filteredTemplates.length === 0 ? (
                <div className="py-5 px-3 text-center text-xs text-[var(--text-muted)]">
                  No saved {templateView} templates yet. Tap Template inside any entry to save one.
                </div>
              ) : (
                <div className="max-h-60 overflow-y-auto space-y-1 py-1">
                  {filteredTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="flex items-center justify-between gap-1.5 rounded-xl hover:bg-[var(--bg-elevated)]/80 pr-1"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          launchAction(tpl.type, {
                            amount: tpl.amount,
                            type: tpl.type,
                            category: tpl.category,
                            sourceAccountId: tpl.sourceAccountId,
                            note: tpl.note,
                            tags: tpl.tags,
                          })
                        }
                        className="flex-1 min-w-0 px-2.5 py-2.5 text-left flex items-center justify-between gap-2 touch-manipulation active:scale-[0.98]"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {tpl.label}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)] truncate">
                            {tpl.category}
                          </div>
                        </div>
                        <span
                          className={cn(
                            'text-xs font-bold tabular-nums shrink-0',
                            tpl.type === 'income'
                              ? 'text-emerald-500 dark:text-emerald-400'
                              : 'text-rose-500 dark:text-rose-400'
                          )}
                        >
                          {tpl.type === 'income' ? '+' : '-'}
                          {formatCurrency(tpl.amount, 'PHP')}
                        </span>
                      </button>

                      <button
                        type="button"
                        aria-label={`Delete ${tpl.label} template`}
                        onClick={() => setTemplates(deleteQuickTemplate(tpl.id))}
                        className="size-7 rounded-lg text-[var(--text-muted)] hover:text-rose-400 flex items-center justify-center shrink-0"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-0.5">
              {/* Quick Entry (Natural Phrase + Live Preview) */}
              <button
                type="button"
                role="menuitem"
                onClick={() => launchAction('quick')}
                className="w-full min-h-[46px] px-3 py-2 rounded-2xl hover:bg-[var(--bg-elevated)]/80 flex items-center gap-3 text-left touch-manipulation transition-transform duration-120 active:scale-[0.98]"
              >
                <span className="size-8 rounded-xl bg-amber-500/15 text-amber-500 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Zap className="size-4 fill-current" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--text-primary)]">
                    Quick Entry
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Type “378 grab yesterday”
                  </div>
                </div>
              </button>

              {/* Transfer */}
              <button
                type="button"
                role="menuitem"
                onClick={() => launchAction('transfer')}
                className="w-full min-h-[46px] px-3 py-2 rounded-2xl hover:bg-[var(--bg-elevated)]/80 flex items-center gap-3 text-left touch-manipulation transition-transform duration-120 active:scale-[0.98]"
              >
                <span className="size-8 rounded-xl bg-[#007AFF]/15 text-[#007AFF] dark:text-[#0A84FF] flex items-center justify-center shrink-0">
                  <ArrowRightLeft className="size-4" />
                </span>
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  Transfer
                </div>
              </button>

              {/* Scan Receipt */}
              <button
                type="button"
                role="menuitem"
                onClick={() => launchAction('scan')}
                className="w-full min-h-[46px] px-3 py-2 rounded-2xl hover:bg-[var(--bg-elevated)]/80 flex items-center gap-3 text-left touch-manipulation transition-transform duration-120 active:scale-[0.98]"
              >
                <span className="size-8 rounded-xl bg-sky-500/15 text-sky-500 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Camera className="size-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--text-primary)]">
                    Scan receipt
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Photo via Gemini AI
                  </div>
                </div>
              </button>

              {/* Income (Hold or tap chevron for templates) */}
              <div className="flex items-center gap-1 rounded-2xl hover:bg-[var(--bg-elevated)]/80 pr-1">
                <button
                  type="button"
                  role="menuitem"
                  onPointerDown={() => startHoldForTemplates('income')}
                  onPointerUp={clearHoldTimer}
                  onPointerCancel={clearHoldTimer}
                  onPointerLeave={clearHoldTimer}
                  onClick={() => {
                    if (didLongPressRef.current) {
                      didLongPressRef.current = false;
                      return;
                    }
                    launchAction('income');
                  }}
                  className="flex-1 min-w-0 min-h-[48px] px-3 py-2 flex items-center gap-3 text-left touch-manipulation transition-transform duration-120 active:scale-[0.98]"
                >
                  <span className="size-8 rounded-xl bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <ArrowDownLeft className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      Income
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Hold for templates
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  aria-label="Open income templates"
                  onClick={() => setTemplateView('income')}
                  className="size-8 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center shrink-0 touch-manipulation"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>

              {/* Expense (Hold or tap chevron for templates) */}
              <div className="flex items-center gap-1 rounded-2xl hover:bg-[var(--bg-elevated)]/80 pr-1">
                <button
                  type="button"
                  role="menuitem"
                  onPointerDown={() => startHoldForTemplates('expense')}
                  onPointerUp={clearHoldTimer}
                  onPointerCancel={clearHoldTimer}
                  onPointerLeave={clearHoldTimer}
                  onClick={() => {
                    if (didLongPressRef.current) {
                      didLongPressRef.current = false;
                      return;
                    }
                    launchAction('expense');
                  }}
                  className="flex-1 min-w-0 min-h-[48px] px-3 py-2 flex items-center gap-3 text-left touch-manipulation transition-transform duration-120 active:scale-[0.98]"
                >
                  <span className="size-8 rounded-xl bg-rose-500/15 text-rose-500 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <ArrowUpRight className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      Expense
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Hold for templates
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  aria-label="Open expense templates"
                  onClick={() => setTemplateView('expense')}
                  className="size-8 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center shrink-0 touch-manipulation"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Floating Oblong Pill Dock + Detached Circular "+" Button */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pointer-events-none pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))]">
        <div className="max-w-md mx-auto flex items-center gap-2 min-[375px]:gap-3">
          {/* Floating Oblong Liquid Glass Navigation Pill */}
          <nav
            ref={dockRef}
            aria-label="Mobile Navigation"
            className="apple-glass-dock pointer-events-auto relative flex-1 min-w-0 h-[54px] min-[375px]:h-[56px] rounded-full p-1 flex items-center"
          >
            {pill.ready && (
              <span
                aria-hidden="true"
                className={cn(
                  'apple-dock-active-pill pointer-events-none absolute top-1 bottom-1 left-0 rounded-full bg-[#007AFF]/14 dark:bg-[#0A84FF]/22 border border-[#007AFF]/20 dark:border-[#0A84FF]/30',
                  pill.animate && 'apple-segmented-pill-animate'
                )}
                style={{
                  width: `${pill.width}px`,
                  transform: `translateX(${pill.left}px)`,
                }}
              />
            )}

            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeKey === item.id;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    btnRefs.current[item.id] = el;
                  }}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => {
                    setIsMenuOpen(false);
                    if (item.id === 'settings') {
                      onOpenSettings();
                    } else {
                      onSelectTab(item.id);
                    }
                  }}
                  className={cn(
                    'relative z-10 flex-1 min-w-0 h-full px-0.5 min-[375px]:px-1 rounded-full flex flex-col items-center justify-center gap-0.5 touch-manipulation transition-[color,transform] duration-140 active:scale-[0.94]',
                    isActive
                      ? 'text-[#007AFF] dark:text-[#0A84FF] font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium'
                  )}
                >
                  <Icon
                    className="size-[18px] min-[375px]:size-[19px] shrink-0"
                    strokeWidth={isActive ? 2.3 : 1.85}
                  />
                  <span className="text-[10px] leading-none tracking-[0.01em] truncate max-w-full">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Separate Circle "+" Quick-Action Menu Button */}
          <button
            type="button"
            aria-label="Add transaction"
            aria-expanded={isMenuOpen}
            aria-haspopup="menu"
            onClick={() => {
              triggerHaptic('snap');
              setIsMenuOpen((o) => !o);
            }}
            className={cn(
              'pointer-events-auto shrink-0 size-[54px] min-[375px]:size-[56px] rounded-full border border-white/25 text-white flex items-center justify-center touch-manipulation transition-[transform,background-color] duration-150 active:scale-[0.92]',
              isMenuOpen
                ? 'bg-neutral-800 dark:bg-neutral-700 shadow-lg'
                : 'bg-gradient-to-tr from-[#007AFF] to-[#5856D6] dark:from-[#0A84FF] dark:to-[#5E5CE6] shadow-[0_10px_26px_-4px_rgba(0,122,255,0.52),inset_0_1px_0_rgba(255,255,255,0.35)]'
            )}
          >
            <Plus
              className={cn(
                'size-6 stroke-[2.25] transition-transform duration-180',
                isMenuOpen && 'rotate-45'
              )}
            />
          </button>
        </div>
      </div>
    </>
  );
};
