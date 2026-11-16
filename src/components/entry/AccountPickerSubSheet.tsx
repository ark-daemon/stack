import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Search,
  Users,
  Wallet,
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Account } from '../../db';
import { isPartnerOwnedId } from '../../services/sync';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Input } from '../ui/input';
import { cn, formatCurrency } from '../../lib/utils';

interface AccountPickerSubSheetProps {
  isOpen: boolean;
  title?: string;
  accounts: Account[];
  selectedAccountId: string;
  excludeAccountId?: string;
  onSelect: (accountId: string) => void;
  onClose: () => void;
}

export const AccountPickerSubSheet: React.FC<AccountPickerSubSheetProps> = ({
  isOpen,
  title = 'Accounts',
  accounts,
  selectedAccountId,
  excludeAccountId,
  onSelect,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const partnerNameSetting = useLiveQuery(() => db.settings.get('partner_name'))
    ?.value as string | undefined;

  useEffect(() => {
    if (isOpen) {
      setSearch('');
    }
  }, [isOpen]);

  const { sharedAccounts, personalAccounts } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const visible = accounts.filter((acc) => {
      if (excludeAccountId && acc.id === excludeAccountId) return false;
      if (q && !acc.name.toLowerCase().includes(q)) return false;
      return true;
    });

    return {
      sharedAccounts: visible.filter(
        (a) => Boolean(a.isShared) || isPartnerOwnedId(a.id)
      ),
      personalAccounts: visible.filter(
        (a) => !a.isShared && !isPartnerOwnedId(a.id)
      ),
    };
  }, [accounts, excludeAccountId, search]);

  const renderAccountRow = (acc: Account) => {
    const active = acc.id === selectedAccountId;
    const isPartnerAcc = isPartnerOwnedId(acc.id);
    const ownerLabel = isPartnerAcc
      ? (partnerNameSetting && partnerNameSetting !== 'Partner'
          ? partnerNameSetting
          : undefined) ||
        acc.ownerEmail?.split('@')[0] ||
        'Partner'
      : null;
    return (
      <Button
        key={acc.id}
        type="button"
        variant="ghost"
        onClick={() => {
          onSelect(acc.id);
          onClose();
        }}
        className={cn(
          'w-full h-auto min-h-[48px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-left font-normal',
          active
            ? 'bg-accent border-primary/40 text-foreground hover:bg-accent'
            : 'bg-muted/60 hover:bg-muted border-border/70 text-foreground'
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="size-7 rounded-lg flex items-center justify-center shrink-0 text-white shadow-2xs"
            style={{
              background:
                acc.accentColor || (acc.isShared ? '#0284C7' : '#234E68'),
            }}
          >
            {acc.isShared ? (
              <Users className="size-3.5" />
            ) : (
              <Wallet className="size-3.5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold truncate">
              {acc.isPocket ? `↳ ${acc.name}` : acc.name}
            </div>
            <div className="text-[11px] text-muted-foreground tabular-nums truncate">
              {formatCurrency(acc.balance, acc.currency)}
              {ownerLabel ? ` · Shared by ${ownerLabel}` : ''}
            </div>
          </div>
        </div>

        {active && (
          <span className="size-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
            <Check className="size-3 stroke-[2.75]" />
          </span>
        )}
      </Button>
    );
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md max-h-[82dvh] flex flex-col p-0 gap-0 rounded-2xl overflow-hidden bg-card border-border">
        <DialogHeader className="px-5 py-3.5 border-b border-border shrink-0">
          <DialogTitle className="text-base font-bold text-center">
            {title}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Select an account for this transaction
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-4">
          {sharedAccounts.length > 0 && (
            <div className="space-y-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setCollapsed((p) => ({ ...p, shared: !p.shared }))
                }
                className="w-full justify-between text-[11px] font-semibold tracking-wider text-muted-foreground px-1 h-7"
              >
                <span>SHARED</span>
                {collapsed.shared && !search.trim() ? (
                  <ChevronDown className="size-3.5" />
                ) : (
                  <ChevronUp className="size-3.5" />
                )}
              </Button>
              {(!collapsed.shared || search.trim()) && (
                <div className="flex flex-col gap-1.5">
                  {sharedAccounts.map(renderAccountRow)}
                </div>
              )}
            </div>
          )}

          {personalAccounts.length > 0 && (
            <div className="space-y-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setCollapsed((p) => ({ ...p, personal: !p.personal }))
                }
                className="w-full justify-between text-[11px] font-semibold tracking-wider text-muted-foreground px-1 h-7"
              >
                <span>MY ACCOUNTS</span>
                {collapsed.personal && !search.trim() ? (
                  <ChevronDown className="size-3.5" />
                ) : (
                  <ChevronUp className="size-3.5" />
                )}
              </Button>
              {(!collapsed.personal || search.trim()) && (
                <div className="flex flex-col gap-1.5">
                  {personalAccounts.map(renderAccountRow)}
                </div>
              )}
            </div>
          )}

          {sharedAccounts.length === 0 && personalAccounts.length === 0 && (
            <div className="py-8 text-center text-xs text-muted-foreground">
              No matching accounts found.
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-border bg-card shrink-0">
          <div className="relative flex items-center">
            <Search className="size-4 text-muted-foreground absolute left-3 pointer-events-none" />
            <Input
              type="search"
              aria-label="Search accounts"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search accounts"
              className="pl-9 rounded-full bg-muted border-border"
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
