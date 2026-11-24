---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: []
---

## Scope
App shell + Home (Operate mode). Applies to every workspace view through shared tokens and the wayfinding bar.

## Audience & task
Budgeters and multi-asset trackers logging daily spending, checking budget pace, paying dues on time, and reading net worth. Optional modules (Stocks, Crypto, Forex, Insurance, Credit Cards, Loans, Goals, Shared) stay hidden until the first item is added via "+ Track more".

## Direction contract
THESIS: A civic museum directory for money. Core rooms are always signed; optional wings appear on the directory only once they hold something. Refuses the 11-item always-on sidebar and the bento-card dashboard.
OWN-WORLD: Limestone ground #F3F4F1, porcelain panels #FFFFFF, ink #17191C, one brass wayfinding accent #9A5B0C (fills) / #8A5309 (text), hairline #E2E4DE. Income green #15803D, debt red #B91C1C only where they carry meaning. Self-hosted Allo Variable Friendly (woff2) for UI and headings; system mono only for figures in signage (FX ticker, step numbers, wing figures). 10px radius, hairline borders, no glow.
STORY: The visitor reads net worth and budget pace in one glance, logs a transaction from the always-visible Quick Entry, sees the next dues ranked by date, and adds a wing (module) only when they need it.
FIRST VIEWPORT: Row 1 header: brand + FX ticker left; search, privacy, settings, brass "New entry" right. Row 2 directory bar: core tabs (Home, Transactions, Budget, Accounts, Bills, Insights, Categories) | hairline divider | active module tabs each carrying its live figure | dashed brass "+ Track more". Body: Net worth panel (with 14-day history line) + Budget pace panel; full-width Quick Entry; Recent transactions table (left) beside numbered Priority dues and Accounts list (right).
FORM: Museum Wayfinding, position 3 on the ordered list; seed:0df4d88f3ca5d5f2. Signature move: module tabs in the directory show their live headline figure; dormant wings live in the Track more directory dialog.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
