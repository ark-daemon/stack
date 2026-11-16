import type { ReactNode } from 'react';
import {
  SegmentedControl as UISegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control';
import { cn } from '../lib/utils';

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  activeClassName?: string;
  title?: string;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  itemClassName?: string;
  pillClassName?: string;
  ariaLabel?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className,
  itemClassName,
  pillClassName,
  ariaLabel,
}: SegmentedControlProps<T>) {
  return (
    <UISegmentedControl
      aria-label={ariaLabel || 'Options'}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onChange(next as T);
      }}
      className={cn('apple-segmented-control relative flex items-center w-full', className)}
    >
      <SegmentedControlIndicator className={cn('apple-segmented-pill', pillClassName)} />
      {options.map((option) => (
        <SegmentedControlItem
          key={option.value}
          value={option.value}
          title={option.title}
          className={cn(
            'apple-segmented-item flex-1 min-w-0 justify-center px-3 py-1.5 text-xs whitespace-nowrap',
            itemClassName,
            option.value === value && option.activeClassName
          )}
        >
          {option.label}
        </SegmentedControlItem>
      ))}
    </UISegmentedControl>
  );
}
