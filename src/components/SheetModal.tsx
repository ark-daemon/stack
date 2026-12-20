import React, {useEffect, useRef} from 'react';
import {createPortal} from 'react-dom';
import {X} from './icons';
import {motion} from 'motion/react';
import {hapticDismiss} from '../lib/haptics';
import {lockPageScroll} from '../lib/scrollLock';
import {useFluidSheet} from '../lib/triggerOrigin';

interface SheetModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  /** Optional override for mobile sheet max-height (defaults to 'max-h-[85dvh]'). */
  mobileMaxHeightClass?: string;
  desktopLayout?: 'center' | 'drawer';
  /** 'sheet' (default) renders handle-locked bottom sheet on mobile; 'dialog' renders centered modal with zero drag physics on all viewports */
  mobileLayout?: 'sheet' | 'dialog';
  /** Optional z-index class override for nested sheets (defaults to 'z-50'). */
  zIndexClass?: string;
  /** Optional action buttons rendered beside the close button in the header. */
  headerActions?: React.ReactNode;
  /** Omit the edge-to-edge header bottom divider line for cleaner card-based sheets. */
  hideHeaderDivider?: boolean;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const SheetModal: React.FC<SheetModalProps> = ({
  open,
  title,
  subtitle,
  maxWidthClass = 'sm:max-w-[540px] md:max-w-[540px] md:mx-auto',
  mobileMaxHeightClass = 'max-h-[85dvh]',
  desktopLayout = 'center',
  mobileLayout = 'sheet',
  zIndexClass = 'z-50',
  headerActions,
  hideHeaderDivider = false,
  onClose,
  footer,
  children,
}) => {
  const isDrawer = desktopLayout === 'drawer';
  const isCenteredDialog = mobileLayout === 'dialog';
  const {rendered, isDragging, backdropRef, panelRef, scrollBodyRef, panelStyle, backdropStyle, dragHandlers} =
    useFluidSheet({
      open,
      onClose: () => {
        if (!isCenteredDialog) hapticDismiss();
        onClose();
      },
      enableDrag: !isCenteredDialog,
      pushBackCanvas: !isDrawer && !isCenteredDialog,
      desktopSlideFromRight: isDrawer,
    });

  // Preserve title/subtitle/footer/children snapshot while exiting so closing never collapses height or flips mode
  const exitSnapshotRef = useRef<{
    title: string;
    subtitle?: string;
    headerActions?: React.ReactNode;
    footer?: React.ReactNode;
    children: React.ReactNode;
  } | null>(null);

  if (open) {
    exitSnapshotRef.current = {title, subtitle, headerActions, footer, children};
  } else if (!rendered) {
    exitSnapshotRef.current = null;
  }

  const displayTitle = open ? title : (exitSnapshotRef.current?.title ?? title);
  const displaySubtitle = open ? subtitle : (exitSnapshotRef.current?.subtitle ?? subtitle);
  const displayHeaderActions = open ? headerActions : (exitSnapshotRef.current?.headerActions ?? headerActions);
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
      ref={backdropRef}
      style={backdropStyle}
      className={`fixed inset-0 w-screen ${zIndexClass} flex ${
        isCenteredDialog
          ? 'items-center justify-center p-4 glass-backdrop'
          : isDrawer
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
        data-dialog-mode={isCenteredDialog ? 'center' : 'sheet'}
        style={panelStyle}
        className={`w-full max-w-full m-0 ${maxWidthClass} ${
          isCenteredDialog
            ? 'max-h-[88dvh] rounded-[20px] border'
            : isDrawer
              ? `${mobileMaxHeightClass} sm:max-h-none sm:h-full rounded-t-[28px] sm:rounded-t-none sm:rounded-l-[28px] sm:rounded-r-none border-t sm:border-t-0 sm:border-l`
              : `${mobileMaxHeightClass} rounded-t-[28px] sm:rounded-[28px] border-t sm:border`
        } flex flex-col bg-white dark:bg-[var(--surface-card)] border-[var(--border-subtle)] glass-sheet overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top drag-to-dismiss zone on mobile sheets (completely disabled on centered dialogs) */}
        <div
          {...(isCenteredDialog ? {} : dragHandlers)}
          {...(isCenteredDialog ? {} : {'data-sheet-handle': ''})}
          className={`shrink-0 select-none bg-white dark:bg-[var(--surface-card)] ${
            isCenteredDialog
              ? ''
              : `min-h-[44px] touch-none sm:touch-auto ${
                  isDragging ? 'cursor-grabbing' : 'cursor-grab sm:cursor-default'
                }`
          }`}
        >
          {!isCenteredDialog && (
            <div className="pt-2.5 pb-1 sm:hidden flex justify-center">
              <div
                className={`h-1.5 w-10 origin-center rounded-full transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                  isDragging
                    ? 'scale-x-[1.2] bg-[#9A95B2] dark:bg-[#70727A]'
                    : 'scale-x-100 bg-[#D4D0E5] dark:bg-[#3A3B3F]'
                }`}
              />
            </div>
          )}

          <div
            className={`flex items-start justify-between gap-3 ${
              isCenteredDialog
                ? 'px-5 pt-5 pb-2'
                : hideHeaderDivider
                  ? 'px-4 sm:px-6 pt-2.5 sm:pt-5 pb-2'
                  : 'px-4 sm:px-6 pt-2.5 sm:pt-6 pb-3.5 sm:pb-4 border-b border-[#15102A]/[0.06] dark:border-white/[0.08]'
            }`}
          >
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
            <div
              className="flex items-center gap-1 shrink-0 -mr-1.5 -mt-1"
              onPointerDown={(e) => e.stopPropagation()}
            >
              {displayHeaderActions}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl text-[#4E5D6C] hover:bg-[#F2F0FE] dark:text-[#9AA8B6] dark:hover:bg-white/[0.07] transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        <div className="relative flex-1 min-h-0 flex flex-col bg-white dark:bg-[var(--surface-card)]">
          <div
            ref={scrollBodyRef}
            data-sheet-body
            className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y ${
              isCenteredDialog
                ? displayFooter
                  ? 'px-5 pt-2 pb-4'
                  : 'px-5 pt-2 pb-5'
                : `px-4 sm:px-6 py-4 sm:py-5 ${
                    displayFooter
                      ? 'pb-6'
                      : 'pb-[max(24px,env(safe-area-inset-bottom,0px))]'
                  }`
            }`}
          >
            {displayChildren}
          </div>
          {displayFooter && !isCenteredDialog && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-white dark:from-[var(--surface-card)] to-transparent"
            />
          )}
        </div>

        {displayFooter && (
          <div
            className={`shrink-0 bg-white dark:bg-[var(--surface-card)] ${
              isCenteredDialog
                ? 'px-5 pt-1 pb-4'
                : 'border-t border-[var(--border-subtle)] px-4 sm:px-6 py-3 pb-[max(16px,env(safe-area-inset-bottom,0px))]'
            }`}
          >
            {displayFooter}
          </div>
        )}
      </motion.div>
    </motion.div>,
    document.body
  );
};
