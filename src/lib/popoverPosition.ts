import {clampValue} from './triggerGeometry';

export interface PopoverLayout {
  top: number;
  left: number;
  width?: number;
  maxHeight: number;
  placement: 'bottom' | 'top';
  originX: number;
  originY: '0%' | '100%';
  fromX: number;
  fromY: number;
}

export function computePopoverPosition(params: {
  anchorRect: {
    left: number;
    right: number;
    top: number;
    bottom: number;
    width: number;
    height: number;
  };
  viewport: {width: number; height: number};
  measuredWidth?: number;
  measuredHeight?: number;
  align: 'left' | 'right' | 'match';
  minWidth: number;
  maxWidth: number;
  offset: number;
  margin?: number;
}): PopoverLayout {
  const {
    anchorRect,
    viewport,
    measuredWidth,
    measuredHeight,
    align,
    minWidth,
    maxWidth,
    offset,
  } = params;
  const margin = params.margin ?? 12;
  const maxAvailW = Math.max(180, viewport.width - margin * 2);

  const effectiveWidth =
    align === 'match'
      ? Math.min(Math.max(anchorRect.width, minWidth), maxAvailW)
      : Math.min(Math.max(measuredWidth || minWidth, minWidth), maxWidth, maxAvailW);

  const rawLeft = align === 'right' ? anchorRect.right - effectiveWidth : anchorRect.left;
  const left = clampValue(rawLeft, margin, Math.max(margin, viewport.width - margin - effectiveWidth));

  const desiredHeight = measuredHeight && measuredHeight > 0 ? measuredHeight : 320;
  const spaceBelow = Math.max(0, viewport.height - anchorRect.bottom - offset - margin);
  const spaceAbove = Math.max(0, anchorRect.top - offset - margin);
  const placeTop = spaceBelow < desiredHeight && spaceAbove > spaceBelow;
  const placement: 'bottom' | 'top' = placeTop ? 'top' : 'bottom';

  const availableHeight = Math.max(
    160,
    Math.min(viewport.height - margin * 2, placeTop ? spaceAbove : spaceBelow)
  );
  const usedHeight = Math.min(desiredHeight, availableHeight);

  const top = placeTop
    ? Math.max(margin, anchorRect.top - offset - usedHeight)
    : Math.min(
        Math.max(margin, viewport.height - margin - usedHeight),
        Math.max(margin, anchorRect.bottom + offset)
      );

  const anchorCx = anchorRect.left + anchorRect.width / 2;
  const originX = clampValue(anchorCx - left, 14, Math.max(14, effectiveWidth - 14));
  const originY: '0%' | '100%' = placeTop ? '100%' : '0%';
  const popoverCx = left + effectiveWidth / 2;
  const fromX = clampValue((anchorCx - popoverCx) * 0.08, -14, 14);
  const fromY = placeTop ? 6 : -6;

  return {
    top,
    left,
    width: align === 'match' ? effectiveWidth : undefined,
    maxHeight: availableHeight,
    placement,
    originX,
    originY,
    fromX,
    fromY,
  };
}
