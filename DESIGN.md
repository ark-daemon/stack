# Stakd Design System Specification (`DESIGN.md`)

Stakd is a calm, local-first personal and shared finance PWA built on a **Cool Soft + Soft Lilac** visual identity with a **Matte Near-Black Dark Mode**. Every color, surface, spacing, typography, and interactive rule below uses exact numeric values wired to CSS custom properties in `src/index.css`.

---

## 1. 10-Step Soft Lilac Brand Scale

Soft Lilac is Stakd's permanent brand color. Surfaces remain ~90% lilac-tinted neutral so Soft Lilac stays an intentional ~10% interactive accent.

| Token | Hex | Primary Role |
|---|---|---|
| `--brand-50` | `#F8F7FC` | Light Mode page canvas & subtle input fill |
| `--brand-100` | `#F2F0FE` | Light Mode recessed tracks, active filter pill tint, secondary surface |
| `--brand-200` | `#EAE6FF` | Light Mode hero top stop, card action fill, tag surface |
| `--brand-300` | `#D5CFFF` | Light Mode primary CTA fill (`+ Log Entry`, `Save`) |
| `--brand-400` | `#C2B8FF` | Light Mode primary CTA hover fill |
| `--brand-500` | `#9B87F5` | Core brand lilac (Dark Mode desaturated tint: `#9687E2`) |
| `--brand-600` | `#6355D8` | Progress tracks, active toggles, focus ring base |
| `--brand-700` | `#5343C0` | Light Mode interactive links & active icons (`6.8:1` on `#FFFFFF`) |
| `--brand-800` | `#4032A6` | Light Mode hover links & deep violet hero accents (`9.1:1` on `#FFFFFF`) |
| `--brand-900` | `#2B2166` | Primary CTA ink on `#D5CFFF` (`9.8:1` contrast) |

---

## 2. Semantic Surface, Border, Text & Shadow Tokens

Neutral greys are tinted subtly toward Stakd's cool lilac hue. Pure `#000000` backgrounds and sterile untinted greys are prohibited.

| Semantic Token | Light Mode | Dark Mode | Notes / Contrast |
|---|---|---|---|
| `--surface-canvas` | `#F8F7FC` | `#0B0B0F` | Full-viewport app background |
| `--surface-card` | `#FFFFFF` | `#13131A` | Standard cards, lists, sheets |
| `--surface-elevated` | `#FFFFFF` | `#1B1B24` | Popovers, menus, elevated panels |
| `--surface-recessed` | `#F2F0FE` | `#0F0F15` | Segmented control tracks, wells |
| `--surface-input` | `#F8F7FC` | `#171720` | Text/numeric inputs & selects |
| `--border-subtle` | `rgba(23, 21, 46, 0.08)` | `rgba(213, 207, 255, 0.09)` | Default 1px card/control border |
| `--border-strong` | `rgba(23, 21, 46, 0.14)` | `rgba(213, 207, 255, 0.15)` | Hover/active dividers |
| `--text-primary` | `#1E1D26` | `#F4F3FA` | `15.6:1` Light / `16.9:1` Dark |
| `--text-secondary` | `#5B586B` | `#B4B1C4` | `6.7:1` Light / `8.8:1` Dark |
| `--text-muted` | `#686578` | `#9895A8` | `5.4:1` Light / `6.3:1` Dark (`>= 4.5:1`) |
| `--accent-interactive` | `#D5CFFF` | `#D1CBFA` | Primary button fill (`9.8:1` / `10.9:1` with ink) |
| `--accent-hover` | `#C2B8FF` | `#C0B8F5` | Gated behind `@media (hover: hover)` |
| `--accent-pressed` | `#B3A6FF` | `#AFA5ED` | Active pointer-down fill (`scale(0.97)`, `100ms`) |
| `--focus-ring` | `rgba(99, 85, 216, 0.36)` | `rgba(201, 191, 250, 0.45)` | `0 0 0 2px var(--focus-ring)` on `:focus-visible` |
| `--shadow-card` | `0 1px 2px rgba(23, 21, 46, 0.05), 0 2px 8px -4px rgba(43, 33, 102, 0.05)` | `none` | Lilac-tinted neutral elevation |
| `--shadow-hover` | `0 4px 12px -4px rgba(43, 33, 102, 0.10), 0 1px 3px rgba(23, 21, 46, 0.06)` | `0 4px 14px -4px rgba(6, 5, 14, 0.52)` | Interactive cards only |
| `--shadow-elevated` | `0 24px 64px -16px rgba(27, 21, 58, 0.22), 0 6px 20px -6px rgba(27, 21, 58, 0.09)` | `0 28px 72px -14px rgba(5, 4, 12, 0.76), 0 8px 24px -8px rgba(5, 4, 12, 0.52)` | Sheets, modals, popovers |

### Overview Hero Card (Dark Mode Special Surface)
- Scoped exclusively to `.dark .surface-hero-overview`: matte lilac-slate `#1B182B`, border `1px solid rgba(213, 207, 255, 0.16)`, top inner hairline `inset 0 1px 0 rgba(255, 255, 255, 0.08)`, primary ink `#F8F7FD`, muted cents `#A49DC4` (`6.4:1`).
- All other Dark Mode KPI/hero cards (`.dark .surface-hero`) stay on `--surface-card` (`#13131A`) with `1px solid rgba(201, 191, 250, 0.20)`.

---

## 3. Cashflow Colors & Status Semantic Tokens

Users choose between two harmonized cashflow pairs in **Settings -> Personal -> Cashflow Colors** (`src/lib/cashflowPalette.ts`). Normal everyday expenses in lists render in neutral `--text-primary`, reserving danger coral for debt, over-budget alerts, and destructive actions.

| Role | Blue & Coral (Default) Light | Blue & Coral (Default) Dark | Teal & Coral (Alternate) Light | Teal & Coral (Alternate) Dark |
|---|---|---|---|---|
| `--status-positive` (`--cf-pos`) | `#2563EB` | `#60A5FA` | `#0F766E` | `#2DD4BF` |
| `--cf-pos-soft` | `#EFF6FF` | `#13223A` | `#E6F7F5` | `#102A29` |
| `--status-warning` (`--cf-warn`) | `#D97706` | `#F59E0B` | `#D97706` | `#F59E0B` |
| `--cf-warn-soft` | `#FEF3C7` | `#31230E` | `#FEF3C7` | `#31230E` |
| `--status-danger` (`--cf-neg`) | `#DC4C4C` | `#FB7185` | `#DC4C4C` | `#FB7185` |
| `--cf-neg-soft` | `#FEF2F2` | `#351822` | `#FEF2F2` | `#351822` |

### Non-Color Cues Required Everywhere
- **Signed amounts:** Explicit `+` / `−` prefixes; delta pills include `↗` / `↘`.
- **Activity Cashflow Calendar pace markers:** Hollow circle (`Under avg`), filled circle (`Near avg`), 45° rotated diamond (`Over avg`), matched in the footer legend.
- **Form validation errors (`InlineFormError`):** Every validation error pairs `1px` coral border + soft danger surface + `AlertCircle` icon (`16px`) + `role="alert"` inline message (`#A62938` Light / `#FDA4AF` Dark).

---

## 4. Typography & Numeric Precision

- **Display headings only (`h1`, `h2`, `h3`, `.font-display`):** `Lexend Variable` (self-hosted), weights `500` (`h1`, `h3`) and `600` (`h2`), tracking `-0.02em`. No `700+` bolds on headings.
- **Body, UI controls & all currency numbers (`--font-sans`, `--font-numeric`):** `Figtree Variable` (self-hosted), weights `400` (body/labels), `500` (controls/rows), `600` (hero totals).
- **Currency formatting (`MoneyText` / `LiveMoney`):**
  - Always `font-variant-numeric: tabular-nums`.
  - Hero totals: `letter-spacing: -0.025em`.
  - Currency glyph (`₱`, `$`, `¥`): `font-weight: 400`, `opacity: 0.78`, `font-size: 0.92em`.
  - Fractional cents (`.00`): `opacity: 0.64` on primary KPI/hero amounts (ensuring `>= 4.5:1` contrast); never double-faded on secondary muted labels (`muteCents={false}`).
- **iOS Zoom Guardrail:** On `@media (pointer: coarse)`, all text/numeric inputs, selects, and textareas enforce `font-size: 16px`.

---

## 5. Control Height Tiers, 5 States & Layout Dimensions

### Control Height Tiers
| Control Tier | Desktop Fine Pointer (`>= 1024px`) | Mobile / Coarse Pointer (`< 1024px`) |
|---|---|---|
| Compact micro-filter pill (`.filter-pill-compact`, `.filter-input-compact`) | `30px` height, `12px` text, `13px` icons, `rounded-full` | `40px`–`44px` minimum height |
| Segmented control track (`.filter-track-compact`) | `30px` outer / `24px` buttons | `40px` outer / `34px` buttons |
| Standard form inputs & dropdowns | `44px`–`46px` (`min-h-[44px]`) | `44px`–`48px` (`16px` font) |
| Primary CTA buttons (`.btn-primary`) | `40px`–`46px` | `44px`–`48px` |
| Mobile icon utility buttons & dock items | `36px`–`40px` | `>= 44×44px` minimum tap target |

### Required 5 Interactive States
Every interactive button, filter, tab, and input defines:
1. **Default:** Calm neutral or `--accent-interactive` fill with crisp `--border-subtle`.
2. **Hover:** Strictly gated inside `@media (hover: hover) and (pointer: fine)` (`--accent-hover` or subtle lilac surface wash).
3. **Pressed:** Active feedback (`--accent-pressed`, `scale(0.97)` on buttons in `100ms`, zero shrink on full-width ledger rows).
4. **Focused:** Visible keyboard ring `0 0 0 2px var(--focus-ring)` on `:focus-visible`.
5. **Disabled:** Neutral lilac-tinted fill (`#ECEAF4` Light / `#1B1B24` Dark), muted ink (`#7A778B` Light / `#7C7A8C` Dark), `cursor: not-allowed`, no hover/press motion.

### Layout & Modal Width Rules
- **Desktop Sidebar:** Fixed `240px` left rail (`>= 1024px`), always open, no collapse toggle.
- **Main Content Container:** `max-w-[1380px]` standard; `max-w-[1440px]` on `Activity` (`lg:grid-cols-[minmax(0,1.08fr)_minmax(480px,1fr)] xl:grid-cols-[minmax(0,1.05fr)_minmax(540px,1fr)]`, calendar day cells `min-h-[82px]`); `max-w-3xl` (`768px`) centered on `Settings`.
- **Modals & Sheets (`SheetModal`):** Centered dialog on desktop (`max-w-[540px]` default, `max-w-xl` / `576px` for `QuickEntryModal`, right-hand slide-over drawer `max-w-[440px]` for desktop Transaction Details); swipe-down bottom sheet on mobile (`< 1024px`) with sticky footer and direct DOM `translate3d` drag physics.
- **Quick-Pick Preset Grids:** Strictly capped at **2 rows max** (`7` top PH presets + `+ More` chip opening a grouped searchable `FloatingPopover` with PH + International brands, legacy aliases, and `Custom` fallback).

---

## 6. Brand Logo Registry Standards

- All PH and International banks, e-wallets, remote payroll fintechs, OLAs, insurers/HMOs, brokers, crypto custody wallets, and major merchants resolve to offline-safe local vector marks or bundled `/logos/*.webp` assets (including official `/logos/maribank.webp` for MariBank with `"seabank"` kept strictly as a search alias).
- Dark logos (Maya, Apple, OpenAI, Uber, GitHub, OKX, Ledger, Mercury) render with an inner hairline ring (`ring-1 ring-inset ring-[#15102A]/[0.08] dark:ring-white/[0.16]`) so edges remain crisp on `#13131A` cards.

---

## 7. Explicit `Do NOT Include` Guardrails

- **Do NOT** use pure `#000000` backgrounds or sterile untinted greys anywhere in the UI.
- **Do NOT** place green text or green progress bars directly on Soft Lilac cards or surfaces.
- **Do NOT** flood large Dark Mode hero or KPI cards with bright pastel lilac slabs, radial corner glows, neon halos, or decorative background lines.
- **Do NOT** use brand accent color on static page headings (`h1`/`h2`) or non-interactive decorative icons.
- **Do NOT** ship color-only form error states (always pair border + `AlertCircle` icon + inline message) or modal preset chip grids exceeding 2 rows.
