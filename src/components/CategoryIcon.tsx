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
} from 'lucide-react';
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
}> = ({icon, className = 'h-4 w-4'}) => {
  switch (icon) {
    case 'home':
      return <Home className={className} />;
    case 'utensils':
      return <Utensils className={className} />;
    case 'shopping-cart':
      return <ShoppingCart className={className} />;
    case 'coffee':
      return <Coffee className={className} />;
    case 'pizza':
      return <Pizza className={className} />;
    case 'car':
      return <Car className={className} />;
    case 'bus':
      return <Bus className={className} />;
    case 'fuel':
      return <Fuel className={className} />;
    case 'shopping-bag':
      return <ShoppingBag className={className} />;
    case 'shirt':
      return <Shirt className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'wifi':
      return <Wifi className={className} />;
    case 'smartphone':
      return <Smartphone className={className} />;
    case 'tv':
      return <Tv className={className} />;
    case 'gamepad-2':
      return <Gamepad2 className={className} />;
    case 'music':
      return <Music className={className} />;
    case 'ticket':
      return <Ticket className={className} />;
    case 'camera':
      return <Camera className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'stethoscope':
      return <Stethoscope className={className} />;
    case 'pill':
      return <Pill className={className} />;
    case 'dumbbell':
      return <Dumbbell className={className} />;
    case 'scissors':
      return <Scissors className={className} />;
    case 'plane':
      return <Plane className={className} />;
    case 'building-2':
      return <Building2 className={className} />;
    case 'wrench':
      return <Wrench className={className} />;
    case 'graduation-cap':
      return <GraduationCap className={className} />;
    case 'book-open':
      return <BookOpen className={className} />;
    case 'paw-print':
      return <PawPrint className={className} />;
    case 'baby':
      return <Baby className={className} />;
    case 'briefcase':
      return <Briefcase className={className} />;
    case 'landmark':
      return <Landmark className={className} />;
    case 'credit-card':
      return <CreditCard className={className} />;
    case 'piggy-bank':
      return <PiggyBank className={className} />;
    case 'trending-up':
      return <TrendingUp className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'wallet':
      return <Wallet className={className} />;
    case 'gift':
      return <Gift className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    default:
      return <Layers className={className} />;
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
