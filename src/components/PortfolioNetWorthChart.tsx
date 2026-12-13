import React, {useMemo, useRef} from 'react';
import {
  EChartsAreaChart,
  type ChartConfig,
} from '@/components/evilcharts/charts/echarts-area-chart';
import {
  buildAxisTooltipOption,
  buildYAxisOption,
  CHART_FONT_FAMILY,
  shouldAnimateChart,
} from '../lib/chartHelpers';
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
    const privacyRef = useRef(privacyMode);
    privacyRef.current = privacyMode;

    const chartData = useMemo(
      () =>
        chartSeries.map((pt) => ({
          ...pt,
          baseline: startValue,
        })),
      [chartSeries, startValue]
    );

    const netWorthConfig = useMemo<ChartConfig>(
      () => ({
        baseline: {
          label: 'Start',
          colors: {light: ['#D8D5E6'], dark: ['#2E2E38']},
        },
        netWorth: {
          label: 'Net Worth',
          colors: {light: ['#6D56D8'], dark: ['#C4B5FD']},
        },
      }),
      []
    );

    const portfolioChartOptions = useMemo(
      () => ({
        textStyle: {fontFamily: CHART_FONT_FAMILY},
        grid: {left: 6, right: 12, top: 12, bottom: 4, containLabel: true},
        yAxis: buildYAxisOption({
          isDark,
          min: yDomain[0],
          max: yDomain[1],
          tickFormatter: (v) =>
            formatCurrency(Number(v ?? 0), currency, {
              compact: true,
              compactDecimals: Math.abs(Number(v ?? 0)) >= 1_000_000 ? 2 : 1,
              masked: privacyRef.current,
            }),
        }),
        tooltip: buildAxisTooltipOption({
          isDark,
          ignoreSeriesKeys: ['baseline'],
          colorMap: {
            netWorth: isDark ? '#C4B5FD' : '#6D56D8',
          },
          formatTitle: (axisVal, idx) => chartSeries[idx]?.fullLabel ?? axisVal,
          formatValue: (val) => formatCurrency(val, currency, {masked: privacyRef.current}),
          formatFooter: (idx) => {
            const point = chartSeries[idx];
            if (!point || point.momDelta === null || privacyRef.current) return null;
            return {
              text: `${formatCurrency(point.momDelta, currency, {signed: true})} ${
                isDailyWindow ? 'day' : 'MoM'
              }`,
              tone: point.momDelta >= 0 ? 'positive' : 'negative',
            };
          },
        }),
      }),
      [isDark, yDomain, currency, chartSeries, isDailyWindow]
    );

    return (
      <EChartsAreaChart
        data={chartData}
        config={netWorthConfig}
        xDataKey="label"
        curveType="monotone"
        animation={shouldAnimateChart()}
        className="h-full w-full"
        chartOptions={portfolioChartOptions}
      >
        <EChartsAreaChart.Grid />
        <EChartsAreaChart.XAxis dataKey="label" hideDots />
        <EChartsAreaChart.YAxis hideDots />
        <EChartsAreaChart.Tooltip variant="frosted-glass" roundness="xl" />
        <EChartsAreaChart.Area
          dataKey="baseline"
          variant="none"
          strokeVariant="dashed"
          strokeWidth={1.25}
        />
        <EChartsAreaChart.Area
          dataKey="netWorth"
          variant="gradient"
          strokeVariant="solid"
          strokeWidth={2.75}
        >
          {chartData.length <= 16 ? (
            <EChartsAreaChart.Dot variant="colored-border" />
          ) : null}
          <EChartsAreaChart.ActiveDot variant="border" />
        </EChartsAreaChart.Area>
      </EChartsAreaChart>
    );
  }
);

PortfolioNetWorthChart.displayName = 'PortfolioNetWorthChart';
