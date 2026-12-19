import React, {useEffect, useId, useRef, useState} from 'react';

export type PuppyTrickKind =
  | 'roam'
  | 'high-jump'
  | 'spin-flip'
  | 'double-hop'
  | 'play-bow'
  | 'zoomie-spin'
  | 'head-shake'
  | 'belly-bounce'
  | 'happy-dance'
  | 'peek-a-boo'
  | 'stretch-wake';
export type PuppyBehavior = 'roam' | 'companion' | 'perch';
export type PuppyMood = 'curious' | 'playful' | 'proud' | 'sleepy';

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
  /** Behavior preset: 'roam' trots/hops along the edge, 'companion' reacts to mood, 'perch' sits politely. */
  behavior?: PuppyBehavior;
  /** Emotional mood for 'companion' or 'perch' behaviors. */
  mood?: PuppyMood;
}

type MotionPhase =
  | 'idle'
  | 'trot'
  | 'sniff'
  | 'play-bow'
  | 'zoomie'
  | 'head-shake'
  | 'belly-bounce'
  | 'happy-dance'
  | 'peek-a-boo'
  | 'stretch-wake'
  | 'crouch'
  | 'airborne'
  | 'land';
type TrickKind = PuppyTrickKind;

const TRICK_LABELS: Record<Exclude<TrickKind, 'roam'>, string> = {
  'high-jump': 'High hop!',
  'spin-flip': '360° flip!',
  'double-hop': 'Double hop!',
  'play-bow': 'Play bow!',
  'zoomie-spin': 'Zoomies!',
  'head-shake': 'Wiggle!',
  'belly-bounce': 'Boing!',
  'happy-dance': 'Tippy taps!',
  'peek-a-boo': 'Peek!',
  'stretch-wake': 'Big stretch!',
};

const SPARK_VECTORS = [
  {tx: -36, ty: -38, rot: -28, color: '#6355D8'},
  {tx: -16, ty: -56, rot: 18, color: '#9B87F5'},
  {tx: 16, ty: -54, rot: -16, color: '#2563EB'},
  {tx: 36, ty: -36, rot: 30, color: '#6355D8'},
  {tx: 0, ty: -64, rot: 45, color: '#D5CFFF'},
] as const;

interface PhysicsState {
  phase: MotionPhase;
  phaseStart: number;
  phaseDuration: number;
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
  happyUntil: number;
  trick: TrickKind;
  nextTrickIndex: number;
  clickCount: number;
  hopsRemainingInBurst: number;
  nextAutoActionAt: number;
  queuedClickTrick: boolean;
  blinkUntil: number;
  nextBlinkAt: number;
  earAngle: number;
  earVel: number;
  headTilt: number;
  tailPhase: number;
  sleepBlend: number;
  happyBlend: number;
  gazeX: number;
  gazeY: number;
  targetGazeX: number;
  targetGazeY: number;
  nextHeadTiltAt: number;
  headTiltTarget: number;
  headTiltUntil: number;
  hovered: boolean;
}

const SPRITE_W = 96;
const SPRITE_H = 88;
const ROAM_TRICK_CYCLE: Exclude<TrickKind, 'roam'>[] = [
  'high-jump',
  'play-bow',
  'spin-flip',
  'zoomie-spin',
  'double-hop',
];
const COMPANION_TRICK_CYCLE: Exclude<TrickKind, 'roam'>[] = [
  'head-shake',
  'belly-bounce',
  'happy-dance',
  'peek-a-boo',
];
const PERCH_TRICK_CYCLE: Exclude<TrickKind, 'roam'>[] = [
  'belly-bounce',
  'head-shake',
  'peek-a-boo',
];

function getTrickCycle(behavior: PuppyBehavior): Exclude<TrickKind, 'roam'>[] {
  if (behavior === 'companion') return COMPANION_TRICK_CYCLE;
  if (behavior === 'perch') return PERCH_TRICK_CYCLE;
  return ROAM_TRICK_CYCLE;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Plush, expressive Stakd mascot faithfully matched to `stakd-puppy-icon.webp`:
 * - Exact warm off-white plush coat (#FBF9F2 -> #F4F1E4) with subtle under-chin shadow
 *   and velvety matte espresso floppy ears (#241F26)
 * - Glossy eyes with cursor-tracking catchlights, happy crescent eyes (^ ^) + rosy blush
 *   + tiny happy tongue during tricks/petting, and peaceful closed eyes when napping
 * - Unified 60fps direct-DOM physics engine (zero per-frame React re-renders):
 *   scamper-trot walking, play-bow stretch, zoomie spin, high hop, 360° flip,
 *   double-hop, petting hearts, and landing dust puffs.
 */
export const StakdJumpingPuppy: React.FC<StakdJumpingPuppyProps> = ({
  exciteSignal = 0,
  bounds = [12, 86],
  label = 'Stakd puppy, tap for a trick or hover to pet',
  reactionText = null,
  reactionKey = 0,
  onTrick,
  behavior = 'roam',
  mood = 'curious',
}) => {
  const uid = useId().replace(/:/g, '');
  const [bubbleText, setBubbleText] = useState<string | null>(null);
  const [bubbleVisible, setBubbleVisible] = useState(false);
  const [sparkKey, setSparkKey] = useState(0);
  const [dustKey, setDustKey] = useState(0);
  const [heartKey, setHeartKey] = useState(0);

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
  const pupilsRef = useRef<SVGGElement | null>(null);
  const happyEyesRef = useRef<SVGGElement | null>(null);
  const sleepEyesRef = useRef<SVGGElement | null>(null);
  const blushRef = useRef<SVGGElement | null>(null);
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

  const launchTrot = (p: PhysicsState, now: number) => {
    const {minX, maxX} = getTrackLimits();
    const span = maxX - minX;
    if (span < 48) {
      launchPlayBow(p, now, false);
      return;
    }
    const dist = Math.min(span * 0.55, 110 + Math.random() * 110);
    let dir: 1 | -1 = p.facing;
    if (p.x + dir * dist > maxX - 8) dir = -1;
    else if (p.x + dir * dist < minX + 8) dir = 1;
    else if (Math.random() < 0.35) dir = dir === 1 ? -1 : 1;

    const targetX = clamp(p.x + dir * dist, minX, maxX);
    const actualDist = Math.abs(targetX - p.x);
    if (actualDist < 28) {
      launchPlayBow(p, now, false);
      return;
    }

    p.facing = dir;
    p.phase = 'trot';
    p.phaseStart = now;
    p.phaseDuration = clamp((actualDist / 145) * 1000, 620, 1450);
    p.startX = p.x;
    p.targetX = targetX;
    p.isExcited = false;
    p.trick = 'roam';
    if (btnRef.current) {
      btnRef.current.dataset.puppyTrick = 'roam';
    }
  };

  const launchPlayBow = (p: PhysicsState, now: number, excited: boolean) => {
    p.phase = 'play-bow';
    p.phaseStart = now;
    p.phaseDuration = 780;
    p.isExcited = excited;
    p.happyUntil = Math.max(p.happyUntil, now + 1100);
    p.trick = 'play-bow';
    if (btnRef.current) {
      btnRef.current.dataset.puppyTrick = 'play-bow';
    }
  };

  const launchZoomieSpin = (p: PhysicsState, now: number) => {
    p.phase = 'zoomie';
    p.phaseStart = now;
    p.phaseDuration = 680;
    p.isExcited = true;
    p.happyUntil = Math.max(p.happyUntil, now + 1300);
    p.trick = 'zoomie-spin';
    if (btnRef.current) {
      btnRef.current.dataset.puppyTrick = 'zoomie-spin';
    }
  };

  const launchSniff = (p: PhysicsState, now: number) => {
    p.phase = 'sniff';
    p.phaseStart = now;
    p.phaseDuration = 940;
    p.isExcited = false;
    p.trick = 'roam';
  };

  const launchCompanionPhase = (
    p: PhysicsState,
    now: number,
    phase: 'head-shake' | 'belly-bounce' | 'happy-dance' | 'peek-a-boo' | 'stretch-wake',
    durationMs: number
  ) => {
    p.phase = phase;
    p.phaseStart = now;
    p.phaseDuration = durationMs;
    p.isExcited = true;
    p.happyUntil = Math.max(p.happyUntil, now + durationMs + 450);
    p.trick = phase;
    if (btnRef.current) {
      btnRef.current.dataset.puppyTrick = phase;
    }
  };

  const launchHop = (
    p: PhysicsState,
    now: number,
    opts: {excited: boolean; inPlace?: boolean; trick?: TrickKind}
  ) => {
    const {minX, maxX} = getTrackLimits();
    const span = maxX - minX;
    const trick: TrickKind = opts.trick ?? (opts.excited ? 'high-jump' : 'roam');

    if (trick === 'play-bow') {
      launchPlayBow(p, now, opts.excited);
      return;
    }
    if (trick === 'zoomie-spin') {
      launchZoomieSpin(p, now);
      return;
    }
    if (trick === 'head-shake') {
      launchCompanionPhase(p, now, 'head-shake', 660);
      return;
    }
    if (trick === 'belly-bounce') {
      launchCompanionPhase(p, now, 'belly-bounce', 620);
      return;
    }
    if (trick === 'happy-dance') {
      launchCompanionPhase(p, now, 'happy-dance', 920);
      return;
    }
    if (trick === 'peek-a-boo') {
      launchCompanionPhase(p, now, 'peek-a-boo', 820);
      return;
    }
    if (trick === 'stretch-wake') {
      launchCompanionPhase(p, now, 'stretch-wake', 880);
      return;
    }

    let targetX = p.x;
    if (!opts.inPlace && span > 40) {
      const hopDist = Math.min(span * 0.42, 85 + Math.random() * 75);
      let dir: 1 | -1 = p.facing;
      if (p.x + dir * hopDist > maxX - 6) dir = -1;
      else if (p.x + dir * hopDist < minX + 6) dir = 1;
      else if (Math.random() < 0.28) dir = dir === 1 ? -1 : 1;

      p.facing = dir;
      targetX = clamp(p.x + dir * hopDist, minX, maxX);
    } else if (opts.inPlace) {
      const nudge = (Math.random() > 0.5 ? 1 : -1) * Math.min(22, span * 0.12);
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
    if (opts.excited) {
      p.happyUntil = Math.max(p.happyUntil, now + 1200);
    }
    p.trick = trick;

    if (trick === 'spin-flip') {
      p.crouchDuration = 95;
      p.airDuration = 480;
      p.landDuration = 165;
      p.jumpHeight = 54;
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
      p.crouchDuration = 85;
      p.airDuration = 350;
      p.landDuration = 135;
      p.jumpHeight = 26 + Math.random() * 9;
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
    p.nextAutoActionAt = now + 2600;
    p.happyUntil = Math.max(p.happyUntil, now + 1450);

    const cycle = getTrickCycle(behaviorRef.current);
    const isSleepyWake =
      fromClick && behaviorRef.current === 'companion' && moodRef.current === 'sleepy';
    const isCombo = fromClick && p.clickCount > 0 && p.clickCount % 5 === 0;
    const trick: Exclude<TrickKind, 'roam'> = isSleepyWake
      ? 'stretch-wake'
      : isCombo
        ? behaviorRef.current === 'roam'
          ? 'spin-flip'
          : 'happy-dance'
        : cycle[p.nextTrickIndex % cycle.length];
    p.nextTrickIndex = (p.nextTrickIndex + 1) % cycle.length;
    p.hopsRemainingInBurst = trick === 'double-hop' ? 1 : 0;

    setSparkKey((k) => k + 1);
    if (trick === 'play-bow' || trick === 'belly-bounce' || trick === 'happy-dance') {
      setHeartKey((k) => k + 1);
    }

    if (btnRef.current) {
      btnRef.current.dataset.puppyJumps = String(p.clickCount);
      btnRef.current.dataset.puppyTrick = trick;
    }

    if (fromClick) {
      if (isCombo) {
        showBubble(`${p.clickCount}× combo! Good pup!`, 2100);
      } else {
        showBubble(TRICK_LABELS[trick], 1700);
      }
      onTrickRef.current?.(trick);
    }

    if (p.phase === 'idle' || p.phase === 'trot' || p.phase === 'sniff') {
      launchHop(p, now, {excited: true, inPlace: true, trick});
    } else {
      p.queuedClickTrick = true;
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
      phaseDuration: 0,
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
      happyUntil: 0,
      trick: 'roam',
      nextTrickIndex: 0,
      clickCount: 0,
      hopsRemainingInBurst: 1,
      nextAutoActionAt: now0 + 700,
      queuedClickTrick: false,
      blinkUntil: 0,
      nextBlinkAt: now0 + 2100,
      earAngle: 0,
      earVel: 0,
      headTilt: 0,
      tailPhase: 0,
      sleepBlend: 0,
      happyBlend: 0,
      gazeX: 0,
      gazeY: 0,
      targetGazeX: 0,
      targetGazeY: 0,
      nextHeadTiltAt: now0 + 1800,
      headTiltTarget: 0,
      headTiltUntil: 0,
      hovered: false,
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
      let visualFacingOverride: number | null = null;

      const curBehavior = behaviorRef.current;
      const curMood = moodRef.current;
      const isSleepyMood =
        curBehavior === 'companion' && curMood === 'sleepy' && p.phase === 'idle' && !p.hovered;
      const isPlayfulMood =
        curBehavior === 'companion' && curMood === 'playful' && p.phase === 'idle';
      const isProudMood = curBehavior === 'companion' && curMood === 'proud' && p.phase === 'idle';
      const isCuriousMood =
        (curBehavior === 'companion' && curMood === 'curious') || curBehavior === 'perch';

      // Smoothly blend into/out of sleepy loaf posture
      const sleepTarget = isSleepyMood ? 1 : 0;
      p.sleepBlend += (sleepTarget - p.sleepBlend) * (1 - Math.exp(-8 * dt));

      // Smoothly blend happy expression (petted, excited, proud, playful, or joyful trick)
      const wantHappy =
        !isSleepyMood &&
        (p.hovered ||
          now < p.happyUntil ||
          isPlayfulMood ||
          isProudMood ||
          p.phase === 'play-bow' ||
          p.phase === 'zoomie' ||
          p.phase === 'belly-bounce' ||
          p.phase === 'happy-dance' ||
          p.phase === 'stretch-wake' ||
          (p.phase === 'airborne' && p.isExcited));
      p.happyBlend += ((wantHappy ? 1 : 0) - p.happyBlend) * (1 - Math.exp(-12 * dt));

      if (p.phase === 'idle') {
        const breathFreq = isSleepyMood ? 0.0021 : p.hovered ? 0.006 : 0.0036;
        const breath = Math.sin(now * breathFreq);
        scaleY = 1 + breath * (isSleepyMood ? 0.024 : 0.017) - p.sleepBlend * 0.11;
        scaleX = 1 - breath * 0.01 + p.sleepBlend * 0.07;
        y = p.sleepBlend * 6.5;

        if (p.hovered) {
          // Affectionate lean when being petted
          targetHeadTilt = 8.5 * Math.sin(now * 0.005);
          targetEarAngle = 9;
          scaleY += 0.015 * Math.abs(Math.sin(now * 0.006));
        } else if (!isSleepyMood) {
          if (now >= p.nextHeadTiltAt) {
            p.headTiltTarget = (Math.random() > 0.5 ? 1 : -1) * (isCuriousMood ? 11.5 : 7.5);
            p.headTiltUntil = now + 1150 + Math.random() * 650;
            p.nextHeadTiltAt = now + (isCuriousMood ? 2200 : 3900) + Math.random() * 1700;
          }
          if (now < p.headTiltUntil) {
            targetHeadTilt = p.headTiltTarget;
            targetEarAngle = p.headTiltTarget > 0 ? 11 : -7;
          }
        } else {
          // Cozy sleepy loaf with subtle dreaming ear twitch every few seconds
          const dreamCycle = (now % 4600) / 4600;
          const dreamTwitch = dreamCycle > 0.84 && dreamCycle < 0.92 ? Math.sin(now * 0.055) * 9 : 0;
          targetHeadTilt = -5;
          targetEarAngle = -14 + dreamTwitch;
        }

        // Distinct continuous companion idle choreographies by tab mood!
        if (isPlayfulMood) {
          const tapWave = Math.sin(now * 0.018);
          pawFrontLift = Math.max(0, tapWave) * 16;
          pawBackLift = Math.max(0, -tapWave) * 16;
          y = -Math.abs(tapWave) * 2.8;
          targetEarAngle = Math.sin(now * 0.018) * 8;
        } else if (isProudMood) {
          // Upbeat side-to-side celebratory sway dance for Budgets & Goals
          const sway = Math.sin(now * 0.0052);
          const bounce = Math.abs(Math.sin(now * 0.0104));
          tilt = sway * 5.5;
          y = -bounce * 4.2;
          scaleY = 1 + bounce * 0.032;
          scaleX = 1 - bounce * 0.02;
          targetHeadTilt = -sway * 7;
          targetEarAngle = bounce * 11;
        } else if (curBehavior === 'companion' && curMood === 'curious' && !p.hovered) {
          // Gentle radar scan + perked ear inspection for Overview tab
          const scan = Math.sin(now * 0.0022);
          targetHeadTilt += scan * 5.5;
          targetEarAngle += Math.max(0, scan) * 8;
        }

        if (p.queuedClickTrick) {
          p.queuedClickTrick = false;
          p.nextAutoActionAt = now + 2600;
          const cycle = getTrickCycle(curBehavior);
          const nextTrick = cycle[p.nextTrickIndex % cycle.length];
          p.nextTrickIndex = (p.nextTrickIndex + 1) % cycle.length;
          p.hopsRemainingInBurst = nextTrick === 'double-hop' ? 1 : 0;
          launchHop(p, now, {excited: true, inPlace: true, trick: nextTrick});
        } else if (curBehavior === 'roam' && !p.hovered && now >= p.nextAutoActionAt) {
          const isFollowUpDouble = p.trick === 'double-hop' && p.isExcited;
          if (isFollowUpDouble) {
            launchHop(p, now, {excited: true, inPlace: true, trick: 'double-hop'});
          } else {
            const roll = Math.random();
            if (roll < 0.38) {
              launchTrot(p, now);
            } else if (roll < 0.56) {
              launchSniff(p, now);
            } else if (roll < 0.72) {
              launchPlayBow(p, now, false);
            } else {
              launchHop(p, now, {excited: false, trick: 'roam'});
            }
          }
        } else if (
          curBehavior === 'companion' &&
          curMood !== 'sleepy' &&
          !p.hovered &&
          now >= p.nextAutoActionAt
        ) {
          // Showcase companion occasionally performs a charming autonomous micro-emote!
          const roll = Math.random();
          if (curMood === 'curious' && roll < 0.55) {
            launchCompanionPhase(p, now, 'head-shake', 640);
          } else if (curMood === 'playful') {
            launchCompanionPhase(p, now, 'belly-bounce', 580);
          } else if (curMood === 'proud') {
            launchCompanionPhase(p, now, 'happy-dance', 860);
          } else {
            launchCompanionPhase(p, now, 'peek-a-boo', 780);
          }
          p.nextAutoActionAt = now + 4400 + Math.random() * 2400;
        } else if (curBehavior !== 'roam' && p.hopsRemainingInBurst > 0 && now >= p.nextAutoActionAt) {
          p.hopsRemainingInBurst -= 1;
          launchHop(p, now, {excited: true, inPlace: true, trick: 'double-hop'});
        }
      } else if (p.phase === 'sniff') {
        const t = clamp((now - p.phaseStart) / Math.max(1, p.phaseDuration), 0, 1);
        // Curious double nose-dip sniff along the card rim
        const dip = Math.sin(t * Math.PI);
        const sniffBob = Math.sin(t * Math.PI * 4) * 0.5 + 0.5;
        tilt = -9.5 * dip;
        targetHeadTilt = -10 * dip - sniffBob * 4;
        y = 3.2 * dip;
        scaleX = 1 + 0.05 * dip;
        scaleY = 1 - 0.06 * dip;
        targetEarAngle = 14 * dip + sniffBob * 5;

        if (t >= 1) {
          p.phase = 'idle';
          p.phaseStart = now;
          p.nextAutoActionAt = now + 1500 + Math.random() * 1400;
        }
      } else if (p.phase === 'head-shake') {
        const t = clamp((now - p.phaseStart) / Math.max(1, p.phaseDuration), 0, 1);
        const env = Math.sin(t * Math.PI);
        const shake = Math.sin(t * Math.PI * 7) * env;
        targetHeadTilt = shake * 16;
        tilt = shake * 4;
        targetEarAngle = shake * 28;
        scaleX = 1 + Math.abs(shake) * 0.04;

        if (t >= 1) {
          p.phase = 'idle';
          p.phaseStart = now;
          p.isExcited = false;
          p.trick = 'roam';
          p.nextAutoActionAt = now + 3800 + Math.random() * 2200;
        }
      } else if (p.phase === 'belly-bounce') {
        const t = clamp((now - p.phaseStart) / Math.max(1, p.phaseDuration), 0, 1);
        // Rubbery mochi squash-and-rebound boing in place!
        const boing = Math.sin(t * Math.PI * 3) * (1 - t * 0.65);
        scaleX = 1 + boing * 0.16;
        scaleY = 1 - boing * 0.15;
        y = Math.min(0, boing * 14);
        targetEarAngle = -boing * 16;

        if (t >= 1) {
          p.phase = 'idle';
          p.phaseStart = now;
          p.isExcited = false;
          p.trick = 'roam';
          p.nextAutoActionAt = now + 3800 + Math.random() * 2200;
        }
      } else if (p.phase === 'happy-dance') {
        const t = clamp((now - p.phaseStart) / Math.max(1, p.phaseDuration), 0, 1);
        const env = Math.sin(t * Math.PI);
        const beat = Math.sin(t * Math.PI * 6);
        tilt = beat * 8 * env;
        y = -Math.abs(beat) * 7.5 * env;
        pawFrontLift = Math.max(0, beat) * 20 * env;
        pawBackLift = Math.max(0, -beat) * 20 * env;
        targetHeadTilt = -beat * 9 * env;
        targetEarAngle = Math.abs(beat) * 16 * env;

        if (t >= 1) {
          p.phase = 'idle';
          p.phaseStart = now;
          p.isExcited = false;
          p.trick = 'roam';
          p.nextAutoActionAt = now + 4000 + Math.random() * 2000;
        }
      } else if (p.phase === 'peek-a-boo') {
        const t = clamp((now - p.phaseStart) / Math.max(1, p.phaseDuration), 0, 1);
        // Ducks down behind card rim, then springs right back up with perked ears!
        if (t < 0.48) {
          const duck = Math.sin((t / 0.48) * Math.PI * 0.5);
          y = 18 * duck;
          scaleY = 1 - 0.16 * duck;
          scaleX = 1 + 0.12 * duck;
          targetEarAngle = -14 * duck;
        } else {
          const pop = (t - 0.48) / 0.52;
          const overshoot = Math.sin(pop * Math.PI);
          y = 18 * (1 - pop) - overshoot * 14;
          scaleY = 1 + overshoot * 0.12;
          scaleX = 1 - overshoot * 0.08;
          targetEarAngle = 18 * overshoot;
        }

        if (t >= 1) {
          p.phase = 'idle';
          p.phaseStart = now;
          p.isExcited = false;
          p.trick = 'roam';
          p.nextAutoActionAt = now + 4000 + Math.random() * 2000;
        }
      } else if (p.phase === 'stretch-wake') {
        const t = clamp((now - p.phaseStart) / Math.max(1, p.phaseDuration), 0, 1);
        const stretch = Math.sin(t * Math.PI);
        scaleX = 1 + 0.16 * stretch;
        scaleY = 1 - 0.12 * stretch;
        y = 3.5 * stretch;
        tilt = -10 * stretch;
        targetHeadTilt = 14 * stretch;
        targetEarAngle = 18 * stretch;

        if (t >= 1) {
          p.phase = 'idle';
          p.phaseStart = now;
          p.isExcited = false;
          p.trick = 'roam';
          p.nextAutoActionAt = now + 4400;
        }
      } else if (p.phase === 'trot') {
        const t = clamp((now - p.phaseStart) / Math.max(1, p.phaseDuration), 0, 1);
        const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        p.x = p.startX + (p.targetX - p.startX) * ease;

        // Lively scamper-trot cycle
        const stride = now * 0.024;
        const bob = Math.abs(Math.sin(stride));
        y = -bob * 6.5;
        scaleY = 1 + (bob - 0.5) * 0.06;
        scaleX = 1 - (bob - 0.5) * 0.04;
        tilt = Math.sin(stride) * 3.5;
        pawSwing = Math.sin(stride) * 26;
        targetEarAngle = 8 + Math.sin(stride - 0.7) * 11;

        if (t >= 1) {
          p.x = p.targetX;
          p.phase = 'idle';
          p.phaseStart = now;
          p.nextAutoActionAt = now + 1500 + Math.random() * 1400;
        }
      } else if (p.phase === 'play-bow') {
        const t = clamp((now - p.phaseStart) / Math.max(1, p.phaseDuration), 0, 1);
        const bow = Math.sin(t * Math.PI);
        scaleX = 1 + 0.09 * bow;
        scaleY = 1 - 0.14 * bow;
        y = 4.5 * bow;
        tilt = -13 * bow;
        targetHeadTilt = 12 * bow;
        targetEarAngle = 15 * bow;
        pawFrontLift = -14 * bow;
        pawBackLift = 8 * bow;

        if (t >= 1) {
          p.phase = 'idle';
          p.phaseStart = now;
          p.isExcited = false;
          p.trick = 'roam';
          p.nextAutoActionAt = now + 1400 + Math.random() * 1100;
        }
      } else if (p.phase === 'zoomie') {
        const t = clamp((now - p.phaseStart) / Math.max(1, p.phaseDuration), 0, 1);
        const hop = Math.abs(Math.sin(t * Math.PI * 2));
        y = -hop * 18;
        scaleY = 1 + hop * 0.06;
        scaleX = 1 - hop * 0.04;
        // Rapid joyful 360-degree turn-around shimmy via cosine flip
        visualFacingOverride = Math.cos(t * Math.PI * 4) * p.facing;
        targetEarAngle = 18 * hop;
        pawSwing = Math.sin(t * Math.PI * 8) * 22;

        if (t >= 1) {
          p.phase = 'idle';
          p.phaseStart = now;
          p.isExcited = false;
          p.trick = 'roam';
          p.nextAutoActionAt = now + 1700 + Math.random() * 1300;
        }
      } else if (p.phase === 'crouch') {
        const t = clamp((now - p.phaseStart) / p.crouchDuration, 0, 1);
        const ease = Math.sin(t * Math.PI * 0.5);
        scaleX = 1 + 0.12 * ease;
        scaleY = 1 - 0.13 * ease;
        tilt = -3 * ease;
        targetEarAngle = -7 * ease;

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
          const spinEase = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          spinDeg = 360 * spinEase;
          tilt = 0;
        } else {
          tilt = vNorm * (p.isExcited ? 12 : 8);
        }

        const stretch = Math.abs(vNorm) * 0.08;
        scaleY = 1 + stretch;
        scaleX = 1 - stretch * 0.8;
        targetEarAngle = (1 - vNorm) * 15 + Math.sin(t * Math.PI) * 14;
        pawSwing = Math.sin(t * Math.PI) * 28;

        if (t >= 1) {
          p.x = p.targetX;
          y = 0;
          p.phase = 'land';
          p.phaseStart = now;
          if (p.jumpHeight >= 34) {
            setDustKey((k) => k + 1);
          }
        }
      } else if (p.phase === 'land') {
        const t = clamp((now - p.phaseStart) / p.landDuration, 0, 1);
        const squashCurve = Math.sin(t * Math.PI) * (1 - t * 0.45);
        scaleX = 1 + (p.isExcited ? 0.15 : 0.1) * squashCurve;
        scaleY = 1 - (p.isExcited ? 0.15 : 0.1) * squashCurve;
        targetEarAngle = -11 * squashCurve;

        if (t >= 1) {
          p.phase = 'idle';
          p.phaseStart = now;

          if (p.queuedClickTrick) {
            p.queuedClickTrick = false;
            p.nextAutoActionAt = now + 2600;
            const cycle = getTrickCycle(curBehavior);
            const nextTrick = cycle[p.nextTrickIndex % cycle.length];
            p.nextTrickIndex = (p.nextTrickIndex + 1) % cycle.length;
            p.hopsRemainingInBurst = nextTrick === 'double-hop' ? 1 : 0;
            launchHop(p, now, {excited: true, inPlace: true, trick: nextTrick});
          } else if (p.hopsRemainingInBurst > 0) {
            p.hopsRemainingInBurst -= 1;
            p.nextAutoActionAt = now + (p.trick === 'double-hop' ? 110 : 220);
          } else {
            p.isExcited = false;
            p.trick = 'roam';
            p.hopsRemainingInBurst = Math.random() < 0.45 ? 1 : 0;
            p.nextAutoActionAt = now + 1650 + Math.random() * 1450;
          }
        }
      }

      const turnLerp = 1 - Math.exp(-22 * dt);
      p.facingScale += (p.facing - p.facingScale) * turnLerp;
      if (Math.abs(p.facing - p.facingScale) < 0.005) {
        p.facingScale = p.facing;
      }
      const rawScaleX = visualFacingOverride !== null ? visualFacingOverride : p.facingScale;
      const renderScaleX =
        Math.abs(rawScaleX) < 0.08 ? (rawScaleX >= 0 ? 0.08 : -0.08) : rawScaleX;

      const earStiffness = 215;
      const earDamping = 13.5;
      const earForce = (targetEarAngle - p.earAngle) * earStiffness;
      p.earVel += (earForce - p.earVel * earDamping) * dt;
      p.earAngle += p.earVel * dt;

      p.headTilt += (targetHeadTilt - p.headTilt) * (1 - Math.exp(-10 * dt));
      p.gazeX += (p.targetGazeX - p.gazeX) * (1 - Math.exp(-12 * dt));
      p.gazeY += (p.targetGazeY - p.gazeY) * (1 - Math.exp(-12 * dt));

      const tailSpeed =
        p.phase === 'airborne' ||
        p.phase === 'play-bow' ||
        p.phase === 'zoomie' ||
        p.isExcited ||
        p.hovered ||
        isPlayfulMood
          ? 26
          : p.phase === 'trot' || isProudMood
            ? 18
            : isSleepyMood
              ? 4
              : 11;
      p.tailPhase += dt * tailSpeed;
      const tailAmp =
        p.isExcited || p.hovered || p.phase === 'play-bow' || isPlayfulMood
          ? 26
          : p.phase === 'trot' || isProudMood
            ? 19
            : isSleepyMood
              ? 6
              : 13;
      const tailAngle = Math.sin(p.tailPhase) * tailAmp;

      if (now >= p.nextBlinkAt) {
        p.blinkUntil = now + 115;
        p.nextBlinkAt = now + 2400 + Math.random() * 2400;
      }
      const isBlinking = now < p.blinkUntil;
      const showSleepEyes = p.sleepBlend > 0.55;
      const showHappyEyes = !showSleepEyes && p.happyBlend > 0.55;

      const liftRatio = clamp(-y / 54, 0, 1);
      const shadowScale = 1 - liftRatio * 0.48 + (scaleX - 1) * 0.6;
      const shadowOpacity = 0.92 - liftRatio * 0.56;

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
        eyesRef.current.style.opacity = showSleepEyes || showHappyEyes ? '0' : '1';
        eyesRef.current.style.transform = isBlinking ? 'scaleY(0.1)' : 'scaleY(1)';
      }
      if (pupilsRef.current) {
        pupilsRef.current.style.transform = `translate3d(${(p.gazeX * p.facing).toFixed(2)}px, ${p.gazeY.toFixed(2)}px, 0)`;
      }
      if (happyEyesRef.current) {
        happyEyesRef.current.style.opacity = showHappyEyes ? '1' : '0';
      }
      if (sleepEyesRef.current) {
        sleepEyesRef.current.style.opacity = showSleepEyes ? '1' : '0';
      }
      if (blushRef.current) {
        const blushOp = clamp(p.happyBlend * 0.52, 0, 0.52);
        blushRef.current.style.opacity = blushOp.toFixed(2);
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
          p.nextAutoActionAt = Math.max(p.nextAutoActionAt, lastTime + 450);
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

    // Subtle cursor-aware idle gaze + pupil tracking (mouse only, zero React re-renders)
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !isInView || !isVisible) return;
      const rect = trackEl.getBoundingClientRect();
      const dy = e.clientY - (rect.top + rect.height * 0.5);
      if (Math.abs(dy) > 380) {
        p.targetGazeX = 0;
        p.targetGazeY = 0;
        return;
      }
      const puppyCenterX = rect.left + p.x + SPRITE_W * 0.5;
      const dx = e.clientX - puppyCenterX;
      p.targetGazeX = clamp(dx / 180, -1, 1) * 1.65;
      p.targetGazeY = clamp(dy / 220, -1, 1) * 1.1;
      if (p.phase === 'idle' && Math.abs(dx) > 38) {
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
      className="relative w-full h-[90px] pointer-events-none select-none overflow-visible"
    >
      <style>{`
        @keyframes stakdPuppySpark {
          0% {
            opacity: 0;
            transform: translate3d(0, 0, 0) scale(0.4) rotate(0deg);
          }
          24% {
            opacity: 1;
          }
          100% {
            opacity: 0;
            transform: translate3d(var(--tx), var(--ty), 0) scale(1) rotate(var(--rot));
          }
        }
        @keyframes stakdPuppyDustLeft {
          0% {
            opacity: 0.72;
            transform: translate3d(0, 0, 0) scale(0.45);
          }
          100% {
            opacity: 0;
            transform: translate3d(-18px, -6px, 0) scale(1.2);
          }
        }
        @keyframes stakdPuppyDustRight {
          0% {
            opacity: 0.72;
            transform: translate3d(0, 0, 0) scale(0.45);
          }
          100% {
            opacity: 0;
            transform: translate3d(18px, -6px, 0) scale(1.2);
          }
        }
        @keyframes stakdPuppyHeart {
          0% {
            opacity: 0;
            transform: translate3d(0, 6px, 0) scale(0.5);
          }
          28% {
            opacity: 0.95;
            transform: translate3d(var(--hx), -12px, 0) scale(1);
          }
          100% {
            opacity: 0;
            transform: translate3d(var(--hx2), -34px, 0) scale(0.8);
          }
        }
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
            key={`spark-${sparkKey}`}
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-4 z-20"
          >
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
                    animation: `stakdPuppySpark 520ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 22}ms both`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        )}

        {/* Tiny Soft Lilac petting hearts */}
        {heartKey > 0 && (
          <div
            key={`heart-${heartKey}`}
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-2 z-20"
          >
            {[
              {hx: '-12px', hx2: '-18px', delay: '0ms', size: 11, color: '#9B87F5'},
              {hx: '10px', hx2: '16px', delay: '110ms', size: 13, color: '#6355D8'},
            ].map((h, i) => (
              <span
                key={i}
                className="absolute leading-none select-none"
                style={
                  {
                    fontSize: `${h.size}px`,
                    color: h.color,
                    '--hx': h.hx,
                    '--hx2': h.hx2,
                    animation: `stakdPuppyHeart 820ms cubic-bezier(0.22, 1, 0.36, 1) ${h.delay} both`,
                  } as React.CSSProperties
                }
              >
                ♥
              </span>
            ))}
          </div>
        )}

        {/* Soft landing dust puffs on big jumps */}
        {dustKey > 0 && (
          <div
            key={`dust-${dustKey}`}
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0.5 left-1/2 z-10"
          >
            <span
              className="absolute -left-4 bottom-0 h-2.5 w-3.5 rounded-full bg-[#D5CFFF]/85"
              style={{animation: 'stakdPuppyDustLeft 340ms ease-out both'}}
            />
            <span
              className="absolute left-1 bottom-0 h-2.5 w-3.5 rounded-full bg-[#D5CFFF]/85"
              style={{animation: 'stakdPuppyDustRight 340ms ease-out both'}}
            />
          </div>
        )}

        {/* Floating sleepy zzz puffs when resting in companion sleepy mood */}
        {behavior === 'companion' && mood === 'sleepy' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[72%] -top-2 z-20 select-none"
          >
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
          onPointerEnter={(e) => {
            if (e.pointerType !== 'mouse') return;
            const p = physRef.current;
            if (p) {
              p.hovered = true;
              setHeartKey((k) => k + 1);
            }
          }}
          onPointerLeave={() => {
            const p = physRef.current;
            if (p) p.hovered = false;
          }}
          onClick={() => requestUserHop(true)}
          aria-label={label}
          title="Tap for a trick"
          className="no-press relative block w-full h-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5343C0]/45 rounded-full"
        >
          {/* Pre-softened radial contact shadow */}
          <div
            ref={shadowRef}
            aria-hidden="true"
            className="absolute bottom-0 left-1/2 h-[11px] w-[66px] rounded-full"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(43, 33, 102, 0.25) 0%, rgba(43, 33, 102, 0.11) 54%, rgba(43, 33, 102, 0) 78%)',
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
                width: 94,
                height: 86,
                transformOrigin: '52% 62%',
              }}
            >
              <svg
                viewBox="0 0 116 104"
                width={94}
                height={86}
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-full h-full overflow-visible"
                aria-hidden="true"
              >
                <defs>
                  {/* Soft matte warm off-white plush coat matched 1:1 to stakd-puppy-icon.webp */}
                  <radialGradient id={`${uid}-coat`} cx="48%" cy="38%" r="68%">
                    <stop offset="0%" stopColor="#FCFBF5" />
                    <stop offset="76%" stopColor="#F8F6EC" />
                    <stop offset="100%" stopColor="#EFECE0" />
                  </radialGradient>
                  <radialGradient id={`${uid}-body`} cx="50%" cy="35%" r="68%">
                    <stop offset="0%" stopColor="#FAF8EF" />
                    <stop offset="74%" stopColor="#F4F1E5" />
                    <stop offset="100%" stopColor="#EAE6D8" />
                  </radialGradient>
                  <radialGradient id={`${uid}-blush`} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#F3A6B8" stopOpacity="0.9" />
                    <stop offset="65%" stopColor="#F3A6B8" stopOpacity="0.4" />
                    <stop offset="100%" stopColor="#F3A6B8" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Soft stubby cream tail */}
                <g ref={tailRef} style={{transformOrigin: '27px 71px'}}>
                  <path
                    d="M28 72 C19 70, 15 61, 21 56.5 C25.5 53.5, 31 59, 30 68 Z"
                    fill={`url(#${uid}-body)`}
                    stroke="#D6D1E2"
                    strokeWidth="0.8"
                    strokeLinejoin="round"
                  />
                </g>

                {/* Soft tucked stubby paws (back) */}
                <g ref={pawBackRef} style={{transformOrigin: '38px 79px'}}>
                  <ellipse
                    cx="35"
                    cy="85.5"
                    rx="5.4"
                    ry="7.2"
                    fill="#ECE8DA"
                    stroke="#D6D1E2"
                    strokeWidth="0.75"
                  />
                  <ellipse
                    cx="42.5"
                    cy="86.5"
                    rx="6"
                    ry="7.6"
                    fill={`url(#${uid}-coat)`}
                    stroke="#CFCAD9"
                    strokeWidth="0.8"
                  />
                </g>

                {/* Soft tucked stubby paws (front) */}
                <g ref={pawFrontRef} style={{transformOrigin: '65px 79px'}}>
                  <ellipse
                    cx="70"
                    cy="85.5"
                    rx="5.4"
                    ry="7.2"
                    fill="#ECE8DA"
                    stroke="#D6D1E2"
                    strokeWidth="0.75"
                  />
                  <ellipse
                    cx="63"
                    cy="86.5"
                    rx="6"
                    ry="7.6"
                    fill={`url(#${uid}-coat)`}
                    stroke="#CFCAD9"
                    strokeWidth="0.8"
                  />
                </g>

                {/* Plump smooth matte cream body (soft borderless plush feel like app icon) */}
                <path
                  data-puppy-outline-body
                  d="M24 75 C24 57, 37 49, 54.5 50 C72 51, 79 60, 78.5 74 C78 84, 67.5 88, 51 88 C33.5 88, 24 84, 24 75 Z"
                  fill={`url(#${uid}-body)`}
                  stroke="#D3CEE0"
                  strokeWidth="0.85"
                  strokeLinejoin="round"
                />

                {/* Soft under-chin cast shadow on chest (signature depth cue from stakd-puppy-icon.webp) */}
                <ellipse
                  cx="60.5"
                  cy="64.8"
                  rx="21"
                  ry="6.2"
                  fill="#6E6488"
                  fillOpacity="0.1"
                />

                {/* Head group matched 1:1 to stakd-puppy-icon.webp */}
                <g ref={headRef} style={{transformOrigin: '62px 54px'}}>
                  {/* Far floppy velvety matte espresso ear (zero plastic streak) */}
                  <g ref={earFarRef} style={{transformOrigin: '78px 19px'}}>
                    <path
                      d="M76 16 C89 17.5, 97.5 31, 100 45.5 C101 54.5, 94.5 60.5, 87 58.5 C81 56.8, 79.5 46.5, 78 34 Z"
                      fill="#241F26"
                    />
                  </g>

                  {/* Iconic chubby rounded mochi head silhouette */}
                  <path
                    data-puppy-outline-head
                    d="M34.5 36.5 C34.5 16, 47.5 9, 62 9 C76.5 9, 87 17, 89 33.5 C90 40.5, 93.5 46.5, 89.5 54 C84.5 62.5, 73 65.5, 61 65.5 C47.5 65.5, 35.5 60.5, 34.5 47 Z"
                    fill={`url(#${uid}-coat)`}
                    stroke="#D3CEE0"
                    strokeWidth="0.85"
                    strokeLinejoin="round"
                  />

                  {/* Near floppy velvety matte espresso ear (soft plush silhouette) */}
                  <g ref={earNearRef} style={{transformOrigin: '41px 19px'}}>
                    <path
                      d="M43 16 C31.5 15, 19.5 28.5, 15.5 45 C12.5 58, 22 65.5, 32 61.5 C39.5 58.5, 43.5 46.5, 45.5 33 C46.5 23, 47 17, 43 16 Z"
                      fill="#241F26"
                    />
                  </g>

                  {/* Soft feathered cheek blush (invisible at rest, barely-there warm glow only when happy/petted) */}
                  <g ref={blushRef} style={{opacity: 0}}>
                    <ellipse cx="46.5" cy="50.5" rx="7" ry="4.2" fill={`url(#${uid}-blush)`} />
                    <ellipse cx="81" cy="49" rx="6.6" ry="4" fill={`url(#${uid}-blush)`} />
                  </g>

                  {/* Signature minimalist wide-set dark eyes with subtle cursor-tracking gaze */}
                  <g ref={eyesRef} style={{transformOrigin: '65px 44px'}}>
                    <g ref={pupilsRef}>
                      <circle cx="53.5" cy="44.5" r="4.1" fill="#241F26" />
                      <circle cx="76.5" cy="42.8" r="3.9" fill="#241F26" />
                    </g>
                  </g>

                  {/* Delicate, gentle smiling eyes when happy/petted (minimalist, zero mouth clutter) */}
                  <g ref={happyEyesRef} style={{opacity: 0}}>
                    <path
                      d="M49.6 45.2 Q53.5 41.4 57.4 45.2"
                      stroke="#241F26"
                      strokeWidth="2.05"
                      strokeLinecap="round"
                      fill="none"
                    />
                    <path
                      d="M72.8 43.5 Q76.5 39.8 80.2 43.5"
                      stroke="#241F26"
                      strokeWidth="2.05"
                      strokeLinecap="round"
                      fill="none"
                    />
                  </g>

                  {/* Peaceful curved closed eyes when resting/guarding */}
                  <g ref={sleepEyesRef} style={{opacity: 0}}>
                    <path
                      d="M49.8 44.6 Q53.5 48 57.2 44.6"
                      stroke="#241F26"
                      strokeWidth="2.05"
                      strokeLinecap="round"
                      fill="none"
                    />
                    <path
                      d="M72.8 43 Q76.5 46.3 80.2 43"
                      stroke="#241F26"
                      strokeWidth="2.05"
                      strokeLinecap="round"
                      fill="none"
                    />
                  </g>

                  {/* Signature clean matte oval nose (faithful to stakd-puppy-icon.webp) */}
                  <ellipse cx="65.8" cy="49.2" rx="3.7" ry="2.35" fill="#241F26" />
                </g>
              </svg>
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};
