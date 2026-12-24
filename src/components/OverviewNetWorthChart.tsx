import React, {useMemo} from 'react';
import {MiniAreaChart} from './charts/MiniAreaChart';
import {formatCurrency} from '../lib/format';
import type {CurrencyCode} from '../types/finance';

export interface OverviewNetWorthChartProps {
  data: {month: string; netWorth: number}[];
  isDark: boolean;
  isPositive: boolean;
  currency: CurrencyCode;
  privacyMode: boolean;
}

export const OverviewNetWorthChart: React.FC<OverviewNetWorthChartProps> = React.memo(
  ({data, isDark, isPositive, currency, privacyMode}) => {
    const strokeColor = isPositive
      ? isDark
        ? '#C4B5FD'
        : '#5F5296'
      : isDark
        ? '#F26D63'
        : '#C84050';

    const points = useMemo(
      () => data.map((d) => ({label: d.month, value: d.netWorth})),
      [data]
    );

    return (
      <MiniAreaChart
        data={points}
        strokeColor={strokeColor}
        strokeWidth={2.25}
        formatValue={(val) => formatCurrency(val, currency, {masked: privacyMode})}
      />
    );
  }
);

OverviewNetWorthChart.displayName = 'OverviewNetWorthChart';
