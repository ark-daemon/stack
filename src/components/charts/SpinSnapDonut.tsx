import React, {useMemo, useRef, useState} from 'react';
import {useReducedMotion} from 'motion/react';
import {triggerHaptic} from '../../lib/haptics';

export interface SpinSnapSlice {
  key: string;
  name: string;
  value: number;
  pct: number;
  color: string;
}

export interface SpinSnapDonutProps {
  slices: readonly SpinSnapSlice[];
  selectedName: string | null;
  onSelectName: (name: string | null) => void;
  centerLabel: string;
  centerAmount: React.ReactNode;
  centerSublabel?: string | null;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
): string {
  const sweep = Math.min(359.5, Math.max(0.5, endAngle - startAngle));
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, startAngle + sweep);
  const largeArc = sweep > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/**
 * Interactive "Spin & Snap" SVG Donut for Stats.
 * Drag around the ring with your thumb (or tap any slice) to rotate a category
 * under the 12-o'clock notch with haptic selection feedback.
 */
export const SpinSnapDonut: React.FC<SpinSnapDonutProps> = React.memo(
  ({slices, selectedName, onSelectName, centerLabel, centerAmount, centerSublabel}) => {
    const prefersReduced = useReducedMotion();
    const svgRef = useRef<SVGSVGElement | null>(null);
    const ringGroupRef = useRef<SVGGElement | null>(null);
    const dragRef = useRef<{
      pointerId: number;
      startPointerAngle: number;
      startRotation: number;
      currentRot: number;
      moved: boolean;
    } | null>(null);

    const [rotation, setRotation] = useState(0);
    const [dragging, setDragging] = useState(false);

    const arcs = useMemo(() => {
      const total = slices.reduce((s, item) => s + Math.max(0, item.value), 0);
      if (total <= 0) return [];
      const gap = slices.length > 1 ? 4 : 0;
      let cursor = 0;
      return slices.map((slice) => {
        const span = (Math.max(0, slice.value) / total) * 360;
        const startAngle = cursor + gap / 2;
        const endAngle = cursor + Math.max(span - gap / 2, gap / 2 + 1);
        const midAngle = cursor + span / 2;
        cursor += span;
        return {...slice, startAngle, endAngle, midAngle, span};
      });
    }, [slices]);

    // When a slice is selected externally (from list tap), smoothly rotate its midpoint to 12 o'clock
    const targetRotation = useMemo(() => {
      if (dragging || !selectedName) return rotation;
      const matched = arcs.find((a) => a.name === selectedName);
      if (!matched) return rotation;
      const desired = normalizeDeg(-matched.midAngle);
      const currentNorm = normalizeDeg(rotation);
      let delta = desired - currentNorm;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      return rotation + delta;
    }, [dragging, selectedName, arcs, rotation]);

    const effectiveRotation = dragging ? rotation : targetRotation;

    const getPointerAngle = (clientX: number, clientY: number): number => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return 0;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
    };

    const resolveSliceAtTop = (rotDeg: number) => {
      // Point at 12 o'clock in unrotated ring coordinates is normalizeDeg(-rotDeg)
      const topAngle = normalizeDeg(-rotDeg);
      return (
        arcs.find((a) => {
          const s = normalizeDeg(a.startAngle - 2);
          const e = normalizeDeg(a.endAngle + 2);
          return s <= e ? topAngle >= s && topAngle <= e : topAngle >= s || topAngle <= e;
        }) ?? arcs[0] ?? null
      );
    };

    const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
      if (arcs.length < 2 || dragRef.current !== null) return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic events without active pointer
      }
      const startAngle = getPointerAngle(e.clientX, e.clientY);
      dragRef.current = {
        pointerId: e.pointerId,
        startPointerAngle: startAngle,
        startRotation: effectiveRotation,
        currentRot: effectiveRotation,
        moved: false,
      };
      if (ringGroupRef.current) {
        ringGroupRef.current.style.transition = 'none';
      }
      setRotation(effectiveRotation);
      setDragging(true);
    };

    const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const currentAngle = getPointerAngle(e.clientX, e.clientY);
      let delta = currentAngle - drag.startPointerAngle;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      if (Math.abs(delta) > 4) drag.moved = true;
      const nextRot = drag.startRotation + delta;
      drag.currentRot = nextRot;
      if (ringGroupRef.current) {
        ringGroupRef.current.style.transform = `rotate(${nextRot.toFixed(2)}deg)`;
      }

      if (drag.moved) {
        const hit = resolveSliceAtTop(nextRot);
        if (hit && hit.name !== selectedName) {
          triggerHaptic('selection');
          onSelectName(hit.name);
        }
      }
    };

    const finishDrag = (e: React.PointerEvent<SVGSVGElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      dragRef.current = null;
      setDragging(false);
      if (drag.moved) {
        const hit = resolveSliceAtTop(drag.currentRot);
        if (hit) {
          const desired = normalizeDeg(-hit.midAngle);
          const cur = normalizeDeg(drag.currentRot);
          let delta = desired - cur;
          if (delta > 180) delta -= 360;
          if (delta < -180) delta += 360;
          setRotation(drag.currentRot + delta);
        } else {
          setRotation(drag.currentRot);
        }
      }
    };

    return (
      <div
        data-spin-snap-donut
        className="relative mx-auto flex h-52 w-52 items-center justify-center select-none touch-none"
      >
        {/* Crisp 12-o'clock snap notch indicator */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0.5 left-1/2 -translate-x-1/2 z-10 h-2.5 w-2.5 rotate-45 rounded-[2px] bg-brand-ink shadow-xs"
        />

        <svg
          ref={svgRef}
          viewBox="0 0 180 180"
          className={`h-full w-full ${arcs.length > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}
          role="img"
          aria-label="Interactive category spending donut"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
        >
          {/* Subtle track ring */}
          <circle
            cx="90"
            cy="90"
            r="64"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.06"
            strokeWidth="22"
          />

          <g
            ref={ringGroupRef}
            style={{
              transform: `rotate(${effectiveRotation.toFixed(2)}deg)`,
              transformOrigin: '90px 90px',
              transition:
                dragging || prefersReduced ? 'none' : 'transform 240ms var(--ease-out)',
            }}
          >
            {arcs.map((arc) => {
              const isSelected = selectedName === arc.name;
              const isDimmed = Boolean(selectedName) && !isSelected;
              return (
                <path
                  key={arc.key}
                  d={describeArc(90, 90, 64, arc.startAngle, arc.endAngle)}
                  fill="none"
                  stroke={arc.color}
                  strokeWidth={isSelected ? 25 : 21}
                  strokeLinecap="round"
                  opacity={isDimmed ? 0.32 : 1}
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerHaptic('selection');
                    onSelectName(isSelected ? null : arc.name);
                  }}
                  className="cursor-pointer transition-[stroke-width,opacity] duration-200"
                />
              );
            })}
          </g>
        </svg>

        {/* Center live readout */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-8">
          <span className="max-w-[96px] truncate text-[11px] font-medium text-[#738291] dark:text-[#9A9AA3]">
            {centerLabel}
          </span>
          <span className="mt-0.5 text-[15px] font-bold tabular-nums text-[#111820] dark:text-[#F4F4F6]">
            {centerAmount}
          </span>
          {centerSublabel && (
            <span className="mt-0.5 text-[10.5px] font-semibold tabular-nums text-brand-ink">
              {centerSublabel}
            </span>
          )}
        </div>
      </div>
    );
  }
);

SpinSnapDonut.displayName = 'SpinSnapDonut';
