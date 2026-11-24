# stakd

stakd is a local-first personal finance and net worth tracker built for Philippine bank accounts, digital wallets, cash, crypto, and stock portfolios.

## Language

**Net Worth**:
The total combined value of all Accounts and Pockets converted into the active Base Display Currency.
_Avoid_: Total balance, overall wealth

**Base Display Currency**:
The currency selected in the header (`PHP`, `USD`, or `USDT`) used to display Net Worth and dashboard totals.
_Avoid_: Default currency, home currency

**Account**:
A top-level financial container where money or assets are held, such as a Philippine bank (GoTyme, BPI), e-wallet (GCash, Maya), physical cash, crypto portfolio, or stock brokerage.
_Avoid_: Wallet, bucket, source

**Spendable Balance**:
The main liquid balance in a parent bank Account, excluding funds set aside inside its nested Pockets.
_Avoid_: Raw balance, base balance

**Pocket**:
A sub-account nested inside a parent bank Account with its own separate balance and target goal amount; its balance adds to the parent Account's Spendable Balance to form the bank's total balance.
_Avoid_: Stash, vault, sub-wallet

**Target Goal**:
The desired savings amount for a Pocket used to calculate its completion percentage on the progress bar.
_Avoid_: Cap, quota

**Transaction**:
A single recorded movement of money: an **Expense** (money spent), an **Income** (money earned), or an **Internal Transfer** (money moved between two Accounts or Pockets).
_Avoid_: Entry, log, record

**Internal Transfer**:
A movement of funds from one Account or Pocket to another that shifts balances without counting as spending or income.
_Avoid_: Account swap, self-payment

**Ledger**:
The chronological feed of all Transactions grouped by date with running daily totals.
_Avoid_: History, statement, logbook

**Category Budget**:
A monthly spending limit assigned to a specific expense category (such as Food & Dining or Transportation).
_Avoid_: Spending cap, allowance

**Recurring Bill**:
A scheduled weekly or monthly payment obligation linked to an Account and category that can be marked as paid when due.
_Avoid_: Subscription, auto-debit

**Holding**:
An individual crypto token (such as BTC, ETH, or SOL) or stock position (shares and market price) whose live value automatically rolls up into its parent Crypto or Stock Account total.
_Avoid_: Coin, ticker, asset item

**Household**:
A pair of mutually confirmed user profiles that share designated joint Accounts while keeping personal Accounts, Category Budgets, Recurring Bills, Holdings, and Loans private.
_Avoid_: Group, family, workspace

**Partner**:
The second person linked to your Household whose confirmed shared Accounts appear read-only for sharing switches while allowing joint Ledger spending.
_Avoid_: Co-owner, member, spouse

**Sync Outbox**:
The durable local queue of deleted rows and changed data staged on-device until optional cloud synchronization runs.
_Avoid_: Cache queue, sync buffer, log

**Backup Snapshot**:
A portable JSON or CSV snapshot of local Accounts, Transactions, Category Budgets, Recurring Bills, Holdings, and Loans exported or restored on demand.
_Avoid_: Dump, archive, export file
