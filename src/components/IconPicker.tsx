import React, {useMemo, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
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
import {
  CATEGORY_COLOR_META,
  type CategoryColor,
  type CategoryIconKey,
} from '../types/finance';

interface EmojiEntry {
  emoji: string;
  label: string;
  keywords: string;
}

const CURATED_EMOJIS: EmojiEntry[] = [
  // Food & Coffee
  {emoji: '☕', label: 'Coffee', keywords: 'coffee cafe latte starbucks pickup zus'},
  {emoji: '🧋', label: 'Milk Tea', keywords: 'boba milk tea coco gong cha drinks'},
  {emoji: '🍜', label: 'Ramen / Noodles', keywords: 'ramen noodles pho soup dining food'},
  {emoji: '🍔', label: 'Fast Food', keywords: 'burger jollibee mcdo kfc takeout'},
  {emoji: '🍗', label: 'Chicken', keywords: 'chicken jollibee inasal bonchon frankies'},
  {emoji: '🍕', label: 'Pizza', keywords: 'pizza greenwich snacks delivery'},
  {emoji: '🍣', label: 'Japanese', keywords: 'sushi dining restaurant treat'},
  {emoji: '🥗', label: 'Healthy Food', keywords: 'salad meal prep lunch dinner'},
  {emoji: '🛒', label: 'Groceries', keywords: 'grocery supermarket puregold sm snr landers'},
  {emoji: '🍰', label: 'Dessert', keywords: 'cake bakery pastry merienda'},
  {emoji: '🍺', label: 'Drinks', keywords: 'beer bar hangout night out'},
  // Transport & Commute
  {emoji: '🚆', label: 'Train / MRT', keywords: 'mrt lrt train beep commute'},
  {emoji: '🚌', label: 'Bus / Jeep', keywords: 'bus carousel jeepney commute'},
  {emoji: '🛵', label: 'Moto Ride', keywords: 'angkas moveit joyride motorcycle'},
  {emoji: '🚗', label: 'Car / Grab', keywords: 'grab car taxi drive parking'},
  {emoji: '⛽', label: 'Fuel', keywords: 'gas fuel petron shell caltex'},
  {emoji: '🛣️', label: 'Tolls / RFID', keywords: 'easytrip autosweep toll slex nlex'},
  // Home & Bills
  {emoji: '🏠', label: 'Home / Rent', keywords: 'house rent condo apartment mortgage'},
  {emoji: '⚡', label: 'Electric', keywords: 'meralco electricity utility bills'},
  {emoji: '💧', label: 'Water', keywords: 'maynilad manila water utility bills'},
  {emoji: '📶', label: 'Internet / WiFi', keywords: 'pldt converge wifi fiber broadband'},
  {emoji: '📱', label: 'Mobile / Load', keywords: 'globe smart dito gomo phone load'},
  {emoji: '🔧', label: 'Repairs', keywords: 'tools fix maintenance home'},
  {emoji: '🧺', label: 'Laundry', keywords: 'laundry cleaning chores'},
  // Money & Goals
  {emoji: '💰', label: 'Savings', keywords: 'money bag savings emergency fund salary'},
  {emoji: '💵', label: 'Cash', keywords: 'allowance cash payroll income'},
  {emoji: '💳', label: 'Credit Card', keywords: 'card installment payment'},
  {emoji: '📈', label: 'Investments', keywords: 'stocks crypto chart portfolio'},
  {emoji: '🏦', label: 'Bank / Loans', keywords: 'bank mortgage loan tax'},
  {emoji: '🛡️', label: 'Insurance', keywords: 'shield protection hmo life'},
  {emoji: '💼', label: 'Work', keywords: 'job freelance business income'},
  {emoji: '🎯', label: 'Goal', keywords: 'target milestone bucket list'},
  // Tech & Subscriptions
  {emoji: '🎬', label: 'Movies / Netflix', keywords: 'netflix disney cinema streaming'},
  {emoji: '🎵', label: 'Music / Spotify', keywords: 'spotify apple music concert'},
  {emoji: '🎮', label: 'Gaming', keywords: 'steam valorant psn games'},
  {emoji: '💻', label: 'Software / Tech', keywords: 'laptop chatgpt claude cursor icloud'},
  {emoji: '📺', label: 'TV / YouTube', keywords: 'youtube streaming subscription'},
  // Health & Care
  {emoji: '💊', label: 'Pharmacy', keywords: 'medicine watsons mercury vitamins'},
  {emoji: '🏥', label: 'Hospital', keywords: 'clinic doctor medical checkup'},
  {emoji: '🦷', label: 'Dentist', keywords: 'dental teeth clinic'},
  {emoji: '🏋️', label: 'Gym / Fitness', keywords: 'workout gym sports anytime fitness'},
  {emoji: '💇', label: 'Haircut / Salon', keywords: 'barber salon grooming skincare'},
  {emoji: '🧘', label: 'Wellness', keywords: 'spa massage self-care'},
  // Shopping & Lifestyle
  {emoji: '🛍️', label: 'Shopping', keywords: 'shopee lazada tiktok mall online'},
  {emoji: '👕', label: 'Clothes', keywords: 'apparel uniqlo zara shirt fashion'},
  {emoji: '👟', label: 'Shoes', keywords: 'sneakers nike adidas shopping'},
  {emoji: '🎁', label: 'Gifts', keywords: 'present birthday celebration'},
  {emoji: '📚', label: 'Education', keywords: 'books school tuition course'},
  {emoji: '🐾', label: 'Pets', keywords: 'dog cat vet pet food'},
  {emoji: '👶', label: 'Family / Baby', keywords: 'kids family parents baby'},
  {emoji: '💐', label: 'Dates / Flowers', keywords: 'date anniversary partner love'},
  {emoji: '📸', label: 'Hobbies', keywords: 'camera photography creative'},
  // Travel
  {emoji: '✈️', label: 'Flights', keywords: 'plane travel trip vacation japan'},
  {emoji: '🏖️', label: 'Beach / Resort', keywords: 'beach getaway boracay palawan'},
  {emoji: '🏨', label: 'Hotel', keywords: 'airbnb staycation accommodation'},
  {emoji: '🧳', label: 'Luggage', keywords: 'travel packing itinerary'},
  {emoji: '✨', label: 'Sparkles', keywords: 'personal treat misc special'},
];

function extractFirstGrapheme(raw: string): string {
  const clean = raw.trim();
  if (!clean) return '';
  const IntlWithSeg = Intl as typeof Intl & {
    Segmenter?: new (
      locale?: string,
      options?: {granularity: 'grapheme'}
    ) => {segment: (input: string) => Iterable<{segment: string}>};
  };
  if (typeof IntlWithSeg.Segmenter === 'function') {
    const seg = new IntlWithSeg.Segmenter(undefined, {granularity: 'grapheme'});
    for (const part of seg.segment(clean)) {
      return part.segment;
    }
  }
  return Array.from(clean)[0] ?? '';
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
  const [customEmojiInput, setCustomEmojiInput] = useState('');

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

  const filteredEmojis = useMemo(() => {
    if (!query) return CURATED_EMOJIS;
    return CURATED_EMOJIS.filter(
      (item) =>
        item.emoji.includes(query) ||
        item.label.toLowerCase().includes(query) ||
        item.keywords.toLowerCase().includes(query)
    );
  }, [query]);

  const handleSelect = (next: CategoryIconKey) => {
    triggerHaptic('selection');
    onChange(next);
    setOpen(false);
    setSearch('');
  };

  const applyCustomEmoji = () => {
    const grapheme = extractFirstGrapheme(customEmojiInput);
    if (!grapheme) return;
    handleSelect(grapheme);
    setCustomEmojiInput('');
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
            : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] hover:border-brand-ink/40'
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
            className={`h-3.5 w-3.5 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {/* Expanded Collapsible Tray */}
      <AnimatePresence initial={false}>
        {open && !disabled && (
          <motion.div
            key="icon-picker-tray"
            initial={{opacity: 0, height: 0}}
            animate={{opacity: 1, height: 'auto'}}
            exit={{opacity: 0, height: 0}}
            transition={{duration: 0.14, ease: MOTION_EASINGS.easeOut}}
            className="overflow-hidden"
          >
            <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#100E1B] p-3 space-y-2.5 shadow-sm">
              {/* Search + Icons/Emoji Tabs */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#738291]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search icons or emojis..."
                    aria-label="Search icons or emojis"
                    className="w-full min-h-[34px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#161326] pl-8 pr-7 text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none"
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
                        ? 'bg-white dark:bg-[#262338] text-[#111820] dark:text-[#F1F5F9] shadow-xs'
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
                        ? 'bg-white dark:bg-[#262338] text-[#111820] dark:text-[#F1F5F9] shadow-xs'
                        : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                    }`}
                  >
                    Emoji
                  </button>
                </div>
              </div>

              {tab === 'icons' ? (
                <div className="max-h-52 overflow-y-auto pr-0.5 space-y-2.5">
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
                                    : 'border-[#E2E0EC] dark:border-[#262338] text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B]'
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
                <div className="space-y-2.5">
                  {/* Quick custom OS emoji input */}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={customEmojiInput}
                      onChange={(e) => setCustomEmojiInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          applyCustomEmoji();
                        }
                      }}
                      placeholder="Type or paste any emoji (e.g. 🥟, 🎸)"
                      aria-label="Custom emoji"
                      className="flex-1 min-h-[34px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#161326] px-3 text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={!customEmojiInput.trim()}
                      onClick={applyCustomEmoji}
                      className="min-h-[34px] rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-45 transition"
                    >
                      Use
                    </button>
                  </div>

                  <div className="max-h-48 overflow-y-auto pr-0.5">
                    {filteredEmojis.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[#738291]">
                        No preset emojis match "{search}". Paste any emoji above!
                      </p>
                    ) : (
                      <div className="grid grid-cols-7 sm:grid-cols-9 gap-1.5">
                        {filteredEmojis.map((item) => {
                          const active = value === item.emoji;
                          return (
                            <button
                              key={item.emoji}
                              type="button"
                              onClick={() => handleSelect(item.emoji)}
                              title={item.label}
                              aria-label={`${item.label} ${item.emoji}`}
                              className={`flex min-h-[38px] items-center justify-center rounded-xl border text-lg leading-none transition ${
                                active
                                  ? 'border-brand-ink bg-accent'
                                  : 'border-[#E2E0EC] dark:border-[#262338] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B]'
                              }`}
                            >
                              {item.emoji}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
