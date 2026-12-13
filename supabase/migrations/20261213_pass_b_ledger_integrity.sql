-- ============================================================================
-- stakd — Pass B: Real-Money Ledger Integrity, Stored-Value Wallets & Historical FX
-- Idempotent migration: safe to run multiple times in Supabase SQL Editor.
--
-- Note: Accounts and Transactions are stored as JSONB inside `public.user_records`
-- and `public.space_records`, so the new optional fields persist automatically
-- without breaking older clients:
--   Account:     excludeFromSafeToSpend (boolean), archived (boolean), archivedAt (text)
--   Transaction: isBalanceAdjustment (boolean), fxRateAtTx (number),
--                baseCurrencyAtTx (text), baseAmountSnapshot (number),
--                fxRateSource ('live' | 'manual' | 'implied')
-- ============================================================================

-- Index archived flag on user accounts for fast filtering when needed
create index if not exists idx_user_records_accounts_archived
  on public.user_records (owner_id, ((data ->> 'archived')::boolean))
  where collection = 'accounts';

-- Index balance adjustments on user transactions for fast analytics filtering
create index if not exists idx_user_records_tx_balance_adj
  on public.user_records (owner_id, ((data ->> 'isBalanceAdjustment')::boolean))
  where collection = 'transactions';

-- Index balance adjustments on shared space transactions
create index if not exists idx_space_records_tx_balance_adj
  on public.space_records (space_id, ((data ->> 'isBalanceAdjustment')::boolean))
  where collection = 'transactions';
