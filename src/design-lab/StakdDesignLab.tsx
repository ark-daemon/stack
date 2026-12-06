import React, {useEffect, useState} from 'react';
import {
  Check,
  Eye,
  EyeOff,
  LayoutGrid,
  Monitor,
  Moon,
  Smartphone,
  Sparkles,
  Sun,
} from '../components/icons';
import {StakdMark} from '../components/CategoryIcon';
import {HorizonVariant} from './variants/HorizonVariant';
import {SplitVariant} from './variants/SplitVariant';
import {DeckVariant} from './variants/DeckVariant';
import {BriefVariant} from './variants/BriefVariant';
import {StudioVariant} from './variants/StudioVariant';
import {PocketDeckVariant} from './variants/PocketDeckVariant';
import {CardSwipeVariant} from './variants/CardSwipeVariant';
import {PulseVariant} from './variants/PulseVariant';
import {RapidVariant} from './variants/RapidVariant';
import {LayersVariant} from './variants/LayersVariant';
import type {LabVariantProps, PulseScenario} from './labData';

type RoundId = 1 | 2;
type PhoneSize = 'standard' | 'compact';
type VariantId =
  | 'horizon'
  | 'split'
  | 'deck'
  | 'brief'
  | 'studio'
  | 'pocket_deck'
  | 'card_swipe'
  | 'pulse'
  | 'rapid'
  | 'layers';
type ViewportMode = 'desktop' | 'mobile' | 'split';

interface VariantMeta {
  id: VariantId;
  round: RoundId;
  code: string;
  name: string;
  tagline: string;
  navStyle: string;
  homeStyle: string;
  Component: React.FC<LabVariantProps>;
}

const VARIANTS: VariantMeta[] = [
  // ROUND 1 (Concepts 1-5)
  {
    id: 'horizon',
    round: 1,
    code: '1',
    name: 'Horizon',
    tagline: 'Zero sidebar · Top nav bar + tactile wallet cards',
    navStyle: 'Floating 5-tab top bar (no left sidebar)',
    homeStyle: 'Cash vs Investments composition bar + wallet carousel + 1-tap routines',
    Component: HorizonVariant,
  },
  {
    id: 'split',
    round: 1,
    code: '2',
    name: 'Split',
    tagline: 'Slim icon rail + always-visible My Money column',
    navStyle: '64px icon-only rail + fixed 320px live wallet pane',
    homeStyle: 'Always-glanceable wallets on left, monthly cash rhythm + stream on right',
    Component: SplitVariant,
  },
  {
    id: 'deck',
    round: 1,
    code: '3',
    name: 'Deck',
    tagline: 'Floating bottom dock + soft lilac hero bento',
    navStyle: 'Floating bottom pill dock on both desktop & mobile',
    homeStyle: 'Soft lilac hero card + 14-day spend pulse bars + asymmetric bento tiles',
    Component: DeckVariant,
  },
  {
    id: 'brief',
    round: 1,
    code: '4',
    name: 'Brief',
    tagline: 'Calm single-column daily money journal',
    navStyle: 'Minimal header strip + quick ⌘K jump bar',
    homeStyle: 'Human daily headline + inline 3-pill pulse + actionable bills checklist',
    Component: BriefVariant,
  },
  {
    id: 'studio',
    round: 1,
    code: '5',
    name: 'Studio',
    tagline: 'Segmented top bar + click-to-filter bank strip',
    navStyle: 'Segmented workspace tabs + slide-in entry details',
    homeStyle: 'Tap any bank pill to live-filter Home balance & entries + 3-column workspace',
    Component: StudioVariant,
  },
  // ROUND 2 (True Responsive Concepts 6-10)
  {
    id: 'pocket_deck',
    round: 2,
    code: '6',
    name: 'Pocket Deck',
    tagline: 'Refined 60/40 desktop bento + mobile 4-wallets hero accordion',
    navStyle: 'Desktop 5-tab top pill bar; mobile floating dock + thumb +',
    homeStyle: 'Hero accordion keeps mobile compact while putting routines & activity above fold',
    Component: PocketDeckVariant,
  },
  {
    id: 'card_swipe',
    round: 2,
    code: '7',
    name: 'Card Swipe',
    tagline: 'Horizontal Wallet Shelf live-filtering your entire workspace',
    navStyle: 'Top pill bar on PC; card carousel / list toggle + bottom dock on phone',
    homeStyle: 'All Cash hero card + 4 snap-scrollable bank cards with right-edge peek',
    Component: CardSwipeVariant,
  },
  {
    id: 'pulse',
    round: 2,
    code: '8',
    name: 'Pulse',
    tagline: 'Context-aware adaptive home (Morning, Payday, Bill Due, Quiet)',
    navStyle: 'Desktop 64px slim icon rail; mobile pinned wallet pills + bottom dock',
    homeStyle: 'Right Now card adapts cleanly to time of day, payday arrival, or bills due',
    Component: PulseVariant,
  },
  {
    id: 'rapid',
    round: 2,
    code: '9',
    name: 'Rapid',
    tagline: 'Command-first daily logger with anchored Quick Entry bar',
    navStyle: 'Minimal 4-tab nav with zero duplicate + button',
    homeStyle: 'Spotlight natural-math entry bar + routine chips over instant Recent Activity',
    Component: RapidVariant,
  },
  {
    id: 'layers',
    round: 2,
    code: '10',
    name: 'Layers',
    tagline: 'Safe-to-Spend hero + frosted bento surfaces + long-press routine +',
    navStyle: 'Desktop frosted top pill nav; mobile frosted dock w/ routine fan-out',
    homeStyle: '12-column structured bento leading with Safe to Spend + inline wallet drawer',
    Component: LayersVariant,
  },
];

const PULSE_SCENARIOS: {id: PulseScenario; label: string}[] = [
  {id: 'morning', label: 'Morning'},
  {id: 'payday', label: 'Payday'},
  {id: 'bill_due', label: 'Bill Due'},
  {id: 'quiet', label: 'Quiet'},
];

function getInitialParam(key: string): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get(key);
}

export const StakdDesignLab: React.FC = () => {
  const initialVariantParam = getInitialParam('variant') as VariantId | null;
  const matchedVariant = VARIANTS.find((v) => v.id === initialVariantParam);
  const initialRoundParam = getInitialParam('round');
  const initialRound: RoundId = matchedVariant
    ? matchedVariant.round
    : initialRoundParam === '1'
      ? 1
      : 2;

  const initialView = getInitialParam('view') as ViewportMode | null;
  const initialPhoneParam = getInitialParam('phone');
  const initialSafe = getInitialParam('safe');
  const initialDark = getInitialParam('dark') === '1';
  const initialScenarioParam = getInitialParam('scenario') as PulseScenario | null;
  const initialExpanded = getInitialParam('expanded') === '1';
  const hideChrome = getInitialParam('chromeless') === '1';

  const [round, setRound] = useState<RoundId>(initialRound);
  const [selectedId, setSelectedId] = useState<VariantId>(
    matchedVariant
      ? matchedVariant.id
      : initialRound === 2
        ? 'pocket_deck'
        : 'horizon'
  );
  const [viewport, setViewport] = useState<ViewportMode>(
    initialView === 'mobile' || initialView === 'split' || initialView === 'desktop'
      ? initialView
      : 'split'
  );
  const [phoneSize, setPhoneSize] = useState<PhoneSize>(
    initialPhoneParam === 'compact' ? 'compact' : 'standard'
  );
  const [pulseScenario, setPulseScenario] = useState<PulseScenario>(
    PULSE_SCENARIOS.some((s) => s.id === initialScenarioParam)
      ? (initialScenarioParam as PulseScenario)
      : 'morning'
  );
  const [showSafeToSpend, setShowSafeToSpend] = useState(initialSafe !== '0');
  const [hideBalances, setHideBalances] = useState(false);
  const [darkMode, setDarkMode] = useState(initialDark);
  const [compareGrid, setCompareGrid] = useState(getInitialParam('grid') === '1');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const roundVariants = VARIANTS.filter((v) => v.round === round);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    return () => {
      root.classList.remove('dark');
    };
  }, [darkMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < roundVariants.length) {
        setCompareGrid(false);
        setSelectedId(roundVariants[idx].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [roundVariants]);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
  };

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 2100);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const switchRound = (nextRound: RoundId) => {
    setRound(nextRound);
    const firstInRound = VARIANTS.find((v) => v.round === nextRound);
    if (firstInRound && !VARIANTS.some((v) => v.round === nextRound && v.id === selectedId)) {
      setSelectedId(firstInRound.id);
    }
  };

  const activeVariant =
    VARIANTS.find((v) => v.id === selectedId) ?? roundVariants[0] ?? VARIANTS[0];
  const ActiveComponent = activeVariant.Component;

  const phoneDims =
    phoneSize === 'compact'
      ? {w: 375, h: 667, label: '375×667'}
      : {w: 390, h: 844, label: '390×844'};

  const sharedVariantProps = {
    showSafeToSpend,
    hideBalances,
    onAction: triggerToast,
    onToggleHideBalances: () => setHideBalances((h) => !h),
    pulseScenario,
    initialWalletsExpanded: initialExpanded,
  };

  if (hideChrome) {
    return (
      <div className="min-h-screen w-full">
        <ActiveComponent {...sharedVariantProps} isMobile={viewport === 'mobile'} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#ECEBF3] dark:bg-[#07060D] text-[#141224] dark:text-[#F4F3FB] flex flex-col">
      {/* DESIGN LAB CONTROL BAR */}
      <div className="sticky top-0 z-50 border-b border-[#15102A]/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#14121F] text-[#141224] dark:text-white px-4 py-2.5 shadow-xs">
        <div className="mx-auto max-w-[1640px] flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Lab Badge + Round Switcher + Variant Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 pr-2 border-r border-[#15102A]/[0.1] dark:border-white/15">
              <StakdMark className="h-6 w-6" />
              <span className="font-display text-xs font-bold tracking-tight">
                Stakd Design Lab
              </span>
            </div>

            {/* Round 1 / Round 2 Switcher */}
            <div className="inline-flex rounded-full bg-[#F3F2FA] dark:bg-white/10 p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => switchRound(1)}
                className={`rounded-full px-2.5 py-1 transition-colors ${
                  round === 1
                    ? 'bg-[#D6D6FF] text-[#34364A]'
                    : 'text-[#514E66] dark:text-white/75'
                }`}
              >
                Round 1 (1–5)
              </button>
              <button
                type="button"
                onClick={() => switchRound(2)}
                className={`rounded-full px-2.5 py-1 transition-colors ${
                  round === 2
                    ? 'bg-[#D6D6FF] text-[#34364A]'
                    : 'text-[#514E66] dark:text-white/75'
                }`}
              >
                Round 2 (6–10)
              </button>
            </div>

            <button
              type="button"
              onClick={() => setCompareGrid((g) => !g)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                compareGrid
                  ? 'bg-[#D6D6FF] text-[#34364A]'
                  : 'bg-[#F3F2FA] dark:bg-white/10 text-[#514E66] dark:text-white/85 hover:bg-[#EAE8FD]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>All {roundVariants.length}</span>
            </button>

            <div className="flex flex-wrap items-center gap-1">
              {roundVariants.map((v) => {
                const active = !compareGrid && selectedId === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setCompareGrid(false);
                      setSelectedId(v.id);
                    }}
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#D6D6FF] text-[#34364A]'
                        : 'text-[#514E66] dark:text-white/75 hover:bg-[#F3F2FA] dark:hover:bg-white/10'
                    }`}
                  >
                    {v.code}. {v.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Live Lab Toggles (Safe to Spend, Viewport, Phone Width, Dark Mode, Privacy) */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSafeToSpend((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                showSafeToSpend
                  ? 'bg-[#EAEAFF] dark:bg-[#2A234D] text-[#5F5296] dark:text-[#D6D6FF] ring-1 ring-[#5F5296]/25'
                  : 'bg-[#F3F2FA] dark:bg-white/10 text-[#76728C] hover:bg-[#EAE8FD]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Safe to Spend: {showSafeToSpend ? 'ON' : 'OFF'}</span>
            </button>

            {!compareGrid && (
              <>
                <div className="inline-flex rounded-full bg-[#F3F2FA] dark:bg-white/10 p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setViewport('desktop')}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                      viewport === 'desktop' ? 'bg-[#D6D6FF] text-[#34364A]' : 'text-[#514E66] dark:text-white/75'
                    }`}
                  >
                    <Monitor className="h-3 w-3" />
                    <span>PC</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewport('split')}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                      viewport === 'split' ? 'bg-[#D6D6FF] text-[#34364A]' : 'text-[#514E66] dark:text-white/75'
                    }`}
                  >
                    <span>PC + Phone</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewport('mobile')}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                      viewport === 'mobile' ? 'bg-[#D6D6FF] text-[#34364A]' : 'text-[#514E66] dark:text-white/75'
                    }`}
                  >
                    <Smartphone className="h-3 w-3" />
                    <span>Phone</span>
                  </button>
                </div>

                {viewport !== 'desktop' && (
                  <button
                    type="button"
                    onClick={() =>
                      setPhoneSize((s) => (s === 'standard' ? 'compact' : 'standard'))
                    }
                    title="Switch Phone Size (390x844 vs 375x667)"
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors ${
                      phoneSize === 'compact'
                        ? 'bg-[#D6D6FF] text-[#34364A]'
                        : 'bg-[#F3F2FA] dark:bg-white/10 text-[#514E66] dark:text-white/80'
                    }`}
                  >
                    {phoneDims.label}
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() => setHideBalances((h) => !h)}
              title="Toggle hide balances"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F3F2FA] dark:bg-white/10 hover:bg-[#EAE8FD] text-[#514E66] dark:text-white/85"
            >
              {hideBalances ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              title="Toggle dark mode"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F3F2FA] dark:bg-white/10 hover:bg-[#EAE8FD] text-[#514E66] dark:text-white/85"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* ACTIVE CONCEPT INFO RIBBON (+ Pulse Scenario Switcher when Concept 8 is active!) */}
      {!compareGrid && (
        <div className="border-b border-[#15102A]/[0.08] dark:border-white/[0.08] bg-white/85 dark:bg-[#12101D]/90 px-4 py-2 text-xs">
          <div className="mx-auto max-w-[1640px] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-[#ECEAFE] dark:bg-[#272047] px-2 py-0.5 font-bold text-[#5F5296] dark:text-[#D6D6FF]">
                Concept {activeVariant.code}: {activeVariant.name}
              </span>
              <span className="text-[#514E66] dark:text-[#B8B3D2]">{activeVariant.tagline}</span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {activeVariant.id === 'pulse' && (
                <div className="inline-flex items-center gap-1 rounded-full bg-[#F3F2FA] dark:bg-[#1E1A33] p-0.5">
                  {PULSE_SCENARIOS.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setPulseScenario(sc.id)}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                        pulseScenario === sc.id
                          ? 'bg-[#D6D6FF] text-[#34364A]'
                          : 'text-[#6E6A85] dark:text-[#B8B3D2]'
                      }`}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
              )}
              <span className="text-[11px] text-[#76728C]">
                Nav: <strong className="text-[#141224] dark:text-white">{activeVariant.navStyle}</strong>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* LAB STAGE */}
      {compareGrid ? (
        <div className="mx-auto w-full max-w-[1520px] p-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {roundVariants.map((v) => {
            const Comp = v.Component;
            return (
              <div
                key={v.id}
                className="flex flex-col rounded-[26px] border border-[#15102A]/[0.1] dark:border-white/[0.1] bg-white dark:bg-[#14121F] overflow-hidden shadow-sm"
              >
                <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#15102A]/[0.07] dark:border-white/[0.08]">
                  <div>
                    <p className="font-display text-sm font-bold">
                      {v.code}. {v.name}
                    </p>
                    <p className="text-[11px] text-[#76728C]">{v.tagline}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(v.id);
                      setCompareGrid(false);
                    }}
                    className="rounded-full bg-[#D6D6FF] hover:bg-[#C9C9FC] px-3 py-1 text-xs font-semibold text-[#34364A] shrink-0"
                  >
                    Inspect
                  </button>
                </div>
                <div className="relative h-[340px] overflow-hidden bg-[#F7F7FA] dark:bg-[#0D0C15]">
                  <div
                    className="origin-top-left pointer-events-none"
                    style={{width: '1240px', transform: 'scale(0.35)'}}
                  >
                    <Comp {...sharedVariantProps} isMobile={false} />
                  </div>
                </div>
                <div className="px-4 py-2.5 bg-[#FAFAFD] dark:bg-[#110F1B] text-[11px] text-[#514E66] dark:text-[#A39EC0] border-t border-[#15102A]/[0.06] dark:border-white/[0.07]">
                  <strong>Home:</strong> {v.homeStyle}
                </div>
              </div>
            );
          })}
        </div>
      ) : viewport === 'desktop' ? (
        <div className="flex-1 w-full">
          <ActiveComponent {...sharedVariantProps} isMobile={false} />
        </div>
      ) : viewport === 'mobile' ? (
        <div className="flex-1 flex items-start justify-center p-6">
          <div
            style={{width: phoneDims.w, height: phoneDims.h}}
            className="rounded-[44px] border-[8px] border-[#1A1826] bg-white dark:bg-[#0D0C15] shadow-2xl overflow-y-auto overflow-x-hidden"
          >
            <ActiveComponent {...sharedVariantProps} isMobile={true} />
          </div>
        </div>
      ) : (
        <div className="flex-1 mx-auto w-full max-w-[1680px] p-5 flex flex-col xl:flex-row items-start gap-6">
          <div className="flex-1 min-w-0 h-[844px] overflow-y-auto rounded-[26px] border border-[#15102A]/[0.1] dark:border-white/[0.1] shadow-xl bg-white dark:bg-[#0D0C15]">
            <ActiveComponent {...sharedVariantProps} isMobile={false} />
          </div>
          <div
            style={{width: phoneDims.w, height: phoneDims.h}}
            className="shrink-0 rounded-[44px] border-[8px] border-[#1A1826] bg-white dark:bg-[#0D0C15] shadow-2xl overflow-y-auto overflow-x-hidden sticky top-24"
          >
            <ActiveComponent {...sharedVariantProps} isMobile={true} />
          </div>
        </div>
      )}

      {/* LIVE INTERACTION TOAST */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-2xl bg-[#1C1830] text-white px-4 py-2.5 text-xs font-semibold shadow-xl border border-white/10">
          <Check className="h-3.5 w-3.5 text-emerald-400" weight="bold" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
};
