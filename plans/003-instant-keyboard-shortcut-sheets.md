# 003 — Make keyboard-triggered Command Palette and Quick Entry instant

- **Status**: TODO
- **Commit**: c933b36
- **Severity**: HIGH
- **Category**: Purpose & frequency
- **Estimated scope**: 4 files (`src/lib/triggerOrigin.ts`, `src/App.tsx`, `src/components/CommandPaletteModal.tsx`, `src/components/QuickEntryModal.tsx`), medium edits

## Problem

Pressing `⌘K` / `Ctrl+K` (Command Palette) or `N` (Quick Entry) invokes `useFluidSheet` with its full `340ms` spring entrance and `220ms` exit. Because keyboard shortcuts run 100+ times per day, animating them adds noticeable latency before users can read results or start typing:

```ts
// src/App.tsx:456-490 — current
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }
      ...
        const key = e.key.toLowerCase();
        if (key === 'n') {
          e.preventDefault();
          setQuickEntryOpen(true);
        }
```

```tsx
// src/components/CommandPaletteModal.tsx:87-101 — current
  const {rendered, isDragging, panelRef, panelStyle, backdropStyle, dragHandlers} = useFluidSheet({
    open,
    onClose,
    fallbackSelector: '[data-trigger="command-palette"]',
    enableDrag: true,
    pushBackCanvas: true,
  });

  useEffect(() => {
    if (!open) return;
    setQueryText('');
    setSelectedIndex(0);
    const timer = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(timer);
  }, [open]);
```

```tsx
// src/components/QuickEntryModal.tsx:111-141 — current
  const {rendered, isDragging, panelRef, panelStyle, backdropStyle, dragHandlers} = useFluidSheet({
    open,
    onClose,
    fallbackSelector: '[data-trigger="quick-entry"]',
    enableDrag: true,
    pushBackCanvas: true,
  });
  ...
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    return () => clearTimeout(t);
```

## Target

- Keyboard shortcuts (`⌘K` / `Ctrl+K` toggle and `N` Quick Entry) open and close at **`0ms` (instant, zero animation, no canvas push-back)** and focus their `<input>` immediately so fast typists never lose their first keystroke.
- Pointer/touch clicks (sidebar `Quick jump…`, mobile search icon, `New Transaction` CTA, mobile `+` dock button, Quick Entry tour step) continue to open smoothly from their trigger with `useFluidSheet` springs.

```ts
/* target option in src/lib/triggerOrigin.ts */
export interface UseFluidSheetOptions {
  open: boolean;
  onClose: () => void;
  triggerRef?: RefObject<HTMLElement | null>;
  fallbackSelector?: string;
  enableDrag?: boolean;
  pushBackCanvas?: boolean;
  /** Skip enter/exit motion for 100+/day keyboard shortcuts (0ms Raycast-style open/close) */
  instant?: boolean;
}
```

## Repo conventions to follow

- Keyboard vs. pointer interaction stays isolated in `StakdShell` (`src/App.tsx:454-499`, `565-595`, `1418-1469`) and flows down as explicit modal props.
- Exemplar: `src/lib/triggerOrigin.ts:339-348` already shows how `useFluidSheet` short-circuits transforms via `stopAnimations()` and direct `x.set(0); y.set(0); scale.set(1);`.

## Steps

1. In `src/lib/triggerOrigin.ts`:
   - Add `instant?: boolean;` to `UseFluidSheetOptions` (`src/lib/triggerOrigin.ts:225-234`) and default `instant = false` in `useFluidSheet` parameters (`line 252`).
   - Guard the canvas depth subscription effect (`lines 302-316`): skip pushing depth when `instant` is true:
     ```ts
     useEffect(() => {
       const token = depthTokenRef.current;
       if (!pushBackCanvas || instant) {
         clearSheetDepth(token);
         return;
       }
       const unsub = backdropProgress.on('change', (val) => {
         if (prefersReducedMotion()) {
           clearSheetDepth(token);
           return;
         }
         setSheetDepth(token, val);
       });
       return () => {
         unsub();
         clearSheetDepth(token);
       };
     }, [backdropProgress, pushBackCanvas, instant]);
     ```
   - In `useLayoutEffect` (`lines 326-419`), include `instant` in the dependency array and add instant `0ms` paths before `if (reduced)`:
     - When `open && instant`:
       ```ts
       isExitingRef.current = false;
       dismissedByDragRef.current = false;
       stopAnimations();
       clearSheetDepth(depthTokenRef.current);
       panelEl.style.transformOrigin = '50% 50%';
       x.set(0);
       y.set(0);
       scale.set(1);
       opacity.set(1);
       backdropProgress.set(1);
       return;
       ```
     - When `!open && instant`:
       ```ts
       stopAnimations();
       clearSheetDepth(depthTokenRef.current);
       isExitingRef.current = false;
       dismissedByDragRef.current = false;
       opacity.set(0);
       backdropProgress.set(0);
       setRendered(false);
       return;
       ```
2. In `src/components/CommandPaletteModal.tsx`:
   - Add `instant?: boolean;` to `CommandPaletteModalProps` (default `false`) around `line 36`.
   - Pass `instant` to `useFluidSheet({ ..., instant })` (`lines 87-93`).
   - In the focus `useEffect` (`lines 95-101`), focus synchronously via `if (instant) { inputRef.current?.focus(); return; }` so typing immediately after `⌘K` never drops characters.
3. In `src/components/QuickEntryModal.tsx`:
   - Add `instant?: boolean;` to `QuickEntryModalProps` (default `false`) around `line 42`.
   - Pass `instant` to `useFluidSheet({ ..., instant })` (`lines 111-117`).
   - In the focus `useEffect` (`lines 139-140`), if `instant` is true, focus synchronously (`inputRef.current?.focus()`), keeping the `30ms` timeout only when `instant` is false.
4. In `src/App.tsx`:
   - Add state near `lines 309-325`:
     `const [quickEntryInstant, setQuickEntryInstant] = useState(false);`
     `const [paletteInstant, setPaletteInstant] = useState(false);`
   - Update `onKeyDown` (`lines 456-489`):
     - On `(e.metaKey || e.ctrlKey) && k`: call `setPaletteInstant(true); setPaletteOpen((prev) => !prev);`.
     - On `key === 'n'`: call `setQuickEntryInstant(true); setQuickEntryOpen(true);`.
   - Ensure all pointer/tour openers explicitly set instant to `false`:
     - `handlePauseForTourAction` (`lines 544-553`): `setQuickEntryInstant(false)` before `setQuickEntryOpen(true)` and `setPaletteInstant(false)` before `setPaletteOpen(true)`.
     - `openQuickEntry` (`line 571`): `setQuickEntryInstant(false); setQuickEntryOpen(true);`.
     - Sidebar `Quick jump…` button (`line 758`) and mobile search button (`line 962`): call `setPaletteInstant(false); setPaletteOpen(true);`.
   - Pass `instant={quickEntryInstant}` to `<QuickEntryModal>` (`line 1419`) and keep `quickEntryInstant` untouched during close until closed, or reset on close: specifically, do NOT clear `quickEntryInstant` synchronously on close inside `onClose`, because `useFluidSheet`'s close effect needs `instant === true` to close in `0ms` too! Clearing happens when the next pointer opener runs (already covered above).
   - Pass `instant={paletteInstant}` to `<CommandPaletteModal>` (`line 1460`) and `onAddTransaction={() => openQuickEntry()}` (`line 1464`, already passes `openQuickEntry` so pointer trigger stays smooth).

## Boundaries

- Do NOT modify `FloatingPopover.tsx`, `SheetModal.tsx`, `LegalCenterModal.tsx`, `OnboardingCarouselModal.tsx`, or `PWAInstallButton.tsx`.
- Do NOT alter keyboard shortcut bindings (`⌘K`, `N`, `H`, `Esc`) or focus-trap/ARIA attributes.
- Do NOT add dependencies.
- If `Escape` handling inside `CommandPaletteModal.tsx` or `QuickEntryModal.tsx` intercepts close unexpectedly during testing, check how `onClose` updates state rather than altering global key listeners.

## Verification

- **Mechanical**: Run `npm run lint`, `npm test`, and `npm run build` — expect 0 TypeScript errors, 20/20 tests passing, clean build.
- **Feel check**: Run `npm run dev`.
  - Press `⌘K` (or `Ctrl+K`) and immediately start typing `"budget"` — confirm the Command Palette appears instantaneously (`0ms`, no spring travel, no background canvas shrink) and every keystroke lands in the input; press `Esc` or `⌘K` again and confirm `0ms` close.
  - Press `N` and immediately type `"120 coffee"` — confirm Quick Entry snaps open at `0ms` with focus ready and closes at `0ms` on `Esc`.
  - Now click the sidebar `Quick jump…` and `New Transaction` buttons with mouse/touch — confirm both still scale cleanly out of their clicked button with the `340ms` critically damped spring.
- **Done when**: Keyboard opens/closes take `0ms` with instant input focus, mouse/touch opens retain trigger-origin springs, and `lint` + `test` + `build` pass.
