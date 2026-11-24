import React, {useMemo, useState} from 'react';
import {CornerDownLeft, Sparkles, User, Users} from 'lucide-react';
import {useFinance} from '../context/FinanceContext';
import {formatCurrency} from '../lib/format';
import {convertAmount} from '../lib/fx';
import {parseQuickEntry} from '../lib/quickEntry';

interface QuickEntryBarProps {
  defaultScope?: 'mine' | 'together';
  placeholder?: string;
}

export const QuickEntryBar: React.FC<QuickEntryBarProps> = ({
  defaultScope = 'mine',
  placeholder = 'Quick add… e.g. "378 grab yesterday", "+52k payroll bpi", or "5k transfer from GoTyme to Cash"',
}) => {
  const {
    accounts,
    categories,
    currency,
    fxRates,
    togetherSpace,
    convertToBase,
    saveTransaction,
  } = useFinance();

  const [raw, setRaw] = useState('');
  const [scope, setScope] = useState<'mine' | 'together'>(
    defaultScope === 'together' && togetherSpace ? 'together' : 'mine'
  );
  const [composing, setComposing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [justLogged, setJustLogged] = useState<string | null>(null);

  const parsed = useMemo(
    () => parseQuickEntry(raw, accounts, categories, currency),
    [raw, accounts, categories, currency]
  );

  const effectiveScope: 'mine' | 'together' =
    togetherSpace && (scope === 'together' || parsed.matchedAccount?.scope === 'together')
      ? 'together'
      : 'mine';

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!parsed.valid || saving) return;

    setSaving(true);
    try {
      const toAcc = parsed.type === 'transfer' ? parsed.matchedToAccount : undefined;
      const toAmount =
        parsed.type === 'transfer' && toAcc
          ? parsed.currency === toAcc.currency
            ? parsed.amount
            : Math.round(convertAmount(parsed.amount, parsed.currency, toAcc.currency, fxRates) * 100) / 100
          : undefined;

      await saveTransaction({
        type: parsed.type,
        amount: parsed.amount,
        categoryId:
          parsed.type === 'transfer'
            ? 'transfer'
            : parsed.type === 'income'
              ? 'income'
              : parsed.matchedCategory?.id ?? 'general',
        categoryName:
          parsed.type === 'transfer'
            ? 'Transfer'
            : parsed.type === 'income'
              ? 'Salary & Income'
              : parsed.matchedCategory?.name ?? parsed.inferredCategoryLabel,
        merchant: parsed.merchant,
        note: '',
        date: parsed.date,
        accountId: parsed.matchedAccount?.id,
        accountName: parsed.matchedAccount?.name,
        toAccountId: toAcc?.id,
        toAccountName: toAcc?.name,
        toAmount,
        toCurrency: toAcc?.currency,
        currency: parsed.currency,
        tags: parsed.tags,
        scope: effectiveScope,
      });
      setJustLogged(
        `${parsed.type === 'income' ? '+' : parsed.type === 'expense' ? '−' : '⇄ '}${formatCurrency(parsed.amount, parsed.currency)} · ${parsed.merchant}`
      );
      setRaw('');
      setTimeout(() => setJustLogged(null), 2600);
    } finally {
      setSaving(false);
    }
  };

  const convertedPreview =
    parsed.valid && parsed.currency !== currency
      ? convertToBase(parsed.amount, parsed.currency)
      : null;

  return (
    <div className="surface-card rounded-[28px] p-3.5 sm:p-4">
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <div className="icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]">
          <Sparkles className="h-4 w-4" />
        </div>
        <input
          type="text"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={() => setComposing(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !composing) {
              e.preventDefault();
              void handleSubmit();
            }
          }}
          placeholder={placeholder}
          aria-label="Quick entry transaction"
          className="flex-1 min-w-0 bg-transparent py-2 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:outline-none"
        />

        {togetherSpace && (
          <button
            type="button"
            onClick={() => setScope((s) => (s === 'mine' ? 'together' : 'mine'))}
            className={`hidden sm:inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition ${
              effectiveScope === 'together'
                ? 'bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]'
                : 'bg-[#F1F0F6] dark:bg-[#1C192B] text-[#4E5D6C] dark:text-[#9AA8B6]'
            }`}
            title={`Switch between Mine and ${togetherSpace.name}`}
          >
            {effectiveScope === 'together' ? (
              <>
                <Users className="h-3.5 w-3.5" />
                {togetherSpace.name}
              </>
            ) : (
              <>
                <User className="h-3.5 w-3.5" />
                Mine
              </>
            )}
          </button>
        )}

        <button
          type="submit"
          disabled={!parsed.valid || saving}
          className="btn-primary inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-2xl px-3.5 text-xs font-medium disabled:opacity-40 transition"
        >
          <span>{saving ? 'Adding…' : 'Add'}</span>
          <CornerDownLeft className="h-3.5 w-3.5" />
        </button>
      </form>

      {parsed.valid && (
        <div className="animate-origin-top mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#111820]/[0.06] dark:border-white/[0.06] pt-2.5 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span
              className={`font-mono font-semibold tabular-nums ${
                parsed.type === 'income'
                  ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                  : 'text-[#111820] dark:text-[#F1F5F9]'
              }`}
            >
              {parsed.type === 'income' ? '+' : parsed.type === 'expense' ? '−' : '⇄ '}
              {formatCurrency(parsed.amount, parsed.currency)}
            </span>
            {convertedPreview !== null && (
              <span className="font-mono tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                (≈ {formatCurrency(convertedPreview, currency)})
              </span>
            )}
            <span>·</span>
            <span className="font-medium text-[#111820] dark:text-[#F1F5F9]">
              {parsed.merchant}
            </span>
            <span>·</span>
            <span>{parsed.inferredCategoryLabel}</span>
            {parsed.matchedAccount && (
              <>
                <span>·</span>
                <span className="text-[#5B3FD1] dark:text-[#A78BFA]">
                  {parsed.type === 'transfer' && parsed.matchedToAccount
                    ? `${parsed.matchedAccount.name} → ${parsed.matchedToAccount.name}`
                    : parsed.matchedAccount.name}
                </span>
              </>
            )}
            {parsed.tags.length > 0 && (
              <>
                <span>·</span>
                <span className="font-mono text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                  {parsed.tags.map((t) => `#${t}`).join(' ')}
                </span>
              </>
            )}
          </div>
          {togetherSpace && (
            <button
              type="button"
              onClick={() => setScope((s) => (s === 'mine' ? 'together' : 'mine'))}
              className="sm:hidden text-[11px] font-medium text-[#5B3FD1] dark:text-[#A78BFA]"
            >
              {effectiveScope === 'together' ? togetherSpace.name : 'Mine'}
            </button>
          )}
        </div>
      )}

      {!parsed.valid && justLogged && (
        <p className="animate-origin-top mt-2 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] pt-2 text-xs font-medium text-[#5B3FD1] dark:text-[#A78BFA]">
          Logged {justLogged}
        </p>
      )}
    </div>
  );
};
