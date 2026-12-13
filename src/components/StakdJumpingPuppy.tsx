import React, {useEffect, useId, useRef} from 'react';
import {prefersReducedMotion} from '../lib/fluidPhysics';

export interface StakdJumpingPuppyProps {
  /** Increment to trigger a cheerful celebration hop (e.g. after logging an expense). */
  exciteSignal?: number;
  /** Safe roaming bounds along the card edge (% of track width). */
  bounds?: [number, number];
  /** Accessible label for the interactive mascot. */
  label?: string;
}

type JumpPhase = 'idle' | 'crouch' | 'airborne' | 'land';

interface PhysicsState {
  phase: JumpPhase;
  phaseStart: number;
  x: number;
  startX: number;
  targetX: number;
  facing: 1 | -1;
  facingScale: number;
  jumpHeight: number;
  airDuration: number;
  crouchDuration: number;
  landDuration: number;
  isExcited: boolean;
  hopsRemainingInBurst: number;
  nextAutoHopAt: number;
  queuedClickHop: boolean;
  blinkUntil: number;
  nextBlinkAt: number;
  earAngle: number;
  earVel: number;
  tailPhase: number;
}

const SPRITE_W = 92;
const SPRITE_H = 84;

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

/**
 * 1:1 minimalist mascot faithful to `stakd-puppy-icon.webp`:
 * flat matte warm ivory (#F9F8EE), solid espresso-charcoal floppy ears,
 * round eyes & small oval nose (#282329), subtle chin shadow.
 *
 * Driven by a single unified `requestAnimationFrame` gravity physics engine
 * directly mutating GPU transforms on refs (zero React re-renders per frame):
 * - Planted anticipation crouch (never slides on ice)
 * - True gravity parabola `y = -4 * H * t * (1 - t)` while airborne
 * - Smooth continuous turn (`facingScale`) + spring-lagged floppy ears
 * - Automatic `rAF` pause when tab is hidden or scrolled offscreen
 * - Overlap-proof state machine: clicking resets the auto-hop timer cleanly
 *   and queues one follow-up hop if clicked mid-air instead of interrupting.
 */
export const StakdJumpingPuppy: React.FC<StakdJumpingPuppyProps> = ({
  exciteSignal = 0,
  bounds = [12, 86],
  label = 'Stakd puppy, click to jump',
}) => {
  const uid = useId().replace(/:/g, '');

  const trackRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const flipRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const earNearRef = useRef<SVGGElement | null>(null);
  const earFarRef = useRef<SVGGElement | null>(null);
  const pawFrontRef = useRef<SVGGElement | null>(null);
  const pawBackRef = useRef<SVGGElement | null>(null);
  const tailRef = useRef<SVGGElement | null>(null);
  const eyesRef = useRef<SVGGElement | null>(null);

  const boundsRef = useRef(bounds);
  boundsRef.current = bounds;
  const trackWidthRef = useRef(680);

  const physRef = useRef<PhysicsState | null>(null);

  const getTrackLimits = () => {
    const w = trackWidthRef.current;
    const [minPct, maxPct] = boundsRef.current;
    const minX = Math.max(8, (minPct / 100) * w - SPRITE_W / 2);
    const maxX = Math.min(w - SPRITE_W - 8, (maxPct / 100) * w - SPRITE_W / 2);
    return {minX, maxX: Math.max(minX + 4, maxX)};
  };

  const launchHop = (
    p: PhysicsState,
    now: number,
    opts: {excited: boolean; inPlace?: boolean}
  ) => {
    const {minX, maxX} = getTrackLimits();
    const span = maxX - minX;

    let targetX = p.x;
    if (!opts.inPlace && span > 40) {
      const hopDist = Math.min(span * 0.42, 85 + Math.random() * 70);
      let dir: 1 | -1 = p.facing;
      if (p.x + dir * hopDist > maxX - 6) dir = -1;
      else if (p.x + dir * hopDist < minX + 6) dir = 1;
      else if (Math.random() < 0.24) dir = dir === 1 ? -1 : 1;

      p.facing = dir;
      targetX = clamp(p.x + dir * hopDist, minX, maxX);
    } else if (opts.inPlace) {
      const nudge = (Math.random() > 0.5 ? 1 : -1) * Math.min(24, span * 0.12);
      targetX = clamp(p.x + nudge, minX, maxX);
      if (Math.abs(targetX - p.x) > 4) {
        p.facing = targetX > p.x ? 1 : -1;
      }
    }

    p.phase = 'crouch';
    p.phaseStart = now;
    p.startX = p.x;
    p.targetX = targetX;
    p.isExcited = opts.excited;
    p.crouchDuration = opts.excited ? 105 : 95;
    p.airDuration = opts.excited ? 450 : 370;
    p.landDuration = opts.excited ? 175 : 145;
    p.jumpHeight = opts.excited ? 46 : 26 + Math.random() * 8;
  };

  const requestUserHop = () => {
    const p = physRef.current;
    if (!p) return;
    const now = performance.now();

    p.nextAutoHopAt = now + 2700;
    p.hopsRemainingInBurst = 0;

    if (p.phase === 'idle') {
      launchHop(p, now, {excited: true, inPlace: true});
    } else {
      p.queuedClickHop = true;
    }
  };

  const lastSignalRef = useRef(exciteSignal);
  useEffect(() => {
    if (exciteSignal === lastSignalRef.current) return;
    lastSignalRef.current = exciteSignal;
    requestUserHop();
  }, [exciteSignal]);

  useEffect(() => {
    const trackEl = trackRef.current;
    if (!trackEl) return;

    const syncWidth = () => {
      const w = trackEl.clientWidth;
      if (w > 0) {
        trackWidthRef.current = w;
        const p = physRef.current;
        if (p) {
          const {minX, maxX} = getTrackLimits();
          p.x = clamp(p.x, minX, maxX);
          p.startX = clamp(p.startX, minX, maxX);
          p.targetX = clamp(p.targetX, minX, maxX);
        }
      }
    };
    syncWidth();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncWidth);
      ro.observe(trackEl);
    }

    const now0 = performance.now();
    const {minX, maxX} = getTrackLimits();
    const initialX = minX + (maxX - minX) * 0.28;

    if (prefersReducedMotion()) {
      if (posRef.current) {
        posRef.current.style.transform = `translate3d(${initialX.toFixed(2)}px, 0, 0)`;
      }
      return () => {
        ro?.disconnect();
      };
    }

    const p: PhysicsState = {
      phase: 'idle',
      phaseStart: now0,
      x: initialX,
      startX: initialX,
      targetX: initialX,
      facing: 1,
      facingScale: 1,
      jumpHeight: 28,
      airDuration: 370,
      crouchDuration: 95,
      landDuration: 145,
      isExcited: false,
      hopsRemainingInBurst: 1,
      nextAutoHopAt: now0 + 750,
      queuedClickHop: false,
      blinkUntil: 0,
      nextBlinkAt: now0 + 2200,
      earAngle: 0,
      earVel: 0,
      tailPhase: 0,
    };
    physRef.current = p;

    let rafId = 0;
    let lastTime = now0;
    let isVisible = !document.hidden;
    let isInView = true;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      let y = 0;
      let scaleX = 1;
      let scaleY = 1;
      let tilt = 0;
      let pawSwing = 0;
      let targetEarAngle = 0;

      if (p.phase === 'idle') {
        const breath = Math.sin(now * 0.0034);
        scaleY = 1 + breath * 0.015;
        scaleX = 1 - breath * 0.01;
        y = 0;

        if (p.queuedClickHop) {
          p.queuedClickHop = false;
          p.nextAutoHopAt = now + 2600;
          launchHop(p, now, {excited: true, inPlace: true});
        } else if (now >= p.nextAutoHopAt) {
          launchHop(p, now, {excited: false});
        }
      } else if (p.phase === 'crouch') {
        const t = clamp((now - p.phaseStart) / p.crouchDuration, 0, 1);
        const ease = Math.sin(t * Math.PI * 0.5);
        scaleX = 1 + 0.11 * ease;
        scaleY = 1 - 0.12 * ease;
        tilt = -2.5 * ease;
        targetEarAngle = -6 * ease;

        if (t >= 1) {
          p.phase = 'airborne';
          p.phaseStart = now;
        }
      } else if (p.phase === 'airborne') {
        const t = clamp((now - p.phaseStart) / p.airDuration, 0, 1);
        p.x = p.startX + (p.targetX - p.startX) * t;
        y = -4 * p.jumpHeight * t * (1 - t);

        const vNorm = 1 - 2 * t;
        tilt = vNorm * (p.isExcited ? 10 : 7.5);

        const stretch = Math.abs(vNorm) * 0.075;
        scaleY = 1 + stretch;
        scaleX = 1 - stretch * 0.8;

        targetEarAngle = (1 - vNorm) * 14 + Math.sin(t * Math.PI) * 12;
        pawSwing = Math.sin(t * Math.PI) * 24;

        if (t >= 1) {
          p.x = p.targetX;
          y = 0;
          p.phase = 'land';
          p.phaseStart = now;
        }
      } else if (p.phase === 'land') {
        const t = clamp((now - p.phaseStart) / p.landDuration, 0, 1);
        const squashCurve = Math.sin(t * Math.PI) * (1 - t * 0.45);
        scaleX = 1 + (p.isExcited ? 0.14 : 0.1) * squashCurve;
        scaleY = 1 - (p.isExcited ? 0.14 : 0.1) * squashCurve;
        targetEarAngle = -10 * squashCurve;

        if (t >= 1) {
          p.phase = 'idle';
          p.phaseStart = now;

          if (p.queuedClickHop) {
            p.queuedClickHop = false;
            p.nextAutoHopAt = now + 2600;
            launchHop(p, now, {excited: true, inPlace: true});
          } else if (p.hopsRemainingInBurst > 0) {
            p.hopsRemainingInBurst -= 1;
            p.nextAutoHopAt = now + 240;
          } else {
            p.hopsRemainingInBurst = Math.random() < 0.55 ? 1 : 0;
            p.nextAutoHopAt = now + 1850 + Math.random() * 1450;
          }
        }
      }

      const turnLerp = 1 - Math.exp(-22 * dt);
      p.facingScale += (p.facing - p.facingScale) * turnLerp;
      if (Math.abs(p.facing - p.facingScale) < 0.005) {
        p.facingScale = p.facing;
      }
      const renderScaleX =
        Math.abs(p.facingScale) < 0.08
          ? p.facingScale >= 0
            ? 0.08
            : -0.08
          : p.facingScale;

      const earStiffness = 210;
      const earDamping = 14;
      const earForce = (targetEarAngle - p.earAngle) * earStiffness;
      p.earVel += (earForce - p.earVel * earDamping) * dt;
      p.earAngle += p.earVel * dt;

      const tailSpeed = p.phase === 'airborne' || p.isExcited ? 21 : 10.5;
      p.tailPhase += dt * tailSpeed;
      const tailAngle = Math.sin(p.tailPhase) * (p.isExcited ? 22 : 13);

      if (now >= p.nextBlinkAt) {
        p.blinkUntil = now + 115;
        p.nextBlinkAt = now + 2400 + Math.random() * 2400;
      }
      const isBlinking = now < p.blinkUntil;

      const liftRatio = clamp(-y / 52, 0, 1);
      const shadowScale = 1 - liftRatio * 0.48 + (scaleX - 1) * 0.6;
      const shadowOpacity = 0.9 - liftRatio * 0.55;

      if (posRef.current) {
        posRef.current.style.transform = `translate3d(${p.x.toFixed(2)}px, 0, 0)`;
      }
      if (bodyRef.current) {
        bodyRef.current.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scaleX(${scaleX.toFixed(4)}) scaleY(${scaleY.toFixed(4)})`;
      }
      if (flipRef.current) {
        flipRef.current.style.transform = `scaleX(${renderScaleX.toFixed(4)}) rotate(${(-tilt).toFixed(2)}deg)`;
      }
      if (shadowRef.current) {
        shadowRef.current.style.transform = `translateX(-50%) scaleX(${shadowScale.toFixed(3)})`;
        shadowRef.current.style.opacity = shadowOpacity.toFixed(3);
      }
      if (earNearRef.current) {
        earNearRef.current.style.transform = `rotate(${p.earAngle.toFixed(2)}deg)`;
      }
      if (earFarRef.current) {
        earFarRef.current.style.transform = `rotate(${(-p.earAngle * 0.85).toFixed(2)}deg)`;
      }
      if (pawFrontRef.current) {
        pawFrontRef.current.style.transform = `rotate(${(-pawSwing).toFixed(2)}deg)`;
      }
      if (pawBackRef.current) {
        pawBackRef.current.style.transform = `rotate(${pawSwing.toFixed(2)}deg)`;
      }
      if (tailRef.current) {
        tailRef.current.style.transform = `rotate(${tailAngle.toFixed(2)}deg)`;
      }
      if (eyesRef.current) {
        eyesRef.current.style.transform = isBlinking ? 'scaleY(0.1)' : 'scaleY(1)';
      }

      if (isVisible && isInView) {
        rafId = window.requestAnimationFrame(frame);
      } else {
        rafId = 0;
      }
    };

    const syncLoop = () => {
      if (isVisible && isInView) {
        if (rafId === 0) {
          lastTime = performance.now();
          p.nextAutoHopAt = Math.max(p.nextAutoHopAt, lastTime + 450);
          rafId = window.requestAnimationFrame(frame);
        }
      } else if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onVis = () => {
      isVisible = !document.hidden;
      syncLoop();
    };
    document.addEventListener('visibilitychange', onVis);

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          if (entry) {
            isInView = entry.isIntersecting;
            syncLoop();
          }
        },
        {threshold: 0.01}
      );
      io.observe(trackEl);
    }

    syncLoop();

    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      document.removeEventListener('visibilitychange', onVis);
      io?.disconnect();
      ro?.disconnect();
    };
  }, []);

  return (
    <div
      ref={trackRef}
      className="relative w-full h-[86px] pointer-events-none select-none overflow-visible"
    >
      <div
        ref={posRef}
        style={{
          position: 'absolute',
          left: 0,
          bottom: '-2px',
          width: SPRITE_W,
          height: SPRITE_H,
        }}
        className="pointer-events-auto"
      >
        <button
          type="button"
          onClick={requestUserHop}
          aria-label={label}
          title="Click to jump"
          className="no-press relative block w-full h-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A39B8]/40 dark:focus-visible:ring-[#C4B5FD]/50 rounded-full"
        >
          {/* Pre-softened radial contact shadow (zero per-frame blur pass) */}
          <div
            ref={shadowRef}
            aria-hidden="true"
            className="absolute bottom-0 left-1/2 h-[11px] w-[62px] rounded-full"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(42, 31, 110, 0.34) 0%, rgba(42, 31, 110, 0.14) 52%, rgba(42, 31, 110, 0) 76%)',
              transform: 'translateX(-50%)',
              opacity: 0.85,
            }}
          />

          {/* Vertical gravity arc + squash and stretch */}
          <div
            ref={bodyRef}
            style={{
              transformOrigin: '50% 94%',
            }}
            className="w-full h-full flex items-end justify-center"
          >
            {/* Facing direction and flight pitch */}
            <div
              ref={flipRef}
              style={{
                width: 90,
                height: 82,
                transformOrigin: '52% 62%',
              }}
            >
              <svg
                viewBox="0 0 112 100"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-full h-full overflow-visible"
                aria-hidden="true"
              >
                <defs>
                  <filter id={`${uid}-head-shadow`} x="-14%" y="-10%" width="132%" height="135%">
                    <feDropShadow
                      dx="0"
                      dy="3"
                      stdDeviation="2.8"
                      floodColor="#282329"
                      floodOpacity="0.11"
                    />
                  </filter>
                  <filter id={`${uid}-ear-shadow`} x="-15%" y="-10%" width="135%" height="135%">
                    <feDropShadow
                      dx="1"
                      dy="2"
                      stdDeviation="1.6"
                      floodColor="#282329"
                      floodOpacity="0.1"
                    />
                  </filter>
                </defs>

                {/* Stubby matte cream tail */}
                <g ref={tailRef} style={{transformOrigin: '27px 69px'}}>
                  <path
                    d="M28 70 C18 67, 15 58, 21 54 C25 51, 30 57, 30 66 Z"
                    fill="#F9F8EE"
                  />
                </g>

                {/* Paws */}
                <g ref={pawBackRef} style={{transformOrigin: '36px 76px'}}>
                  <rect x="29" y="75" width="12.5" height="17" rx="6.25" fill="#ECE9D8" />
                  <rect x="35" y="76" width="13.5" height="18" rx="6.75" fill="#F9F8EE" />
                </g>

                <g ref={pawFrontRef} style={{transformOrigin: '64px 76px'}}>
                  <rect x="64" y="75" width="12.5" height="17" rx="6.25" fill="#ECE9D8" />
                  <rect x="57" y="76" width="13.5" height="18" rx="6.75" fill="#F9F8EE" />
                </g>

                {/* Plump smooth matte cream body */}
                <path
                  d="M23 73 C23 55, 36 47, 53 48 C70 49, 77 58, 76 72 C75 82, 65 86, 49 86 C32 86, 23 82, 23 73 Z"
                  fill="#F9F8EE"
                />

                {/* Head group faithful to stakd-puppy-icon.webp */}
                <g filter={`url(#${uid}-head-shadow)`}>
                  <g ref={earFarRef} style={{transformOrigin: '74px 18px'}}>
                    <path
                      d="M72 15 C84 17, 92 29, 95 43 C96 51, 91 57, 84 56 C79 55, 77 45, 75 33 Z"
                      fill="#282329"
                    />
                  </g>

                  <path
                    d="M34 34 C34 15, 46 8, 60 8 C74 8, 84 16, 86 32 C87 39, 90 44, 87 51 C82 60, 71 63, 59 63 C46 63, 35 58, 34 45 Z"
                    fill="#F9F8EE"
                  />

                  <g
                    ref={earNearRef}
                    filter={`url(#${uid}-ear-shadow)`}
                    style={{transformOrigin: '40px 18px'}}
                  >
                    <path
                      d="M42 15 C32 14, 21 26, 17 42 C14 54, 22 61, 31 58 C38 55, 42 44, 44 31 C45 22, 46 16, 42 15 Z"
                      fill="#282329"
                    />
                  </g>

                  <g ref={eyesRef} style={{transformOrigin: '63px 42px'}}>
                    <circle cx="52.5" cy="43" r="4.1" fill="#282329" />
                    <circle cx="74.5" cy="41.2" r="3.9" fill="#282329" />
                  </g>

                  <ellipse cx="64.5" cy="47.2" rx="3.7" ry="2.4" fill="#282329" />
                </g>
              </svg>
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};
