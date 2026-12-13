export const CHART_FONT_FAMILY =
  '"Figtree Variable", -apple-system, BlinkMacSystemFont, sans-serif';

/**
 * Disables ECharts' 1,000ms linear intro sweep on mobile/touch viewports so
 * lines, areas, and donuts render 100% complete on first paint without mid-draw clipping.
 */
export function shouldAnimateChart(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.innerWidth < 768) return false;
  if (window.matchMedia?.('(pointer: coarse)').matches) return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  return true;
}

function escapeTooltipHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export interface AxisTooltipFooter {
  text: string;
  tone?: 'positive' | 'negative' | 'muted';
}

export interface BuildAxisTooltipOptions {
  isDark?: boolean;
  forceLight?: boolean;
  showCursor?: boolean;
  ignoreSeriesKeys?: string[];
  labelMap?: Record<string, string>;
  colorMap?: Record<string, string>;
  formatTitle?: (axisValue: string, dataIndex: number) => string;
  formatValue: (value: number, seriesKey: string, dataIndex: number) => string;
  formatFooter?: (dataIndex: number) => AxisTooltipFooter | null;
}

interface EChartsTooltipParam {
  seriesId?: string;
  seriesName?: string;
  value?: number | string | null | {value?: number | string | null};
  dataIndex?: number;
  axisValue?: string | number;
  name?: string;
  color?: string | {colorStops?: Array<{color?: string}>};
  percent?: number;
}

function extractNumericValue(raw: EChartsTooltipParam['value']): number | null {
  const unwrapped =
    raw !== null && typeof raw === 'object' && 'value' in raw ? raw.value : raw;
  if (unwrapped === null || unwrapped === undefined || unwrapped === '') return null;
  const num = Number(unwrapped);
  return Number.isFinite(num) ? num : null;
}

function extractColorString(
  rawColor: EChartsTooltipParam['color'],
  fallback: string,
): string {
  if (typeof rawColor === 'string' && rawColor.trim()) return rawColor;
  if (rawColor && typeof rawColor === 'object' && Array.isArray(rawColor.colorStops)) {
    const first = rawColor.colorStops[0]?.color;
    if (typeof first === 'string' && first.trim()) return first;
  }
  return fallback;
}

function resolveShellClasses(forceLight?: boolean): {
  shellClass: string;
  shellInlineStyle: string;
  titleColorClass: string;
  labelColorClass: string;
  valueColorClass: string;
} {
  if (forceLight) {
    return {
      shellClass: 'rounded-2xl px-3 py-2',
      shellInlineStyle:
        'background:rgba(255,255,255,0.95);backdrop-filter:blur(16px) saturate(165%);-webkit-backdrop-filter:blur(16px) saturate(165%);border:1px solid rgba(21,16,42,0.09);box-shadow:0 10px 28px -8px rgba(21,16,42,0.16),0 2px 6px rgba(21,16,42,0.05);',
      titleColorClass: 'text-[#57536E]',
      labelColorClass: 'text-[#57536E]',
      valueColorClass: 'text-[#14121F]',
    };
  }
  return {
    shellClass: 'chart-tooltip rounded-2xl px-3 py-2',
    shellInlineStyle: '',
    titleColorClass: 'text-[#738291] dark:text-[#8A99A8]',
    labelColorClass: 'text-[#4E5D6C] dark:text-[#9AA8B6]',
    valueColorClass: 'text-[#111820] dark:text-[#F1F5F9]',
  };
}

export function buildAxisTooltipOption(opts: BuildAxisTooltipOptions) {
  const {
    isDark = false,
    forceLight = false,
    showCursor = true,
    ignoreSeriesKeys = [],
    labelMap,
    colorMap,
    formatTitle,
    formatValue,
    formatFooter,
  } = opts;
  const ignored = new Set(ignoreSeriesKeys);
  const {shellClass, shellInlineStyle, titleColorClass, labelColorClass, valueColorClass} =
    resolveShellClasses(forceLight);

  return {
    show: true,
    trigger: 'axis' as const,
    confine: true,
    displayTransition: false,
    backgroundColor: 'transparent',
    borderWidth: 0,
    padding: 0,
    extraCssText: 'box-shadow:none;',
    axisPointer: showCursor
      ? {
          type: 'line' as const,
          lineStyle: {
            color:
              isDark && !forceLight
                ? 'rgba(255, 255, 255, 0.16)'
                : 'rgba(15, 23, 34, 0.14)',
            width: 1,
            type: [3, 3] as [number, number],
          },
        }
      : {type: 'none' as const},
    formatter: (params: unknown): string => {
      const rows = (Array.isArray(params) ? params : [params]) as EChartsTooltipParam[];
      if (!rows.length) return '';

      const first = rows[0];
      const rawAxis = String(first?.axisValue ?? first?.name ?? '');
      const dataIndex = typeof first?.dataIndex === 'number' ? first.dataIndex : 0;
      const titleText = formatTitle ? formatTitle(rawAxis, dataIndex) : rawAxis;

      const seen = new Set<string>();
      const bodyRows: string[] = [];

      for (const param of rows) {
        const rawId = String(param.seriesId ?? '');
        const key = rawId.startsWith('__buffer-')
          ? rawId.slice('__buffer-'.length)
          : rawId.startsWith('__')
            ? ''
            : rawId || String(param.seriesName ?? '');
        if (!key || ignored.has(key) || seen.has(key)) continue;

        const numeric = extractNumericValue(param.value);
        if (numeric === null) continue;
        seen.add(key);

        const labelText = labelMap?.[key] ?? String(param.seriesName ?? key);
        const valueText = formatValue(numeric, key, dataIndex);
        const dotColor =
          colorMap?.[key] ?? extractColorString(param.color, 'var(--color-primary)');

        bodyRows.push(
          `<div class="flex items-center justify-between gap-4">` +
            `<div class="flex items-center gap-1.5 min-w-0">` +
            `<span class="h-2 w-2 shrink-0 rounded-full" style="background:${escapeTooltipHtml(dotColor)}"></span>` +
            `<span class="text-[11px] font-medium truncate ${labelColorClass}">${escapeTooltipHtml(labelText)}</span>` +
            `</div>` +
            `<span class="text-xs font-semibold tabular-nums ${valueColorClass}">${escapeTooltipHtml(valueText)}</span>` +
            `</div>`,
        );
      }

      if (!bodyRows.length) return '';

      const footer = formatFooter?.(dataIndex);
      const footerToneClass =
        footer?.tone === 'positive'
          ? 'text-cf-pos'
          : footer?.tone === 'negative'
            ? 'text-cf-neg'
            : titleColorClass;

      const footerHtml = footer
        ? `<p class="mt-0.5 text-[11px] font-medium tabular-nums ${footerToneClass}">${escapeTooltipHtml(footer.text)}</p>`
        : '';

      const styleAttr = shellInlineStyle ? ` style="${shellInlineStyle}"` : '';

      return (
        `<div class="${shellClass} min-w-[136px]"${styleAttr}>` +
        `<p class="text-[11px] font-medium ${titleColorClass}">${escapeTooltipHtml(titleText)}</p>` +
        `<div class="mt-1 space-y-1">${bodyRows.join('')}</div>` +
        footerHtml +
        `</div>`
      );
    },
  };
}

export interface BuildPieTooltipOptions {
  formatValue: (value: number) => string;
  colorMap?: Record<string, string>;
  labelMap?: Record<string, string>;
}

export function buildPieTooltipOption(opts: BuildPieTooltipOptions) {
  const {formatValue, colorMap, labelMap} = opts;
  return {
    show: true,
    trigger: 'item' as const,
    confine: true,
    displayTransition: false,
    backgroundColor: 'transparent',
    borderWidth: 0,
    padding: 0,
    extraCssText: 'box-shadow:none;',
    formatter: (param: unknown): string => {
      const p = param as EChartsTooltipParam | null;
      if (!p || String(p.seriesId ?? '').startsWith('__')) return '';
      const rawKey = String(p.name ?? '');
      const displayName = labelMap?.[rawKey] ?? rawKey;
      const numeric = extractNumericValue(p.value) ?? 0;
      const pct = typeof p.percent === 'number' ? `${p.percent.toFixed(0)}%` : '';
      const dotColor =
        colorMap?.[rawKey] ?? extractColorString(p.color, '#5F5296');

      return (
        `<div class="chart-tooltip rounded-2xl px-3 py-2 min-w-[140px]">` +
        `<div class="flex items-center gap-1.5">` +
        `<span class="h-2 w-2 shrink-0 rounded-full" style="background:${escapeTooltipHtml(dotColor)}"></span>` +
        `<span class="text-[11px] font-semibold text-[#4E5D6C] dark:text-[#9AA8B6]">${escapeTooltipHtml(displayName)}</span>` +
        `</div>` +
        `<div class="mt-0.5 flex items-baseline justify-between gap-3">` +
        `<span class="text-xs font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">${escapeTooltipHtml(formatValue(numeric))}</span>` +
        (pct
          ? `<span class="text-[11px] font-medium tabular-nums text-brand-ink">${escapeTooltipHtml(pct)}</span>`
          : '') +
        `</div>` +
        `</div>`
      );
    },
  };
}

export interface BuildYAxisOptions {
  isDark: boolean;
  min?: number;
  max?: number;
  splitNumber?: number;
  tickFormatter?: (value: number) => string;
}

/** Creates a per-render-pass formatter that drops duplicate compact labels (e.g. two stacked ₱1.2M ticks). */
export function createDeduplicatedTickFormatter(
  tickFormatter: (value: number) => string
): (value: number, index?: number) => string {
  let seen = new Set<string>();
  return (value: number, index?: number) => {
    if (index === 0 || index === undefined) {
      seen = new Set<string>();
    }
    const formatted = tickFormatter(value);
    if (!formatted) return '';
    if (seen.has(formatted)) return '';
    seen.add(formatted);
    return formatted;
  };
}

export function buildYAxisOption(opts: BuildYAxisOptions) {
  const {isDark, min, max, splitNumber = 4, tickFormatter} = opts;
  const dedupedFormatter = tickFormatter ? createDeduplicatedTickFormatter(tickFormatter) : undefined;
  return {
    type: 'value' as const,
    show: true,
    splitNumber,
    ...(min !== undefined ? {min} : {}),
    ...(max !== undefined ? {max} : {}),
    axisLine: {show: false},
    axisTick: {show: false},
    splitLine: {
      show: true,
      lineStyle: {
        color: isDark ? '#27272F' : '#E2E0EC',
        type: [3, 3] as [number, number],
        opacity: isDark ? 0.85 : 0.75,
      },
    },
    axisLabel: {
      color: isDark ? '#A4A4B0' : '#738291',
      fontFamily: CHART_FONT_FAMILY,
      fontSize: 10,
      margin: 8,
      hideOverlap: true,
      ...(dedupedFormatter ? {formatter: dedupedFormatter} : {}),
    },
  };
}
