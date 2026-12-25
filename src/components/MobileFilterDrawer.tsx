import React from 'react';
import {Drawer} from '@base-ui/react/drawer';
import {X} from './icons';

export interface MobileFilterDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Mobile filter bottom drawer built on Base UI Drawer (`@base-ui/react/drawer`).
 * - 1:1 swipe tracking on the grab handle, header, and scrolled-to-top content
 * - Velocity-aware dismissal with iOS sheet curve (`cubic-bezier(0.32, 0.72, 0, 1)`)
 * - Interactive controls & footer marked with `data-base-ui-swipe-ignore`
 */
export const MobileFilterDrawer: React.FC<MobileFilterDrawerProps> = ({
  open,
  onOpenChange,
  title,
  subtitle,
  footer,
  children,
}) => {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} swipeDirection="down">
      <Drawer.Portal>
        <Drawer.Backdrop className="stakd-drawer-backdrop fixed inset-0 z-[70] bg-[#120F24]/45 dark:bg-black/65" />
        <Drawer.Viewport className="stakd-drawer-viewport fixed inset-0 z-[71] flex items-end justify-center sm:items-center sm:p-4">
          <Drawer.Popup
            data-mobile-filter-drawer
            className="stakd-drawer-popup relative flex w-full max-w-lg flex-col rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#19191E] text-[#111820] dark:text-[#F2F2F3] shadow-[0_-12px_40px_-8px_rgba(16,12,38,0.26)] dark:shadow-[0_-12px_44px_-8px_rgba(0,0,0,0.65)] ring-1 ring-black/[0.06] dark:ring-white/[0.08] max-h-[88dvh] outline-none"
          >
            {/* Dedicated drag zone: grab handle + header (`touch-action: none` so browser never fights vertical drag) */}
            <div className="stakd-drawer-drag-zone shrink-0 select-none">
              <div className="flex justify-center pt-3 pb-1.5" aria-hidden="true">
                <span className="h-1.5 w-11 rounded-full bg-[#D7D4E5] dark:bg-white/[0.18]" />
              </div>

              <div className="flex items-start justify-between gap-3 px-5 pt-1 pb-3 border-b border-[#111820]/[0.06] dark:border-white/[0.07]">
                <div className="min-w-0">
                  <Drawer.Title className="font-display text-lg font-bold tracking-tight text-[#111820] dark:text-[#F2F2F3]">
                    {title}
                  </Drawer.Title>
                  {subtitle && (
                    <Drawer.Description className="mt-0.5 text-xs text-[#6E6C7A] dark:text-[#9A9AA3]">
                      {subtitle}
                    </Drawer.Description>
                  )}
                </div>
                <Drawer.Close
                  data-base-ui-swipe-ignore=""
                  aria-label="Close filters"
                  className="stakd-drawer-close inline-flex h-11 w-11 -mr-1.5 -mt-1 shrink-0 items-center justify-center rounded-full bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] text-[#4E5D6C] dark:text-[#A4A8B4] transition-colors duration-150"
                >
                  <X className="h-4 w-4" />
                </Drawer.Close>
              </div>
            </div>

            {/* Scrollable body (`touch-action: pan-y` + `overscroll-behavior: contain`) */}
            <Drawer.Content
              className={`stakd-drawer-content flex-1 overflow-y-auto px-5 py-4 ${
                footer ? '' : 'pb-[calc(1rem+env(safe-area-inset-bottom,0px))]'
              }`}
            >
              {children}
            </Drawer.Content>

            {/* Footer actions — ignored by swipe gesture & padded clear of home indicator */}
            {footer && (
              <div
                data-base-ui-swipe-ignore=""
                className="stakd-drawer-footer shrink-0 border-t border-[#111820]/[0.06] dark:border-white/[0.07] bg-white/95 dark:bg-[#19191E]/95 px-5 pt-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))]"
              >
                {footer}
              </div>
            )}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
};
