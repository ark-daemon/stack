import React, { useEffect, useState } from 'react';
import {
  X,
  Users,
  Lock,
  Mail,
  LogIn,
  UserPlus,
  LogOut,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Cloud,
  UserCheck,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { db, type Account, type CurrencyCode } from '../db';
import { toggleAccountShared } from '../domain/accounts';
import { convertCurrency } from '../services/fx';
import {
  getPartnerProfile,
  savePartnerProfile,
  signInWithSupabaseEmail,
  signUpWithSupabaseEmail,
  signOutSupabase,
  syncWithSupabase,
  resolveSupabaseCreds,
  type PartnerProfile,
} from '../services/sync';
import { cn, formatCurrency } from '../lib/utils';
import { useSheetDragDismiss } from '../hooks/useSheetDragDismiss';

interface PartnerAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  accounts: Account[];
  displayCurrency: CurrencyCode;
  usdToPhp: number;
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export const PartnerAuthModal: React.FC<PartnerAuthModalProps> = ({
  isOpen,
  onClose,
  onOpenSettings,
  accounts,
  displayCurrency,
  usdToPhp,
  supabaseUrl,
  supabaseAnonKey,
}) => {
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');
  const { sheetRef, dragHandleProps } = useSheetDragDismiss({ isOpen, onClose });
  const [profile, setProfile] = useState<PartnerProfile>({
    userName: 'You',
    userEmail: '',
    partnerName: 'Partner',
    partnerEmail: '',
    activeActor: 'user',
    autoSyncEnabled: false,
    isAuthenticated: false,
  });

  const [hasCreds, setHasCreds] = useState(false);
  const [lastSyncIso, setLastSyncIso] = useState<string | null>(null);

  // Form states
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [userNameInput, setUserNameInput] = useState('You');
  const [partnerNameInput, setPartnerNameInput] = useState('Partner');
  const [partnerEmailInput, setPartnerEmailInput] = useState('');

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const topAccounts = accounts.filter((a) => !a.isPocket);

  const loadState = async () => {
    const [p, creds, lastSyncSet] = await Promise.all([
      getPartnerProfile(),
      resolveSupabaseCreds(supabaseUrl, supabaseAnonKey),
      db.settings.get('last_supabase_sync'),
    ]);
    setProfile(p);
    setEmailInput(p.userEmail || '');
    setUserNameInput(p.userName || 'You');
    setPartnerNameInput(p.partnerName || 'Partner');
    setPartnerEmailInput(p.partnerEmail || '');
    setHasCreds(Boolean(creds.url && creds.anonKey));
    setLastSyncIso((lastSyncSet?.value as string) || null);
  };

  useEffect(() => {
    if (isOpen) {
      setFeedback(null);
      loadState();
    }
  }, [isOpen, supabaseUrl, supabaseAnonKey]);

  if (!isOpen) return null;

  const showNotice = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim() || !passwordInput) {
      showNotice('error', 'Enter both your email and password.');
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const creds = await resolveSupabaseCreds(supabaseUrl, supabaseAnonKey);
      const res =
        authTab === 'signin'
          ? await signInWithSupabaseEmail(
              creds.url,
              creds.anonKey,
              emailInput,
              passwordInput
            )
          : await signUpWithSupabaseEmail(
              creds.url,
              creds.anonKey,
              emailInput,
              passwordInput,
              userNameInput,
              partnerEmailInput
            );
      showNotice(res.status, res.message);
      if (res.status === 'success') {
        setPasswordInput('');
        await loadState();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    await signOutSupabase(supabaseUrl, supabaseAnonKey);
    await loadState();
    setBusy(false);
    showNotice('success', 'Signed out cleanly. Local data remains safe on this device.');
  };

  const handleSaveHousehold = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await savePartnerProfile({
      userName: userNameInput,
      partnerName: partnerNameInput,
      partnerEmail: partnerEmailInput,
    });
    setProfile(updated);
    showNotice('success', 'Saved household partner names.');
  };

  const handleSwitchActor = async (actor: 'user' | 'partner') => {
    const updated = await savePartnerProfile({ activeActor: actor });
    setProfile(updated);
  };

  const handleToggleAutoSync = async (nextVal: boolean) => {
    const updated = await savePartnerProfile({ autoSyncEnabled: nextVal });
    setProfile(updated);
    showNotice(
      'success',
      nextVal
        ? 'Automatic background sync turned on.'
        : 'Automatic background sync paused.'
    );
  };

  const handleSyncNow = async () => {
    setBusy(true);
    const res = await syncWithSupabase(supabaseUrl, supabaseAnonKey);
    setBusy(false);
    showNotice(res.status, res.message);
    if (res.syncedAt) setLastSyncIso(res.syncedAt);
  };

  const handleToggleAccountShare = async (acc: Account) => {
    const nextShared = await toggleAccountShared(acc.id, partnerNameInput);
    showNotice(
      'success',
      nextShared
        ? `${acc.name} is now Shared with ${partnerNameInput || 'Partner'}.`
        : `${acc.name} switched back to Personal (Private).`
    );
  };

  const sharedCount = topAccounts.filter((a) => a.isShared).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 emil-modal-backdrop"
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-t-[28px] sm:rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 sm:p-6 shadow-2xl max-h-[92dvh] overflow-y-auto space-y-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] sheet-content emil-modal-sheet"
      >
        <div {...dragHandleProps}>
          {/* iOS Drag Handle */}
          <div className="w-10 h-1 rounded-full bg-neutral-400/40 dark:bg-white/25 mx-auto mb-2 sm:hidden" />

          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
            <div className="flex items-center gap-2.5">
              <div className="size-9 rounded-xl bg-[#007AFF]/15 dark:bg-[#0A84FF]/20 text-[#007AFF] dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                <Users className="size-5" />
              </div>
              <div>
                <h2 className="font-headline text-base font-bold text-[var(--text-primary)] text-balance">
                  Partner Sharing &amp; Login
                </h2>
                <p className="font-caption-2 text-[var(--text-muted)]">
                  {profile.isAuthenticated
                    ? `Signed in as ${profile.userEmail}`
                    : 'Private personal wallets + Joint partner accounts'}
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close partner sharing"
              onClick={onClose}
              className="touch-target size-8 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-transform duration-160 active:scale-[0.97]"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Inline Status Notice */}
        {feedback && (
          <div
            className={cn(
              'p-2.5 rounded-xl border text-xs flex items-center gap-2',
              feedback.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/25 text-emerald-400'
                : 'bg-rose-500/15 border-rose-500/25 text-rose-400'
            )}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="size-4 shrink-0" />
            ) : (
              <AlertTriangle className="size-4 shrink-0" />
            )}
            <span className="text-pretty">{feedback.text}</span>
          </div>
        )}

        {/* 1. Email + Password Login / Account Session */}
        <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <Lock className="size-3.5 text-[#38BDF8]" />
              <span>Email &amp; Password Login</span>
            </div>
            <span
              className={cn(
                'text-[10px] font-semibold px-2 py-0.5 rounded-full',
                profile.isAuthenticated
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
              )}
            >
              {profile.isAuthenticated ? 'Signed In' : 'Not Signed In'}
            </span>
          </div>

          {!hasCreds && (
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 p-2.5 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-amber-300 text-pretty">
                Connect your free Supabase URL &amp; Key in Settings to enable cloud login across phones.
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="px-2 py-1 rounded-md bg-[var(--bg-surface)] border border-amber-400/30 text-amber-300 font-semibold whitespace-nowrap shrink-0"
              >
                Open Settings
              </button>
            </div>
          )}

          {profile.isAuthenticated ? (
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs">
              <div className="min-w-0">
                <div className="font-semibold text-[var(--text-primary)] truncate">
                  {profile.userName} ({profile.userEmail})
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Session stays signed in on this device
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleSignOut}
                className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 font-semibold text-[11px] flex items-center gap-1 shrink-0 transition-transform duration-160 active:scale-[0.97]"
              >
                <LogOut className="size-3" />
                Sign Out
              </button>
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-2.5 text-xs">
              <div className="apple-segmented-control" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={authTab === 'signin'}
                  data-active={authTab === 'signin'}
                  onClick={() => setAuthTab('signin')}
                  className="apple-segmented-item"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authTab === 'signup'}
                  data-active={authTab === 'signup'}
                  onClick={() => setAuthTab('signup')}
                  className="apple-segmented-item"
                >
                  Create Account
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="relative">
                  <Mail className="size-3.5 text-[var(--text-muted)] absolute left-2.5 top-2.5" />
                  <input
                    type="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="next"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="you@email.com"
                    className="w-full pl-8 pr-2.5 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#007AFF]"
                  />
                </div>
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Password (min 6 chars)"
                  className="w-full px-2.5 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#007AFF]"
                />
              </div>

              <button
                type="submit"
                disabled={busy || !hasCreds}
                className="w-full py-2 rounded-lg bg-[#007AFF] dark:bg-[#0A84FF] text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-transform duration-160 active:scale-[0.98] disabled:opacity-40"
              >
                {authTab === 'signin' ? (
                  <>
                    <LogIn className="size-3.5" />
                    <span>{busy ? 'Signing in...' : 'Sign In with Email'}</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="size-3.5" />
                    <span>{busy ? 'Creating...' : 'Create Account'}</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>

        {/* 2. Active Logger & Partner Names */}
        <form
          onSubmit={handleSaveHousehold}
          className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <UserCheck className="size-3.5 text-emerald-400" />
              <span>Who Is Logging Right Now?</span>
            </div>
            <span className="text-[10px] text-[var(--text-muted)]">
              Tags new shared entries
            </span>
          </div>

          <div className="apple-segmented-control" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={profile.activeActor === 'user'}
              data-active={profile.activeActor === 'user'}
              onClick={() => handleSwitchActor('user')}
              className="apple-segmented-item truncate"
            >
              Log as {profile.userName}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={profile.activeActor === 'partner'}
              data-active={profile.activeActor === 'partner'}
              onClick={() => handleSwitchActor('partner')}
              className="apple-segmented-item truncate"
            >
              Log as {profile.partnerName}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-[var(--text-muted)] block mb-1">
                Your Name
              </label>
              <input
                type="text"
                value={userNameInput}
                onChange={(e) => setUserNameInput(e.target.value)}
                placeholder="e.g. Noah"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] text-[var(--text-muted)] block mb-1">
                Partner&apos;s Name
              </label>
              <input
                type="text"
                value={partnerNameInput}
                onChange={(e) => setPartnerNameInput(e.target.value)}
                placeholder="e.g. Sam"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="text-[10px] text-[var(--text-muted)] block mb-1">
                Partner&apos;s Email (for Joint Cloud Access)
              </label>
              <input
                type="email"
                value={partnerEmailInput}
                onChange={(e) => setPartnerEmailInput(e.target.value)}
                placeholder="partner@email.com"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-semibold text-xs text-[var(--text-primary)] hover:border-[#007AFF] transition-transform duration-160 active:scale-[0.97] shrink-0"
            >
              Save
            </button>
          </div>
        </form>

        {/* 3. Shared / Joint Accounts Picker */}
        <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Shared / Joint Accounts ({sharedCount} of {topAccounts.length})
            </div>
            <span className="text-[10px] text-[var(--text-muted)]">
              Tap to share or keep private
            </span>
          </div>

          <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
            {topAccounts.map((acc) => {
              const disp = convertCurrency(
                acc.balance,
                acc.currency,
                displayCurrency,
                usdToPhp
              );
              const shared = Boolean(acc.isShared);
              return (
                <div
                  key={acc.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--text-primary)] truncate">
                      {acc.name}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)] tabular-nums">
                      Spendable: {formatCurrency(disp, displayCurrency)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleAccountShare(acc)}
                    className={cn(
                      'px-2.5 py-1 rounded-full text-[10px] font-semibold flex items-center gap-1 transition-transform duration-160 active:scale-[0.97] shrink-0',
                      shared
                        ? 'bg-[#007AFF]/15 text-[#007AFF] dark:text-[#38BDF8] border border-[#007AFF]/30'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)]'
                    )}
                  >
                    <Users className="size-2.5" />
                    <span>{shared ? 'Shared' : 'Personal'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* 4. Automatic Background Sync Control */}
        <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cloud className="size-4 text-[#38BDF8]" />
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Automatic Background Sync
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Syncs new entries right after you log or edit
                </div>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                aria-label="Enable automatic background sync"
                checked={profile.autoSyncEnabled}
                onChange={(e) => handleToggleAutoSync(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-black/20 dark:bg-white/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-transform after:duration-160 peer-checked:bg-[#007AFF]" />
            </label>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)] text-[11px]">
            <span className="text-[var(--text-muted)]">
              {lastSyncIso
                ? `Last synced ${format(parseISO(lastSyncIso), 'MMM d, h:mm a')}`
                : 'Not synced to cloud yet'}
            </span>
            <button
              type="button"
              disabled={busy || !hasCreds}
              onClick={handleSyncNow}
              className="px-2.5 py-1 rounded-lg bg-[#38BDF8] text-slate-950 font-bold text-[11px] flex items-center gap-1 transition-transform duration-160 active:scale-[0.97] disabled:opacity-40"
            >
              <RefreshCw className={cn('size-3', busy && 'animate-spin')} />
              Sync Now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
