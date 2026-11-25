import React from 'react';
import {
  EChartsAreaChart,
  type ChartConfig,
} from '@/components/evilcharts/charts/echarts-area-chart';

interface LandingSparklineProps {
  data: {month: string; value: number}[];
  config: ChartConfig;
  reducedMotion: boolean;
  chartOptions: Record<string, unknown>;
}

const LandingSparkline: React.FC<LandingSparklineProps> = ({
  data,
  config,
  reducedMotion,
  chartOptions,
}) => (
  <EChartsAreaChart
    data={data}
    config={config}
    xDataKey="month"
    curveType="monotone"
    animation={!reducedMotion}
    className="h-full w-full"
    chartOptions={chartOptions}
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

export default LandingSparkline;
