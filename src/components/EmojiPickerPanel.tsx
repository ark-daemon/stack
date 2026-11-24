import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { CATEGORY_EMOJI_LIBRARY } from '../domain/entryConfig';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { cn } from '../lib/utils';

interface EmojiPickerFieldProps {
  selectedEmoji: string;
  accentColor?: string;
  onSelect: (emoji: string) => void;
  buttonAriaLabel?: string;
  searchAriaLabel?: string;
}

/**
 * Reusable circular emoji trigger button paired with a toggleable searchable emoji grid.
 */
export const EmojiPickerPopoverField: React.FC<EmojiPickerFieldProps> = ({
  selectedEmoji,
  accentColor = '#9A5B0C',
  onSelect,
  buttonAriaLabel = 'Choose emoji icon',
  searchAriaLabel = 'Search emoji icons',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? CATEGORY_EMOJI_LIBRARY.filter(
          (item) =>
            item.keywords.includes(q) ||
            item.section.toLowerCase().includes(q) ||
            item.emoji === q
        )
      : CATEGORY_EMOJI_LIBRARY;

    const map = new Map<string, (typeof CATEGORY_EMOJI_LIBRARY)[number][]>();
    for (const item of list) {
      const group = map.get(item.section) || [];
      group.push(item);
      map.set(item.section, group);
    }
    return Array.from(map.entries());
  }, [query]);

  return (
    <div className="relative">
      <Button
        type="button"
        variant="outline"
        aria-label={buttonAriaLabel}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={{
          backgroundColor: `${accentColor}1A`,
          borderColor: `${accentColor}45`,
        }}
        className="size-10 rounded-full p-0 text-lg shrink-0 hover:scale-105 transition-transform"
      >
        <span>{selectedEmoji}</span>
      </Button>

      {open && (
        <div
          role="region"
          aria-label="Emoji picker options"
          className="absolute left-0 top-12 z-50 w-72 sm:w-80 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-xl p-3 space-y-2.5"
        >
          <div className="relative flex items-center">
            <Search
              className="size-3.5 text-[var(--text-muted)] absolute left-3 pointer-events-none"
              aria-hidden="true"
            />
            <Input
              type="search"
              autoFocus
              aria-label={searchAriaLabel}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search emoji..."
              className="pl-8 h-8 text-xs rounded-xl bg-[var(--bg-elevated)] border-[var(--border-subtle)]"
            />
          </div>

          <div className="max-h-52 overflow-y-auto space-y-2.5 pr-1">
            {filteredSections.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-4 text-center">
                No matching icons for &ldquo;{query}&rdquo;
              </p>
            ) : (
              filteredSections.map(([section, items]) => (
                <div key={section} className="space-y-1">
                  <div className="text-[11px] font-medium text-[var(--text-muted)] px-1">
                    {section}
                  </div>
                  <div className="grid grid-cols-8 gap-1">
                    {items.map((opt) => (
                      <button
                        key={opt.emoji}
                        type="button"
                        aria-label={`Select ${opt.emoji} (${opt.keywords.split(' ')[0]})`}
                        onClick={() => {
                          onSelect(opt.emoji);
                          setOpen(false);
                        }}
                        className={cn(
                          'size-8 rounded-lg flex items-center justify-center text-base hover:bg-[var(--brand-tint)] transition-colors',
                          selectedEmoji === opt.emoji &&
                            'bg-[var(--brand-tint)] ring-1 ring-[var(--brand-primary)]'
                        )}
                      >
                        {opt.emoji}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
