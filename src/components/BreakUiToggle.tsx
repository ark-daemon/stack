import React, {useEffect, useState} from 'react';
import type {BreakUiMode} from '../lib/breakUiFixtures';

interface BreakUiToggleProps {
  mode: BreakUiMode | null;
  onChange: (next: BreakUiMode | null) => void;
}

const SEGMENTS: {value: BreakUiMode | null; label: string}[] = [
  {value: null, label: 'Live'},
  {value: 'demo', label: 'Demo'},
  {value: 'worst', label: 'Worst case'},
  {value: 'empty', label: 'Empty'},
  {value: 'one', label: 'One'},
  {value: 'huge', label: '1,200 rows'},
];

function hasOpenOverlay(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.documentElement.hasAttribute('data-scroll-locked')) return true;
  return Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'));
}

export const BreakUiToggle: React.FC<BreakUiToggleProps> = ({mode, onChange}) => {
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 400
  );
  const [overlayOpen, setOverlayOpen] = useState<boolean>(() => hasOpenOverlay());

  useEffect(() => {
    if (!import.meta.env.DEV || typeof document === 'undefined') return;
    const sync = () => setOverlayOpen(hasOpenOverlay());
    sync();

    const docObserver = new MutationObserver(sync);
    docObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-scroll-locked'],
    });
    const bodyObserver = new MutationObserver(sync);
    bodyObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['role', 'aria-modal'],
    });

    return () => {
      docObserver.disconnect();
      bodyObserver.disconnect();
    };
  }, []);

  if (!import.meta.env.DEV || overlayOpen) {
    return null;
  }

  if (collapsed) {
    return (
      <div
        className="fixed bottom-[84px] lg:bottom-2 left-1/2 -translate-x-1/2 z-20 font-sans"
        style={{fontFamily: 'system-ui, -apple-system, sans-serif'}}
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="rounded-full border border-black/15 dark:border-white/15 bg-[#e5e7eb]/95 dark:bg-[var(--surface-elevated)]/95 px-3 py-1 text-[11px] font-medium text-[#111827] dark:text-[#f3f2fa] shadow-md hover:bg-white dark:hover:bg-[#2a2640]"
        >
          UI: {SEGMENTS.find((s) => s.value === mode)?.label ?? 'Live'}
        </button>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="Break-UI fixture switcher"
      className="fixed bottom-[84px] lg:bottom-2 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-0.75rem)] overflow-x-auto overscroll-x-contain no-scrollbar rounded-full border border-black/15 dark:border-white/15 bg-[#e5e7eb]/95 dark:bg-[var(--surface-elevated)]/95 p-0.5 shadow-md"
      style={{fontFamily: 'system-ui, -apple-system, sans-serif'}}
    >
      <div className="inline-flex items-center gap-0.5 whitespace-nowrap">
        {SEGMENTS.map((seg) => {
          const active = mode === seg.value;
          return (
            <button
              key={seg.label}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(seg.value)}
              className={`no-press rounded-full px-1.5 py-1 sm:px-2.5 text-[10px] sm:text-[11px] font-medium ${
                active
                  ? 'bg-white dark:bg-white/15 text-[#111827] dark:text-white shadow-xs'
                  : 'text-[#4b5563] dark:text-[#a8a4bc] hover:text-[#111827] dark:hover:text-white'
              }`}
            >
              {seg.label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          title="Collapse dev toggle"
          aria-label="Collapse dev toggle"
          className="no-press ml-0.5 rounded-full px-2 py-1 text-[10px] sm:text-[11px] font-medium text-[#6b7280] dark:text-[#9893ad] hover:text-[#111827] dark:hover:text-white"
        >
          −
        </button>
      </div>
    </div>
  );
};
