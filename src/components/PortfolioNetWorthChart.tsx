import React, {useMemo, useRef} from 'react';
import {
  EChartsLineChart,
  type ChartConfig,
} from '@/components/evilcharts/charts/echarts-line-chart';
import {
  buildAxisTooltipOption,
  buildYAxisOption,
  CHART_FONT_FAMILY,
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
    isPositive,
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
          colors: {light: ['#D8D5E6'], dark: ['#2D2942']},
        },
        netWorth: {
          label: 'Net Worth',
          colors: isPositive
            ? {light: ['#1F7A5A'], dark: ['#4ADEA8']}
            : {light: ['#C84050'], dark: ['#F87D8A']},
        },
      }),
      [isPositive]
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
              masked: privacyRef.current,
            }),
        }),
        tooltip: buildAxisTooltipOption({
          isDark,
          ignoreSeriesKeys: ['baseline'],
          colorMap: {
            netWorth: isPositive
              ? isDark
                ? '#4ADEA8'
                : '#1F7A5A'
              : isDark
                ? '#F87D8A'
                : '#C84050',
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
      [isDark, yDomain, isPositive, currency, chartSeries, isDailyWindow]
    );

    return (
      <EChartsLineChart
        data={chartData}
        config={netWorthConfig}
        xDataKey="label"
        curveType="monotone"
        className="h-full w-full"
        chartOptions={portfolioChartOptions}
      >
        <EChartsLineChart.Grid />
        <EChartsLineChart.XAxis dataKey="label" hideDots />
        <EChartsLineChart.YAxis hideDots />
        <EChartsLineChart.Tooltip variant="frosted-glass" roundness="xl" />
        <EChartsLineChart.Line
          dataKey="baseline"
          strokeVariant="dashed"
          strokeWidth={1.25}
        />
        <EChartsLineChart.Line dataKey="netWorth" strokeVariant="solid" strokeWidth={2.75}>
          {chartData.length <= 16 ? (
            <EChartsLineChart.Dot variant="colored-border" />
          ) : null}
          <EChartsLineChart.ActiveDot variant="border" />
        </EChartsLineChart.Line>
      </EChartsLineChart>
    );
  }
);

PortfolioNetWorthChart.displayName = 'PortfolioNetWorthChart';
