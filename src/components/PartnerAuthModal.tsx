import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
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
  Link2,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { Button } from '@ui-sdk/react/button';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/react/dialog';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from '@ui-sdk/react/password-input';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { db, type Account, type CurrencyCode } from '../db';
import { buildPartnerInviteUrl } from '../domain/authUrl';
import { isPartnerOwned } from '../domain/ownership';
import { toggleAccountShared } from '../domain/accounts';
import { convertCurrency } from '../services/fx';
import {
  hasCloudCreds,
  resolveSupabaseCreds,
} from '../services/cloudPort';
import {
  getPartnerProfile,
  savePartnerProfile,
  acceptPartnerInvite,
  type PartnerProfile,
} from '../services/household';
import {
  signInWithSupabaseEmail,
  signUpWithSupabaseEmail,
  signInWithGoogle,
  signOutSupabase,
} from '../services/auth';
import {
  scheduleBackgroundAutoSync,
  syncWithSupabase,
} from '../services/sync';
import { cn, formatCurrency } from '../lib/utils';
import { SegmentedControl } from './SegmentedControl';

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
  const [profile, setProfile] = useState<PartnerProfile>({
    userName: 'You',
    userEmail: '',
    partnerName: 'Partner',
    partnerEmail: '',
    activeActor: 'user',
    autoSyncEnabled: false,
    isAuthenticated: false,
    partnerConfirmed: false,
    incomingPartnerInvite: null,
  });

  const [hasCreds, setHasCreds] = useState(false);
  const [lastSyncIso, setLastSyncIso] = useState<string | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const isDemoData = useLiveQuery(() => db.settings.get('is_demo_data'))?.value === true;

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

  const loadState = React.useCallback(async () => {
    const [p, credsAvailable, lastSyncSet] = await Promise.all([
      getPartnerProfile(supabaseUrl, supabaseAnonKey),
      hasCloudCreds(supabaseUrl, supabaseAnonKey),
      db.settings.get('last_supabase_sync'),
    ]);
    setProfile(p);
    setEmailInput(p.userEmail || '');
    setUserNameInput(p.userName || 'You');
    setPartnerNameInput(p.partnerName || 'Partner');
    setPartnerEmailInput(p.partnerEmail || '');
    setHasCreds(credsAvailable);
    setLastSyncIso((lastSyncSet?.value as string) || null);
  }, [supabaseUrl, supabaseAnonKey]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    void (async () => {
      await loadState();
      if (active) setFeedback(null);
    })();
    return () => {
      active = false;
    };
  }, [isOpen, loadState]);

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

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const creds = await resolveSupabaseCreds(supabaseUrl, supabaseAnonKey);
      const res = await signInWithGoogle(creds.url, creds.anonKey);
      showNotice(res.status, res.message);
      if (res.status === 'success') {
        await loadState();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptIncomingInvite = async () => {
    if (!profile.incomingPartnerInvite?.email) return;
    setBusy(true);
    setFeedback(null);
    try {
      const creds = await resolveSupabaseCreds(supabaseUrl, supabaseAnonKey);
      const res = await acceptPartnerInvite(
        profile.incomingPartnerInvite.email,
        profile.incomingPartnerInvite.displayName,
        creds.url,
        creds.anonKey
      );
      showNotice(res.status, res.message);
      await loadState();
    } finally {
      setBusy(false);
    }
  };

  const handleCopyInviteLink = async () => {
    const emailForInvite = (profile.userEmail || emailInput).trim().toLowerCase();
    const originUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://stakd.pages.dev/';
    const inviteUrl = buildPartnerInviteUrl(originUrl, emailForInvite);

    try {
      await navigator.clipboard.writeText(inviteUrl);
      setInviteCopied(true);
      showNotice(
        'success',
        emailForInvite
          ? `Invite link copied! Send it to ${partnerNameInput || 'your partner'} so she opens stakd pre-linked to ${emailForInvite}.`
          : 'App link copied! Sign in first so your invite link includes your email.'
      );
      setTimeout(() => setInviteCopied(false), 2500);
    } catch {
      showNotice('error', `Clipboard blocked. Share this link manually: ${inviteUrl}`);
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
    const updated = await savePartnerProfile(
      { autoSyncEnabled: nextVal },
      supabaseUrl,
      supabaseAnonKey
    );
    setProfile(updated);
    if (nextVal) {
      scheduleBackgroundAutoSync();
    }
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
    if (isPartnerOwned(acc, profile.userId)) return;
    const nextShared = await toggleAccountShared(acc.id, partnerNameInput);
    showNotice(
      'success',
      nextShared
        ? `${acc.name} is now Shared with ${partnerNameInput || 'Partner'}.`
        : `${acc.name} switched back to Personal (Private).`
    );
  };

  const sharedCount = topAccounts.filter(
    (a) => a.isShared || isPartnerOwned(a, profile.userId)
  ).length;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogBackdrop />
      <DialogContent className="w-full max-w-lg p-5 sm:p-6 max-h-[90dvh] overflow-y-auto space-y-5 emil-modal-sheet">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="size-9 rounded-xl bg-[var(--brand-tint)] text-[var(--brand-primary)] flex items-center justify-center shrink-0">
              <Users className="size-5" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="font-headline text-base font-bold text-[var(--text-primary)]">
                Partner Sharing &amp; Login
              </DialogTitle>
              <DialogDescription className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                {profile.isAuthenticated
                  ? `Signed in as ${profile.userEmail}`
                  : 'Private personal wallets + Joint partner accounts'}
              </DialogDescription>
            </div>
          </div>
          <DialogClose
            aria-label="Close partner sharing"
            className="size-8 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
          >
            <X className="size-4" aria-hidden="true" />
          </DialogClose>
        </div>

        {feedback && (
          <div
            className={cn(
              'p-2.5 rounded-xl border text-xs flex items-center gap-2',
              feedback.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
                : 'bg-rose-500/15 border-rose-500/25 text-rose-700 dark:text-rose-400'
            )}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="size-4 shrink-0" />
            ) : (
              <AlertTriangle className="size-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <Lock className="size-3.5 text-[var(--brand-primary)]" />
              <span>Email &amp; Password Login</span>
            </div>
            <div className="flex items-center gap-1.5">
              {profile.isAuthenticated && profile.authProvider === 'google' && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-400">
                  Google
                </span>
              )}
              <span
                className={cn(
                  'text-xs font-semibold px-2 py-0.5 rounded-full',
                  profile.isAuthenticated
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                    : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
                )}
              >
                {profile.isAuthenticated ? 'Signed In' : 'Not Signed In'}
              </span>
            </div>
          </div>

          {!hasCreds && (
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 p-2.5 flex items-center justify-between gap-2 text-xs">
              <span className="text-amber-800 dark:text-amber-300">
                Connect your free Supabase URL &amp; Key in Settings to enable cloud login across devices.
              </span>
              <Button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="btn-auto h-auto px-2.5 py-1 rounded-md bg-[var(--bg-surface)] border border-amber-500/40 text-amber-800 dark:text-amber-300 font-semibold whitespace-nowrap shrink-0 text-xs"
              >
                Open Settings
              </Button>
            </div>
          )}

          {profile.isAuthenticated ? (
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs">
              <div className="min-w-0">
                <div className="font-semibold text-[var(--text-primary)] truncate">
                  {profile.userName} ({profile.userEmail})
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  Session stays signed in on this device
                </div>
              </div>
              <Button
                type="button"
                disabled={busy}
                onClick={handleSignOut}
                className="btn-auto h-auto px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-400 font-semibold text-xs flex items-center gap-1 shrink-0 border-0"
              >
                <LogOut className="size-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </Button>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              {isDemoData && (
                <div className="rounded-lg bg-sky-500/10 border border-sky-500/25 px-2.5 py-2 text-xs text-sky-800 dark:text-sky-300">
                  Sample demo numbers stay on this device only. Signing in starts your real account clean at ₱0.00 or restores your cloud data.
                </div>
              )}

              <Button
                type="button"
                disabled={busy || !hasCreds}
                onClick={handleGoogleSignIn}
                className="btn-auto h-auto w-full py-2.5 px-3 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-base)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold text-xs flex items-center justify-center gap-2 disabled:opacity-40"
              >
                <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.4c-.2 1.2-1.5 3.6-5.4 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"
                  />
                  <path
                    fill="#34A853"
                    d="M3.3 7.3l3.2 2.3C7.4 7.4 9.5 5.8 12 5.8c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2.2 12 2.2 8.2 2.2 4.9 4.3 3.3 7.3z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M12 21.8c2.6 0 4.8-.9 6.4-2.4l-3-2.5c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.5C4.8 19.6 8.1 21.8 12 21.8z"
                  />
                  <path
                    fill="#4285F4"
                    d="M21.4 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.3-1.1 2.4-2.1 3l3 2.5c1.8-1.6 3.1-4.1 3.1-7.8z"
                  />
                </svg>
                <span>{busy ? 'Opening Google...' : 'Continue with Google'}</span>
              </Button>

              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                <span>or use email</span>
                <div className="h-px flex-1 bg-[var(--border-subtle)]" />
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-2.5 text-xs">
                <SegmentedControl
                  value={authTab}
                  onChange={setAuthTab}
                  ariaLabel="Authentication mode"
                  options={[
                    { value: 'signin', label: 'Sign In' },
                    { value: 'signup', label: 'Create Account' },
                  ]}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Field>
                    <FieldLabel className="text-xs text-[var(--text-muted)]">
                      Account email
                    </FieldLabel>
                    <div className="relative flex items-center bg-[var(--bg-surface)] rounded-lg border border-[var(--border-subtle)]">
                      <Mail className="size-3.5 text-[var(--text-muted)] ml-2.5 shrink-0 pointer-events-none" />
                      <Input
                        type="email"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        enterKeyHint="next"
                        value={emailInput}
                        onValueChange={setEmailInput}
                        placeholder="you@email.com"
                        className="h-auto w-full py-2 px-2 bg-transparent border-0 shadow-none text-xs text-[var(--text-primary)] focus:outline-none"
                      />
                    </div>
                  </Field>

                  <Field>
                    <FieldLabel className="text-xs text-[var(--text-muted)]">
                      Account password
                    </FieldLabel>
                    <PasswordInput
                      value={passwordInput}
                      onValueChange={setPasswordInput}
                    >
                      <PasswordInputControl
                        placeholder="Password (min 6 chars)"
                        className="w-full text-xs bg-[var(--bg-surface)] text-[var(--text-primary)]"
                      />
                      <PasswordInputToggle aria-label="Show account password" />
                    </PasswordInput>
                  </Field>
                </div>

                <Button
                  type="submit"
                  disabled={busy || !hasCreds}
                  className="btn-auto h-auto w-full py-2 rounded-lg bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] font-semibold text-xs flex items-center justify-center gap-1.5 border-0 disabled:opacity-40"
                >
                  {authTab === 'signin' ? (
                    <>
                      <LogIn className="size-3.5" aria-hidden="true" />
                      <span>{busy ? 'Signing in...' : 'Sign In with Email'}</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="size-3.5" aria-hidden="true" />
                      <span>{busy ? 'Creating...' : 'Create Account'}</span>
                    </>
                  )}
                </Button>
              </form>
            </div>
          )}
        </div>

        {profile.incomingPartnerInvite && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3 text-xs">
            <div className="min-w-0">
              <div className="font-semibold text-emerald-700 dark:text-emerald-300 truncate">
                Partner Invite from{' '}
                {profile.incomingPartnerInvite.displayName ||
                  profile.incomingPartnerInvite.email}
              </div>
              <div className="text-xs text-[var(--text-muted)] truncate">
                {profile.incomingPartnerInvite.email} wants to share joint wallets with you
              </div>
            </div>
            <Button
              type="button"
              disabled={busy}
              onClick={handleAcceptIncomingInvite}
              className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold text-xs shrink-0 border-0"
            >
              Accept &amp; Pair
            </Button>
          </div>
        )}

        <form
          onSubmit={handleSaveHousehold}
          className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <UserCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Who Is Logging Right Now?</span>
            </div>
            {profile.partnerConfirmed ? (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                Paired ✓
              </span>
            ) : profile.partnerEmail ? (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300">
                Waiting for partner
              </span>
            ) : (
              <span className="text-xs text-[var(--text-muted)]">
                Tags new shared entries
              </span>
            )}
          </div>

          <SegmentedControl
            value={profile.activeActor}
            onChange={handleSwitchActor}
            ariaLabel="Active household logger"
            itemClassName="truncate"
            options={[
              { value: 'user', label: `Log as ${profile.userName}` },
              { value: 'partner', label: `Log as ${profile.partnerName}` },
            ]}
          />

          <div className="grid grid-cols-2 gap-2">
            <Field>
              <FieldLabel className="text-xs text-[var(--text-muted)]">
                Your Name
              </FieldLabel>
              <Input
                type="text"
                value={userNameInput}
                onValueChange={setUserNameInput}
                placeholder="e.g. Noah"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
              />
            </Field>
            <Field>
              <FieldLabel className="text-xs text-[var(--text-muted)]">
                Partner&apos;s Name
              </FieldLabel>
              <Input
                type="text"
                value={partnerNameInput}
                onValueChange={setPartnerNameInput}
                placeholder="e.g. Sam"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
              />
            </Field>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <Field className="flex-1 min-w-[180px]">
              <FieldLabel className="text-xs text-[var(--text-muted)]">
                Partner&apos;s Email
              </FieldLabel>
              <Input
                type="email"
                value={partnerEmailInput}
                onValueChange={setPartnerEmailInput}
                placeholder="partner@email.com"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
              />
            </Field>
            <Button
              type="button"
              onClick={handleCopyInviteLink}
              className="btn-auto h-8 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-semibold text-xs text-[var(--brand-primary)] hover:border-[var(--brand-primary)] flex items-center gap-1 shrink-0"
              title="Copy an invite link that pre-fills your email for your partner"
            >
              <Link2 className="size-3.5" aria-hidden="true" />
              <span>{inviteCopied ? 'Copied!' : 'Copy Invite Link'}</span>
            </Button>
            <Button
              type="submit"
              className="btn-auto h-8 px-3 py-1 rounded-lg bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] font-semibold text-xs border-0 shrink-0"
            >
              Save Household
            </Button>
          </div>
        </form>

        <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Shared / Joint Accounts ({sharedCount} of {topAccounts.length})
            </div>
            <span className="text-xs text-[var(--text-muted)]">
              Select accounts to share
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
              const isPartnerAcc = isPartnerOwned(acc, profile.userId);
              const ownerLabel =
                profile.partnerName && profile.partnerName !== 'Partner'
                  ? profile.partnerName
                  : acc.ownerEmail?.split('@')[0] || 'Partner';
              const shared = Boolean(acc.isShared) || isPartnerAcc;
              return (
                <div
                  key={acc.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--text-primary)] truncate">
                      {acc.name}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] tabular-nums">
                      Spendable: {formatCurrency(disp, displayCurrency)}
                    </div>
                  </div>
                  {isPartnerAcc ? (
                    <span
                      className="px-2.5 py-1 rounded-full text-xs font-semibold flex items-center gap-1 bg-sky-500/15 text-sky-700 dark:text-sky-400 border border-sky-500/30 shrink-0"
                      title={`Owned by ${acc.ownerEmail || ownerLabel}`}
                    >
                      <Users className="size-3" />
                      <span>Shared by {ownerLabel}</span>
                    </span>
                  ) : (
                    <Button
                      type="button"
                      onClick={() => handleToggleAccountShare(acc)}
                      className={cn(
                        'btn-auto h-auto px-2.5 py-1 rounded-full text-xs font-semibold flex items-center gap-1 shrink-0 border',
                        shared
                          ? 'bg-[var(--brand-tint)] text-[var(--brand-primary)] border-[var(--brand-primary)]/30'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border-[var(--border-subtle)]'
                      )}
                    >
                      <Users className="size-3" aria-hidden="true" />
                      <span>{shared ? 'Shared' : 'Personal'}</span>
                      <span className="sr-only"> {acc.name}</span>
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2.5">
          <Field className="flex-row! items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Cloud className="size-4 text-[var(--brand-primary)] shrink-0" />
              <div>
                <FieldLabel className="text-xs font-semibold text-[var(--text-primary)] block">
                  Automatic Background Sync
                </FieldLabel>
                <div className="text-xs text-[var(--text-muted)]">
                  Syncs new entries right after you log or edit
                </div>
              </div>
            </div>
            <Switch
              checked={profile.autoSyncEnabled}
              onCheckedChange={(next) => void handleToggleAutoSync(next)}
            >
              <SwitchThumb />
            </Switch>
          </Field>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
            <span className="text-[var(--text-muted)]">
              {lastSyncIso
                ? `Last synced ${format(parseISO(lastSyncIso), 'MMM d, h:mm a')}`
                : 'Not synced to cloud yet'}
            </span>
            <Button
              type="button"
              disabled={busy || !hasCreds}
              onClick={handleSyncNow}
              className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] font-semibold text-xs flex items-center gap-1.5 border-0 disabled:opacity-40"
            >
              <RefreshCw
                className={cn('size-3.5', busy && 'animate-spin')}
                aria-hidden="true"
              />
              <span>Sync Partner Data</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
