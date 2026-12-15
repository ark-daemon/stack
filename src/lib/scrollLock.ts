let activeLocks = 0;
let prevHtmlOverflow = '';
let prevHtmlScrollbarGutter = '';
let prevBodyOverflow = '';
let prevBodyPaddingRight = '';
let savedScrollY = 0;

/**
 * Freezes background scroll on both `<html>` and `<body>` using a reference count
 * so overlapping sheets/popovers never leak or unlock scroll prematurely, while
 * temporarily collapsing `scrollbar-gutter: stable` (with exact body padding
 * compensation) so modal backdrops cover 100% of the viewport with zero exposed
 * right-edge scrollbar strip and zero horizontal layout shift.
 */
export function lockPageScroll(): () => void {
  if (typeof document === 'undefined') return () => {};

  if (activeLocks === 0) {
    savedScrollY = window.scrollY;
    const html = document.documentElement;
    const body = document.body;
    prevHtmlOverflow = html.style.overflow;
    prevHtmlScrollbarGutter = html.style.scrollbarGutter;
    prevBodyOverflow = body.style.overflow;
    prevBodyPaddingRight = body.style.paddingRight;

    const beforeWidth = window.innerWidth - html.clientWidth;
    html.setAttribute('data-scroll-locked', 'true');
    html.style.scrollbarGutter = 'auto';
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';

    const afterWidth = window.innerWidth - html.clientWidth;
    const collapsedDelta = Math.max(0, beforeWidth - afterWidth);
    if (collapsedDelta > 0) {
      const currentPad = Number.parseFloat(getComputedStyle(body).paddingRight) || 0;
      body.style.paddingRight = `${currentPad + collapsedDelta}px`;
      html.style.setProperty('--scrollbar-comp', `${collapsedDelta}px`);
    }
  }
  activeLocks += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeLocks = Math.max(0, activeLocks - 1);
    if (activeLocks === 0) {
      const html = document.documentElement;
      const body = document.body;
      html.removeAttribute('data-scroll-locked');
      html.style.overflow = prevHtmlOverflow;
      html.style.scrollbarGutter = prevHtmlScrollbarGutter;
      body.style.overflow = prevBodyOverflow;
      body.style.paddingRight = prevBodyPaddingRight;
      html.style.removeProperty('--scrollbar-comp');
      if (Math.abs(window.scrollY - savedScrollY) > 2) {
        window.scrollTo({top: savedScrollY, behavior: 'instant' as ScrollBehavior});
      }
    }
  };
}
