import React, {useMemo} from 'react';
import {MiniAreaChart} from './charts/MiniAreaChart';
import {formatCurrency} from '../lib/format';
import type {CurrencyCode} from '../types/finance';

export interface PortfolioNetWorthPoint {
  monthKey: string;
  label: string;
  fullLabel: string;
  netWorth: number;
  momDelta: number | null;
}

export interface PortfolioNetWorthChartProps {
  chartSeries: PortfolioNetWorthPoint[];
  startValue: number;
  yDomain: [number, number];
  isPositive: boolean;
  isDark: boolean;
  currency: CurrencyCode;
  privacyMode: boolean;
  isDailyWindow: boolean;
}

export const PortfolioNetWorthChart: React.FC<PortfolioNetWorthChartProps> = React.memo(
  ({
    chartSeries,
    startValue,
    yDomain,
    isDark,
    currency,
    privacyMode,
    isDailyWindow,
  }) => {
    const points = useMemo(
      () =>
        chartSeries.map((pt) => ({
          label: pt.label,
          fullLabel: pt.fullLabel,
          value: pt.netWorth,
        })),
      [chartSeries]
    );

    const strokeColor = isDark ? '#C4B5FD' : '#6355D8';
    const baselineColor = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(99, 85, 216, 0.24)';

    return (
      <MiniAreaChart
        data={points}
        strokeColor={strokeColor}
        strokeWidth={2.5}
        baselineValue={startValue}
        baselineColor={baselineColor}
        yDomain={yDomain}
        showXAxisLabels
        showScrubTooltip
        formatValue={(v) => formatCurrency(v, currency, {masked: privacyMode})}
        formatSublabel={(idx) => {
          const point = chartSeries[idx];
          if (!point || point.momDelta === null || privacyMode) return null;
          return {
            text: `${formatCurrency(point.momDelta, currency, {signed: true})} ${
              isDailyWindow ? 'day' : 'MoM'
            }`,
            tone: point.momDelta >= 0 ? 'positive' : 'negative',
          };
        }}
        className="h-full w-full"
      />
    );
  }
);

PortfolioNetWorthChart.displayName = 'PortfolioNetWorthChart';
