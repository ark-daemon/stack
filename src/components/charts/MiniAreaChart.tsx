import React, {useId, useMemo, useState} from 'react';
import {triggerHaptic} from '../../lib/haptics';

export interface MiniAreaPoint {
  label: string;
  fullLabel?: string;
  value: number;
}

export interface MiniAreaChartProps {
  data: readonly MiniAreaPoint[];
  strokeColor: string;
  formatValue?: (val: number) => string;
  formatSublabel?: (idx: number) => {text: string; tone: 'positive' | 'negative'} | null;
  showScrubTooltip?: boolean;
  strokeWidth?: number;
  baselineValue?: number;
  baselineColor?: string;
  yDomain?: [number, number];
  showXAxisLabels?: boolean;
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
    formatSublabel,
    showScrubTooltip = true,
    strokeWidth = 2.25,
    baselineValue,
    baselineColor = 'rgba(130, 125, 160, 0.35)',
    yDomain,
    showXAxisLabels = false,
    className = 'h-full w-full',
  }) => {
    const gradId = useId().replace(/:/g, '');
    const [activeIdx, setActiveIdx] = useState<number | null>(null);

    const vbW = 360;
    const vbH = showXAxisLabels ? 140 : 80;
    const padTop = showXAxisLabels ? 14 : 8;
    const padBottom = showXAxisLabels ? 8 : 4;
    const padX = 2;

    const geom = useMemo(() => {
      if (data.length === 0) return null;
      const values = data.map((d) => (Number.isFinite(d.value) ? d.value : 0));
      const minVal = yDomain ? yDomain[0] : Math.min(...values);
      const maxVal = yDomain ? yDomain[1] : Math.max(...values);
      const span = maxVal - minVal;
      const usableW = vbW - padX * 2;
      const usableH = vbH - padTop - padBottom;

      const toY = (v: number) => {
        const norm = span === 0 ? 0.5 : (v - minVal) / span;
        return padTop + (1 - Math.max(0, Math.min(1, norm))) * usableH;
      };

      const coords = values.map((v, i) => {
        const x = data.length === 1 ? vbW / 2 : padX + (i / (data.length - 1)) * usableW;
        const y = toY(v);
        return {
          x,
          y,
          label: data[i].label,
          fullLabel: data[i].fullLabel ?? data[i].label,
          value: v,
        };
      });

      const linePath = buildSmoothPath(coords);
      const first = coords[0];
      const last = coords[coords.length - 1];
      const areaPath = `${linePath} L ${last.x.toFixed(2)} ${vbH} L ${first.x.toFixed(2)} ${vbH} Z`;
      const baselineY =
        baselineValue !== undefined && Number.isFinite(baselineValue)
          ? toY(baselineValue)
          : null;

      // Pick up to 5 evenly-spaced x-axis labels so they never collide on mobile
      const tickIndices: number[] = [];
      if (showXAxisLabels && coords.length > 0) {
        if (coords.length <= 5) {
          for (let i = 0; i < coords.length; i++) tickIndices.push(i);
        } else {
          const steps = 4;
          for (let s = 0; s <= steps; s++) {
            const idx = Math.round((s / steps) * (coords.length - 1));
            if (!tickIndices.includes(idx)) tickIndices.push(idx);
          }
        }
      }

      return {coords, linePath, areaPath, baselineY, tickIndices};
    }, [data, yDomain, baselineValue, showXAxisLabels, vbH, padTop, padBottom]);

    if (!geom) return null;

    const activePoint =
      activeIdx !== null && activeIdx >= 0 && activeIdx < geom.coords.length
        ? geom.coords[activeIdx]
        : null;
    const activeSublabel =
      activePoint && activeIdx !== null && formatSublabel ? formatSublabel(activeIdx) : null;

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
      <div className={`flex flex-col ${className}`}>
        <div
          className="relative flex-1 min-h-0 w-full select-none touch-pan-y"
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
                left: `${Math.max(16, Math.min(84, (activePoint.x / vbW) * 100))}%`,
              }}
              className="pointer-events-none absolute -top-2 -translate-x-1/2 -translate-y-full z-10 rounded-2xl bg-[#1E1D26] dark:bg-[#F2F2F3] px-3 py-1.5 text-[11px] font-semibold tabular-nums text-white dark:text-[#16131F] whitespace-nowrap shadow-md flex items-center gap-1.5"
            >
              <span className="opacity-75 font-medium">{activePoint.fullLabel}</span>
              {formatValue && <span>{formatValue(activePoint.value)}</span>}
              {activeSublabel && (
                <span
                  className={
                    activeSublabel.tone === 'positive'
                      ? 'text-[#6EE7B7] dark:text-[#0F766E]'
                      : 'text-[#FDA4AF] dark:text-[#BE123C]'
                  }
                >
                  {activeSublabel.text}
                </span>
              )}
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
            {geom.baselineY !== null && (
              <line
                x1={padX}
                x2={vbW - padX}
                y1={geom.baselineY}
                y2={geom.baselineY}
                stroke={baselineColor}
                strokeWidth="1.25"
                strokeDasharray="4 4"
                vectorEffect="non-scaling-stroke"
              />
            )}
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
                  strokeOpacity="0.38"
                  strokeDasharray="3 3"
                  vectorEffect="non-scaling-stroke"
                />
                <circle
                  cx={activePoint.x}
                  cy={activePoint.y}
                  r="4.5"
                  fill={strokeColor}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
              </>
            )}
          </svg>
        </div>

        {showXAxisLabels && geom.tickIndices.length > 0 && (
          <div className="mt-2 flex items-center justify-between gap-2 px-0.5 text-[11px] font-medium tabular-nums text-[#6E6C7A] dark:text-[#8E8F94]">
            {geom.tickIndices.map((idx) => (
              <span key={idx} className="truncate">
                {geom.coords[idx]?.label}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  }
);

MiniAreaChart.displayName = 'MiniAreaChart';
