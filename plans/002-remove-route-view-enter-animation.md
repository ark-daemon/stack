# 002 — Remove route view-enter animation on tab switches

- **Status**: TODO
- **Commit**: c933b36
- **Severity**: HIGH
- **Category**: Purpose & frequency
- **Estimated scope**: 2 files (`src/App.tsx`, `src/index.css`), tiny deletion

## Problem

Every primary navigation tab switch (Home, Accounts, Budget, Ledger, Insights, Settings — hit tens to 100+ times per day) wraps the active view in `<div key={activeTab} className="animate-view-enter">` and runs a `180ms` vertical slide (`translate3d(0, 6px, 0)`), making navigation feel artificially delayed:

```tsx
// src/App.tsx:1042-1044 — current
            <Suspense fallback={<WorkspaceSkeleton />}>
              <div key={activeTab} className="animate-view-enter">
                {activeTab === 'overview' && (
```

```css
/* src/index.css:585-594 — current */
@keyframes view-enter {
  from {
    opacity: 0;
    transform: translate3d(0, 6px, 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

/* src/index.css:633-635 — current */
.animate-view-enter {
  animation: view-enter 180ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

/* src/index.css:698-704 — current */
  .animate-view-enter,
  .animate-origin-top,
  .animate-origin-top-left,
  .animate-origin-left,
  .animate-origin-right {
    animation: fade-in 180ms ease both !important;
  }
```

## Target

Switching primary navigation tabs renders the destination view immediately (`0ms`) with no vertical slide or fade animation. Keep `key={activeTab}` on the container `<div>` so view-local state reset behavior stays identical.

```tsx
// src/App.tsx:1042-1044 — target
            <Suspense fallback={<WorkspaceSkeleton />}>
              <div key={activeTab}>
                {activeTab === 'overview' && (
```

`@keyframes view-enter` and `.animate-view-enter` are removed from `src/index.css`.

## Repo conventions to follow

- High-frequency workspace navigation should avoid entrance choreography; views inside `src/App.tsx:1044-1095` rely solely on React state and conditional rendering.
- Keep `key={activeTab}` intact on line `1043` so unmounting previous views preserves existing scroll/filter reset lifecycle.

## Steps

1. In `src/App.tsx:1043`, change `<div key={activeTab} className="animate-view-enter">` to `<div key={activeTab}>`.
2. In `src/index.css`:
   - Delete `@keyframes view-enter { ... }` (`src/index.css:585-594`).
   - Delete `.animate-view-enter { ... }` (`src/index.css:633-635`).
   - Remove `.animate-view-enter,` from the reduced-motion selector list (`src/index.css:698`), keeping `.animate-origin-top, .animate-origin-top-left, .animate-origin-left, .animate-origin-right`.

## Boundaries

- Do NOT remove `key={activeTab}` from `src/App.tsx:1043`.
- Do NOT touch `.animate-origin-*` classes, `.animate-fade-in`, sidebar nav pills (`desktop-nav-active-bg` / `mobile-tab-pill`), or `<Suspense>` fallback.
- Do NOT add new dependencies.
- If `animate-view-enter` appears anywhere else in `src/`, STOP and report.

## Verification

- **Mechanical**: Run `npm run lint`, `npm test`, and `npm run build`. Run `grep -rn "view-enter" src/` and confirm 0 matches.
- **Feel check**: Run `npm run dev` and click rapidly between Home → Accounts → Ledger → Budget → Settings in both desktop sidebar and mobile bottom dock.
  - Confirm each screen paints immediately without drifting upward by `6px`.
  - Confirm switching rapidly back and forth feels crisp and instant (zero perceived navigation lag).
- **Done when**: Zero references to `view-enter` remain, tab transitions are `0ms`, and `lint` + `test` + `build` pass.
