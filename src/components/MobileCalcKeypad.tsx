import React from 'react';
import {Backspace, Keyboard} from './icons';
import {triggerHaptic} from '../lib/haptics';

interface MobileCalcKeypadProps {
  canEvaluate: boolean;
  onToken: (token: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  onEvaluate: () => void;
  onSwitchToKeyboard: () => void;
}

/**
 * Thumb-first built-in transaction calculator keypad for mobile screens.
 * Keeps digits and `+ − × ÷ =` right under the user's thumb (no reaching to the top bar),
 * with a one-tap switch to the native phone keyboard for typing notes or merchant text.
 */
export const MobileCalcKeypad: React.FC<MobileCalcKeypadProps> = ({
  canEvaluate,
  onToken,
  onBackspace,
  onClear,
  onEvaluate,
  onSwitchToKeyboard,
}) => {
  const press = (fn: () => void) => {
    triggerHaptic('selection');
    fn();
  };

  const numBtn =
    'flex h-11 items-center justify-center rounded-xl bg-[#F6F5FB] dark:bg-[#1B1829] border border-[#15102A]/[0.05] dark:border-white/[0.06] text-[17px] font-semibold tabular-nums text-[#141224] dark:text-[#F3F2FA] active:scale-[0.95] active:bg-[#E9E6F8] dark:active:bg-[#27233B] transition';

  const opBtn =
    'flex h-11 items-center justify-center rounded-xl bg-[#ECE8FA] dark:bg-[#241F3D] border border-brand-ink/15 text-lg font-semibold text-brand-ink active:scale-[0.95] transition';

  const utilBtn =
    'flex h-11 items-center justify-center rounded-xl bg-[#FDECEF] dark:bg-[#2F1821] border border-[#C84050]/15 text-xs font-bold tracking-wide text-[#C84050] dark:text-[#F87D8A] active:scale-[0.95] transition';

  return (
    <div
      data-no-sheet-drag
      className="sm:hidden shrink-0 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] bg-white/95 dark:bg-[#12101D]/96 px-3 pt-2 pb-1.5 select-none"
    >
      <div className="grid grid-cols-4 gap-1.5">
        {/* Row 1 */}
        <button
          type="button"
          aria-label="Backspace"
          onClick={() => press(onBackspace)}
          className={utilBtn}
        >
          <Backspace className="h-[19px] w-[19px]" />
        </button>
        <button
          type="button"
          aria-label="Clear amount"
          onClick={() => press(onClear)}
          className={utilBtn}
        >
          AC
        </button>
        <button
          type="button"
          aria-label="Type note or merchant with keyboard"
          onClick={() => press(onSwitchToKeyboard)}
          className="flex h-11 items-center justify-center gap-1 rounded-xl bg-[#F1F0F6] dark:bg-[#1D1A2D] border border-[#15102A]/[0.06] dark:border-white/[0.08] text-xs font-semibold text-[#4E5D6C] dark:text-[#C8C3DE] active:scale-[0.95] transition"
        >
          <Keyboard className="h-4 w-4" />
          <span>Aa</span>
        </button>
        <button
          type="button"
          aria-label="Divide"
          onClick={() => press(() => onToken('/'))}
          className={opBtn}
        >
          ÷
        </button>

        {/* Row 2 */}
        <button type="button" onClick={() => press(() => onToken('7'))} className={numBtn}>
          7
        </button>
        <button type="button" onClick={() => press(() => onToken('8'))} className={numBtn}>
          8
        </button>
        <button type="button" onClick={() => press(() => onToken('9'))} className={numBtn}>
          9
        </button>
        <button
          type="button"
          aria-label="Multiply"
          onClick={() => press(() => onToken('*'))}
          className={opBtn}
        >
          ×
        </button>

        {/* Row 3 */}
        <button type="button" onClick={() => press(() => onToken('4'))} className={numBtn}>
          4
        </button>
        <button type="button" onClick={() => press(() => onToken('5'))} className={numBtn}>
          5
        </button>
        <button type="button" onClick={() => press(() => onToken('6'))} className={numBtn}>
          6
        </button>
        <button
          type="button"
          aria-label="Subtract"
          onClick={() => press(() => onToken('-'))}
          className={opBtn}
        >
          −
        </button>

        {/* Row 4 */}
        <button type="button" onClick={() => press(() => onToken('1'))} className={numBtn}>
          1
        </button>
        <button type="button" onClick={() => press(() => onToken('2'))} className={numBtn}>
          2
        </button>
        <button type="button" onClick={() => press(() => onToken('3'))} className={numBtn}>
          3
        </button>
        <button
          type="button"
          aria-label="Add"
          onClick={() => press(() => onToken('+'))}
          className={opBtn}
        >
          +
        </button>

        {/* Row 5 */}
        <button type="button" onClick={() => press(() => onToken('00'))} className={numBtn}>
          00
        </button>
        <button type="button" onClick={() => press(() => onToken('0'))} className={numBtn}>
          0
        </button>
        <button type="button" onClick={() => press(() => onToken('.'))} className={numBtn}>
          .
        </button>
        <button
          type="button"
          aria-label="Equals"
          onClick={() => press(onEvaluate)}
          className={`flex h-11 items-center justify-center rounded-xl text-lg font-bold active:scale-[0.95] transition ${
            canEvaluate
              ? 'btn-primary shadow-xs'
              : 'bg-[#ECE8FA] dark:bg-[#241F3D] border border-brand-ink/15 text-brand-ink opacity-70'
          }`}
        >
          =
        </button>
      </div>
    </div>
  );
};
