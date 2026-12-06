import React, {useMemo} from 'react';
import {Layers, User, Users} from './icons';
import {useFinance} from '../context/FinanceContext';
import type {ScopeFilter} from '../types/finance';
import {SelectDropdown, type SelectDropdownVariant, type SelectOption} from './SelectDropdown';

interface SpaceDropdownFilterProps {
  mode: 'filter';
  value: ScopeFilter;
  onChange: (next: ScopeFilter) => void;
  variant?: SelectDropdownVariant;
  align?: 'left' | 'right' | 'match';
  className?: string;
  ariaLabel?: string;
}

interface SpaceDropdownPickerProps {
  mode: 'picker';
  value: 'mine' | 'together';
  onChange: (next: 'mine' | 'together') => void;
  disabled?: boolean;
  variant?: SelectDropdownVariant;
  align?: 'left' | 'right' | 'match';
  className?: string;
  ariaLabel?: string;
}

export type SpaceDropdownProps = SpaceDropdownFilterProps | SpaceDropdownPickerProps;

/**
 * Scalable Space selector dropdown that supports 1..N joined shared spaces without
 * breaking layouts like hardcoded 2- or 3-tab bars.
 */
export const SpaceDropdown: React.FC<SpaceDropdownProps> = (props) => {
  const {spaces, togetherSpace, activeSpaceId, setActiveSpace} = useFinance();

  const availableSpaces = useMemo(() => {
    if (spaces.length > 0) return spaces;
    return togetherSpace ? [togetherSpace] : [];
  }, [spaces, togetherSpace]);

  const options = useMemo<SelectOption[]>(() => {
    const list: SelectOption[] = [];
    if (props.mode === 'filter') {
      list.push({
        value: 'all',
        label: 'All Spaces',
        shortLabel: 'All Spaces',
        icon: <Layers className="h-3.5 w-3.5 text-brand-ink" />,
        keywords: 'all combined spaces everything',
      });
    }
    list.push({
      value: 'mine',
      label: 'Personal (Just Me)',
      shortLabel: 'Personal',
      icon: <User className="h-3.5 w-3.5 text-[#514E66] dark:text-[#A99EC9]" />,
      keywords: 'personal mine private just me',
    });
    for (const sp of availableSpaces) {
      list.push({
        value: `space:${sp.id}`,
        label: sp.name,
        shortLabel: sp.name,
        sublabel: `${sp.memberIds.length} ${sp.memberIds.length === 1 ? 'member' : 'members'}`,
        icon: <Users className="h-3.5 w-3.5 text-brand-ink" />,
        keywords: `shared space ${sp.name}`,
      });
    }
    return list;
  }, [props.mode, availableSpaces]);

  if (availableSpaces.length === 0) return null;

  const activeTargetSpaceId = togetherSpace?.id || activeSpaceId || availableSpaces[0]?.id || '';
  const dropdownValue =
    props.value === 'together' && activeTargetSpaceId
      ? `space:${activeTargetSpaceId}`
      : props.value;

  const handleSelect = (val: string) => {
    if (val === 'all') {
      if (props.mode === 'filter') props.onChange('all');
      return;
    }
    if (val === 'mine') {
      props.onChange('mine');
      return;
    }
    if (val.startsWith('space:')) {
      const targetId = val.slice('space:'.length);
      if (targetId && targetId !== activeSpaceId) {
        void setActiveSpace(targetId);
      }
      props.onChange('together');
    }
  };

  return (
    <SelectDropdown
      variant={props.variant ?? (props.mode === 'filter' ? 'toolbar' : 'field')}
      value={dropdownValue}
      onChange={handleSelect}
      disabled={props.mode === 'picker' ? props.disabled : false}
      active={props.mode === 'filter' ? props.value !== 'all' : false}
      align={props.align ?? (props.mode === 'filter' ? 'left' : 'match')}
      menuMinWidth={220}
      searchable={availableSpaces.length >= 5}
      searchPlaceholder="Search spaces…"
      ariaLabel={props.ariaLabel ?? (props.mode === 'filter' ? 'Filter by space' : 'Select space')}
      options={options}
      className={props.className}
    />
  );
};
