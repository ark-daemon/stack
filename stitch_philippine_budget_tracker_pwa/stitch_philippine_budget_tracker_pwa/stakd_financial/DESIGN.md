---
name: Stakd Financial
colors:
  surface: '#051424'
  surface-dim: '#051424'
  surface-bright: '#2c3a4c'
  surface-container-lowest: '#010f1f'
  surface-container-low: '#0d1c2d'
  surface-container: '#122131'
  surface-container-high: '#1c2b3c'
  surface-container-highest: '#273647'
  on-surface: '#d4e4fa'
  on-surface-variant: '#bccac0'
  inverse-surface: '#d4e4fa'
  inverse-on-surface: '#233143'
  outline: '#87948b'
  outline-variant: '#3d4a42'
  surface-tint: '#68dba9'
  primary: '#68dba9'
  on-primary: '#003825'
  primary-container: '#25a475'
  on-primary-container: '#00311f'
  inverse-primary: '#006c4a'
  secondary: '#4edea3'
  on-secondary: '#003824'
  secondary-container: '#00a572'
  on-secondary-container: '#00311f'
  tertiary: '#ffb2b7'
  on-tertiary: '#67001b'
  tertiary-container: '#ff516a'
  on-tertiary-container: '#5b0017'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#85f8c4'
  primary-fixed-dim: '#68dba9'
  on-primary-fixed: '#002114'
  on-primary-fixed-variant: '#005137'
  secondary-fixed: '#6ffbbe'
  secondary-fixed-dim: '#4edea3'
  on-secondary-fixed: '#002113'
  on-secondary-fixed-variant: '#005236'
  tertiary-fixed: '#ffdadb'
  tertiary-fixed-dim: '#ffb2b7'
  on-tertiary-fixed: '#40000d'
  on-tertiary-fixed-variant: '#92002a'
  background: '#051424'
  on-background: '#d4e4fa'
  surface-variant: '#273647'
typography:
  display:
    fontFamily: Manrope
    fontSize: 48px
    fontWeight: '700'
    lineHeight: 56px
    letterSpacing: -0.03em
  display-mobile:
    fontFamily: Manrope
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 44px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Manrope
    fontSize: 32px
    fontWeight: '600'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Manrope
    fontSize: 26px
    fontWeight: '600'
    lineHeight: 34px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Manrope
    fontSize: 22px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: Manrope
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
    letterSpacing: 0em
  body-lg:
    fontFamily: Hanken Grotesk
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
    letterSpacing: 0em
  body-md:
    fontFamily: Hanken Grotesk
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
    letterSpacing: 0.01em
  body-sm:
    fontFamily: Hanken Grotesk
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
    letterSpacing: 0.01em
  label-lg:
    fontFamily: Hanken Grotesk
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 18px
    letterSpacing: 0.02em
  label-md:
    fontFamily: Hanken Grotesk
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.04em
  label-sm:
    fontFamily: Hanken Grotesk
    fontSize: 10px
    fontWeight: '600'
    lineHeight: 14px
    letterSpacing: 0.06em
rounded:
  sm: 0.5rem
  DEFAULT: 1rem
  md: 1.5rem
  lg: 2rem
  xl: 3rem
  full: 9999px
spacing:
  gutter: 1.25rem
  gutter-mobile: 0.75rem
  margin: 2rem
  margin-mobile: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2.5rem
---

## Brand & Style

The design system projects quiet authority, institutional precision, and modern wealth optimization. Tailored for discerning private investors, capital allocators, and modern wealth builders, the interface eschews flashy consumer-fintech gamification in favor of a bespoke, tactile digital terminal. The aesthetic bridges the gap between Apple HIG dark mode sophistication and high-end executive dashboards.

The visual direction marries frosted architectural glass with dark charcoal surfaces, illuminated by disciplined bursts of precision emerald and vibrant rose signals. Interactions feel deliberate, weighted, and friction-free. Data density is balanced with generous negative space, creating an environment of crystalline clarity and financial command.

## Colors

The palette is engineered around an OLED-grade dark foundation, establishing distinct tiers of depth through varying densities of charcoal rather than flat pitch black:

- **Canvas & Primary Base:** `#0B0F12` anchors full-bleed root canvases, providing near-infinite contrast without eye fatigue.
- **Card & Component Surfaces:** Stacked containers graduate through `#11161B` (recessed base), `#161D24` (standard interactive surface), and `#1E2630` (elevated modals, sheets, and active states).
- **Primary & Secondary Accents (Precision Emerald):** `#059669` serves as the primary actionable anchor and positive indicator, with `#10B981` utilized for glowing metric deltas, performance graphs, and success confirmations.
- **Tertiary Accent (Rose Metric):** `#F43F5E` represents liabilities, outflows, burn rates, and downward trajectory. Used strictly as a telemetry signal, never as an ambient wash.
- **Neutrals & Typography:** Primary text commands pure `#FFFFFF` for absolute legibility. Auxiliary text, structural labels, and metadata use `#94A3B8`. Subtle linear dividers and low-contrast borders use `#222D39`.

## Typography

The typographic hierarchy establishes clear informational density across complex asset portfolios. **Manrope** provides a geometric, structured, and modern executive presence for high-impact capital totals, portfolio milestones, and major section titling. Its tight kerning options and robust numeric glyphs guarantee stability in financial dashboards.

**Hanken Grotesk** serves as the workhorse for transactional records, analytical breakouts, and interactive components. With high legibility at micro sizes, it ensures asset classifications, timestamps, and ticker symbols remain razor-sharp. Tabular figures must be enabled for all numeric displays (`font-variant-numeric: tabular-nums`) to prevent horizontal jitter during real-time balance fluctuations.

## Layout & Spacing

The layout is built upon an adaptive 12-column grid system on desktop (collapsing to 8 columns on tablet and 4 columns on mobile). Interfaces must prioritize horizontal edge-to-edge content scanning on compact viewports while maintaining strict maximum content constraints (1280px) on large displays to prevent data detachment.

- **Breakpoints:** Mobile (320px–767px), Tablet (768px–1023px), Desktop (1024px+).
- **Rhythm:** Spacing follows an 8pt architectural rhythm, with 4pt (`space-xs`) strictly reserved for tight numeric badge pairings and inline indicators.
- **Reflow Architecture:** Cards in multi-asset breakdown grids collapse vertically on mobile, transforming multi-metric tables into scannable stacked cards with horizontal swipe pagination for secondary metadata.

## Elevation & Depth

Visual hierarchy relies on layered luminance, frosted translucency, and gossamer-thin structural borders rather than heavy drop shadows:

- **Surface Layering:** Base canvases reside at `#0B0F12`. Secondary modular cards sit at `#161D24`. Floating sheets, floating filters, and context menus reside at `#1E2630`.
- **Frosted Dark Glass:** Navigation bars, action docks, and sticky headers apply a translucent wash (`background: rgba(17, 22, 27, 0.72)`) paired with high-radius backdrop filtering (`backdrop-filter: blur(20px) saturate(180%)`).
- **Low-Contrast Structural Borders:** Cards and containers feature a crisp 1px border (`#222D39`), creating clear containment against the deep canvas.
- **Ambient Accent Illumination:** High-value net worth summaries and hero cards utilize a subtle, diffuse radial glow underneath the card perimeter (`box-shadow: 0 12px 32px -8px rgba(5, 150, 105, 0.12)`).

## Shapes

The design system adopts a Pill-Shaped (`3`) geometry language, instilling an approachable, sculpted, Apple-inspired tactility across sharp financial interfaces. 

Interactive controls, primary buttons, input triggers, and contextual tags utilize full pill contours (`roundedness: 1rem` / `border-radius: 9999px`). Modular content containers, portfolio summary blocks, and modal sheets implement `rounded-lg` (2rem) and `rounded-xl` (3rem) corner radiuses, yielding soft, architectural enclosures that soften dense tabular data.

## Components

### Buttons & Interactive Controls
- **Primary Action:** Full pill contour, `#059669` fill with pure white typography (`Manrope`, 600 weight). Hover state transitions to `#10B981` with an inner border highlight (`rgba(255, 255, 255, 0.15)`).
- **Secondary / Ghost:** Translucent charcoal surface (`#161D24`) framed by a 1px `#222D39` border. Text in `#FFFFFF`. Hover increases surface luminance to `#1E2630`.
- **Destructive / Debt Liquidation:** Pill container with muted rose background (`rgba(244, 63, 94, 0.12)`) and `#F43F5E` label typography.

### Chips & Filter Badges
- **Status Chips:** Pill containers with compact padding (`space-xs` vertically, `space-sm` horizontally). Inflow/positive chips use `#10B981` text over `rgba(16, 185, 129, 0.10)` background. Outflow chips use `#F43F5E` text over `rgba(244, 63, 94, 0.10)` background.
- **Filter Segment Tabs:** Encapsulated within a `#11161B` track. Selected pill slides into position with `#1E2630` background, 1px `#222D39` border, and crisp white text.

### Form Inputs & Selectors
- **Input Fields:** Contoured pill forms using `#11161B` fill, `#222D39` outline, and `space-md` horizontal padding. Text is white; placeholder is `#94A3B8`. On focus, the border illuminates to `#059669` with a subtle emerald ring glow (`rgba(5, 150, 105, 0.25)`).

### Cards & Analytical Containers
- **Portfolio & Asset Cards:** Enclosed in `rounded-lg` (2rem) surfaces at `#161D24` with 1px `#222D39` borders. Internal layouts maintain `space-lg` padding. Real-time balance values sit atop the card in Manrope, flanked by emerald or rose delta badges.

### Lists & Ledger Records
- **Transaction Items:** Borderless rows separated by 1px subtle divider lines (`rgba(34, 45, 57, 0.5)`). Left-aligned merchant/source iconography housed in a rounded-lg squircle (`#1E2630`), title in `#FFFFFF`, category in `#94A3B8`. Numeric balance right-aligned with tabular figures.

### Checkboxes & Radios
- **Selection Controls:** Full circular indicators with `#1E2630` background and `#222D39` border. Active state fills with `#059669` and a crisp white centered check or concentric dot.

### Wealth-Specific Components
- **Allocation Donut & Sparklines:** Chart tracks render against deep backgrounds using vibrant `#10B981` gradients for asset allocation and glowing bezier fills, fading seamlessly into card backgrounds via alpha gradients.