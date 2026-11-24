---
name: Emerald HIG Finance
colors:
  surface: '#faf8ff'
  surface-dim: '#d2d9f4'
  surface-bright: '#faf8ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f2f3ff'
  surface-container: '#eaedff'
  surface-container-high: '#e2e7ff'
  surface-container-highest: '#dae2fd'
  on-surface: '#131b2e'
  on-surface-variant: '#3d4a42'
  inverse-surface: '#283044'
  inverse-on-surface: '#eef0ff'
  outline: '#6d7a72'
  outline-variant: '#bccac0'
  surface-tint: '#006c4a'
  primary: '#006948'
  on-primary: '#ffffff'
  primary-container: '#00855d'
  on-primary-container: '#f5fff7'
  inverse-primary: '#68dba9'
  secondary: '#0058bc'
  on-secondary: '#ffffff'
  secondary-container: '#0070eb'
  on-secondary-container: '#fefcff'
  tertiary: '#b61722'
  on-tertiary: '#ffffff'
  tertiary-container: '#da3437'
  on-tertiary-container: '#fffbff'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#85f8c4'
  primary-fixed-dim: '#68dba9'
  on-primary-fixed: '#002114'
  on-primary-fixed-variant: '#005137'
  secondary-fixed: '#d8e2ff'
  secondary-fixed-dim: '#adc6ff'
  on-secondary-fixed: '#001a41'
  on-secondary-fixed-variant: '#004493'
  tertiary-fixed: '#ffdad7'
  tertiary-fixed-dim: '#ffb3ad'
  on-tertiary-fixed: '#410004'
  on-tertiary-fixed-variant: '#930013'
  background: '#faf8ff'
  on-background: '#131b2e'
  surface-variant: '#dae2fd'
typography:
  headline-xl:
    fontFamily: Inter
    fontSize: 34px
    fontWeight: '700'
    lineHeight: 41px
    letterSpacing: -0.02em
  headline-xl-mobile:
    fontFamily: Inter
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 34px
    letterSpacing: -0.015em
  headline-lg:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 30px
    letterSpacing: -0.012em
  headline-md:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 25px
    letterSpacing: -0.01em
  body-lg:
    fontFamily: Inter
    fontSize: 17px
    fontWeight: '400'
    lineHeight: 24px
    letterSpacing: -0.005em
  body-md:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 20px
    letterSpacing: 0em
  body-sm:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
    letterSpacing: 0em
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.02em
  label-sm:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 13px
    letterSpacing: 0.03em
  currency-display:
    fontFamily: Inter
    fontSize: 40px
    fontWeight: '700'
    lineHeight: 48px
    letterSpacing: -0.03em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-desktop: 1.5rem
  margin: 1rem
  margin-tablet: 1.5rem
  margin-desktop: 2.5rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style

This design system is tailored for a high-precision, personal wealth and cash-flow Progressive Web App (PWA). Rooted in Apple’s Human Interface Guidelines (HIG), it pairs institutional financial clarity with the tactility and crispness of modern iOS utilities. The aesthetic prioritizes absolute legibility, systematic information hierarchy, and calm authority—essential for users navigating budget balances, high-interest obligations, and long-term savings.

The visual direction marries Modern Corporate minimalism with translucent materials. Surfaces rely on layered canvas structures, ultra-fine hairline dividers, and continuous rounded forms that echo physical hardware glass and metal. The emotional response is one of safety, proactive control, and frictionless momentum: wealth management feels structured, unburdened by clutter, and distinctly premium.

## Colors

The color palette centers on financial vitality, system stability, and decisive state indication:

- **Primary (`#059669`)**: A deep, luminous emerald green embodying liquidity, positive net worth, and verified settlement. Used for key call-to-actions, upward cash-flow indicators, and active financial milestones.
- **Secondary (`#007AFF`)**: iOS system blue. Governs interactive utility states, navigational landmarks, selection controls, and informational signals.
- **Tertiary (`#EF4444`)**: System red. Dedicated to liabilities, urgent debt payoff deadlines, overdraft alerts, and negative cash balances. Accompanied by an amber auxiliary (`#F59E0B`) for caution states and loan maturity schedules.
- **Neutral (`#0F172A`)**: Obsidian slate. Provides ink-deep typography contrast against pure `#FFFFFF` canvas cards and off-white `#F8FAFC` foundation backdrops.

### Surface Tiers
- **System Background**: `#F2F2F7` (iOS grouped background)
- **Secondary Background / Card Base**: `#FFFFFF`
- **Hairline Borders**: `#E5E5EA`
- **Subdued Text / Metadata**: `#64748B`

## Typography

Typography relies entirely on the systematic clarity of Inter, functioning as an accessible, high-performance stand-in for Apple’s San Francisco typeface. 

- **Numerical Hierarchy**: Monetary figures must always use tabular figures (`font-variant-numeric: tabular-nums`) to maintain alignment across transaction ledgers and financial summaries.
- **Scale Usage**: `currency-display` is reserved for total net worth and hero balance statements. `headline-xl` functions as top-level screen titles, condensing to `headline-xl-mobile` on small viewports.
- **Metadata**: Timestamps, categorization labels, and status badges utilize `label-md` and `label-sm` with slight positive letter spacing for optimal readability at compact sizes.

## Layout & Spacing

The layout is built on an adaptable multi-device structure:
- **Mobile PWA Viewport (<768px)**: Single column with a fixed standard bottom navigation bar and dynamic safe-area insets (`env(safe-area-inset-bottom)`). Margins stay tight at `1rem` to maximize screen real estate for dense balance feeds.
- **Tablet / Split View (768px - 1024px)**: Dual-pane master-detail arrangement; list views stay on the left pane with details and deep debt amortization charts on the right.
- **Desktop (≥1025px)**: A 12-column grid anchored by a persistent, narrow 240px HIG-styled sidebar. Content maxes out at 1200px width with `margin-desktop` gutters to prevent eye-strain across wide spans.

Vertical rhythm adheres strictly to a baseline 4px/8px modular grid. Component padding uses `space-md` for standard cells and `space-lg` for container modules.

## Elevation & Depth

Elevation departs from heavy drop shadows, favoring iOS-style ambient diffusion, hair-thin borders, and frosted translucent layering:

- **Level 0 (Base Canvas)**: Flat `#F2F2F7` neutral tone.
- **Level 1 (Standard Card)**: Solid `#FFFFFF` surface enclosed by a subtle 0.5px hairline border (`#E5E5EA`), finished with an ultra-diffused floor shadow: `0 1px 3px rgba(15, 23, 42, 0.04), 0 1px 2px rgba(15, 23, 42, 0.02)`.
- **Level 2 (Floating Overlays / Modals)**: Semi-translucent backing (`rgba(255, 255, 255, 0.85)`) coupled with `backdrop-filter: blur(20px)` and soft omnidirectional diffusion: `0 12px 32px rgba(15, 23, 42, 0.08)`.
- **Level 3 (Bottom Sheets & Action Menus)**: Pure modal elevation using standard bottom scrim dimming (`rgba(15, 23, 42, 0.3)`) and direct top-edge rounded containment.

## Shapes

The geometric signature uses Apple-style continuous curvature (squircle geometry), avoiding sharp, primitive corners:

- **Standard Inputs & Control Buttons**: Set to default radius (0.5rem / 8px).
- **Cards, Panels & Grouped Containers**: Set to `rounded-lg` (1rem / 16px) or `rounded-xl` (1.5rem / 24px) for prominent dashboard widgets.
- **Bottom Sheets**: Continuous 24px radii applied exclusively to top-left and top-right apexes.
- **Interactive Pills & Segmented Controls**: Full concentric pill geometry (`9999px`) for category filters and transaction tags.

## Components

### Buttons
- **Primary Action**: Emerald background (`#059669`), white text, bold font-weight, subtle active-scale press effect (`transform: scale(0.98)`).
- **Secondary / Ghost**: High-contrast slate tint (`#F1F5F9`) with primary slate label (`#0F172A`), no outline.
- **Destructive**: Pale red surface (`#FEE2E2`) with tertiary text (`#EF4444`).

### Segmented Controls (iOS Style)
- Contained horizontal track in `#E2E8F0` with 0.5rem continuous radius.
- Active segment renders as an elevated white pill with an ambient micro-shadow (`0 2px 4px rgba(0, 0, 0, 0.06)`).

### Transaction Lists & Grouped Cells
- Grouped in unified card containers bordered with `#E5E5EA`.
- Row items separated by indented 0.5px dividers (leaving icon column unsevered).
- Trailing values format inflow in emerald green (`+#120.00`) and outflow in obsidian slate (`-#45.50`).

### Bottom Sheets & Modals
- Fitted with a centered mechanical grab handle (`#CBD5E1`, 36px wide, 4px thick, pill-shaped) offset 8px from the top rim.
- Dismissible via direct downward gestures or background backdrop tap.

### Inputs & Financial Entry
- Clear background fields with explicit floating labels.
- Dedicated numeric input variants displaying static currency glyphs (`₱` / `$`) formatted in tabular typography with automatic two-place decimal rounding.

### Debt & Liability Badges
- High-visibility risk chips for loan accounts. Red-tinted background (`#FEF2F2`), red text (`#EF4444`), accompanied by alert micro-icons.