import React, {Suspense, useEffect, useMemo, useState} from 'react';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {ChevronDown, Search, X} from './icons';
import {
  CATEGORY_ICON_OPTIONS,
  CategoryIcon,
  ICON_PICKER_GROUPS,
  getIconLabel,
  isEmojiIcon,
} from './CategoryIcon';
import {MOTION_EASINGS} from '../lib/fluidPhysics';
import {triggerHaptic} from '../lib/haptics';
import {lazyWithRetry} from '../lib/lazyRetry';
import {
  CATEGORY_COLOR_META,
  type CategoryColor,
  type CategoryIconKey,
} from '../types/finance';

const LazyNativeEmojiPicker = lazyWithRetry(() => import('./NativeEmojiPicker'));

function useDocumentDarkMode(): boolean {
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const sync = () => setIsDark(root.classList.contains('dark'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, {attributes: true, attributeFilter: ['class']});
    return () => observer.disconnect();
  }, []);

  return isDark;
}

export interface IconPickerProps {
  value: CategoryIconKey;
  onChange: (next: CategoryIconKey) => void;
  color?: CategoryColor;
  disabled?: boolean;
  label?: string;
}

export const IconPicker: React.FC<IconPickerProps> = ({
  value,
  onChange,
  color = 'indigo',
  disabled = false,
  label = 'Icon or Emoji',
}) => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'icons' | 'emoji'>(() =>
    isEmojiIcon(value) ? 'emoji' : 'icons'
  );
  const [search, setSearch] = useState('');
  const isDark = useDocumentDarkMode();
  const prefersReduced = useReducedMotion();

  const colorMeta = CATEGORY_COLOR_META[color] ?? CATEGORY_COLOR_META.indigo;
  const query = search.trim().toLowerCase();

  const groupedIcons = useMemo(() => {
    const filtered = query
      ? CATEGORY_ICON_OPTIONS.filter(
          (opt) =>
            opt.label.toLowerCase().includes(query) ||
            opt.key.toLowerCase().includes(query) ||
            opt.group.toLowerCase().includes(query) ||
            (opt.keywords ?? '').toLowerCase().includes(query)
        )
      : CATEGORY_ICON_OPTIONS;

    return ICON_PICKER_GROUPS.map((group) => ({
      group,
      items: filtered.filter((item) => item.group === group),
    })).filter((g) => g.items.length > 0);
  }, [query]);

  const handleSelect = (next: CategoryIconKey) => {
    triggerHaptic('selection');
    onChange(next);
    setOpen(false);
    setSearch('');
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
        {label}
      </label>

      {/* Collapsed Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        aria-expanded={open}
        onClick={() => {
          triggerHaptic('selection');
          if (!open) {
            setTab(isEmojiIcon(value) ? 'emoji' : 'icons');
          }
          setOpen((v) => !v);
        }}
        className={`w-full min-h-[46px] flex items-center justify-between gap-3 rounded-2xl border px-3 py-2 text-left transition disabled:opacity-60 ${
          open
            ? 'border-brand-ink bg-[#F5F4FD] dark:bg-[#1B1830] ring-2 ring-brand-ink/15'
            : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] hover:border-brand-ink/40'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <span
            className={`icon-squircle flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${colorMeta.bg} ${colorMeta.text}`}
          >
            <CategoryIcon icon={value} className="h-4 w-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-medium text-[#111820] dark:text-[#F1F5F9] truncate">
              {isEmojiIcon(value) ? `Emoji (${value})` : getIconLabel(value)}
            </span>
          </span>
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-ink shrink-0">
          <span>{open ? 'Hide' : 'Choose icon'}</span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-150 ease-[var(--ease-out)] ${open ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {/* Expanded Collapsible Tray */}
      <AnimatePresence initial={false}>
        {open && !disabled && (
          <motion.div
            key="icon-picker-tray"
            initial={prefersReduced ? {opacity: 0} : {opacity: 0, y: -4}}
            animate={prefersReduced ? {opacity: 1} : {opacity: 1, y: 0}}
            exit={prefersReduced ? {opacity: 0} : {opacity: 0, y: -4}}
            transition={{duration: 0.14, ease: MOTION_EASINGS.easeOut}}
          >
            <div className="rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[#111114] p-2.5 sm:p-3 space-y-2.5 shadow-sm">
              {/* Top Controls: Icons Search + Icons/Emoji Tabs */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                {tab === 'icons' ? (
                  <div className="relative flex-1 min-w-0">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#738291]" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search icons..."
                      aria-label="Search icons"
                      enterKeyHint="search"
                      autoCapitalize="none"
                      autoCorrect="off"
                      className="w-full min-h-[34px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-card)] pl-8 pr-7 text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch('')}
                        aria-label="Clear icon search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#738291] hover:text-[#111820] dark:hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ) : (
                  <span className="text-[11px] font-medium text-[#6E6C7A] dark:text-[#9A9AA3] px-1">
                    Search any emoji
                  </span>
                )}

                <div
                  role="tablist"
                  aria-label="Icon style"
                  className="surface-recessed grid grid-cols-2 sm:inline-flex rounded-xl p-0.5 shrink-0"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'icons'}
                    onClick={() => {
                      triggerHaptic('selection');
                      setTab('icons');
                    }}
                    className={`min-h-[30px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                      tab === 'icons'
                        ? 'seg-pill-active'
                        : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                    }`}
                  >
                    Icons
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'emoji'}
                    onClick={() => {
                      triggerHaptic('selection');
                      setTab('emoji');
                    }}
                    className={`min-h-[30px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                      tab === 'emoji'
                        ? 'seg-pill-active'
                        : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                    }`}
                  >
                    Emoji
                  </button>
                </div>
              </div>

              {tab === 'icons' ? (
                <div className="max-h-52 overflow-y-auto overscroll-contain pr-0.5 space-y-2.5">
                  {groupedIcons.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#738291]">
                      No icons match "{search}". Try the Emoji tab!
                    </p>
                  ) : (
                    groupedIcons.map(({group, items}) => (
                      <div key={group} className="space-y-1">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8] px-0.5">
                          {group}
                        </p>
                        <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5">
                          {items.map((opt) => {
                            const active = value === opt.key;
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() => handleSelect(opt.key)}
                                title={opt.label}
                                aria-label={opt.label}
                                className={`flex min-h-[38px] items-center justify-center rounded-xl border transition ${
                                  active
                                    ? 'border-brand-ink bg-accent text-brand-ink'
                                    : 'border-[#E2E0EC] dark:border-white/[0.08] text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E]'
                                }`}
                              >
                                <CategoryIcon icon={opt.key} className="h-4 w-4" />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <Suspense
                  fallback={
                    <div className="flex h-[320px] w-full items-center justify-center rounded-xl border border-[#ECEBF5] dark:border-white/[0.08] bg-[#F8F8FC] dark:bg-[#141222] text-xs font-medium text-[#6E6C7A] dark:text-[#9B97B0]">
                      Loading emoji catalog…
                    </div>
                  }
                >
                  <LazyNativeEmojiPicker
                    isDark={isDark}
                    height={320}
                    onSelect={(emoji) => handleSelect(emoji)}
                  />
                </Suspense>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
