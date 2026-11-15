# Stack — Handoff & Project Summary

Stack is a production-ready, local-first, zero-cost Personal Finance & Net Worth Progressive Web App (PWA) built specifically for Philippine wallets, banks, cash, crypto, and stock portfolios.

---

## What Was Built

### 1. Technology Architecture
- **Framework**: React 19 + TypeScript + Vite + Tailwind CSS v4.
- **Offline Storage**: Dexie.js (`dexie` + `dexie-react-hooks`) for zero-latency, private IndexedDB storage.
- **Deep Ledger Module**: `src/domain/ledger.ts` encapsulates atomic multi-account balance invariants, reversible deletion, and pocket transfers behind a 3-method interface (`recordTransaction`, `reverseTransaction`, `movePocketFunds`), decoupling business rules from demo seed data (`src/db/seed.ts`).
- **Deep Portfolio Valuation Module**: `src/domain/portfolio.ts` provides pure, deterministic multi-currency financial evaluation (`evaluatePortfolio`) computing Net Worth, account valuations, pocket goals, and monthly cashflows in a single pass, plus `evaluateKinsenasPlanner` for 15th/month-end payday cashflow forecasting (`src/components/KinsenasPlannerCard.tsx`).
- **Deep Account Management Module**: `src/domain/accounts.ts` concentrates account spendable balance mutations, pocket creation/atomic refund deletion invariants, and live asset holdings synchronisation behind a focused domain interface, decoupling views from database schemas.
- **Deep Quick-Entry Intake Module**: `src/domain/quickEntry.ts` collapses the hybrid ingestion tier cascade (0ms local regex, optional Gemini 1.5 Flash AI fallback, and atomic ledger dispatch) behind a unified intake seam (`previewQuickEntry`, `executeQuickEntry`).
- **Deep OLA & Loan Tracker Module**: `src/domain/loans.ts` manages Philippine online lending app (OLA) and installment plans across 13 preset apps (GLoan, GGives, GCredit, Maya Credit / Loan, SPayLater, SLoan, Billease, Tala, Home Credit, Atome, JuanHand, LazPayLater, Custom OLA) via `createOlaLoan`, `payOlaInstallment`, `deleteOlaLoan`, `computeOlaLoanMetrics`, and `rankOlaLoansForPayoff` (highest-fee payoff priority helper), deducting active OLA debt from net worth.
- **PWA Capabilities**: `vite-plugin-pwa` with auto-updating Service Worker, cache strategies for Forex (`open.er-api.com`) and Binance prices (`api.binance.com`), and Web App Manifest (`/pwa-192x192.png`, `/pwa-512x512.png`).
- **Icons & Dates**: Lucide React + `date-fns`.
- **Cloud Sync & Partner Sharing (Optional)**: `@supabase/supabase-js` disabled by default; activated via Settings or Partner Sharing (`src/components/PartnerAuthModal.tsx`). Supports Email + Password Supabase authentication, Personal (Private) vs. Joint/Shared accounts (`toggleAccountShared`), `by [Name]` transaction attribution, debounced background auto-sync (`scheduleBackgroundAutoSync`), and full 7-table two-way sync (`accounts`, `transactions`, `budgets`, `recurring`, `crypto_holdings`, `stock_holdings`, `loans`) with a 1-click copyable `SUPABASE_SETUP_SQL` script.

### 2. Design System & Aesthetics (Raycast / Linear Fintech Vibe)
- **Dark Mode (Default)**: Deep Midnight Slate (`#0B0F17`), Cards (`#111827`), Borders (`#1E293B`), Electric Indigo (`#6366F1`) & Ice Cyan (`#38BDF8`).
- **Light Mode**: Clean Ceramic Gray (`#F8FAFC`), Cards (`#FFFFFF`), Borders (`#E2E8F0`).
- **Data Scanning**: `tabular-nums` on all figures, responsive tap animations (`active:scale-[0.98]`), iOS safe area padding (`viewport-fit=cover`).

### 3. Philippine Bank, Wallet & Asset Cards
All 9 preset cards feature authentic brand gradients, subtle borders, and logo assets in `/public/logos/`:
1. **GoTyme Bank** (`from-[#002B30] to-[#004D54]`, `#00D09C` accent)
2. **Maya** (`from-[#0B1015] to-[#15202B]`, `#00FF77` accent)
3. **GCash** (`from-[#003EA8] to-[#005CE6]`, `#38BDF8` accent)
4. **SeaBank** (`from-[#3D1400] to-[#6E2600]`, `#FF5B00` accent)
5. **BPI** (`from-[#2A0808] to-[#4D0D0D]`, `#EF4444` accent)
6. **UnionBank** (`from-[#1F1610] to-[#3B2516]`, `#F97316` accent)
7. **Physical Cash** (`from-[#1E293B] to-[#334155]`, `#94A3B8` accent)
8. **Crypto Portfolio** (`from-[#261E05] to-[#42340A]`, `#FBBF24` accent) with live Binance REST tickers for BTC, ETH, SOL.
9. **Stock Equities** (`from-[#062419] to-[#0D3D2B]`, `#34D399` accent) for PSE & GoTrade holdings with shares and cost basis.

#### Nested Savings Pockets Support
- Pockets (like GoTyme "Emergency Fund" and "Siargao & Japan Stash") calculate into the parent bank's total balance while tracking independent target goals and progress meters.
- Includes inline transfer controls to move funds between Spendable Balance and Pockets.

### 4. Multi-Currency & Live Market Feeds (Zero Cost)
- **Base Display Currency Switcher**: Instant recalculation across `PHP ₱`, `USD $`, and `USDT ₮`.
- **Forex Engine**: Auto-fetches live USD/PHP conversion rates (`https://open.er-api.com/v6/latest/USD`) and caches in IndexedDB / LocalStorage for 6 hours.
- **Crypto Engine**: Fetches real-time USD prices via Binance's public REST ticker with 5-minute caching.

### 5. Hybrid Three-Tier Quick-Entry Engine
- **Tier 1 (Instant 0ms Regex)**: Real-time visual preview pill strip as you type:
  - Expenses: `150 lunch gcash`, `450 grab gotyme`
  - Internal Transfers: `transfer 1000 bpi to gotyme`, `bpi to gcash 500`
  - Income: `salary 35000 bpi`
  - Global `/` keyboard shortcut to focus.
- **Tier 2 (Free Gemini 1.5 Flash AI)**: Optional fallback when enabled in Settings with a free Google AI Studio key.
- **Tier 3 (Tactile Numpad Modal)**: Accessible via the calculator icon or mobile `+` floating action button.

### 6. Responsive Layouts
- **Desktop (≥1024px)**: 3-column layout (Left: Master Net Worth + Stacked Bank Cards; Center: Sticky Quick-Entry + Chronological Ledger Feed; Right: SVG Donut Chart + Category Budgets + Recurring Bills).
- **Mobile (<1024px)**: Horizontal bank card carousel, mobile dock (`[Dashboard]`, `[Ledger]`, `[Budgets]`, `[Settings]`), and floating `+` button.

### 7. Backup & Export
- "Export to CSV": Generates `stack_transactions_export.csv`.
- "Export JSON Backup": Full single-file database snapshot.
- "Import JSON Backup": Restores or merges database snapshots.
- "Reset to ₱0.00" / "Restore Demo Data" one-tap controls.

---

## How to Run Locally

```bash
# 1. Start development server
npm run dev

# 2. Build for production
npm run build

# 3. Preview production PWA build
npm run preview
```

## How to Deploy Free (Vercel / Netlify)

1. Push this repository to GitHub:
   ```bash
   git remote add origin https://github.com/<your-username>/stack.git
   git push -u origin master
   ```
2. Connect your repo in [Vercel](https://vercel.com/) or [Netlify](https://netlify.com/) and click Deploy (framework preset: Vite).
3. Open the deployed URL:
   - On **iPhone / Safari**: Tap **Share > Add to Home Screen**.
   - On **Android / Chrome**: Tap **Install Stack**.
   - On **Mac / Windows / Chrome / Edge**: Click the install icon in the address bar to run as a desktop app.
