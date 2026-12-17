import React, {useEffect, useRef} from 'react';
import {createPortal} from 'react-dom';
import {X} from './icons';
import {motion} from 'motion/react';
import {lockPageScroll} from '../lib/scrollLock';
import {useFluidSheet} from '../lib/triggerOrigin';

interface SheetModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  desktopLayout?: 'center' | 'drawer';
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const SheetModal: React.FC<SheetModalProps> = ({
  open,
  title,
  subtitle,
  maxWidthClass = 'sm:max-w-[540px] md:max-w-[540px] md:mx-auto',
  desktopLayout = 'center',
  onClose,
  footer,
  children,
}) => {
  const isDrawer = desktopLayout === 'drawer';
  const {rendered, isDragging, panelRef, scrollBodyRef, panelStyle, backdropStyle, dragHandlers} =
    useFluidSheet({
      open,
      onClose,
      enableDrag: true,
      pushBackCanvas: !isDrawer,
      desktopSlideFromRight: isDrawer,
    });

  // Preserve title/subtitle/footer/children snapshot while exiting so closing never collapses height or flips mode
  const exitSnapshotRef = useRef<{
    title: string;
    subtitle?: string;
    footer?: React.ReactNode;
    children: React.ReactNode;
  } | null>(null);

  if (open) {
    exitSnapshotRef.current = {title, subtitle, footer, children};
  } else if (!rendered) {
    exitSnapshotRef.current = null;
  }

  const displayTitle = open ? title : (exitSnapshotRef.current?.title ?? title);
  const displaySubtitle = open ? subtitle : (exitSnapshotRef.current?.subtitle ?? subtitle);
  const displayFooter = open ? footer : (exitSnapshotRef.current?.footer ?? footer);
  const displayChildren = open ? children : (exitSnapshotRef.current?.children ?? children);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const unlock = lockPageScroll();
    window.addEventListener('keydown', handleKey);
    return () => {
      unlock();
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!rendered || typeof document === 'undefined') return null;

  return createPortal(
    <motion.div
      style={backdropStyle}
      className={`fixed inset-0 w-screen z-50 flex ${
        isDrawer
          ? 'items-end justify-center sm:items-stretch sm:justify-end p-0 glass-backdrop sm:backdrop-blur-none sm:bg-[#15102A]/20 dark:sm:bg-black/45'
          : 'items-end sm:items-center justify-center p-0 sm:p-4 glass-backdrop'
      } ${open ? '' : 'pointer-events-none'}`}
      onClick={() => {
        if (open) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={displayTitle}
    >
      <motion.div
        ref={panelRef}
        data-sheet-panel
        style={panelStyle}
        className={`w-full max-w-full m-0 ${maxWidthClass} ${
          isDrawer
            ? 'max-h-[85dvh] sm:max-h-none sm:h-full rounded-t-[28px] sm:rounded-t-none sm:rounded-l-[28px] sm:rounded-r-none border-t sm:border-t-0 sm:border-l'
            : 'max-h-[85dvh] md:max-h-[85vh] rounded-t-[28px] sm:rounded-[28px] border-t sm:border'
        } flex flex-col bg-white dark:bg-[#16161F] border-[var(--border-subtle)] glass-sheet overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1:1 Pointer & native touch drag-to-dismiss zone with >=44px hit target */}
        <div
          {...dragHandlers}
          data-sheet-handle
          className={`shrink-0 min-h-[44px] select-none touch-none sm:touch-auto bg-white dark:bg-[#16161F] ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab sm:cursor-default'
          }`}
        >
          <div className="pt-2.5 pb-1 sm:hidden flex justify-center">
            <div
              className={`h-1.5 w-10 origin-center rounded-full transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                isDragging
                  ? 'scale-x-[1.2] bg-[#9A95B2] dark:bg-[#5B5578]'
                  : 'scale-x-100 bg-[#D4D0E5] dark:bg-[#332E4A]'
              }`}
            />
          </div>

          <div className="flex items-start justify-between gap-3 px-4 sm:px-6 pt-2.5 sm:pt-6 pb-3.5 sm:pb-4 border-b border-[#15102A]/[0.06] dark:border-white/[0.06]">
            <div className="min-w-0">
              <h2
                dir="auto"
                title={displayTitle}
                className="text-base sm:text-lg font-semibold tracking-[-0.015em] text-[#111820] dark:text-[#F1F5F9] truncate"
              >
                {displayTitle}
              </h2>
              {displaySubtitle && (
                <p
                  dir="auto"
                  className="mt-0.5 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6] text-pretty break-words [overflow-wrap:anywhere]"
                >
                  {displaySubtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="-mr-1.5 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#4E5D6C] hover:bg-[#F2F0FE] dark:text-[#9AA8B6] dark:hover:bg-white/[0.07] transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="relative flex-1 min-h-0 flex flex-col bg-white dark:bg-[#16161F]">
          <div
            ref={scrollBodyRef}
            data-sheet-body
            className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-4 sm:px-6 py-4 sm:py-5 ${
              displayFooter ? 'pb-6' : 'pb-[max(24px,env(safe-area-inset-bottom,0px))]'
            }`}
          >
            {displayChildren}
          </div>
          {displayFooter && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-white dark:from-[#16161F] to-transparent"
            />
          )}
        </div>

        {displayFooter && (
          <div className="shrink-0 border-t border-[var(--border-subtle)] bg-white dark:bg-[#16161F] px-4 sm:px-6 py-3 pb-[max(16px,env(safe-area-inset-bottom,0px))]">
            {displayFooter}
          </div>
        )}
      </motion.div>
    </motion.div>,
    document.body
  );
};
