import React from 'react';
import stakdPuppyIcon from '../assets/brand/stakd-puppy-icon.webp';
import {
  Baby,
  BookOpen,
  Briefcase,
  Building2,
  Bus,
  Camera,
  Car,
  Coffee,
  CreditCard,
  Dumbbell,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  Heart,
  Home,
  type IconWeight,
  Landmark,
  Layers,
  Music,
  PawPrint,
  PiggyBank,
  Pill,
  Pizza,
  Plane,
  Scissors,
  Shield,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Stethoscope,
  Ticket,
  TrendingUp,
  Tv,
  Utensils,
  Wallet,
  Wifi,
  Wrench,
  Zap,
} from './icons';
import type {CategoryIconKey} from '../types/finance';

export type IconGroupKey =
  | 'Food'
  | 'Transport'
  | 'Home'
  | 'Money'
  | 'Tech'
  | 'Health'
  | 'Lifestyle'
  | 'Travel';

export interface CategoryIconOption {
  key: CategoryIconKey;
  label: string;
  group: IconGroupKey;
  keywords?: string;
}

export const ICON_PICKER_GROUPS: IconGroupKey[] = [
  'Food',
  'Transport',
  'Home',
  'Money',
  'Tech',
  'Health',
  'Lifestyle',
  'Travel',
];

export const CATEGORY_ICON_OPTIONS: CategoryIconOption[] = [
  // Food
  {key: 'utensils', label: 'Dining', group: 'Food', keywords: 'restaurant meal eat lunch dinner'},
  {key: 'coffee', label: 'Coffee', group: 'Food', keywords: 'cafe latte tea drinks milk tea'},
  {key: 'shopping-cart', label: 'Groceries', group: 'Food', keywords: 'market supermarket food'},
  {key: 'pizza', label: 'Takeout', group: 'Food', keywords: 'delivery fast food snacks'},
  // Transport
  {key: 'bus', label: 'Commute', group: 'Transport', keywords: 'mrt lrt jeep transit beep'},
  {key: 'car', label: 'Transport', group: 'Transport', keywords: 'grab ride taxi drive angkas'},
  {key: 'fuel', label: 'Fuel', group: 'Transport', keywords: 'gasoline petrol diesel toll'},
  // Home
  {key: 'home', label: 'Housing', group: 'Home', keywords: 'rent mortgage apartment'},
  {key: 'building-2', label: 'Condo / HOA', group: 'Home', keywords: 'assoc dues building'},
  {key: 'zap', label: 'Bills', group: 'Home', keywords: 'electric meralco water utilities'},
  {key: 'wrench', label: 'Repairs', group: 'Home', keywords: 'maintenance tools fix'},
  // Money
  {key: 'wallet', label: 'Allowance', group: 'Money', keywords: 'cash budget spending'},
  {key: 'piggy-bank', label: 'Savings', group: 'Money', keywords: 'emergency fund reserve goal'},
  {key: 'credit-card', label: 'Cards', group: 'Money', keywords: 'credit debt installment'},
  {key: 'landmark', label: 'Loans / Tax', group: 'Money', keywords: 'bank loan government'},
  {key: 'trending-up', label: 'Investing', group: 'Money', keywords: 'stocks crypto portfolio'},
  {key: 'briefcase', label: 'Work', group: 'Money', keywords: 'salary payroll income freelance'},
  {key: 'shield', label: 'Insurance', group: 'Money', keywords: 'protection hmo life policy'},
  // Tech
  {key: 'wifi', label: 'Internet', group: 'Tech', keywords: 'fiber pldt converge broadband'},
  {key: 'smartphone', label: 'Mobile', group: 'Tech', keywords: 'load promo globe smart dito'},
  {key: 'tv', label: 'Streaming', group: 'Tech', keywords: 'netflix youtube disney subscriptions'},
  {key: 'gamepad-2', label: 'Gaming', group: 'Tech', keywords: 'steam valorant psn games'},
  // Health
  {key: 'heart', label: 'Wellness', group: 'Health', keywords: 'care therapy mental'},
  {key: 'stethoscope', label: 'Medical', group: 'Health', keywords: 'doctor hospital clinic dentist'},
  {key: 'pill', label: 'Pharmacy', group: 'Health', keywords: 'medicine watsons mercury vitamins'},
  {key: 'dumbbell', label: 'Fitness', group: 'Health', keywords: 'gym workout sports'},
  {key: 'scissors', label: 'Self-Care', group: 'Health', keywords: 'haircut barber salon grooming'},
  // Lifestyle
  {key: 'shopping-bag', label: 'Shopping', group: 'Lifestyle', keywords: 'shopee lazada mall retail'},
  {key: 'shirt', label: 'Apparel', group: 'Lifestyle', keywords: 'clothes shoes uniqlo fashion'},
  {key: 'music', label: 'Music', group: 'Lifestyle', keywords: 'spotify concerts audio'},
  {key: 'ticket', label: 'Events', group: 'Lifestyle', keywords: 'movies cinema concert'},
  {key: 'camera', label: 'Hobbies', group: 'Lifestyle', keywords: 'photo creative gear'},
  {key: 'graduation-cap', label: 'Education', group: 'Lifestyle', keywords: 'tuition course learning'},
  {key: 'book-open', label: 'Books', group: 'Lifestyle', keywords: 'reading study kindle'},
  {key: 'paw-print', label: 'Pets', group: 'Lifestyle', keywords: 'dog cat vet pet food'},
  {key: 'baby', label: 'Family', group: 'Lifestyle', keywords: 'kids parents baby support'},
  {key: 'gift', label: 'Gifts', group: 'Lifestyle', keywords: 'presents birthday celebration'},
  {key: 'sparkles', label: 'Personal', group: 'Lifestyle', keywords: 'misc treat yourself'},
  {key: 'layers', label: 'General', group: 'Lifestyle', keywords: 'other default uncategorized'},
  // Travel
  {key: 'plane', label: 'Travel', group: 'Travel', keywords: 'flight trip vacation hotel'},
];

const KNOWN_ICON_KEYS = new Set<string>(CATEGORY_ICON_OPTIONS.map((o) => o.key));

/** Returns true when an icon string is a custom emoji rather than a built-in vector icon key. */
export function isEmojiIcon(icon?: string | null): boolean {
  const clean = (icon ?? '').trim();
  if (!clean) return false;
  if (KNOWN_ICON_KEYS.has(clean)) return false;
  // Built-in icon slugs only use ASCII letters, digits, and hyphens.
  return !/^[a-z0-9-]+$/i.test(clean);
}

export function getIconLabel(icon?: string | null): string {
  const clean = (icon ?? '').trim();
  if (!clean) return 'General';
  if (isEmojiIcon(clean)) return 'Emoji';
  return CATEGORY_ICON_OPTIONS.find((o) => o.key === clean)?.label ?? 'General';
}

function emojiSizeClass(className: string): string {
  if (/\bh-6\b|\bw-6\b/.test(className)) return 'text-xl';
  if (/\bh-5\b|\bw-5\b/.test(className)) return 'text-lg';
  if (/\bh-3\.5\b|\bw-3\.5\b|\bh-3\b|\bw-3\b/.test(className)) return 'text-[13px]';
  return 'text-[15px]';
}

export const CategoryIcon: React.FC<{
  icon: CategoryIconKey;
  className?: string;
  weight?: IconWeight;
}> = ({icon, className = 'h-4 w-4', weight = 'duotone'}) => {
  if (isEmojiIcon(icon)) {
    return (
      <span
        role="img"
        aria-hidden="true"
        className={`inline-flex items-center justify-center leading-none select-none ${emojiSizeClass(className)} ${className}`}
      >
        {icon.trim()}
      </span>
    );
  }

  switch (icon) {
    case 'home':
      return <Home className={className} weight={weight} />;
    case 'utensils':
      return <Utensils className={className} weight={weight} />;
    case 'shopping-cart':
      return <ShoppingCart className={className} weight={weight} />;
    case 'coffee':
      return <Coffee className={className} weight={weight} />;
    case 'pizza':
      return <Pizza className={className} weight={weight} />;
    case 'car':
      return <Car className={className} weight={weight} />;
    case 'bus':
      return <Bus className={className} weight={weight} />;
    case 'fuel':
      return <Fuel className={className} weight={weight} />;
    case 'shopping-bag':
      return <ShoppingBag className={className} weight={weight} />;
    case 'shirt':
      return <Shirt className={className} weight={weight} />;
    case 'zap':
      return <Zap className={className} weight={weight} />;
    case 'wifi':
      return <Wifi className={className} weight={weight} />;
    case 'smartphone':
      return <Smartphone className={className} weight={weight} />;
    case 'tv':
      return <Tv className={className} weight={weight} />;
    case 'gamepad-2':
      return <Gamepad2 className={className} weight={weight} />;
    case 'music':
      return <Music className={className} weight={weight} />;
    case 'ticket':
      return <Ticket className={className} weight={weight} />;
    case 'camera':
      return <Camera className={className} weight={weight} />;
    case 'heart':
      return <Heart className={className} weight={weight} />;
    case 'stethoscope':
      return <Stethoscope className={className} weight={weight} />;
    case 'pill':
      return <Pill className={className} weight={weight} />;
    case 'dumbbell':
      return <Dumbbell className={className} weight={weight} />;
    case 'scissors':
      return <Scissors className={className} weight={weight} />;
    case 'plane':
      return <Plane className={className} weight={weight} />;
    case 'building-2':
      return <Building2 className={className} weight={weight} />;
    case 'wrench':
      return <Wrench className={className} weight={weight} />;
    case 'graduation-cap':
      return <GraduationCap className={className} weight={weight} />;
    case 'book-open':
      return <BookOpen className={className} weight={weight} />;
    case 'paw-print':
      return <PawPrint className={className} weight={weight} />;
    case 'baby':
      return <Baby className={className} weight={weight} />;
    case 'briefcase':
      return <Briefcase className={className} weight={weight} />;
    case 'landmark':
      return <Landmark className={className} weight={weight} />;
    case 'credit-card':
      return <CreditCard className={className} weight={weight} />;
    case 'piggy-bank':
      return <PiggyBank className={className} weight={weight} />;
    case 'trending-up':
      return <TrendingUp className={className} weight={weight} />;
    case 'shield':
      return <Shield className={className} weight={weight} />;
    case 'wallet':
      return <Wallet className={className} weight={weight} />;
    case 'gift':
      return <Gift className={className} weight={weight} />;
    case 'sparkles':
      return <Sparkles className={className} weight={weight} />;
    default:
      return <Layers className={className} weight={weight} />;
  }
};

export const StakdMark: React.FC<{className?: string}> = ({className = 'h-8 w-8'}) => (
  <img
    src={stakdPuppyIcon}
    alt=""
    width={64}
    height={64}
    decoding="async"
    aria-hidden="true"
    draggable={false}
    className={`rounded-[26%] object-cover ring-1 ring-inset ring-[#141224]/[0.08] dark:ring-white/[0.14] select-none ${className}`}
  />
);

export const VelaMark = StakdMark;
