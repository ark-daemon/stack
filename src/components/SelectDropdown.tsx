import React, {useCallback, useEffect, useId, useMemo, useRef, useState} from 'react';
import {Check, ChevronDown, Search, X} from './icons';
import {triggerHaptic} from '../lib/haptics';
import {FloatingPopover} from './FloatingPopover';

export interface SelectOption {
  value: string;
  label: string;
  /** Shorter text shown on the closed trigger button when useful (e.g. "PHP" while menu shows "PHP · Philippine Peso"). */
  shortLabel?: string;
  /** Optional secondary description line shown inside the dropdown menu. */
  sublabel?: string;
  /** Optional right-aligned tabular metadata (e.g. currency code, balance, shortcut). */
  meta?: string;
  /** Optional leading visual (bank logo, category icon, color dot, lucide icon). */
  icon?: React.ReactNode;
  disabled?: boolean;
  /** Extra keywords matched by the dropdown search input. */
  keywords?: string;
}

export interface SelectOptionGroup {
  label?: string;
  options: SelectOption[];
}

export type SelectDropdownVariant = 'field' | 'toolbar' | 'sidebar' | 'compact' | 'inline' | 'ghost';

export interface SelectDropdownProps {
  value: string;
  onChange: (value: string) => void;
  options?: SelectOption[];
  groups?: SelectOptionGroup[];
  placeholder?: string;
  disabled?: boolean;
  variant?: SelectDropdownVariant;
  /** Highlight trigger as actively filtered (useful in toolbar filters). */
  active?: boolean;
  /** Optional prefix label shown softly inside trigger (e.g. "Sort:" or "Type:"). */
  prefixLabel?: string;
  /** Optional fallback leading icon when selected option has no icon of its own. */
  leadingIcon?: React.ReactNode;
  /** Enable search input inside popover. 'auto' enables when >= 10 options. */
  searchable?: boolean | 'auto';
  searchPlaceholder?: string;
  emptyMessage?: string;
  align?: 'left' | 'right' | 'match';
  menuMinWidth?: number;
  menuMaxWidth?: number;
  ariaLabel?: string;
  id?: string;
  className?: string;
  menuClassName?: string;
  onOpenChange?: (open: boolean) => void;
}

export const SelectDropdown: React.FC<SelectDropdownProps> = ({
  value,
  onChange,
  options,
  groups,
  placeholder = 'Select…',
  disabled = false,
  variant = 'field',
  active = false,
  prefixLabel,
  leadingIcon,
  searchable = 'auto',
  searchPlaceholder = 'Search…',
  emptyMessage = 'No matching options',
  align,
  menuMinWidth,
  menuMaxWidth,
  ariaLabel,
  id,
  className = '',
  menuClassName = '',
  onOpenChange,
}) => {
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState<number>(-1);

  const normalizedGroups: SelectOptionGroup[] = useMemo(() => {
    if (groups && groups.length > 0) {
      return groups.filter((g) => g.options.length > 0);
    }
    if (options && options.length > 0) {
      return [{options}];
    }
    return [];
  }, [groups, options]);

  const allOptions = useMemo(
    () => normalizedGroups.flatMap((g) => g.options),
    [normalizedGroups]
  );

  const selectedOption = useMemo(
    () => allOptions.find((opt) => opt.value === value) ?? null,
    [allOptions, value]
  );

  const showSearch = useMemo(() => {
    if (searchable === true) return true;
    if (searchable === false) return false;
    return allOptions.length >= 10;
  }, [searchable, allOptions.length]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalizedGroups;
    return normalizedGroups
      .map((group) => ({
        label: group.label,
        options: group.options.filter((opt) => {
          const hay = `${opt.label} ${opt.shortLabel ?? ''} ${opt.sublabel ?? ''} ${opt.meta ?? ''} ${opt.keywords ?? ''} ${group.label ?? ''}`.toLowerCase();
          return hay.includes(q);
        }),
      }))
      .filter((group) => group.options.length > 0);
  }, [normalizedGroups, query]);

  const flatFilteredOptions = useMemo(
    () => filteredGroups.flatMap((g) => g.options),
    [filteredGroups]
  );

  const setOpenState = useCallback(
    (next: boolean) => {
      setOpen(next);
      onOpenChange?.(next);
      if (!next) {
        setQuery('');
        setActiveIndex(-1);
      }
    },
    [onOpenChange]
  );

  useEffect(() => {
    if (!open) return;
    const selectedIdx = flatFilteredOptions.findIndex(
      (opt) => opt.value === value && !opt.disabled
    );
    if (selectedIdx >= 0) {
      setActiveIndex(selectedIdx);
    } else {
      const firstEnabled = flatFilteredOptions.findIndex((opt) => !opt.disabled);
      setActiveIndex(firstEnabled);
    }
  }, [open, flatFilteredOptions, value]);

  useEffect(() => {
    if (!open) return;
    if (showSearch) {
      const raf = window.requestAnimationFrame(() => {
        if (window.matchMedia('(pointer: fine)').matches) {
          searchInputRef.current?.focus();
        }
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [open, showSearch]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const el = listRef.current?.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`
    );
    el?.scrollIntoView({block: 'nearest'});
  }, [open, activeIndex]);

  const handleToggle = () => {
    if (disabled) return;
    triggerHaptic('selection');
    setOpenState(!open);
  };

  const handleSelect = (opt: SelectOption) => {
    if (opt.disabled) return;
    triggerHaptic('selection');
    onChange(opt.value);
    setOpenState(false);
    triggerRef.current?.focus();
  };

  const moveHighlight = (delta: 1 | -1) => {
    if (flatFilteredOptions.length === 0) return;
    let idx = activeIndex;
    for (let i = 0; i < flatFilteredOptions.length; i++) {
      idx = (idx + delta + flatFilteredOptions.length) % flatFilteredOptions.length;
      if (!flatFilteredOptions[idx].disabled) {
        setActiveIndex(idx);
        return;
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpenState(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveHighlight(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveHighlight(-1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      const first = flatFilteredOptions.findIndex((o) => !o.disabled);
      if (first >= 0) setActiveIndex(first);
    } else if (e.key === 'End') {
      e.preventDefault();
      for (let i = flatFilteredOptions.length - 1; i >= 0; i--) {
        if (!flatFilteredOptions[i].disabled) {
          setActiveIndex(i);
          break;
        }
      }
    } else if (e.key === 'Enter') {
      if (activeIndex >= 0 && flatFilteredOptions[activeIndex]) {
        e.preventDefault();
        handleSelect(flatFilteredOptions[activeIndex]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpenState(false);
      triggerRef.current?.focus();
    } else if (e.key === 'Tab') {
      setOpenState(false);
    }
  };

  const resolvedAlign = align ?? (variant === 'field' || variant === 'sidebar' ? 'match' : 'left');
  const resolvedMinWidth =
    menuMinWidth ??
    (variant === 'field' ? 220 : variant === 'sidebar' ? 200 : variant === 'inline' ? 170 : 210);
  const resolvedMaxWidth =
    menuMaxWidth ?? (resolvedAlign === 'match' ? 560 : 340);

  const triggerStyles = (() => {
    switch (variant) {
      case 'toolbar':
        return `filter-pill-compact min-h-[40px] rounded-xl border px-3 text-[13px] ${
          open
            ? 'border-brand-ink ring-2 ring-brand-ink/20 bg-white dark:bg-[var(--surface-card)] text-[#111820] dark:text-[#F1F5F9]'
            : active
              ? 'border-brand-ink/45 bg-[#E6E6FA]/75 dark:bg-[#21203B]/75 text-brand-ink'
              : 'border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] text-[#111820] dark:text-[#F1F5F9] hover:border-[#C5C0DA] dark:hover:border-[#383354]'
        }`;
      case 'sidebar':
        return `w-full min-h-[38px] rounded-xl border px-2.5 text-xs ${
          open
            ? 'border-brand-ink ring-2 ring-brand-ink/20 bg-white dark:bg-[var(--surface-card)] text-[#111820] dark:text-[#F1F5F9]'
            : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-[#111820] dark:text-[#F1F5F9] hover:border-[#C5C0DA] dark:hover:border-[#383354]'
        }`;
      case 'compact':
        return `min-h-[36px] rounded-xl border px-2.5 text-xs ${
          open
            ? 'border-brand-ink ring-2 ring-brand-ink/20 bg-white dark:bg-[var(--surface-card)] text-[#111820] dark:text-[#F1F5F9]'
            : active
              ? 'border-brand-ink/45 bg-[#E6E6FA]/75 dark:bg-[#21203B]/75 text-brand-ink'
              : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-[#111820] dark:text-[#F1F5F9] hover:border-[#C5C0DA] dark:hover:border-[#383354]'
        }`;
      case 'inline':
        return `min-h-[34px] rounded-lg px-2.5 text-xs ${
          open
            ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
            : 'bg-transparent text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
        }`;
      case 'ghost':
        return `filter-pill-compact min-h-[36px] rounded-xl border px-2.5 text-xs ${
          open || active
            ? 'border-brand-ink/25 bg-[#F2F0FE] dark:bg-[rgba(155,135,245,0.16)] text-brand-ink'
            : 'border-transparent bg-transparent text-[#3B3948] dark:text-[#C4C4CC] hover:bg-[#F2F0FE]/75 dark:hover:bg-white/[0.06] hover:text-[#111820] dark:hover:text-[#F4F4F6]'
        }`;
      case 'field':
      default:
        return `w-full min-h-[46px] rounded-2xl border px-3.5 text-sm ${
          open
            ? 'border-brand-ink ring-2 ring-brand-ink/20 bg-white dark:bg-[var(--surface-input)] text-[#111820] dark:text-[#F1F5F9]'
            : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-[#111820] dark:text-[#F1F5F9] hover:border-[#C5C0DA] dark:hover:border-[#383354]'
        }`;
    }
  })();

  const triggerIcon = selectedOption?.icon ?? leadingIcon;
  const triggerText = selectedOption
    ? selectedOption.shortLabel ?? selectedOption.label
    : placeholder;

  let runningIndex = -1;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        data-active={active ? 'true' : undefined}
        className={`flex items-center justify-between gap-2 text-left transition outline-none disabled:opacity-55 disabled:cursor-not-allowed ${triggerStyles} ${className}`}
      >
        <span className="flex items-center gap-2 min-w-0 flex-1">
          {triggerIcon && (
            <span className="shrink-0 flex items-center justify-center">
              {triggerIcon}
            </span>
          )}
          {prefixLabel && (
            <span className="shrink-0 text-[#738291] dark:text-[#6E7E8F] font-normal">
              {prefixLabel}
            </span>
          )}
          <span
            className={`truncate ${
              selectedOption
                ? 'font-medium'
                : 'text-[#738291] dark:text-[#6E7E8F] font-normal'
            }`}
          >
            {triggerText}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform duration-150 ease-[var(--ease-out)] ${
            open
              ? 'rotate-180 text-brand-ink'
              : active
                ? 'text-brand-ink'
                : 'text-[#738291] dark:text-[#6E7E8F]'
          }`}
        />
      </button>

      <FloatingPopover
        open={open}
        anchorRef={triggerRef}
        onClose={() => setOpenState(false)}
        align={resolvedAlign}
        minWidth={resolvedMinWidth}
        maxWidth={resolvedMaxWidth}
        className={`overflow-hidden ${menuClassName}`}
      >
        <div onKeyDown={handleKeyDown} className="flex flex-col-reverse sm:flex-col min-h-0 max-h-full">
          {showSearch && (
            <div className="shrink-0 p-2 border-t sm:border-t-0 sm:border-b border-[#15102A]/[0.06] dark:border-white/[0.06]">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#738291] dark:text-[#6E7E8F]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  enterKeyHint="search"
                  autoCorrect="off"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="w-full h-10 sm:h-8 rounded-full bg-[#F6F5FB] dark:bg-[var(--surface-input)] pl-8.5 pr-8 text-[13px] sm:text-xs text-[#111820] dark:text-[#F1F5F9] placeholder-[#738291] dark:placeholder-[#6E7E8F] outline-none ring-1 ring-[#15102A]/[0.06] dark:ring-white/[0.07] focus:ring-brand-ink/45 transition"
                />
                {query && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery('');
                      searchInputRef.current?.focus();
                    }}
                    className="absolute right-1.5 flex h-6 w-6 items-center justify-center rounded-full text-[#738291] hover:text-[#111820] dark:hover:text-[#F1F5F9] hover:bg-black/5 dark:hover:bg-white/10 transition"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          <div
            ref={listRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            className="flex-1 min-h-0 max-h-[min(280px,calc(var(--popover-max-h,340px)-60px))] overflow-y-auto overscroll-contain p-1.5 space-y-0.5"
          >
            {filteredGroups.length === 0 ? (
              <div className="px-3 py-5 text-center text-xs text-[#738291] dark:text-[#6E7E8F]">
                {emptyMessage}
              </div>
            ) : (
              filteredGroups.map((group, groupIdx) => (
                <div
                  key={group.label ?? `group-${groupIdx}`}
                  className={
                    groupIdx > 0
                      ? 'pt-1.5 mt-1 border-t border-[#111820]/[0.06] dark:border-white/[0.06]'
                      : ''
                  }
                >
                  {group.label && (
                    <div className="px-2.5 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#738291] dark:text-[#6E7E8F]">
                      {group.label}
                    </div>
                  )}
                  <div className="space-y-0.5">
                    {group.options.map((opt) => {
                      runningIndex += 1;
                      const optionIndex = runningIndex;
                      const isSelected = opt.value === value;
                      const isHighlighted = optionIndex === activeIndex;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          disabled={opt.disabled}
                          data-option-index={optionIndex}
                          onMouseEnter={() => {
                            if (!opt.disabled) setActiveIndex(optionIndex);
                          }}
                          onClick={() => handleSelect(opt)}
                          className={`w-full min-h-[42px] sm:min-h-[36px] flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] transition outline-none disabled:opacity-45 disabled:cursor-not-allowed ${
                            isSelected
                              ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink font-semibold'
                              : isHighlighted
                                ? 'bg-[#F4F3F9] dark:bg-[var(--surface-elevated)] text-[#111820] dark:text-[#F1F5F9]'
                                : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F4F3F9] dark:hover:bg-[#2A2B2E]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0 flex-1">
                            {opt.icon && (
                              <span className="shrink-0 flex items-center justify-center">
                                {opt.icon}
                              </span>
                            )}
                            <span className="min-w-0 flex-1">
                              <span className="block truncate leading-snug">
                                {opt.label}
                              </span>
                              {opt.sublabel && (
                                <span
                                  className={`block truncate text-[11px] font-normal leading-tight mt-0.5 ${
                                    isSelected
                                      ? 'text-brand-ink/80 dark:text-brand-ink/80'
                                      : 'text-[#738291] dark:text-[#6E7E8F]'
                                  }`}
                                >
                                  {opt.sublabel}
                                </span>
                              )}
                            </span>
                          </span>

                          <span className="flex items-center gap-2 shrink-0">
                            {opt.meta && (
                              <span
                                className={`text-[11px] tabular-nums ${
                                  isSelected
                                    ? 'text-brand-ink'
                                    : 'text-[#738291] dark:text-[#6E7E8F]'
                                }`}
                              >
                                {opt.meta}
                              </span>
                            )}
                            {isSelected && (
                              <Check className="h-3.5 w-3.5 text-brand-ink shrink-0" />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </FloatingPopover>
    </>
  );
};
