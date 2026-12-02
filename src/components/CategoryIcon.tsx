import React from 'react';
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

export const CATEGORY_ICON_OPTIONS: {key: CategoryIconKey; label: string}[] = [
  {key: 'home', label: 'Housing'},
  {key: 'utensils', label: 'Dining'},
  {key: 'shopping-cart', label: 'Groceries'},
  {key: 'coffee', label: 'Coffee'},
  {key: 'pizza', label: 'Takeout'},
  {key: 'car', label: 'Transport'},
  {key: 'bus', label: 'Commute'},
  {key: 'fuel', label: 'Fuel'},
  {key: 'shopping-bag', label: 'Shopping'},
  {key: 'shirt', label: 'Apparel'},
  {key: 'zap', label: 'Bills'},
  {key: 'wifi', label: 'Internet'},
  {key: 'smartphone', label: 'Mobile'},
  {key: 'tv', label: 'Streaming'},
  {key: 'gamepad-2', label: 'Gaming'},
  {key: 'music', label: 'Music'},
  {key: 'ticket', label: 'Events'},
  {key: 'camera', label: 'Hobbies'},
  {key: 'heart', label: 'Wellness'},
  {key: 'stethoscope', label: 'Medical'},
  {key: 'pill', label: 'Pharmacy'},
  {key: 'dumbbell', label: 'Fitness'},
  {key: 'scissors', label: 'Self-Care'},
  {key: 'plane', label: 'Travel'},
  {key: 'building-2', label: 'Condo / HOA'},
  {key: 'wrench', label: 'Repairs'},
  {key: 'graduation-cap', label: 'Education'},
  {key: 'book-open', label: 'Books'},
  {key: 'paw-print', label: 'Pets'},
  {key: 'baby', label: 'Family'},
  {key: 'briefcase', label: 'Work'},
  {key: 'landmark', label: 'Loans / Tax'},
  {key: 'credit-card', label: 'Cards'},
  {key: 'piggy-bank', label: 'Savings'},
  {key: 'trending-up', label: 'Investing'},
  {key: 'shield', label: 'Insurance'},
  {key: 'wallet', label: 'Allowance'},
  {key: 'gift', label: 'Gifts'},
  {key: 'sparkles', label: 'Personal'},
  {key: 'layers', label: 'General'},
];

export const CategoryIcon: React.FC<{
  icon: CategoryIconKey;
  className?: string;
  weight?: IconWeight;
}> = ({icon, className = 'h-4 w-4', weight = 'duotone'}) => {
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
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect width="64" height="64" rx="18" fill="#D8D8FC" stroke="rgba(95, 82, 150, 0.25)" strokeWidth="1.5" />
    <rect x="16" y="18" width="32" height="7.5" rx="3.75" fill="#141224" />
    <rect x="16" y="28.5" width="26" height="7.5" rx="3.75" fill="#42396E" />
    <rect x="16" y="39" width="20" height="7.5" rx="3.75" fill="#5F5296" />
  </svg>
);

export const VelaMark = StakdMark;
