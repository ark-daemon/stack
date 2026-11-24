# Stakd — Design System & Implementation Reference

> Built from actual CSS custom properties (`src/index.css`), UI primitives (`shadcn/ui` + `@ui-sdk/react`), and Cash Captain-inspired workspace architecture (`src/App.tsx`).

---

## 1. Visual Direction & Palette

**Theme Identity:** **Calm Dusty Iris & Warm Stone Off-White** (eye-comfortable warm alabaster stone canvas `#F5F4F8` + crisp soft white hairline cards `#FDFDFE` + misty lavender navigation accents `#ECE9F5` + low-glare dusty iris CTAs `#6B5B95` at 24% saturation — zero harsh neon glare or heavy dark-purple walls), paired with **Purple Night** dark mode (`Theme Mode` controlled inside Settings).

### Light Mode Tokens (`:root`)
| Token | Value | Purpose |
| --- | --- | --- |
| `--bg-base` | `#F5F4F8` | App canvas background |
| `--bg-surface` | `#FDFDFE` | Card, sidebar, popover, and sheet background |
| `--bg-elevated` | `#EFEDF4` | Nested stat wells, subtle inputs, hover wells |
| `--surface-container` | `#EAE7F2` | Hover/container misty-lavender surface |
| `--brand-tint` | `#ECE9F5` | Active sidebar nav pill & active dock item fill |
| `--brand-primary` | `#6B5B95` | Low-glare dusty iris CTA buttons (`+ New Transaction`, `Save`, AA `>= 5.8:1` white text) |
| `--brand-primary-hover` | `#594982` | Hover CTAs & active nav muted plum ink |
| `--brand-soft` | `#8B7DB0` | Soft wisteria sparklines & category highlights |
| `--text-primary` | `#221F2E` | Softened headings & primary monetary values |
| `--text-secondary` | `#544F66` | Nav items, labels, secondary body |
| `--text-muted` | `#746E85` | Subtitles, timestamps, axes |
| `--border-subtle` | `rgba(34, 31, 46, 0.085)` | Quiet single-layer hairline card & divider borders |
| `--income-emerald` | `#247A5C` | Softened sage income / positive cashflow numbers |
| `--debt-rose` | `#B64652` | Softened coral outflows, OLA debt & deficits |

### Dark Mode Tokens (`.dark`)
| Token | Value | Purpose |
| --- | --- | --- |
| `--bg-base` | `#0F0D18` | Obsidian-violet canvas |
| `--bg-surface` | `#171424` | Elevated dark card & rail |
| `--bg-elevated` | `#201B32` | Subtle input / row surface |
| `--brand-primary` | `#A78BFA` | Soft lavender highlight (`--ui-primary: #8B5CF6`) |
| `--brand-tint` | `rgba(167, 139, 250, 0.16)` | Selected nav pill & chip tint |

---

## 2. Typography & Numerical Hierarchy

- **Font Family:** Zero-latency local system UI stack (`--ui-font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`) for instant first paint and offline PWA reliability.
- **Monospace:** `--ui-font-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace`.
- **Financial Precision:** `tabular-nums` applied on every currency readout, balance row, reconciliation preview, progress counter, and date delta.
- **No Fake Kickers:** Headings lead directly (`Morning / Afternoon / Evening, {name}`, `Categories`, `Goals`, `Insights`, `Settings & Preferences`) without uppercase eyebrow clutter.

---

## 3. UI Component Hierarchy

1. **Standard Primitives (`shadcn/ui`)**:
   - `Button`, `Card`, `Dialog`, `DropdownMenu`, `Input`, `Badge`, `Sonner` (`src/components/ui/*`).
2. **Interactive & Agent-Ready Controls (`@ui-sdk/react`)**:
   - Navigation Tabs (`Workspace navigation` `TabsList`, `TabsTab`, `TabsPanel`)
   - Native decimal `NumberInput` (`inputMode="decimal"`, keyboard-first, zero fake software numpad)
   - `Select` (Primary Currency selector, Transaction Currency selector, Category Group picker, Insights account filter)
   - `Collapsible` (Category groups accordion, Account pockets/holdings drawers)
   - `Progress` (Goal progress bars), `Switch`, `AlertDialog` (`data-agent-confirm` destructive reset protection), `FileInput`.
3. **Domain Features Integrated Cleanly**:
   - **Left Sidebar (`lg:flex w-64`)**: Brand (`sd stakd`), top `+ New Transaction` violet pill CTA, quiet 11-item rail ending in `Settings`, bottom profile card (`userName` + partner status + `Open settings`). Zero persistent desktop utility header bar.
   - **Settings (`src/components/SettingsPanel.tsx`)**: Holds **Theme Mode** (`Light | Dark`) and **Primary Currency** (`17` ISO + crypto currencies: `PHP`, `SGD`, `USD`, `USDT`, `JPY`, `EUR`, `GBP`, `KRW`, `THB`, `VND`, `MYR`, `HKD`, `TWD`, `AUD`, `CAD`, `CNY`, `IDR`), live FX snapshot, Gemini AI toggle, Supabase partner sync, JSON/CSV backups, and balance reset.
   - **Multi-Currency Entry (`src/components/ManualEntryModal.tsx`)**: Travel-friendly currency selector next to amount box with live converted debit/credit preview against account currency (`SGD` on `PHP` bank account, etc.).
   - **Hierarchical Categories (`src/components/CategoriesRulesView.tsx`)**: User-managed Category Groups (`Income`, `Essentials`, `Food & Drinks`, `Transportation`, `Entertainment`, `Shopping`, `Health & Wellness`, `Loans & Wealth` + custom groups) with searchable `EmojiPickerPopoverField` and 36-swatch 4x9 color palette.
   - **Goals (`src/components/GoalsView.tsx`)**: Dedicated `Active | Completed | Archived` tabs, `Goals glossary` modal, crisp geometric empty state, 2-step `Create a goal` wizard (`Just mine | Ours`, `Budget toward this goal | Save from accounts`), Contribute/Withdraw, and multi-currency tracking.
   - **Account Reconciliation (`src/components/AccountCard.tsx`, `src/domain/ledger.ts`)**: `Reconcile` balance dialog previewing adjustment delta and recording atomic `'Balance Reconciliation'` (`Reconciliation`) transactions.
   - **Insights (`src/components/InsightsAnalyticsView.tsx`)**: 8-card 2-column Cash Captain analytics grid (`Spending Over Time`, `Category Breakdown`, `Top Merchants`, `Income vs Expenses`, `Net Cash Flow`, `Savings Rate`, `Upcoming Recurring`, `Tag Leaderboard`).
