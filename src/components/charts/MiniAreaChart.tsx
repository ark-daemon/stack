import React, {useId, useMemo, useState} from 'react';
import {triggerHaptic} from '../../lib/haptics';

export interface MiniAreaPoint {
  label: string;
  value: number;
}

export interface MiniAreaChartProps {
  data: readonly MiniAreaPoint[];
  strokeColor: string;
  formatValue?: (val: number) => string;
  showScrubTooltip?: boolean;
  strokeWidth?: number;
  className?: string;
}

function buildSmoothPath(points: ReadonlyArray<{x: number; y: number}>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? i : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

/**
 * Zero-dependency responsive SVG area chart with smooth cubic interpolation and
 * tactile finger/pointer scrubbing. Used on Home & Portfolio so core views never
 * have to download the 538 kB ECharts bundle.
 */
export const MiniAreaChart: React.FC<MiniAreaChartProps> = React.memo(
  ({
    data,
    strokeColor,
    formatValue,
    showScrubTooltip = true,
    strokeWidth = 2.25,
    className = 'h-full w-full',
  }) => {
    const gradId = useId().replace(/:/g, '');
    const [activeIdx, setActiveIdx] = useState<number | null>(null);

    const vbW = 320;
    const vbH = 80;
    const padTop = 8;
    const padBottom = 4;
    const padX = 2;

    const geom = useMemo(() => {
      if (data.length === 0) return null;
      const values = data.map((d) => (Number.isFinite(d.value) ? d.value : 0));
      const minVal = Math.min(...values);
      const maxVal = Math.max(...values);
      const span = maxVal - minVal;
      const usableW = vbW - padX * 2;
      const usableH = vbH - padTop - padBottom;

      const coords = values.map((v, i) => {
        const x = data.length === 1 ? vbW / 2 : padX + (i / (data.length - 1)) * usableW;
        const norm = span === 0 ? 0.5 : (v - minVal) / span;
        const y = padTop + (1 - norm) * usableH;
        return {x, y, label: data[i].label, value: v};
      });

      const linePath = buildSmoothPath(coords);
      const first = coords[0];
      const last = coords[coords.length - 1];
      const areaPath = `${linePath} L ${last.x.toFixed(2)} ${vbH} L ${first.x.toFixed(2)} ${vbH} Z`;
      return {coords, linePath, areaPath};
    }, [data]);

    if (!geom) return null;

    const activePoint =
      activeIdx !== null && activeIdx >= 0 && activeIdx < geom.coords.length
        ? geom.coords[activeIdx]
        : null;

    const handleScrub = (clientX: number, target: HTMLDivElement) => {
      if (!showScrubTooltip || geom.coords.length < 2) return;
      const rect = target.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const next = Math.round(ratio * (geom.coords.length - 1));
      if (next !== activeIdx) {
        triggerHaptic('selection');
        setActiveIdx(next);
      }
    };

    return (
      <div
        className={`relative select-none touch-pan-y ${className}`}
        onPointerDown={(e) => handleScrub(e.clientX, e.currentTarget)}
        onPointerMove={(e) => {
          if (e.buttons === 0 && e.pointerType === 'mouse' && activeIdx === null) return;
          handleScrub(e.clientX, e.currentTarget);
        }}
        onPointerLeave={() => setActiveIdx(null)}
        onPointerUp={() => setActiveIdx(null)}
        onPointerCancel={() => setActiveIdx(null)}
      >
        {showScrubTooltip && activePoint && (
          <div
            style={{
              left: `${Math.max(12, Math.min(88, (activePoint.x / vbW) * 100))}%`,
            }}
            className="pointer-events-none absolute -top-2 -translate-x-1/2 -translate-y-full z-10 rounded-full bg-[#1E1D26] dark:bg-[#F2F2F3] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white dark:text-[#16131F] whitespace-nowrap shadow-md"
          >
            {activePoint.label}
            {formatValue ? ` · ${formatValue(activePoint.value)}` : ''}
          </div>
        )}

        <svg
          viewBox={`0 0 ${vbW} ${vbH}`}
          preserveAspectRatio="none"
          className="h-full w-full overflow-visible"
          role="img"
          aria-label="Trend area chart"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>
          <path d={geom.areaPath} fill={`url(#${gradId})`} />
          <path
            d={geom.linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          {activePoint && (
            <>
              <line
                x1={activePoint.x}
                x2={activePoint.x}
                y1={padTop}
                y2={vbH}
                stroke={strokeColor}
                strokeOpacity="0.35"
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.y}
                r="4"
                fill={strokeColor}
                stroke="#FFFFFF"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
        </svg>
      </div>
    );
  }
);

MiniAreaChart.displayName = 'MiniAreaChart';
