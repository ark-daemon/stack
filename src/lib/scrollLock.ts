let activeLocks = 0;
let prevHtmlOverflow = '';
let prevBodyOverflow = '';

/**
 * Freezes background scroll on both `<html>` and `<body>` using a reference count
 * so overlapping sheets/popovers never leak or unlock scroll prematurely.
 */
export function lockPageScroll(): () => void {
  if (typeof document === 'undefined') return () => {};

  if (activeLocks === 0) {
    prevHtmlOverflow = document.documentElement.style.overflow;
    prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
  }
  activeLocks += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeLocks = Math.max(0, activeLocks - 1);
    if (activeLocks === 0) {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    }
  };
}
