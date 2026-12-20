import React, {useMemo, useRef} from 'react';
import {EChartsAreaChart} from './evilcharts/charts/echarts-area-chart';
import type {ChartConfig} from './evilcharts/ui/echarts-chart';
import {CHART_FONT_FAMILY, buildAxisTooltipOption, shouldAnimateChart} from '../lib/chartHelpers';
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
    // Keep privacyMode in a ref so toggling Privacy Eye never invalidates ECharts options
    const privacyRef = useRef(privacyMode);
    privacyRef.current = privacyMode;

    const sparklineConfig = useMemo<ChartConfig>(
      () => ({
        netWorth: {
          label: 'Net Worth',
          colors: isPositive
            ? {light: ['#5F5296'], dark: ['#C4B5FD']}
            : {light: ['#C84050'], dark: ['#F26D63']},
        },
      }),
      [isPositive]
    );

    const sparklineChartOptions = useMemo(
      () => ({
        textStyle: {fontFamily: CHART_FONT_FAMILY},
        grid: {left: 2, right: 2, top: 6, bottom: 2},
        xAxis: {
          type: 'category' as const,
          show: false,
          boundaryGap: false,
          data: data.map((d) => d.month),
        },
        yAxis: {type: 'value', show: false, scale: true},
        tooltip: buildAxisTooltipOption({
          isDark,
          colorMap: {
            netWorth: isPositive
              ? isDark
                ? '#C4B5FD'
                : '#5F5296'
              : isDark
                ? '#F26D63'
                : '#C84050',
          },
          formatValue: (val) => formatCurrency(val, currency, {masked: privacyRef.current}),
        }),
      }),
      [isDark, isPositive, currency]
    );

    return (
      <EChartsAreaChart
        data={data}
        config={sparklineConfig}
        xDataKey="month"
        curveType="monotone"
        animation={shouldAnimateChart()}
        className="h-full w-full"
        chartOptions={sparklineChartOptions}
      >
        <EChartsAreaChart.XAxis dataKey="month" hideDots />
        <EChartsAreaChart.Area
          dataKey="netWorth"
          variant="gradient"
          strokeVariant="solid"
          strokeWidth={2.4}
        >
          <EChartsAreaChart.ActiveDot variant="border" />
        </EChartsAreaChart.Area>
        <EChartsAreaChart.Tooltip variant="frosted-glass" roundness="xl" />
      </EChartsAreaChart>
    );
  }
);

OverviewNetWorthChart.displayName = 'OverviewNetWorthChart';
