import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Zap,
  Sparkles,
  ArrowRight,
  Calculator,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { type Account } from '../db';
import {
  previewQuickEntry,
  executeQuickEntry,
  type ParsedQuickEntry,
} from '../domain/quickEntry';
import { cn, formatCurrency } from '../lib/utils';
import { triggerHaptic } from '../lib/haptics';

interface QuickEntryBarProps {
  accounts: Account[];
  aiParsingEnabled: boolean;
  geminiApiKey: string;
  usdToPhpRate?: number;
  onOpenManualModal: (initialText?: string) => void;
}

const QUICK_EXAMPLES = [
  '150 lunch gcash',
  '1.5k groceries #home',
  '378 grab yesterday',
  '+45,000 salary',
  'transfer 1000 bpi to gotyme',
];

export const QuickEntryBar: React.FC<QuickEntryBarProps> = ({
  accounts,
  aiParsingEnabled,
  geminiApiKey,
  usdToPhpRate,
  onOpenManualModal,
}) => {
  const [input, setInput] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Global "/" shortcut to focus Quick-Entry Bar (no animation on keyboard shortcut per Emil Kowalski guidelines)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Tier 1: 0ms client-side regex parse preview via domain intake module
  const livePreview: ParsedQuickEntry | null = useMemo(() => {
    return previewQuickEntry(input, accounts, usdToPhpRate);
  }, [input, accounts, usdToPhpRate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;

    setAiLoading(true);
    try {
      const result = await executeQuickEntry(input, accounts, {
        aiParsingEnabled,
        geminiApiKey,
        usdToPhpRate,
      });

      if (result) {
        const { entry } = result;
        const srcAccount = accounts.find((a) => a.id === entry.sourceAccountId);
        const currency = srcAccount?.currency || 'PHP';

        triggerHaptic('commit');
        setInput('');
        setFeedback({
          type: 'success',
          message:
            entry.type === 'transfer'
              ? `Transferred ${formatCurrency(entry.amount, currency)} (${entry.sourceAccountName} → ${entry.targetAccountName})`
              : `Logged ${entry.type === 'income' ? '+' : '-'}${formatCurrency(entry.amount, currency)} • ${entry.category} (${entry.sourceAccountName})`,
        });
        setTimeout(() => setFeedback(null), 3200);
      } else {
        triggerHaptic('error');
        setFeedback({
          type: 'error',
          message:
            'Could not parse phrase automatically. Try "150 lunch gcash" or use the numpad.',
        });
        setTimeout(() => setFeedback(null), 3500);
      }
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="apple-glass-card p-3.5 shadow-sm">
      <form onSubmit={handleSubmit} className="relative flex items-center gap-1.5 sm:gap-2">
        <div className="relative flex-1 min-w-0 flex items-center bg-[var(--bg-elevated)] rounded-[14px] border border-[var(--border-subtle)] focus-within:border-[#007AFF] dark:focus-within:border-[#0A84FF] transition-colors">
          <div className="pl-3.5 pr-2 text-[#007AFF] dark:text-[#0A84FF] flex items-center pointer-events-none">
            {aiLoading ? (
              <Loader2 className="size-4.5 animate-spin" />
            ) : (
              <Zap className="size-4.5" />
            )}
          </div>
          <input
            ref={inputRef}
            type="text"
            enterKeyHint="send"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={input}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setTimeout(() => setIsFocused(false), 180)}
            onChange={(e) => setInput(e.target.value)}
            placeholder='Quick entry: 150 lunch'
            className="w-full min-w-0 py-2.5 pr-2 sm:pr-3 bg-transparent text-[13px] sm:text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <kbd
            className="hidden sm:inline-flex items-center px-1.5 py-0.5 font-caption-2 font-mono text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] mr-2 pointer-events-none"
            title="Press / anywhere to focus"
          >
            /
          </kbd>
        </div>

        <button
          type="button"
          onClick={() => onOpenManualModal(input)}
          aria-label="Open manual numeric pad entry"
          className="touch-target px-2.5 sm:px-3 py-2 rounded-[14px] bg-[var(--bg-elevated)]/80 hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-subheadline font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1.5 transition-transform duration-150 active:scale-[0.97] shrink-0"
          title="Open tactile numpad modal"
        >
          <Calculator className="size-4" />
          <span className="hidden sm:inline">Numpad</span>
        </button>

        <button
          type="submit"
          disabled={!input.trim() || aiLoading}
          aria-label="Log transaction"
          className={cn(
            'touch-target px-3 sm:px-4 py-2 rounded-[14px] font-headline text-xs font-semibold text-white flex items-center gap-1 transition-transform duration-150 active:scale-[0.97] shrink-0',
            input.trim()
              ? 'bg-[#007AFF] dark:bg-[#0A84FF] hover:opacity-90 cursor-pointer shadow-xs'
              : 'bg-[#007AFF]/40 dark:bg-[#0A84FF]/40 cursor-not-allowed'
          )}
        >
          <span>Log</span>
          <ArrowRight className="size-3.5" />
        </button>
      </form>

      {/* Live 0ms Tier-1 Regex Parse Preview Pill Strip */}
      {livePreview && (
        <div className="animate-materialize-sm mt-2.5 pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
              Instant Match
            </span>
            <span
              className={cn(
                'font-semibold px-2 py-0.5 rounded-lg tabular-nums',
                livePreview.type === 'expense' &&
                  'bg-rose-500/15 text-rose-400',
                livePreview.type === 'income' &&
                  'bg-emerald-500/15 text-emerald-400',
                livePreview.type === 'transfer' &&
                  'bg-sky-500/15 text-sky-400'
              )}
            >
              {livePreview.type === 'expense'
                ? '-'
                : livePreview.type === 'income'
                ? '+'
                : '⇄'}{' '}
              {formatCurrency(livePreview.amount, 'PHP')}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium">
              {livePreview.category}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-[#6366F1]/15 text-[#6366F1] dark:text-[#38BDF8] font-medium">
              {livePreview.type === 'transfer'
                ? `${livePreview.sourceAccountName} → ${livePreview.targetAccountName}`
                : livePreview.sourceAccountName}
            </span>
            {livePreview.note && (
              <span className="text-[var(--text-secondary)] truncate max-w-[200px]">
                “{livePreview.note}”
              </span>
            )}
            {livePreview.dateLabel && livePreview.dateLabel !== 'Today' && (
              <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-500 dark:text-amber-400 font-medium">
                {livePreview.dateLabel}
              </span>
            )}
            {livePreview.foreignCurrency && livePreview.foreignAmount && (
              <span className="px-2 py-0.5 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-muted)] font-medium tabular-nums">
                ({livePreview.foreignAmount.toLocaleString()} {livePreview.foreignCurrency})
              </span>
            )}
            {livePreview.tags?.map((tag) => (
              <span
                key={tag}
                className="px-2 py-0.5 rounded-lg bg-[#007AFF]/12 text-[#007AFF] dark:text-[#38BDF8] font-medium"
              >
                #{tag}
              </span>
            ))}
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">
            Press Enter ↵
          </span>
        </div>
      )}

      {/* Tier 2 AI Fallback hint when regex doesn't match */}
      {input.trim() && !livePreview && (
        <div className="animate-materialize-sm mt-2.5 pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-1.5">
            <Sparkles className="size-3.5 text-[#38BDF8]" />
            {aiParsingEnabled && geminiApiKey.trim() ? (
              <span>Press Enter to parse with Gemini 1.5 Flash AI</span>
            ) : (
              <span>
                Tip: Include amount + item + bank (e.g.{' '}
                <code className="text-[var(--text-primary)]">250 coffee gotyme</code>)
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onOpenManualModal(input)}
            className="text-[#6366F1] dark:text-[#38BDF8] font-medium hover:underline"
          >
            Use Numpad →
          </button>
        </div>
      )}

      {/* Quick syntax chips when focused and empty */}
      {isFocused && !input.trim() && !feedback && (
        <div className="animate-materialize-sm mt-2.5 pt-2 border-t border-[var(--border-subtle)] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="text-[10px] font-medium text-[var(--text-muted)] shrink-0">
            Try:
          </span>
          {QUICK_EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
              }}
              onClick={() => setInput(example)}
              className="px-3 py-1.5 min-h-[32px] rounded-full bg-[var(--bg-elevated)] hover:bg-[#6366F1]/15 active:scale-[0.97] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] shrink-0 flex items-center touch-manipulation transition-colors"
            >
              {example}
            </button>
          ))}
        </div>
      )}

      {/* Action Confirmation / Error Feedback Banner */}
      {feedback && (
        <div
          className={cn(
            'animate-materialize-sm mt-2.5 pt-2 border-t border-[var(--border-subtle)] flex items-center gap-2 text-xs font-medium',
            feedback.type === 'success' ? 'text-emerald-400' : 'text-rose-400'
          )}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="size-3.5 shrink-0" />
          ) : (
            <AlertCircle className="size-3.5 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}
    </div>
  );
};
