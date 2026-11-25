export interface RectSnapshot {
  left: number;
  top: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export interface TriggerOriginGeometry {
  originX: number;
  originY: number;
  fromX: number;
  fromY: number;
  fromScale: number;
  source: 'trigger' | 'fallback';
}

export function clampValue(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function computeTriggerOriginGeometry(
  panelRect: Pick<RectSnapshot, 'left' | 'top' | 'width' | 'height'>,
  triggerRect: RectSnapshot | null,
  mode: 'dialog' | 'disclosure' = 'dialog'
): TriggerOriginGeometry {
  if (mode === 'disclosure') {
    if (!triggerRect) {
      return {
        originX: panelRect.width * 0.5,
        originY: 0,
        fromX: 0,
        fromY: -8,
        fromScale: 0.94,
        source: 'fallback',
      };
    }

    const originX = clampValue(
      triggerRect.cx - panelRect.left,
      14,
      Math.max(14, panelRect.width - 14)
    );
    const isTriggerBelow = triggerRect.cy > panelRect.top + panelRect.height * 0.5;
    const originY = isTriggerBelow ? panelRect.height : 0;
    const fromY = isTriggerBelow ? 8 : -8;
    const fromX = clampValue((triggerRect.cx - (panelRect.left + originX)) * 0.25, -24, 24);

    return {
      originX,
      originY,
      fromX,
      fromY,
      fromScale: 0.94,
      source: 'trigger',
    };
  }

  if (!triggerRect) {
    return {
      originX: panelRect.width / 2,
      originY: panelRect.height,
      fromX: 0,
      fromY: 28,
      fromScale: 0.88,
      source: 'fallback',
    };
  }

  const panelCx = panelRect.left + panelRect.width / 2;
  const panelCy = panelRect.top + panelRect.height / 2;
  const originX = clampValue(triggerRect.cx - panelRect.left, 0, panelRect.width);
  const originY = clampValue(triggerRect.cy - panelRect.top, 0, panelRect.height);
  const fromX = clampValue((triggerRect.cx - panelCx) * 0.24, -120, 120);
  const fromY = clampValue((triggerRect.cy - panelCy) * 0.24, -108, 108);

  return {
    originX,
    originY,
    fromX,
    fromY,
    fromScale: 0.86,
    source: 'trigger',
  };
}
