import React, {useState} from 'react';
import {
  Coffee,
  Coins,
  Gift,
  Home,
  Plus,
  RotateCcw,
  Scale,
  ShoppingBag,
  Car,
} from '../icons';
import {StakdMark} from '../CategoryIcon';
import {Stage} from './kit/stage';
import {Bar, Window} from './kit/window';
import {Phone} from './kit/phone';
import {Collapse} from './kit/motion/Collapse';
import {Count} from './kit/motion/Count';
import {States} from './kit/motion/States';
import type {Script} from './kit/act';
import './stakdHeroStage.css';

interface HeroSceneState {
  typed: string;
  inputFocused: boolean;
  showSuggest: boolean;
  category: 'everyday' | 'coffee';
  tagActive: boolean;
  cashbackActive: boolean;
  saveState: 'idle' | 'saved';
  logged: boolean;
  showToast: boolean;
  safeToSpend: number;
  cashTotal: number;
  gotymeBal: number;
}

const INITIAL_STATE: HeroSceneState = {
  typed: '',
  inputFocused: false,
  showSuggest: false,
  category: 'everyday',
  tagActive: false,
  cashbackActive: false,
  saveState: 'idle',
  logged: false,
  showToast: false,
  safeToSpend: 245486,
  cashTotal: 265850,
  gotymeBal: 48500,
};

// Poster frame: completed payoff so reduced-motion users and thumbnails see the full story immediately
const POSTER_STATE: HeroSceneState = {
  typed: '180 Pickup Coffee',
  inputFocused: false,
  showSuggest: false,
  category: 'coffee',
  tagActive: true,
  cashbackActive: true,
  saveState: 'saved',
  logged: true,
  showToast: false,
  safeToSpend: 245306,
  cashTotal: 265670,
  gotymeBal: 48320,
};

const fmtPhp = (n: number) =>
  `₱${n.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;

const fmtPhpShort = (n: number) => `₱${Math.round(n).toLocaleString('en-US')}`;

const heroScript: Script<HeroSceneState> = async (a) => {
  await a.wait(650);

  // Beat 1: Tap smart entry box and type "180 pick"
  await a.click({at: 'phone-input', x: 0.4, y: 0.72});
  await a.set({inputFocused: true});
  await a.type('typed', '180 pick', {interval: 55});
  await a.set({showSuggest: true});
  await a.wait(500);

  // Beat 2: Tap smart merchant suggestion -> auto-fills Pickup Coffee + Coffee category
  await a.click({at: 'merchant-chip', x: 0.65, y: 0.55});
  await a.set({
    typed: '180 Pickup Coffee',
    inputFocused: false,
    showSuggest: false,
    category: 'coffee',
  });
  await a.wait(420);

  // Beat 3: 1-tap #coffee tag and cashback pill
  await a.click({at: 'tag-coffee', x: 0.62, y: 0.55});
  await a.set({tagActive: true});
  await a.wait(260);
  await a.click({at: 'cashback-chip', x: 0.68, y: 0.55});
  await a.set({cashbackActive: true});
  await a.wait(360);

  // Beat 4: Save Expense -> Safe to Spend rolls down and row lands on desktop immediately
  await a.click({at: 'save-btn', x: 0.64, y: 0.52});
  await a.set({
    saveState: 'saved',
    logged: true,
    showToast: a.layout === 'wide',
    safeToSpend: 245306,
    cashTotal: 265670,
    gotymeBal: 48320,
  });

  // Hold the completed payoff so visitors can read both screens
  await a.wait(2600);

  // Beat 5: Caused reset (click Undo on desktop toast, or calm reset on compact)
  if (a.layout === 'wide') {
    await a.click({at: 'undo-btn', x: 0.55, y: 0.5});
    await a.set({
      showToast: false,
      logged: false,
      safeToSpend: 245486,
      cashTotal: 265850,
      gotymeBal: 48500,
    });
    await a.wait(350);
  }

  await a.set(INITIAL_STATE);
  await a.wait(550);
};

const KEYPAD_PREVIEW = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−'];

export const StakdHeroStage: React.FC = () => {
  const [runId, setRunId] = useState(0);

  const renderPhoneContent = (s: HeroSceneState, showCompactSafeToSpend: boolean) => {
    const hasAmount = s.typed.trim().startsWith('180');
    return (
      <div className="shs-phone-screen">
        {showCompactSafeToSpend && (
          <div className="shs-compact-bar">
            <div>
              <div className="shs-compact-bar-label">Safe to Spend · Cash &amp; banks</div>
              <div className="shs-compact-bar-val">
                <Count value={s.safeToSpend} format={fmtPhp} duration={650} />
              </div>
            </div>
            <span className="shs-payday-pill">Dec 15</span>
          </div>
        )}

        <div className="shs-phone-head">
          <div className="shs-phone-head-left">
            <StakdMark className="h-7 w-7 shrink-0" />
            <div className="shs-phone-title">New Entry</div>
          </div>
          <span className="shs-private-pill">Private</span>
        </div>

        <div className="shs-seg">
          <div className="shs-seg-item" data-active="true">
            Expense
          </div>
          <div className="shs-seg-item">Income</div>
          <div className="shs-seg-item">Transfer</div>
        </div>

        <div
          className="shs-smart-box"
          data-target="phone-input"
          data-cursor="ibeam"
          data-focused={s.inputFocused || undefined}
        >
          <div className="shs-smart-top">
            <div className={`shs-smart-amt${hasAmount ? '' : ' shs-smart-amt--empty'}`}>
              {hasAmount ? '−₱180.00' : '−₱0.00'}
            </div>
            <span className="shs-curr-pill">PHP</span>
          </div>

          <div className="shs-smart-line">
            {s.typed ? (
              <>
                <span>{s.typed}</span>
                {s.inputFocused && <span className="shs-caret" aria-hidden="true" />}
              </>
            ) : (
              <>
                <span className="shs-smart-placeholder">180 coffee gotyme</span>
                {s.inputFocused && <span className="shs-caret" aria-hidden="true" />}
              </>
            )}
          </div>

          <Collapse open={s.showSuggest} reveal="drop">
            <div className="shs-suggest-row">
              <span className="shs-suggest-label">Recent:</span>
              <div
                className="shs-suggest-chip"
                data-target="merchant-chip"
                data-cursor="pointer"
              >
                <span>Pickup Coffee</span>
                <span className="shs-suggest-cat">· Coffee</span>
              </div>
            </div>
          </Collapse>
        </div>

        <div className="shs-meta-row">
          <div className="shs-meta-left">
            <span className="shs-tx-icon shs-tx-icon--coffee">
              <Coffee className="h-4 w-4" weight="duotone" />
            </span>
            <div>
              <div className="shs-meta-kicker">Category</div>
              <div className="shs-meta-val">
                <States
                  value={s.category}
                  align="start"
                  states={{
                    everyday: <span>Everyday</span>,
                    coffee: <span>Coffee</span>,
                  }}
                />
              </div>
            </div>
          </div>
          <div className="shs-meta-bal">
            GoTyme · <Count value={s.gotymeBal} format={fmtPhpShort} duration={600} />
          </div>
        </div>

        <div className="shs-chips-row">
          <div
            className="shs-chip shs-chip--purple"
            data-target="tag-coffee"
            data-cursor="pointer"
            data-on={s.tagActive || undefined}
          >
            #coffee
          </div>
          <div
            className="shs-chip shs-chip--green"
            data-target="cashback-chip"
            data-cursor="pointer"
            data-on={s.cashbackActive || undefined}
          >
            <Gift className="h-3.5 w-3.5" weight="duotone" />
            <span>+₱5.40 cashback</span>
          </div>
        </div>

        <div
          className="shs-save-btn"
          data-target="save-btn"
          data-cursor="pointer"
          data-saved={s.saveState === 'saved' || undefined}
        >
          <States
            value={s.saveState}
            states={{
              idle: <span>Save Expense</span>,
              saved: <span>Saved ✓</span>,
            }}
          />
        </div>

        <div className="shs-keypad-filler" aria-hidden="true">
          {KEYPAD_PREVIEW.map((key) => {
            const isOp = key === '÷' || key === '×' || key === '−';
            return (
              <div
                key={key}
                className={`shs-key-cell${isOp ? ' shs-key-cell--op' : ''}`}
              >
                {key}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="mt-10 sm:mt-12 mx-auto max-w-[960px]">
      <Stage<HeroSceneState>
        key={runId}
        width={960}
        height={500}
        compact={{below: 640, width: 358, height: 472}}
        initial={INITIAL_STATE}
        poster={POSTER_STATE}
        script={heroScript}
        play="loop"
        cursor={{
          at: {
            wide: {at: 'phone-input', x: 0.78, y: 0.45},
            compact: {at: 'phone-input', x: 0.78, y: 0.45},
          },
          style: 'circle',
          ripple: true,
          idle: 2600,
        }}
        className="stakd-hero-stage"
      >
        {(s, _rect, layout) =>
          layout === 'compact' ? (
            <Phone width={308} frame="pro" className="shs-phone-compact">
              {renderPhoneContent(s, true)}
            </Phone>
          ) : (
            <>
              <Window url="stakd.pages.dev" className="shs-window">
                <aside className="shs-sidebar">
                  <div className="shs-brand">
                    <StakdMark className="h-6 w-6 shrink-0" />
                    <div>
                      <div className="shs-brand-name">stakd</div>
                      <div className="shs-brand-tag">Beta</div>
                    </div>
                  </div>

                  <div className="shs-new-btn">
                    <Plus className="h-3 w-3" weight="bold" />
                    <span>New Entry</span>
                  </div>

                  <div className="shs-nav-item" data-active="true">
                    <Home className="h-3.5 w-3.5" weight="fill" />
                    <span>Home</span>
                  </div>

                  {[56, 66, 48, 60, 50].map((w, i) => (
                    <div key={i} className="shs-nav-item">
                      <Bar w={12} h={12} r={4} tone={2} />
                      <Bar w={w} h={6} tone={2} />
                    </div>
                  ))}
                </aside>

                <div className="shs-main">
                  <div className="shs-greeting-row">
                    <div className="shs-greeting">Good morning, Alex</div>
                    <span className="shs-space-pill">Household &amp; Travel</span>
                  </div>

                  {/* Safe to Spend Card */}
                  <div className="shs-card">
                    <div className="shs-sts-top">
                      <span className="shs-muted-label">Safe to Spend</span>
                      <span className="shs-payday-pill">Until Dec 15 · 9d</span>
                    </div>
                    <div className="shs-sts-amount">
                      <Count value={s.safeToSpend} format={fmtPhp} duration={650} />
                    </div>
                    <div className="shs-sts-sub">
                      Cash &amp; banks{' '}
                      <Count value={s.cashTotal} format={fmtPhpShort} duration={600} /> − 3 bills
                      ₱20,364
                    </div>
                    <div className="shs-sts-actions">
                      <span className="shs-btn-outline">
                        <Scale className="h-3 w-3 text-[#5F5296]" />
                        <span>Check balance</span>
                      </span>
                      <span className="shs-btn-soft">
                        <Coins className="h-3 w-3" />
                        <span>Split Payday</span>
                      </span>
                    </div>
                  </div>

                  {/* Recent Transactions Card */}
                  <div className="shs-card">
                    <div className="shs-tx-head">
                      <span className="shs-tx-title">Recent Transactions</span>
                      <span className="shs-muted-label">Today</span>
                    </div>

                    <Collapse open={s.logged} reveal="drop">
                      <div className="shs-tx-row">
                        <div className="shs-tx-left">
                          <span className="shs-tx-icon shs-tx-icon--coffee">
                            <Coffee className="h-3.5 w-3.5" weight="duotone" />
                          </span>
                          <div>
                            <div className="shs-tx-name">Pickup Coffee</div>
                            <div className="shs-tx-meta">
                              <span>Coffee · GoTyme · #coffee</span>
                              <span className="shs-rebate-pill">+₱5.40 back</span>
                            </div>
                          </div>
                        </div>
                        <div className="shs-tx-amt">−₱180.00</div>
                      </div>
                    </Collapse>

                    <div className="shs-tx-row">
                      <div className="shs-tx-left">
                        <span className="shs-tx-icon shs-tx-icon--food">
                          <ShoppingBag className="h-3.5 w-3.5" weight="duotone" />
                        </span>
                        <div>
                          <div className="shs-tx-name">SM Marketplace &amp; Jollibee</div>
                          <div className="shs-tx-meta">Food &amp; Groceries · GoTyme</div>
                        </div>
                      </div>
                      <div className="shs-tx-amt">−₱1,450.00</div>
                    </div>

                    <div className="shs-tx-row">
                      <div className="shs-tx-left">
                        <span className="shs-tx-icon shs-tx-icon--ride">
                          <Car className="h-3.5 w-3.5" weight="duotone" />
                        </span>
                        <div>
                          <div className="shs-tx-name">GrabCar</div>
                          <div className="shs-tx-meta">Transport · GCash</div>
                        </div>
                      </div>
                      <div className="shs-tx-amt">−₱245.00</div>
                    </div>

                    {[
                      {name: 92, sub: 64, amt: 44},
                      {name: 76, sub: 52, amt: 38},
                    ].map((row, i) => (
                      <div key={i} className="shs-tx-row" aria-hidden="true">
                        <div className="shs-tx-left">
                          <Bar w={30} h={30} r={10} tone={1} />
                          <div style={{display: 'flex', flexDirection: 'column', gap: 5}}>
                            <Bar w={row.name} h={7} tone={3} />
                            <Bar w={row.sub} h={5} tone={1} />
                          </div>
                        </div>
                        <Bar w={row.amt} h={7} tone={2} />
                      </div>
                    ))}
                  </div>

                  {/* Desktop Undo Toast */}
                  <div className="shs-toast-wrap">
                    <Collapse open={s.showToast} reveal="drop" from="below" solid>
                      <div className="shs-toast">
                        <span>Logged Pickup Coffee</span>
                        <span
                          className="shs-toast-undo"
                          data-target="undo-btn"
                          data-cursor="pointer"
                        >
                          Undo
                        </span>
                      </div>
                    </Collapse>
                  </div>
                </div>
              </Window>

              <Phone width={252} frame="pro" className="shs-phone">
                {renderPhoneContent(s, false)}
              </Phone>
            </>
          )
        }
      </Stage>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-center">
        <p className="text-xs sm:text-sm text-[#555563]">
          Type a quick expense on your phone. Safe to Spend, cashback, and your desktop ledger update together.
        </p>
        <button
          type="button"
          onClick={() => setRunId((n) => n + 1)}
          className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 py-1 text-xs font-medium text-[#514E66] hover:border-[#7A73C4]/50 hover:text-[#5F5296] transition"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          <span>Replay</span>
        </button>
      </div>
    </div>
  );
};
