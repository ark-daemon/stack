import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  Home,
  BookOpen,
  PieChart,
  Settings as SettingsIcon,
  Plus,
} from 'lucide-react';
import { cn } from '../lib/utils';

type MobileTab = 'dashboard' | 'ledger' | 'budgets' | 'settings';

interface MobileFloatingDockProps {
  activeTab: MobileTab;
  isSettingsOpen: boolean;
  onSelectTab: (tab: 'dashboard' | 'ledger' | 'budgets') => void;
  onOpenSettings: () => void;
  onAddTransaction: () => void;
}

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Home', icon: Home },
  { id: 'ledger', label: 'Ledger', icon: BookOpen },
  { id: 'budgets', label: 'Budgets', icon: PieChart },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
] as const;

/**
 * Floating mobile navigation pill dock + detached circular "+" transaction button.
 * Reuses GPU transform sliding capsule + crisp top specular border per Apple Liquid Glass style.
 */
export const MobileFloatingDock: React.FC<MobileFloatingDockProps> = ({
  activeTab,
  isSettingsOpen,
  onSelectTab,
  onOpenSettings,
  onAddTransaction,
}) => {
  const activeKey: MobileTab = isSettingsOpen ? 'settings' : activeTab;

  const dockRef = useRef<HTMLElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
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

  return (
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

        {/* Separate Circle "+" Transaction Entry Button */}
        <button
          type="button"
          aria-label="Add transaction"
          onClick={onAddTransaction}
          className="pointer-events-auto shrink-0 size-[54px] min-[375px]:size-[56px] rounded-full bg-gradient-to-tr from-[#007AFF] to-[#5856D6] dark:from-[#0A84FF] dark:to-[#5E5CE6] border border-white/25 text-white shadow-[0_10px_26px_-4px_rgba(0,122,255,0.52),inset_0_1px_0_rgba(255,255,255,0.35)] flex items-center justify-center touch-manipulation transition-transform duration-120 active:scale-[0.92]"
        >
          <Plus className="size-6 stroke-[2.25]" />
        </button>
      </div>
    </div>
  );
};
