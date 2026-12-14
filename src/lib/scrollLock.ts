let activeLocks = 0;
let prevHtmlOverflow = '';
let prevBodyOverflow = '';
let prevBodyPaddingRight = '';
let savedScrollY = 0;

/**
 * Freezes background scroll on both `<html>` and `<body>` using a reference count
 * so overlapping sheets/popovers never leak or unlock scroll prematurely, while
 * compensating for any scrollbar gutter width change and preserving scroll position.
 */
export function lockPageScroll(): () => void {
  if (typeof document === 'undefined') return () => {};

  if (activeLocks === 0) {
    savedScrollY = window.scrollY;
    prevHtmlOverflow = document.documentElement.style.overflow;
    prevBodyOverflow = document.body.style.overflow;
    prevBodyPaddingRight = document.body.style.paddingRight;
    const beforeWidth = window.innerWidth - document.documentElement.clientWidth;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    const afterWidth = window.innerWidth - document.documentElement.clientWidth;
    const collapsedDelta = Math.max(0, beforeWidth - afterWidth);
    if (collapsedDelta > 0) {
      const currentPad = Number.parseFloat(getComputedStyle(document.body).paddingRight) || 0;
      document.body.style.paddingRight = `${currentPad + collapsedDelta}px`;
      document.documentElement.style.setProperty('--scrollbar-comp', `${collapsedDelta}px`);
    }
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
      document.body.style.paddingRight = prevBodyPaddingRight;
      document.documentElement.style.removeProperty('--scrollbar-comp');
      if (Math.abs(window.scrollY - savedScrollY) > 2) {
        window.scrollTo({top: savedScrollY, behavior: 'instant' as ScrollBehavior});
      }
    }
  };
}
