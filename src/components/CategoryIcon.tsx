import React from 'react';
import {
  Briefcase,
  Car,
  Coffee,
  Gift,
  Heart,
  Home,
  Layers,
  Plane,
  ShoppingBag,
  Sparkles,
  Utensils,
  Zap,
} from 'lucide-react';
import type {CategoryIconKey} from '../types/finance';

export const CATEGORY_ICON_OPTIONS: {key: CategoryIconKey; label: string}[] = [
  {key: 'home', label: 'Housing'},
  {key: 'utensils', label: 'Dining'},
  {key: 'car', label: 'Transport'},
  {key: 'shopping-bag', label: 'Shopping'},
  {key: 'heart', label: 'Wellness'},
  {key: 'plane', label: 'Travel'},
  {key: 'coffee', label: 'Coffee'},
  {key: 'zap', label: 'Bills'},
  {key: 'briefcase', label: 'Work'},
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
    case 'car':
      return <Car className={className} />;
    case 'shopping-bag':
      return <ShoppingBag className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'plane':
      return <Plane className={className} />;
    case 'coffee':
      return <Coffee className={className} />;
    case 'briefcase':
      return <Briefcase className={className} />;
    case 'gift':
      return <Gift className={className} />;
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
    <rect width="64" height="64" rx="18" fill="#C4B5FD" stroke="rgba(107, 79, 224, 0.22)" strokeWidth="1.5" />
    <rect x="16" y="18" width="32" height="7.5" rx="3.75" fill="#141224" />
    <rect x="16" y="28.5" width="26" height="7.5" rx="3.75" fill="#3D2D7A" />
    <rect x="16" y="39" width="20" height="7.5" rx="3.75" fill="#6B4FE0" />
  </svg>
);

export const VelaMark = StakdMark;
