import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  applyAccentColorToRoot,
  hexToHsv,
  hsvToHex,
  normalizeHexColor,
  type HsvColor,
} from '../lib/accentTheme';

export interface AccentSpectrumPickerProps {
  value: string;
  isDark: boolean;
  onCommit: (hex: string) => void;
}

export const AccentSpectrumPicker: React.FC<AccentSpectrumPickerProps> = ({
  value,
  isDark,
  onCommit,
}) => {
  const normalized = normalizeHexColor(value);
  const [hsv, setHsv] = useState<HsvColor>(() => hexToHsv(normalized));
  const [hexDraft, setHexDraft] = useState<string>(normalized);
  const padRef = useRef<HTMLDivElement | null>(null);
  const hueRef = useRef<HTMLDivElement | null>(null);
  const latestHexRef = useRef<string>(normalized);
  const draggingRef = useRef(false);

  // Sync external value changes (e.g. preset click or reset) when not actively dragging
  useEffect(() => {
    if (draggingRef.current) return;
    const nextNorm = normalizeHexColor(value);
    if (nextNorm === latestHexRef.current) return;
    latestHexRef.current = nextNorm;
    setHsv(hexToHsv(nextNorm));
    setHexDraft(nextNorm);
  }, [value]);

  const previewHsv = useCallback(
    (next: HsvColor) => {
      const nextHex = hsvToHex(next.h, next.s, next.v);
      latestHexRef.current = nextHex;
      setHsv(next);
      setHexDraft(nextHex);
      applyAccentColorToRoot(nextHex, isDark);
    },
    [isDark]
  );

  const updateFromPadPointer = useCallback(
    (clientX: number, clientY: number) => {
      const rect = padRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
      previewHsv({h: hsv.h, s, v});
    },
    [hsv.h, previewHsv]
  );

  const updateFromHuePointer = useCallback(
    (clientX: number) => {
      const rect = hueRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      previewHsv({h: ratio * 360, s: hsv.s, v: hsv.v});
    },
    [hsv.s, hsv.v, previewHsv]
  );

  const pureHueHex = hsvToHex(hsv.h, 1, 1);
  const currentHex = hsvToHex(hsv.h, hsv.s, hsv.v);

  return (
    <div
      data-accent-spectrum-picker
      className="rounded-2xl border border-[#15102A]/[0.08] dark:border-white/[0.09] bg-[#F8F8FC] dark:bg-[#1B1B20] p-3.5 space-y-3"
    >
      {/* 2D Saturation / Brightness Spectrum Square */}
      <div
        ref={padRef}
        role="slider"
        tabIndex={0}
        aria-label="Color saturation and brightness"
        aria-valuetext={currentHex}
        data-spectrum-pad
        onPointerDown={(e) => {
          e.preventDefault();
          draggingRef.current = true;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          updateFromPadPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          updateFromPadPointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (!draggingRef.current) return;
          draggingRef.current = false;
          try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          } catch {
            // ignore
          }
          onCommit(latestHexRef.current);
        }}
        onPointerCancel={() => {
          if (!draggingRef.current) return;
          draggingRef.current = false;
          onCommit(latestHexRef.current);
        }}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 0.1 : 0.04;
          let next: HsvColor | null = null;
          if (e.key === 'ArrowRight') next = {...hsv, s: Math.min(1, hsv.s + step)};
          else if (e.key === 'ArrowLeft') next = {...hsv, s: Math.max(0, hsv.s - step)};
          else if (e.key === 'ArrowUp') next = {...hsv, v: Math.min(1, hsv.v + step)};
          else if (e.key === 'ArrowDown') next = {...hsv, v: Math.max(0, hsv.v - step)};
          if (!next) return;
          e.preventDefault();
          previewHsv(next);
          onCommit(hsvToHex(next.h, next.s, next.v));
        }}
        className="relative h-36 sm:h-40 w-full cursor-crosshair select-none overflow-hidden rounded-xl border border-black/10 dark:border-white/10 touch-none"
        style={{
          backgroundColor: pureHueHex,
          backgroundImage:
            'linear-gradient(to top, #000000, transparent), linear-gradient(to right, #FFFFFF, transparent)',
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute h-4 w-4 -ml-2 -mt-2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
          style={{
            left: `${(hsv.s * 100).toFixed(2)}%`,
            top: `${((1 - hsv.v) * 100).toFixed(2)}%`,
            backgroundColor: currentHex,
          }}
        />
      </div>

      {/* Horizontal Hue Rainbow Slider (No Alpha Slider) */}
      <div className="space-y-1">
        <div
          ref={hueRef}
          role="slider"
          tabIndex={0}
          aria-label="Color hue"
          aria-valuemin={0}
          aria-valuemax={360}
          aria-valuenow={Math.round(hsv.h)}
          data-hue-slider
          onPointerDown={(e) => {
            e.preventDefault();
            draggingRef.current = true;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            updateFromHuePointer(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            updateFromHuePointer(e.clientX);
          }}
          onPointerUp={(e) => {
            if (!draggingRef.current) return;
            draggingRef.current = false;
            try {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            } catch {
              // ignore
            }
            onCommit(latestHexRef.current);
          }}
          onPointerCancel={() => {
            if (!draggingRef.current) return;
            draggingRef.current = false;
            onCommit(latestHexRef.current);
          }}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 20 : 6;
            let nextHue: number | null = null;
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') nextHue = (hsv.h + step) % 360;
            else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown')
              nextHue = (hsv.h - step + 360) % 360;
            if (nextHue === null) return;
            e.preventDefault();
            const next = {...hsv, h: nextHue};
            previewHsv(next);
            onCommit(hsvToHex(next.h, next.s, next.v));
          }}
          className="relative h-3.5 w-full cursor-pointer select-none rounded-full border border-black/10 dark:border-white/10 touch-none"
          style={{
            background:
              'linear-gradient(to right, #FF0000 0%, #FFFF00 17%, #00FF00 33%, #00FFFF 50%, #0000FF 67%, #FF00FF 83%, #FF0000 100%)',
          }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 h-4.5 w-4.5 -ml-[9px] -mt-[9px] rounded-full border-2 border-white shadow-[0_1px_3px_rgba(0,0,0,0.45)]"
            style={{
              left: `${((hsv.h / 360) * 100).toFixed(2)}%`,
              backgroundColor: pureHueHex,
            }}
          />
        </div>
      </div>

      {/* Live Preview Chip + #HEX Input */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-7 w-7 rounded-lg border border-black/10 dark:border-white/15 shrink-0"
            style={{backgroundColor: currentHex}}
          />
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#15102A]/[0.09] dark:border-white/[0.1] bg-white dark:bg-[#141417] px-2.5 py-1.5">
            <span className="text-[11px] font-semibold text-[#6E6C7A] dark:text-[#9A9AA3]">
              HEX
            </span>
            <input
              type="text"
              aria-label="Custom accent hex"
              data-custom-accent-hex
              maxLength={7}
              value={hexDraft}
              onChange={(e) => {
                const raw = e.target.value.toUpperCase();
                setHexDraft(raw);
                const trimmed = raw.trim();
                if (/^#?[0-9A-F]{6}$/.test(trimmed)) {
                  const nextHex = normalizeHexColor(trimmed);
                  latestHexRef.current = nextHex;
                  setHsv(hexToHsv(nextHex));
                  applyAccentColorToRoot(nextHex, isDark);
                  onCommit(nextHex);
                }
              }}
              onBlur={() => setHexDraft(latestHexRef.current)}
              placeholder="#D5CFFF"
              className="focus-ring-none w-[72px] bg-transparent font-mono text-xs font-semibold uppercase text-[#1E1D26] dark:text-[#F4F4F6] focus:outline-none"
            />
          </label>
        </div>

        <span
          className="btn-primary inline-flex h-7 items-center rounded-full px-3 text-[11px] font-semibold"
          aria-hidden="true"
        >
          Button Preview
        </span>
      </div>
    </div>
  );
};
