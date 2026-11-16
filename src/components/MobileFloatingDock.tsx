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
  Bookmark,
  BookOpen,
  Camera,
  Home,
  PieChart,
  Plus,
  Settings as SettingsIcon,
  Trash2,
  Zap,
} from 'lucide-react';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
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

  const [isMenuOpen, setIsMenuOpen] = useState(false);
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
    }
  }, [isMenuOpen]);

  const launchAction = (
    mode: EntryModalLaunchMode,
    prefill?: Partial<ParsedQuickEntry> | null
  ) => {
    setIsMenuOpen(false);
    onLaunchEntry(mode, prefill);
  };

  return (
    <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pointer-events-none pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))]">
      <div className="max-w-md mx-auto flex items-center gap-2 min-[375px]:gap-3">
        <nav
          ref={dockRef}
          aria-label="Mobile Navigation"
          className="apple-glass-dock pointer-events-auto relative flex-1 min-w-0 h-[54px] min-[375px]:h-[56px] rounded-full p-1 flex items-center"
        >
          {pill.ready && (
            <span
              aria-hidden="true"
              className={cn(
                'apple-dock-active-pill pointer-events-none absolute top-1 bottom-1 left-0 rounded-full border border-[var(--brand-primary)]/25',
                pill.animate && 'transition-[transform,width] duration-200 ease-out'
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
              <Button
                key={item.id}
                ref={(el) => {
                  btnRefs.current[item.id] = el;
                }}
                type="button"
                variant="ghost"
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
                  'relative z-10 flex-1 min-w-0 h-full px-1 rounded-full flex flex-col items-center justify-center gap-0.5 hover:bg-transparent',
                  isActive
                    ? 'text-[var(--brand-primary)] font-semibold'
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
              </Button>
            );
          })}
        </nav>

        <DropdownMenu
          open={isMenuOpen}
          onOpenChange={(open) => {
            if (open) triggerHaptic('snap');
            setIsMenuOpen(open);
          }}
        >
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="icon"
              aria-label="Add transaction"
              className={cn(
                'pointer-events-auto shrink-0 size-[54px] min-[375px]:size-[56px] rounded-full border border-border text-primary-foreground shadow-lg',
                isMenuOpen
                  ? 'bg-secondary text-secondary-foreground hover:bg-secondary'
                  : 'bg-primary text-primary-foreground hover:bg-primary/90'
              )}
            >
              <Plus
                className={cn(
                  'size-6 stroke-[2.25] transition-transform duration-180',
                  isMenuOpen && 'rotate-45'
                )}
              />
            </Button>
          </DropdownMenuTrigger>

          <DropdownMenuContent
            side="top"
            align="end"
            sideOffset={12}
            className="w-64 rounded-2xl p-2 bg-popover border-border shadow-xl"
          >
            <DropdownMenuLabel className="text-xs font-semibold text-muted-foreground px-2">
              New transaction
            </DropdownMenuLabel>
            <DropdownMenuSeparator />

            <DropdownMenuItem
              onSelect={() => launchAction('quick')}
              className="rounded-xl py-2.5 gap-3 cursor-pointer"
            >
              <span className="size-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Zap className="size-4 fill-current" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold">Quick Entry</div>
                <div className="text-[11px] text-muted-foreground">
                  Type “378 grab yesterday”
                </div>
              </div>
            </DropdownMenuItem>

            <DropdownMenuItem
              onSelect={() => launchAction('expense')}
              className="rounded-xl py-2.5 gap-3 cursor-pointer"
            >
              <span className="size-8 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <ArrowUpRight className="size-4" />
              </span>
              <div className="text-sm font-semibold">Expense</div>
            </DropdownMenuItem>

            <DropdownMenuItem
              onSelect={() => launchAction('income')}
              className="rounded-xl py-2.5 gap-3 cursor-pointer"
            >
              <span className="size-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <ArrowDownLeft className="size-4" />
              </span>
              <div className="text-sm font-semibold">Income</div>
            </DropdownMenuItem>

            <DropdownMenuItem
              onSelect={() => launchAction('transfer')}
              className="rounded-xl py-2.5 gap-3 cursor-pointer"
            >
              <span className="size-8 rounded-xl bg-accent text-accent-foreground flex items-center justify-center shrink-0">
                <ArrowRightLeft className="size-4" />
              </span>
              <div className="text-sm font-semibold">Transfer</div>
            </DropdownMenuItem>

            <DropdownMenuItem
              onSelect={() => launchAction('scan')}
              className="rounded-xl py-2.5 gap-3 cursor-pointer"
            >
              <span className="size-8 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Camera className="size-4" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold">Scan receipt</div>
                <div className="text-[11px] text-muted-foreground">
                  Photo via Gemini AI
                </div>
              </div>
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            <DropdownMenuSub>
              <DropdownMenuSubTrigger className="rounded-xl py-2 gap-3 cursor-pointer">
                <span className="size-8 rounded-xl bg-muted text-muted-foreground flex items-center justify-center shrink-0">
                  <Bookmark className="size-4" />
                </span>
                <span className="text-sm font-medium">Saved Templates</span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-60 rounded-2xl p-1.5">
                {templates.length === 0 ? (
                  <div className="py-4 px-3 text-center text-xs text-muted-foreground">
                    No saved templates yet. Save one from Quick Entry.
                  </div>
                ) : (
                  templates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="flex items-center justify-between gap-1 rounded-xl hover:bg-muted/70 pr-1"
                    >
                      <DropdownMenuItem
                        onSelect={() =>
                          launchAction(tpl.type, {
                            amount: tpl.amount,
                            type: tpl.type,
                            category: tpl.category,
                            sourceAccountId: tpl.sourceAccountId,
                            note: tpl.note,
                            tags: tpl.tags,
                          })
                        }
                        className="flex-1 min-w-0 rounded-xl cursor-pointer justify-between"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">
                            {tpl.label}
                          </div>
                          <div className="text-[10px] text-muted-foreground truncate">
                            {tpl.category}
                          </div>
                        </div>
                        <span
                          className={cn(
                            'text-xs font-bold tabular-nums shrink-0',
                            tpl.type === 'income'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          )}
                        >
                          {tpl.type === 'income' ? '+' : '-'}
                          {formatCurrency(tpl.amount, 'PHP')}
                        </span>
                      </DropdownMenuItem>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Delete ${tpl.label} template`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setTemplates(deleteQuickTemplate(tpl.id));
                        }}
                        className="text-muted-foreground hover:text-destructive shrink-0"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  ))
                )}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
};
