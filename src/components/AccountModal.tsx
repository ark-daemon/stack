import React, {useEffect, useMemo, useState} from 'react';
import {Trash2} from 'lucide-react';
import {useFinance} from '../context/FinanceContext';
import {buildCurrencyOptions} from '../lib/selectOptions';
import {
  ACCOUNT_PRESETS,
  CATEGORY_COLOR_META,
  LIMITS,
  type Account,
  type AccountType,
  type CategoryColor,
  type CurrencyCode,
} from '../types/finance';
import {AccountLogo, getBrandLabel, resolveAccountBrand} from './AccountLogo';
import {SelectDropdown} from './SelectDropdown';
import {SheetModal} from './SheetModal';

interface AccountModalProps {
  open: boolean;
  editing?: Account | null;
  defaultScope?: 'mine' | 'together';
  onClose: () => void;
}

const COLOR_KEYS = Object.keys(CATEGORY_COLOR_META) as CategoryColor[];
const ACCOUNT_TYPE_OPTIONS: {value: AccountType; label: string}[] = [
  {value: 'bank', label: 'Bank Account'},
  {value: 'ewallet', label: 'E-Wallet'},
  {value: 'cash', label: 'Physical Cash'},
  {value: 'crypto', label: 'Crypto Vault'},
  {value: 'stocks', label: 'Brokerage / Equities'},
];

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  editing,
  defaultScope = 'mine',
  onClose,
}) => {
  const {currency, togetherSpace, saveAccount, deleteAccount} = useFinance();

  const [preset, setPreset] = useState('gotyme');
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('bank');
  const [accCurrency, setAccCurrency] = useState<CurrencyCode>(currency);
  const [balance, setBalance] = useState('');
  const [color, setColor] = useState<CategoryColor>('teal');
  const [note, setNote] = useState('');
  const [scope, setScope] = useState<'mine' | 'together'>('mine');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const currencyOptions = useMemo(() => buildCurrencyOptions(true), []);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) {
      setPreset(editing.preset || 'custom');
      setName(editing.name);
      setInstitution(editing.institution);
      setAccountType(editing.accountType);
      setAccCurrency(editing.currency);
      setBalance(String(editing.balance));
      setColor(editing.color);
      setNote(editing.note);
      setScope(editing.scope ?? 'mine');
    } else {
      setPreset('gotyme');
      setName('GoTyme Bank');
      setInstitution('GoTyme Bank');
      setAccountType('bank');
      setAccCurrency(currency);
      setBalance('');
      setColor('teal');
      setNote('');
      setScope(defaultScope === 'together' && togetherSpace ? 'together' : 'mine');
    }
  }, [open, editing, currency, defaultScope, togetherSpace]);

  const applyPreset = (presetId: string) => {
    const found = ACCOUNT_PRESETS.find((p) => p.id === presetId);
    setPreset(presetId);
    if (!found) return;
    setName(found.name);
    setInstitution(found.institution);
    setAccountType(found.accountType);
    setColor(found.color);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter an account name.');
      return;
    }
    const numBal = parseFloat(balance || '0');
    if (!Number.isFinite(numBal)) {
      setError('Enter a valid balance amount.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await saveAccount(
        {
          name: name.trim(),
          preset,
          accountType,
          currency: accCurrency,
          balance: numBal,
          institution: institution.trim(),
          color,
          note: note.trim(),
          scope: editing ? editing.scope ?? 'mine' : scope,
        },
        editing?.id,
        editing?.scope
      );
      onClose();
    } catch {
      setError('Could not save account. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await deleteAccount(editing);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit Account' : 'Add Account or E-Wallet'}
      subtitle="Pick a Philippine bank preset or configure any custom account"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Live Logo Preview */}
        {(() => {
          const detectedBrand = resolveAccountBrand({name, institution, preset, accountType});
          const detectedLabel = getBrandLabel(detectedBrand);
          return (
            <div className="flex items-center gap-3.5 rounded-2xl bg-[#F1F0F6]/80 dark:bg-[#0F0D18] border border-[#111820]/[0.05] dark:border-white/[0.06] px-3.5 py-3">
              <AccountLogo
                name={name}
                institution={institution}
                preset={preset}
                accountType={accountType}
                color={color}
                size="lg"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  {name.trim() || 'New Account'}
                </p>
                <p className="truncate text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                  {detectedLabel
                    ? `${detectedLabel} logo matched automatically`
                    : 'Type a bank or wallet name to auto-match its logo'}
                </p>
              </div>
            </div>
          );
        })()}

        {!editing && (
          <div>
            <p className="text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-2">
              Quick Presets
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ACCOUNT_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl pl-2 pr-3 py-1.5 text-xs font-medium transition ${
                    preset === p.id
                      ? 'bg-[#5B3FD1] text-white'
                      : 'bg-[#F1F0F6] dark:bg-[#1C192B] text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#E6E3F2] dark:hover:bg-[#262338]'
                  }`}
                >
                  <AccountLogo
                    name={p.name}
                    institution={p.institution}
                    preset={p.id}
                    accountType={p.accountType}
                    color={p.color}
                    size="xs"
                  />
                  <span>{p.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {togetherSpace && !editing && (
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl surface-recessed p-1">
            {(['mine', 'together'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setScope(opt)}
                className={`min-h-[38px] rounded-xl text-xs font-medium transition ${
                  scope === opt
                    ? 'bg-white dark:bg-[#262338] text-[#5B3FD1] dark:text-[#A78BFA] shadow-xs'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                {opt === 'mine' ? 'Mine (Private)' : `${togetherSpace.name} (Shared)`}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Account Name
            </label>
            <input
              type="text"
              maxLength={LIMITS.ACCOUNT_NAME_MAX}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. GoTyme Bank or Travel Ipon"
              className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Bank / Company
            </label>
            <input
              type="text"
              maxLength={LIMITS.INSTITUTION_MAX}
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder="e.g. MariBank, BPI, GCash, Wise"
              className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
            Type
          </label>
          <SelectDropdown
            value={accountType}
            onChange={(val) => setAccountType(val as AccountType)}
            options={ACCOUNT_TYPE_OPTIONS}
            ariaLabel="Account Type"
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Spendable Balance
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              required
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
              placeholder="0.00"
              className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 font-mono text-base font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Currency
            </label>
            <SelectDropdown
              value={accCurrency}
              onChange={(val) => setAccCurrency(val as CurrencyCode)}
              options={currencyOptions}
              align="right"
              menuMinWidth={240}
              ariaLabel="Currency"
              searchPlaceholder="Search currency…"
              className="font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
            Color Accent
          </label>
          <div className="flex flex-wrap gap-2">
            {COLOR_KEYS.map((key) => {
              const meta = CATEGORY_COLOR_META[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setColor(key)}
                  aria-label={meta.label}
                  className={`h-8 w-8 rounded-xl transition ${
                    color === key
                      ? 'ring-2 ring-offset-2 ring-[#5B3FD1] dark:ring-offset-[#14121F]'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{backgroundColor: meta.hex}}
                />
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
            Note (optional)
          </label>
          <input
            type="text"
            maxLength={LIMITS.NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Payroll account, daily spending"
            className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
          />
        </div>

        {error && (
          <p className="rounded-xl bg-[#FCEEEF] dark:bg-[#32171D] px-3.5 py-2.5 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
            {error}
          </p>
        )}

        <div className="flex items-center gap-3 pt-2">
          {editing && (
            <button
              type="button"
              disabled={saving}
              onClick={handleDelete}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-[#C84050]/25 dark:border-[#F87D8A]/25 px-4 text-sm font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="btn-primary flex-1 min-h-[46px] rounded-2xl px-5 text-sm font-medium disabled:opacity-60"
          >
            {saving ? 'Saving…' : editing ? 'Save Account' : 'Add Account'}
          </button>
        </div>
      </form>
    </SheetModal>
  );
};
