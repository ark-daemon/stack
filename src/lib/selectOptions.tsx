import React from 'react';
import {AccountLogo} from '../components/AccountLogo';
import {CategoryIcon} from '../components/CategoryIcon';
import type {SelectOption, SelectOptionGroup} from '../components/SelectDropdown';
import {
  CATEGORY_COLOR_META,
  CURRENCIES,
  type Account,
  type BudgetCategory,
  type CreditCard,
} from '../types/finance';

export function buildCurrencyOptions(compactTrigger = true): SelectOption[] {
  return CURRENCIES.map((c) => ({
    value: c.code,
    label: `${c.code} · ${c.label}`,
    shortLabel: compactTrigger ? c.code : `${c.code} · ${c.label}`,
    meta: c.symbol.trim(),
    keywords: `${c.code} ${c.label} ${c.symbol}`,
  }));
}

export function buildAccountSelectGroups(params: {
  accounts: Account[];
  creditCards?: CreditCard[];
  togetherSpaceName?: string;
  excludeId?: string;
  emptyOptionLabel?: string;
  emptyOptionValue?: string;
  includeSharedGrouping?: boolean;
  includeCreditCards?: boolean;
}): SelectOptionGroup[] {
  const {
    accounts,
    creditCards = [],
    togetherSpaceName,
    excludeId,
    emptyOptionLabel,
    emptyOptionValue = '',
    includeSharedGrouping = true,
    includeCreditCards = true,
  } = params;

  const groups: SelectOptionGroup[] = [];

  if (emptyOptionLabel !== undefined) {
    groups.push({
      options: [
        {
          value: emptyOptionValue,
          label: emptyOptionLabel,
        },
      ],
    });
  }

  const visibleAccounts = accounts.filter((a) => a.id !== excludeId);
  const toAccountOption = (acc: Account): SelectOption => ({
    value: acc.id,
    label: acc.name,
    meta: acc.currency,
    sublabel: acc.institution && acc.institution !== acc.name ? acc.institution : undefined,
    keywords: `${acc.name} ${acc.institution} ${acc.currency} ${acc.accountType}`,
    icon: (
      <AccountLogo
        name={acc.name}
        institution={acc.institution}
        preset={acc.preset}
        accountType={acc.accountType}
        color={acc.color}
        size="xs"
      />
    ),
  });

  if (includeSharedGrouping) {
    const myAccounts = visibleAccounts.filter((a) => a.scope !== 'together');
    const sharedAccounts = visibleAccounts.filter((a) => a.scope === 'together');
    if (myAccounts.length > 0) {
      groups.push({
        label: 'My Accounts',
        options: myAccounts.map(toAccountOption),
      });
    }
    if (sharedAccounts.length > 0) {
      groups.push({
        label: togetherSpaceName ? `${togetherSpaceName} (Shared)` : 'Shared Accounts',
        options: sharedAccounts.map(toAccountOption),
      });
    }
  } else if (visibleAccounts.length > 0) {
    groups.push({
      label: includeCreditCards && creditCards.length > 0 ? 'Accounts' : undefined,
      options: visibleAccounts.map(toAccountOption),
    });
  }

  if (includeCreditCards) {
    const visibleCards = creditCards.filter((c) => c.id !== excludeId);
    if (visibleCards.length > 0) {
      groups.push({
        label: 'Credit Cards',
        options: visibleCards.map((card) => ({
          value: card.id,
          label: card.name,
          meta: card.currency,
          sublabel: card.issuer && card.issuer !== card.name ? card.issuer : undefined,
          keywords: `${card.name} ${card.issuer} ${card.currency} credit card`,
          icon: (
            <AccountLogo
              name={card.name}
              institution={card.issuer}
              color="indigo"
              isCreditCard
              size="xs"
            />
          ),
        })),
      });
    }
  }

  return groups;
}

export function buildCategorySelectOptions(
  categories: BudgetCategory[],
  opts?: {
    allOptionLabel?: string;
    allOptionValue?: string;
    includeFallbackGeneral?: boolean;
  }
): SelectOption[] {
  const list: SelectOption[] = [];

  if (opts?.allOptionLabel !== undefined) {
    list.push({
      value: opts.allOptionValue ?? 'all',
      label: opts.allOptionLabel,
    });
  }

  if (categories.length === 0 && opts?.includeFallbackGeneral) {
    list.push({
      value: 'general',
      label: 'General',
    });
  }

  for (const cat of categories) {
    const colorMeta = CATEGORY_COLOR_META[cat.color] ?? CATEGORY_COLOR_META.slate;
    list.push({
      value: cat.id,
      label: cat.name,
      keywords: `${cat.name} ${cat.categoryType ?? 'expense'}`,
      icon: (
        <span
          className={`flex h-5 w-5 items-center justify-center rounded-md ${colorMeta.bg} ${colorMeta.text}`}
        >
          <CategoryIcon icon={cat.icon} className="h-3 w-3" />
        </span>
      ),
    });
  }

  return list;
}
