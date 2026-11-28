# 009 — Remove wildcard theme transition and unused filter transition

- **Status**: TODO
- **Commit**: c933b36
- **Severity**: MEDIUM
- **Category**: Performance
- **Estimated scope**: 2 files (`src/index.css`, `src/context/FinanceContext.tsx`), clean deletion + 1-line tweak

## Problem

1. Switching Light ↔ Dark adds `html.theme-transitioning` for `260ms`, activating a universal selector rule that forces `background-color`, `color`, `border-color`, and `box-shadow` transitions across every single DOM node simultaneously:

```css
/* src/index.css:161-165 — current */
/* Smooth brightness cross-fade only during explicit Light ↔ Dark theme switches */
html.theme-transitioning,
html.theme-transitioning * {
  transition: background-color 240ms ease, color 240ms ease, border-color 240ms ease, box-shadow 240ms ease !important;
}
```

```ts
// src/context/FinanceContext.tsx:580-612 — current
  // Apply theme class to document root with gentle brightness cross-fade on toggle
  const hasAppliedInitialThemeRef = useRef(false);
  useEffect(() => {
    const root = document.documentElement;
    let timer: number | undefined;
    if (hasAppliedInitialThemeRef.current) {
      root.classList.add('theme-transitioning');
      timer = window.setTimeout(() => {
        root.classList.remove('theme-transitioning');
      }, 260);
    } else {
      hasAppliedInitialThemeRef.current = true;
    }

    if (effectiveTheme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    ...
    return () => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
        root.classList.remove('theme-transitioning');
      }
    };
  }, [effectiveTheme]);
```

2. `.privacy-dissolve` transitions `filter`, which triggers expensive compositor passes (especially on Safari), even though toggling Privacy Mode swaps text to masked `•••••` without applying any CSS filter:

```css
/* src/index.css:272-275 — current */
/* Calm privacy-mask dissolve for numeric figures */
.privacy-dissolve {
  transition: opacity 180ms ease, filter 180ms ease;
}
```

## Target

- Theme toggles snap cleanly (`0ms` wildcard transition removed, zero DOM-wide repaint storm or `setTimeout` cleanup).
- `.privacy-dissolve` transitions `opacity` only using strong `ease-out`:

```css
/* target in src/index.css */
.privacy-dissolve {
  transition: opacity 160ms var(--ease-out);
}
```

*(Note: If `--ease-out` is not yet in `:root` of `src/index.css`, add `--ease-out: cubic-bezier(0.23, 1, 0.32, 1);` inside `:root` first, or write `cubic-bezier(0.23, 1, 0.32, 1)` directly.)*

## Repo conventions to follow

- Theme class (`dark` on `document.documentElement`) and `<meta name="theme-color">` synchronization stay in `FinanceContext.tsx:582-612`.
- Exemplar: `AnimatedNumber.tsx:89` applies `privacy-dissolve` purely as a lightweight wrapper class.

## Steps

1. In `src/index.css`:
   - Delete lines `161-165` (`html.theme-transitioning` / `html.theme-transitioning *`).
   - Update lines `273-275`:
     ```css
     .privacy-dissolve {
       transition: opacity 160ms cubic-bezier(0.23, 1, 0.32, 1);
     }
     ```
     (Use `var(--ease-out)` if `:root` defines `--ease-out: cubic-bezier(0.23, 1, 0.32, 1);`.)
2. In `src/context/FinanceContext.tsx:580-612`:
   - Simplify the theme effect to remove `hasAppliedInitialThemeRef`, `timer`, and `root.classList.add/remove('theme-transitioning')`:
     ```ts
     // Apply theme class to document root
     useEffect(() => {
       const root = document.documentElement;
       if (effectiveTheme === 'dark') root.classList.add('dark');
       else root.classList.remove('dark');
       window.localStorage.setItem(LOCAL_THEME_KEY, effectiveTheme);

       let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
       if (!meta) {
         meta = document.createElement('meta');
         meta.name = 'theme-color';
         document.head.appendChild(meta);
       }
       meta.content = effectiveTheme === 'dark' ? '#0C0B12' : '#F7F7FA';
     }, [effectiveTheme]);
     ```

## Boundaries

- Do NOT alter `effectiveTheme` persistence (`LOCAL_THEME_KEY`) or `<meta name="theme-color">` behavior in `FinanceContext.tsx`.
- Do NOT remove `.privacy-dissolve` from `AnimatedNumber.tsx`.
- Do NOT add dependencies.

## Verification

- **Mechanical**: Run `npm run lint`, `npm test`, and `npm run build`. Grep `src/` for `theme-transitioning` and `filter 180ms` — expect 0 matches.
- **Feel check**: Run `npm run dev` on **Transactions** with 20+ visible ledger rows and toggle Light ↔ Dark from the sidebar/header.
  - Confirm theme switches immediately with zero frame stutter and no mismatched half-transitioning borders or text colors.
  - Press `H` to toggle Privacy Mode — confirm figures mask/unmask cleanly without blur lag.
- **Done when**: Zero wildcard `*` transitions remain, `.privacy-dissolve` transitions `opacity` only at `160ms`, and `lint` + `test` + `build` pass cleanly.
