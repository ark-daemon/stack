import React, {useMemo} from 'react';
import {
  EChartsAreaChart,
  type ChartConfig,
} from '@/components/evilcharts/charts/echarts-area-chart';
import {buildAxisTooltipOption, CHART_FONT_FAMILY} from '../lib/chartHelpers';
import {formatCurrency} from '../lib/format';
import type {CurrencyCode} from '../types/finance';

interface LandingSparklineProps {
  data: {month: string; value: number}[];
  heroCurrency: CurrencyCode;
  privacyMasked: boolean;
  reducedMotion: boolean;
}

const LandingSparkline: React.FC<LandingSparklineProps> = ({
  data,
  heroCurrency,
  privacyMasked,
  reducedMotion,
}) => {
  const sparklineConfig = useMemo<ChartConfig>(
    () => ({
      value: {
        label: 'Sample Net Worth',
        colors: {light: ['#7A73C4'], dark: ['#7A73C4']},
      },
    }),
    []
  );

  const sparklineChartOptions = useMemo(
    () => ({
      textStyle: {fontFamily: CHART_FONT_FAMILY},
      grid: {left: 4, right: 4, top: 6, bottom: 2},
      yAxis: {type: 'value', show: false, scale: true},
      tooltip: buildAxisTooltipOption({
        forceLight: true,
        colorMap: {value: '#7A73C4'},
        formatValue: (val) =>
          formatCurrency(val, heroCurrency, {masked: privacyMasked}),
      }),
    }),
    [heroCurrency, privacyMasked]
  );

  return (
    <EChartsAreaChart
      data={data}
      config={sparklineConfig}
      xDataKey="month"
      curveType="monotone"
      animation={!reducedMotion}
      className="h-full w-full"
      chartOptions={sparklineChartOptions}
    >
      <EChartsAreaChart.Area
        dataKey="value"
        variant="gradient"
        strokeWidth={2.25}
      >
        <EChartsAreaChart.ActiveDot variant="border" />
      </EChartsAreaChart.Area>
      <EChartsAreaChart.Tooltip
        variant="frosted-glass"
        roundness="xl"
      />
    </EChartsAreaChart>
  );
};

export default LandingSparkline;
