import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Zap,
  Sparkles,
  ArrowRight,
  SlidersHorizontal,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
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
  embedded?: boolean;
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
  embedded = false,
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
            'Could not parse phrase automatically. Try "150 lunch gcash" or open the manual form.',
        });
        setTimeout(() => setFeedback(null), 3500);
      }
    } catch (err: unknown) {
      triggerHaptic('error');
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Could not log transaction. Please check inputs.',
      });
      setTimeout(() => setFeedback(null), 3500);
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className={embedded ? '' : 'apple-glass-card p-3.5 shadow-sm'}>
      <form onSubmit={handleSubmit} className="relative flex flex-wrap items-center gap-2">
        <Field className="flex-1 min-w-[200px]">
          <FieldLabel className="sr-only">Quick transaction phrase</FieldLabel>
          <div className="relative flex-1 min-w-0 flex items-center bg-[var(--bg-elevated)] rounded-[12px] border border-[var(--border-subtle)] focus-within:border-[var(--brand-primary)] transition-colors">
            <div className="pl-3 pr-2 text-[var(--brand-primary)] flex items-center pointer-events-none">
              {aiLoading ? (
                <Loader2 className="size-4.5 animate-spin" />
              ) : (
                <Zap className="size-4.5" />
              )}
            </div>
            <Input
              ref={inputRef}
              type="text"
              enterKeyHint="send"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={input}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setTimeout(() => setIsFocused(false), 180)}
              onValueChange={(next) => setInput(next)}
              placeholder='Quick entry: 150 lunch'
              className="h-auto w-full min-w-0 py-2.5 pr-2 sm:pr-3 bg-transparent border-0 shadow-none text-[16px] sm:text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            {!embedded && (
              <kbd
                className="hidden sm:inline-flex items-center px-1.5 py-0.5 font-caption-2 font-mono text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] mr-2 pointer-events-none"
                title="Press / anywhere to focus"
              >
                /
              </kbd>
            )}
          </div>
        </Field>

        <div className="flex items-center gap-2 shrink-0 ml-auto">
          <Button
            type="button"
            onClick={() => onOpenManualModal(input)}
            className="btn-auto h-auto px-3 py-2.5 rounded-[12px] bg-[var(--bg-elevated)] hover:bg-[var(--bg-base)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1.5 shrink-0"
            title="Open manual entry form"
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Manual</span>
          </Button>

          <Button
            type="submit"
            disabled={!input.trim() || aiLoading}
            className={cn(
              'btn-auto h-auto px-4 py-2.5 rounded-[12px] text-xs font-semibold flex items-center gap-1.5 shrink-0',
              input.trim()
                ? 'bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] hover:opacity-90 cursor-pointer shadow-xs border-0'
                : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)] cursor-not-allowed'
            )}
          >
            <span>Log</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </form>

      {livePreview && (
        <div className="animate-materialize-sm mt-2.5 pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] uppercase font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25">
              Instant Match
            </span>
            <span
              className={cn(
                'font-semibold px-2 py-0.5 rounded-lg tabular-nums',
                livePreview.type === 'expense' &&
                  'bg-rose-500/15 text-rose-700 dark:text-rose-400',
                livePreview.type === 'income' &&
                  'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
                livePreview.type === 'transfer' &&
                  'bg-sky-500/15 text-sky-700 dark:text-sky-400'
              )}
            >
              {livePreview.type === 'expense'
                ? '-'
                : livePreview.type === 'income'
                ? '+'
                : '⇄'}{' '}
              {formatCurrency(
                livePreview.amount,
                accounts.find((a) => a.id === livePreview.sourceAccountId)?.currency || 'PHP'
              )}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium">
              {livePreview.category}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-[var(--brand-tint)] text-[var(--brand-primary)] font-medium">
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
              <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400 font-medium">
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
                className="px-2 py-0.5 rounded-lg bg-[var(--brand-tint)] text-[var(--brand-primary)] font-medium"
              >
                #{tag}
              </span>
            ))}
          </div>
          <span className="text-xs text-[var(--text-muted)]">
            Press Enter ↵
          </span>
        </div>
      )}

      {input.trim() && !livePreview && (
        <div className="animate-materialize-sm mt-2.5 pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-1.5">
            <Sparkles className="size-3.5 text-[var(--brand-primary)]" />
            {aiParsingEnabled && geminiApiKey.trim() ? (
              <span>Press Enter to parse with Gemini 2.5 Flash AI</span>
            ) : (
              <span>
                Tip: Include amount + item + bank (e.g.{' '}
                <code className="text-[var(--text-primary)]">250 coffee gotyme</code>)
              </span>
            )}
          </div>
          <Button
            type="button"
            onClick={() => onOpenManualModal(input)}
            className="btn-auto h-auto px-2 py-1 text-[var(--brand-primary)] font-medium hover:underline bg-transparent border-0"
          >
            Manual form →
          </Button>
        </div>
      )}

      {isFocused && !input.trim() && !feedback && (
        <div className="animate-materialize-sm mt-2.5 pt-2 border-t border-[var(--border-subtle)] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="text-xs font-medium text-[var(--text-muted)] shrink-0">
            Try:
          </span>
          {QUICK_EXAMPLES.map((example) => (
            <Button
              key={example}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
              }}
              onClick={() => setInput(example)}
              className="btn-auto h-auto px-3 py-1.5 min-h-[32px] rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--brand-tint)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] shrink-0 flex items-center transition-colors"
            >
              {example}
            </Button>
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
