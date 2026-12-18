import React, {useEffect, useRef, useState} from 'react';

export type PuppyTrickKind = 'roam' | 'high-jump' | 'spin-flip' | 'double-hop';
export type PuppyBehavior = 'roam' | 'companion' | 'perch';
export type PuppyMood = 'curious' | 'playful' | 'sleepy';

export interface StakdJumpingPuppyProps {
  /** Increment to trigger a cheerful celebration hop (e.g. after logging an expense). */
  exciteSignal?: number;
  /** Safe roaming bounds along the card edge (% of track width). */
  bounds?: [number, number];
  /** Accessible label for the interactive mascot. */
  label?: string;
  /** Optional short reaction pill shown briefly above the puppy (e.g. "−₱180 logged!"). */
  reactionText?: string | null;
  /** Increment to re-trigger the reaction bubble even if reactionText repeats. */
  reactionKey?: number;
  /** Optional callback fired whenever the visitor clicks the puppy for a trick. */
  onTrick?: (trick: PuppyTrickKind) => void;
  /** Behavior preset: 'roam' hops along the edge, 'companion' reacts to mood without random jumps, 'perch' sits politely. */
  behavior?: PuppyBehavior;
  /** Emotional mood for 'companion' or 'perch' behaviors ('curious' head-tilt, 'playful' tippy-taps, 'sleepy' cozy nap). */
  mood?: PuppyMood;
}

type JumpPhase = 'idle' | 'crouch' | 'airborne' | 'land';
type TrickKind = PuppyTrickKind;

const TRICK_LABELS: Record<Exclude<TrickKind, 'roam'>, string> = {
  'high-jump': 'High hop!',
  'spin-flip': '360° flip!',
  'double-hop': 'Double hop!',
};

const SPARK_VECTORS = [
  {tx: -34, ty: -36, rot: -25, color: '#6355D8'},
  {tx: -14, ty: -52, rot: 15, color: '#9B87F5'},
  {tx: 16, ty: -50, rot: -15, color: '#2563EB'},
  {tx: 34, ty: -34, rot: 28, color: '#6355D8'},
  {tx: 0, ty: -60, rot: 45, color: '#D5CFFF'},
] as const;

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
  trick: TrickKind;
  nextTrickIndex: number;
  clickCount: number;
  hopsRemainingInBurst: number;
  nextAutoHopAt: number;
  queuedClickHop: boolean;
  blinkUntil: number;
  nextBlinkAt: number;
  earAngle: number;
  earVel: number;
  headTilt: number;
  tailPhase: number;
  sleepBlend: number;
  nextHeadTiltAt: number;
  headTiltTarget: number;
  headTiltUntil: number;
}

const SPRITE_W = 92;
const SPRITE_H = 84;
const TRICK_CYCLE: TrickKind[] = ['high-jump', 'spin-flip', 'double-hop'];

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

/**
 * 1:1 minimalist mascot faithful to `stakd-puppy-icon.webp`:
 * warm cream coat (#F9F8EE) with a thin soft lilac-gray optical hairline (#B5AFC4)
 * so it separates gently against both lavender and pure white Light Mode surfaces
 * while keeping its dark charcoal-espresso eyes, nose, and floppy ears crisp.
 *
 * Driven by a unified `requestAnimationFrame` gravity physics engine directly
 * mutating GPU transforms on refs (zero React re-renders per frame):
 * - Roams autonomously along the card rim (gentle breathing, blinking, wagging, hopping)
 * - Cycles through playful tricks on click/tap (high jump, 360° spin flip, double-hop)
 * - Pauses automatically when tab is hidden or scrolled offscreen
 */
export const StakdJumpingPuppy: React.FC<StakdJumpingPuppyProps> = ({
  exciteSignal = 0,
  bounds = [12, 86],
  label = 'Stakd puppy, click to jump or do a trick',
  reactionText = null,
  reactionKey = 0,
  onTrick,
  behavior = 'roam',
  mood = 'curious',
}) => {
  const [bubbleText, setBubbleText] = useState<string | null>(null);
  const [bubbleVisible, setBubbleVisible] = useState(false);
  const [sparkKey, setSparkKey] = useState(0);
  const bubbleTimerRef = useRef<number | null>(null);
  const onTrickRef = useRef(onTrick);
  onTrickRef.current = onTrick;
  const behaviorRef = useRef<PuppyBehavior>(behavior);
  behaviorRef.current = behavior;
  const moodRef = useRef<PuppyMood>(mood);
  moodRef.current = mood;

  const showBubble = (text: string, durationMs = 2100) => {
    if (bubbleTimerRef.current !== null) {
      window.clearTimeout(bubbleTimerRef.current);
    }
    setBubbleText(text);
    setBubbleVisible(true);
    bubbleTimerRef.current = window.setTimeout(() => {
      setBubbleVisible(false);
      bubbleTimerRef.current = null;
    }, durationMs);
  };

  useEffect(() => {
    return () => {
      if (bubbleTimerRef.current !== null) {
        window.clearTimeout(bubbleTimerRef.current);
      }
    };
  }, []);

  const lastReactionKeyRef = useRef(reactionKey);
  useEffect(() => {
    if (reactionKey === lastReactionKeyRef.current) return;
    lastReactionKeyRef.current = reactionKey;
    if (reactionText) {
      showBubble(reactionText, 2400);
    }
  }, [reactionKey, reactionText]);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef<HTMLDivElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const flipRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const earNearRef = useRef<SVGGElement | null>(null);
  const earFarRef = useRef<SVGGElement | null>(null);
  const pawFrontRef = useRef<SVGGElement | null>(null);
  const pawBackRef = useRef<SVGGElement | null>(null);
  const tailRef = useRef<SVGGElement | null>(null);
  const headRef = useRef<SVGGElement | null>(null);
  const eyesRef = useRef<SVGGElement | null>(null);
  const sleepEyesRef = useRef<SVGGElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);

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
    opts: {excited: boolean; inPlace?: boolean; trick?: TrickKind}
  ) => {
    const {minX, maxX} = getTrackLimits();
    const span = maxX - minX;
    const trick: TrickKind = opts.trick ?? (opts.excited ? 'high-jump' : 'roam');

    let targetX = p.x;
    if (!opts.inPlace && span > 40) {
      const hopDist = Math.min(span * 0.42, 85 + Math.random() * 70);
      let dir: 1 | -1 = p.facing;
      if (p.x + dir * hopDist > maxX - 6) dir = -1;
      else if (p.x + dir * hopDist < minX + 6) dir = 1;
      else if (Math.random() < 0.28) dir = dir === 1 ? -1 : 1;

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
    p.trick = trick;

    if (trick === 'spin-flip') {
      p.crouchDuration = 95;
      p.airDuration = 480;
      p.landDuration = 165;
      p.jumpHeight = 52;
    } else if (trick === 'double-hop') {
      p.crouchDuration = 80;
      p.airDuration = 320;
      p.landDuration = 115;
      p.jumpHeight = 36;
    } else if (trick === 'high-jump') {
      p.crouchDuration = 95;
      p.airDuration = 430;
      p.landDuration = 160;
      p.jumpHeight = 48;
    } else {
      p.crouchDuration = 90;
      p.airDuration = 360;
      p.landDuration = 140;
      p.jumpHeight = 26 + Math.random() * 8;
    }

    if (btnRef.current) {
      btnRef.current.dataset.puppyTrick = trick;
    }
  };

  const requestUserHop = (fromClick = false) => {
    const p = physRef.current;
    if (!p) return;
    const now = performance.now();

    p.clickCount += 1;
    p.nextAutoHopAt = now + 2600;
    const isCombo = fromClick && p.clickCount > 0 && p.clickCount % 5 === 0;
    const trick: TrickKind = isCombo
      ? 'spin-flip'
      : TRICK_CYCLE[p.nextTrickIndex % TRICK_CYCLE.length];
    p.nextTrickIndex = (p.nextTrickIndex + 1) % TRICK_CYCLE.length;
    p.hopsRemainingInBurst = trick === 'double-hop' ? 1 : 0;

    setSparkKey((k) => k + 1);

    if (btnRef.current) {
      btnRef.current.dataset.puppyJumps = String(p.clickCount);
      btnRef.current.dataset.puppyTrick = trick;
    }

    if (fromClick) {
      if (isCombo) {
        showBubble(`${p.clickCount}× combo! Good pup!`, 2100);
      } else if (moodRef.current === 'sleepy' && behaviorRef.current === 'companion') {
        showBubble('Awake!', 1600);
      } else if (trick !== 'roam') {
        showBubble(TRICK_LABELS[trick], 1700);
      }
      onTrickRef.current?.(trick);
    }

    if (p.phase === 'idle') {
      launchHop(p, now, {excited: true, inPlace: true, trick});
    } else {
      p.queuedClickHop = true;
    }
  };

  const lastSignalRef = useRef(exciteSignal);
  useEffect(() => {
    if (exciteSignal === lastSignalRef.current) return;
    lastSignalRef.current = exciteSignal;
    requestUserHop(false);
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

    const p: PhysicsState = {
      phase: 'idle',
      phaseStart: now0,
      x: initialX,
      startX: initialX,
      targetX: initialX,
      facing: 1,
      facingScale: 1,
      jumpHeight: 28,
      airDuration: 360,
      crouchDuration: 90,
      landDuration: 140,
      isExcited: false,
      trick: 'roam',
      nextTrickIndex: 0,
      clickCount: 0,
      hopsRemainingInBurst: 1,
      nextAutoHopAt: now0 + 650,
      queuedClickHop: false,
      blinkUntil: 0,
      nextBlinkAt: now0 + 2100,
      earAngle: 0,
      earVel: 0,
      headTilt: 0,
      tailPhase: 0,
      sleepBlend: 0,
      nextHeadTiltAt: now0 + 1800,
      headTiltTarget: 0,
      headTiltUntil: 0,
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
      let spinDeg = 0;
      let pawSwing = 0;
      let pawFrontLift = 0;
      let pawBackLift = 0;
      let targetEarAngle = 0;
      let targetHeadTilt = 0;

      const curBehavior = behaviorRef.current;
      const curMood = moodRef.current;
      const isSleepyMood = curBehavior === 'companion' && curMood === 'sleepy' && p.phase === 'idle';
      const isPlayfulMood = curBehavior === 'companion' && curMood === 'playful' && p.phase === 'idle';
      const isCuriousMood = (curBehavior === 'companion' && curMood === 'curious') || curBehavior === 'perch';

      // Smoothly blend into/out of sleepy loaf posture
      const sleepTarget = isSleepyMood ? 1 : 0;
      p.sleepBlend += (sleepTarget - p.sleepBlend) * (1 - Math.exp(-8 * dt));

      if (p.phase === 'idle') {
        const breathFreq = isSleepyMood ? 0.0021 : 0.0036;
        const breath = Math.sin(now * breathFreq);
        scaleY = 1 + breath * (isSleepyMood ? 0.022 : 0.016) - p.sleepBlend * 0.11;
        scaleX = 1 - breath * 0.01 + p.sleepBlend * 0.07;
        y = p.sleepBlend * 6.5;

        // Curious head-tilt beats when idle (for roam, curious, and perch)
        if (!isSleepyMood) {
          if (now >= p.nextHeadTiltAt) {
            p.headTiltTarget = (Math.random() > 0.5 ? 1 : -1) * (isCuriousMood ? 9.5 : 7);
            p.headTiltUntil = now + 1150 + Math.random() * 650;
            p.nextHeadTiltAt = now + (isCuriousMood ? 2600 : 4200) + Math.random() * 1800;
          }
          if (now < p.headTiltUntil) {
            targetHeadTilt = p.headTiltTarget;
            targetEarAngle = p.headTiltTarget > 0 ? 7 : -5;
          }
        } else {
          targetHeadTilt = -5;
          targetEarAngle = -14;
        }

        // Excited paw tippy-taps in playful companion mood
        if (isPlayfulMood) {
          const tapWave = Math.sin(now * 0.017);
          pawFrontLift = Math.max(0, tapWave) * 14;
          pawBackLift = Math.max(0, -tapWave) * 14;
          y = -Math.abs(tapWave) * 2.2;
          targetEarAngle = Math.sin(now * 0.017) * 6;
        }

        if (p.queuedClickHop) {
          p.queuedClickHop = false;
          p.nextAutoHopAt = now + 2600;
          const nextTrick = TRICK_CYCLE[p.nextTrickIndex % TRICK_CYCLE.length];
          p.nextTrickIndex = (p.nextTrickIndex + 1) % TRICK_CYCLE.length;
          p.hopsRemainingInBurst = nextTrick === 'double-hop' ? 1 : 0;
          launchHop(p, now, {excited: true, inPlace: true, trick: nextTrick});
        } else if (curBehavior === 'roam' && now >= p.nextAutoHopAt) {
          const isFollowUpDouble = p.trick === 'double-hop' && p.isExcited;
          launchHop(p, now, {
            excited: isFollowUpDouble,
            inPlace: isFollowUpDouble,
            trick: isFollowUpDouble ? 'double-hop' : 'roam',
          });
        } else if (curBehavior !== 'roam' && p.hopsRemainingInBurst > 0 && now >= p.nextAutoHopAt) {
          p.hopsRemainingInBurst -= 1;
          launchHop(p, now, {excited: true, inPlace: true, trick: 'double-hop'});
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
        if (p.trick === 'spin-flip') {
          // Smooth eased 360-degree mid-air somersault
          const spinEase = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          spinDeg = 360 * spinEase;
          tilt = 0;
        } else {
          tilt = vNorm * (p.isExcited ? 11 : 7.5);
        }

        const stretch = Math.abs(vNorm) * 0.075;
        scaleY = 1 + stretch;
        scaleX = 1 - stretch * 0.8;

        targetEarAngle = (1 - vNorm) * 14 + Math.sin(t * Math.PI) * 13;
        pawSwing = Math.sin(t * Math.PI) * 26;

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
            const nextTrick = TRICK_CYCLE[p.nextTrickIndex % TRICK_CYCLE.length];
            p.nextTrickIndex = (p.nextTrickIndex + 1) % TRICK_CYCLE.length;
            p.hopsRemainingInBurst = nextTrick === 'double-hop' ? 1 : 0;
            launchHop(p, now, {excited: true, inPlace: true, trick: nextTrick});
          } else if (p.hopsRemainingInBurst > 0) {
            p.hopsRemainingInBurst -= 1;
            p.nextAutoHopAt = now + (p.trick === 'double-hop' ? 110 : 220);
          } else {
            p.isExcited = false;
            p.trick = 'roam';
            p.hopsRemainingInBurst = Math.random() < 0.55 ? 1 : 0;
            p.nextAutoHopAt = now + 1750 + Math.random() * 1450;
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

      p.headTilt += (targetHeadTilt - p.headTilt) * (1 - Math.exp(-10 * dt));

      const tailSpeed =
        p.phase === 'airborne' || p.isExcited || isPlayfulMood
          ? 22
          : isSleepyMood
            ? 4.2
            : 11;
      p.tailPhase += dt * tailSpeed;
      const tailAngle = Math.sin(p.tailPhase) * (p.isExcited || isPlayfulMood ? 23 : isSleepyMood ? 6 : 13);

      if (now >= p.nextBlinkAt) {
        p.blinkUntil = now + 115;
        p.nextBlinkAt = now + 2400 + Math.random() * 2400;
      }
      const isBlinking = now < p.blinkUntil;
      const showSleepEyes = p.sleepBlend > 0.55;

      const liftRatio = clamp(-y / 52, 0, 1);
      const shadowScale = 1 - liftRatio * 0.48 + (scaleX - 1) * 0.6;
      const shadowOpacity = 0.92 - liftRatio * 0.55;

      if (btnRef.current) {
        btnRef.current.dataset.puppyPhase = p.phase;
        btnRef.current.dataset.puppyMood = curBehavior === 'companion' ? curMood : curBehavior;
      }
      if (posRef.current) {
        posRef.current.style.transform = `translate3d(${p.x.toFixed(2)}px, 0, 0)`;
      }
      if (bubbleRef.current) {
        bubbleRef.current.style.transform = `translate3d(-50%, ${Math.min(0, y).toFixed(2)}px, 0)`;
      }
      if (bodyRef.current) {
        bodyRef.current.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scaleX(${scaleX.toFixed(4)}) scaleY(${scaleY.toFixed(4)})`;
      }
      if (flipRef.current) {
        flipRef.current.style.transform = `scaleX(${renderScaleX.toFixed(4)}) rotate(${(spinDeg - tilt).toFixed(2)}deg)`;
      }
      if (shadowRef.current) {
        shadowRef.current.style.transform = `translateX(-50%) scaleX(${shadowScale.toFixed(3)})`;
        shadowRef.current.style.opacity = shadowOpacity.toFixed(3);
      }
      if (headRef.current) {
        headRef.current.style.transform = `rotate(${p.headTilt.toFixed(2)}deg)`;
      }
      if (earNearRef.current) {
        earNearRef.current.style.transform = `rotate(${p.earAngle.toFixed(2)}deg)`;
      }
      if (earFarRef.current) {
        earFarRef.current.style.transform = `rotate(${(-p.earAngle * 0.85).toFixed(2)}deg)`;
      }
      if (pawFrontRef.current) {
        pawFrontRef.current.style.transform = `rotate(${(-pawSwing - pawFrontLift).toFixed(2)}deg)`;
      }
      if (pawBackRef.current) {
        pawBackRef.current.style.transform = `rotate(${(pawSwing + pawBackLift).toFixed(2)}deg)`;
      }
      if (tailRef.current) {
        tailRef.current.style.transform = `rotate(${tailAngle.toFixed(2)}deg)`;
      }
      if (eyesRef.current) {
        eyesRef.current.style.opacity = showSleepEyes ? '0' : '1';
        eyesRef.current.style.transform = isBlinking ? 'scaleY(0.1)' : 'scaleY(1)';
      }
      if (sleepEyesRef.current) {
        sleepEyesRef.current.style.opacity = showSleepEyes ? '1' : '0';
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

    // Subtle cursor-aware idle gaze (mouse only, zero React re-renders)
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !isInView || !isVisible || p.phase !== 'idle') return;
      const rect = trackEl.getBoundingClientRect();
      if (Math.abs(e.clientY - (rect.top + rect.height * 0.5)) > 340) return;
      const puppyCenterX = rect.left + p.x + SPRITE_W * 0.5;
      const dx = e.clientX - puppyCenterX;
      if (Math.abs(dx) > 34) {
        p.facing = dx > 0 ? 1 : -1;
      }
    };
    window.addEventListener('pointermove', onPointerMove, {passive: true});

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
      window.removeEventListener('pointermove', onPointerMove);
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
        {/* Celebratory GPU geometric sparks on trick or logged expense */}
        {sparkKey > 0 && (
          <div
            key={sparkKey}
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-4 z-20"
          >
            <style>{`
              @keyframes stakdPuppySpark {
                0% {
                  opacity: 0;
                  transform: translate3d(0, 0, 0) scale(0.4) rotate(0deg);
                }
                25% {
                  opacity: 1;
                }
                100% {
                  opacity: 0;
                  transform: translate3d(var(--tx), var(--ty), 0) scale(1) rotate(var(--rot));
                }
              }
            `}</style>
            {SPARK_VECTORS.map((s, idx) => (
              <span
                key={idx}
                className="absolute -left-1 -top-1 block h-2 w-2 rounded-[2px]"
                style={
                  {
                    backgroundColor: s.color,
                    '--tx': `${s.tx}px`,
                    '--ty': `${s.ty}px`,
                    '--rot': `${s.rot}deg`,
                    animation: `stakdPuppySpark 520ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 24}ms both`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        )}

        {/* Floating sleepy zzz puffs when resting in companion sleepy mood */}
        {behavior === 'companion' && mood === 'sleepy' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[72%] -top-2 z-20 select-none"
          >
            <style>{`
              @keyframes stakdPuppyZzz {
                0% {
                  opacity: 0;
                  transform: translate3d(0, 6px, 0) scale(0.75);
                }
                30% {
                  opacity: 0.85;
                }
                100% {
                  opacity: 0;
                  transform: translate3d(12px, -26px, 0) scale(1.1);
                }
              }
            `}</style>
            <span
              className="absolute font-display text-[11px] font-semibold text-[#6355D8]"
              style={{animation: 'stakdPuppyZzz 2.4s ease-out infinite'}}
            >
              z
            </span>
            <span
              className="absolute left-2 -top-1 font-display text-[13px] font-semibold text-[#9B87F5]"
              style={{animation: 'stakdPuppyZzz 2.4s ease-out 1.1s infinite'}}
            >
              z
            </span>
          </div>
        )}

        {bubbleText && (
          <div
            ref={bubbleRef}
            aria-live="polite"
            className="pointer-events-none absolute left-1/2 bottom-[calc(100%+8px)] z-30"
            style={{transform: 'translate3d(-50%, 0px, 0)'}}
          >
            <div
              className="relative whitespace-nowrap rounded-full border border-[#2B2166]/[0.12] bg-white px-3 py-1 text-[12.5px] font-semibold tracking-[-0.01em] text-[#2B2166] shadow-[0_6px_18px_-6px_rgba(43,33,102,0.22)]"
              style={{
                transform: bubbleVisible
                  ? 'translate3d(0, 0px, 0) scale(1)'
                  : 'translate3d(0, 5px, 0) scale(0.92)',
                opacity: bubbleVisible ? 1 : 0,
                transition:
                  'transform 170ms cubic-bezier(0.23, 1, 0.32, 1), opacity 150ms cubic-bezier(0.23, 1, 0.32, 1)',
              }}
            >
              <span>{bubbleText}</span>
              <span
                aria-hidden="true"
                className="absolute left-1/2 -bottom-[4px] h-2 w-2 -translate-x-1/2 rotate-45 border-r border-b border-[#2B2166]/[0.12] bg-white"
              />
            </div>
          </div>
        )}

        <button
          ref={btnRef}
          type="button"
          data-puppy-mascot
          data-puppy-phase="idle"
          data-puppy-trick="roam"
          data-puppy-jumps="0"
          onClick={() => requestUserHop(true)}
          aria-label={label}
          title="Click for a trick"
          className="no-press relative block w-full h-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5343C0]/45 rounded-full"
        >
          {/* Pre-softened radial contact shadow (zero per-frame blur pass) */}
          <div
            ref={shadowRef}
            aria-hidden="true"
            className="absolute bottom-0 left-1/2 h-[11px] w-[62px] rounded-full"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(43, 33, 102, 0.24) 0%, rgba(43, 33, 102, 0.11) 52%, rgba(43, 33, 102, 0) 76%)',
              transform: 'translateX(-50%)',
              opacity: 0.85,
            }}
          />

          {/* Vertical gravity arc + squash and stretch */}
          <div
            ref={bodyRef}
            data-puppy-body
            style={{
              transformOrigin: '50% 94%',
            }}
            className="w-full h-full flex items-end justify-center"
          >
            {/* Facing direction, flight pitch, and spin trick */}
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
                width={90}
                height={82}
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-full h-full overflow-visible"
                aria-hidden="true"
              >
                {/* Stubby matte cream tail with delicate lilac-gray hairline */}
                <g ref={tailRef} style={{transformOrigin: '27px 69px'}}>
                  <path
                    d="M28 70 C18 67, 15 58, 21 54 C25 51, 30 57, 30 66 Z"
                    fill="#F9F8EE"
                    stroke="#C2BBD4"
                    strokeWidth="0.95"
                    strokeLinejoin="round"
                  />
                </g>

                {/* Paws with subtle optical hairlines (back paws lighter than front) */}
                <g ref={pawBackRef} style={{transformOrigin: '36px 76px'}}>
                  <rect
                    x="29"
                    y="75"
                    width="12.5"
                    height="17"
                    rx="6.25"
                    fill="#ECE9D8"
                    stroke="#C8C2DA"
                    strokeWidth="0.85"
                  />
                  <rect
                    x="35"
                    y="76"
                    width="13.5"
                    height="18"
                    rx="6.75"
                    fill="#F9F8EE"
                    stroke="#BCB6CC"
                    strokeWidth="1.0"
                  />
                </g>

                <g ref={pawFrontRef} style={{transformOrigin: '64px 76px'}}>
                  <rect
                    x="64"
                    y="75"
                    width="12.5"
                    height="17"
                    rx="6.25"
                    fill="#ECE9D8"
                    stroke="#C8C2DA"
                    strokeWidth="0.85"
                  />
                  <rect
                    x="57"
                    y="76"
                    width="13.5"
                    height="18"
                    rx="6.75"
                    fill="#F9F8EE"
                    stroke="#BCB6CC"
                    strokeWidth="1.0"
                  />
                </g>

                {/* Plump smooth matte cream body with soft lilac-gray hairline */}
                <path
                  data-puppy-outline-body
                  d="M23 73 C23 55, 36 47, 53 48 C70 49, 77 58, 76 72 C75 82, 65 86, 49 86 C32 86, 23 82, 23 73 Z"
                  fill="#F9F8EE"
                  stroke="#B5AFC4"
                  strokeWidth="1.1"
                  strokeLinejoin="round"
                />

                {/* Head group faithful to stakd-puppy-icon.webp */}
                <g ref={headRef} style={{transformOrigin: '60px 54px'}}>
                  <g ref={earFarRef} style={{transformOrigin: '74px 18px'}}>
                    <path
                      d="M72 15 C84 17, 92 29, 95 43 C96 51, 91 57, 84 56 C79 55, 77 45, 75 33 Z"
                      fill="#282329"
                    />
                  </g>

                  <path
                    data-puppy-outline-head
                    d="M34 34 C34 15, 46 8, 60 8 C74 8, 84 16, 86 32 C87 39, 90 44, 87 51 C82 60, 71 63, 59 63 C46 63, 35 58, 34 45 Z"
                    fill="#F9F8EE"
                    stroke="#B5AFC4"
                    strokeWidth="1.05"
                    strokeOpacity="0.92"
                    strokeLinejoin="round"
                  />

                  <g ref={earNearRef} style={{transformOrigin: '40px 18px'}}>
                    <path
                      d="M42 15 C32 14, 21 26, 17 42 C14 54, 22 61, 31 58 C38 55, 42 44, 44 31 C45 22, 46 16, 42 15 Z"
                      fill="#282329"
                    />
                  </g>

                  <g ref={eyesRef} style={{transformOrigin: '63px 42px'}}>
                    <circle cx="52.5" cy="43" r="4.1" fill="#282329" />
                    <circle cx="74.5" cy="41.2" r="3.9" fill="#282329" />
                  </g>

                  {/* Peaceful curved closed eyes when resting/guarding */}
                  <g ref={sleepEyesRef} style={{opacity: 0}}>
                    <path
                      d="M48.5 43.2 Q52.5 46.8 56.5 43.2"
                      stroke="#282329"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                      fill="none"
                    />
                    <path
                      d="M70.5 41.5 Q74.5 45.1 78.5 41.5"
                      stroke="#282329"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                      fill="none"
                    />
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
