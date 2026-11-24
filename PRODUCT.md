# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Individuals and couples tracking everyday spending, monthly budgets, cashflow, and personal wealth across desktop and mobile browsers — from simple daily budgeters who only want transactions and accounts, to multi-asset trackers managing Philippine e-wallets/banks, Kinsenas pay cycles, foreign currency travel spending, stocks, crypto, forex positions, insurance policies, credit cards, and loans.

## Product Purpose

Stakd is an offline-first, all-in-one personal budget and portfolio tracker that stays simple by default: every user gets effortless daily transaction logging and budgeting, while specialized wealth and liability modules unlock cleanly only when the user chooses to track them.

## Positioning

Local-first speed, zero-subscription privacy, and progressive modularity: transactions run offline via IndexedDB with instant zero-latency Quick Entry text parsing, foreign currency entries reconcile accurately against native account balances, and advanced modules (Stocks, Crypto, Forex, Insurance, Credit Cards, Loans, Goals, Shared Household) remain tucked behind a quiet `+ Track more` picker until the user adds their first item.

## Operating Context

Daily desktop and mobile PWA usage: logging daily transactions with Quick Entry (`"150 lunch gcash"`) or keyboard decimal input, reviewing monthly category budgets and Kinsenas payday readiness, reconciling balances, paying credit card bills or loans on time, tracking insurance premiums/renewals, and checking stock, crypto, or forex positions in a single unified net worth view.

## Capabilities and Constraints

- **Core (Always On)**: Overview, Daily Transactions (`Ledger` + Quick Entry natural text parser + multi-currency travel spending), Monthly Budgets (plus optional Kinsenas Payday Planner), Core Cash/Bank/E-wallet Accounts (including Philippine bank presets like GCash, Maya, GoTyme, SeaBank, BPI, UnionBank), Categories, Insights, and Settings.
- **Progressive Optional Modules (Activated on Demand via `+ Track more` or Settings)**:
  - **Stocks**: PSE & US equities with shares, avg cost, live/manual price, and P&L.
  - **Crypto**: Spot/cold wallet holdings with live Binance pricing and cost basis.
  - **Forex**: Dedicated currency positions / FX reserves with entry rate, current FX rate, and unrealized gain/loss.
  - **Insurance**: Policies (Life, Health/HMO, Auto, Property, Travel), provider, coverage amount, premium, billing cycle, and renewal due date.
  - **Credit Cards**: Credit limit, current statement balance, utilization %, statement date, due date, and payment logging.
  - **Loans**: OLA & installment loans (GLoan, SPayLater, Billease, etc.) with payoff priority and installment payment recording.
  - **Savings Goals & Shared Household**: Standalone/linked goals (`Just mine / Ours`) and optional Supabase partner sync with privacy isolation.
- **Calm Home Rule**: Even when a user activates every module, Home remains calm, scannable, and focused on Net Worth, Monthly Cashflow, Urgent Dues (credit cards/loans/insurance renewals), and Recent Transactions — detailed tables live inside each active module view.
- **Storage & Engineering Constraints**: Local-first IndexedDB (`Dexie`) with JSON/CSV backup & restore, strict confirmation gates on destructive resets, `shadcn/ui` primitives first, `@ui-sdk` (`@ui-sdk/react`) with strict `createAgent` compatibility (`__UI_SDK_STRICT__ = true`), and native keyboard decimal input (no software numpad).
- **Primary Display Currency & Theme**: Configurable inside Settings alongside FX rates, AI receipt/text parsing, and optional Supabase sync.

## Brand Commitments

- Brand name: `stakd`.
- Visual direction: Open for fresh redesign (replacing prior Light Purple & White / Cash Captain visual world per user request).

## Product Principles

1. Progressive simplicity: never force unused portfolio, credit, loan, or insurance clutter onto budget-focused users.
2. Clarity first: every balance, FX conversion, credit utilization, loan payoff, and insurance renewal is transparent and exact.
3. Frictionless input: support natural Quick Entry phrases and real OS/PC keyboards without multi-step walls.
4. Calm mastery: keep the main workspace quiet and scannable even when all wealth and debt modules are active.
