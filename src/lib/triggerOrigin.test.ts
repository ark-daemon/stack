import assert from 'node:assert/strict';
import test from 'node:test';
import {computePopoverPosition} from './popoverPosition';
import {computeTriggerOriginGeometry} from './triggerGeometry';
import {shouldAcceptDragPointerDown} from './fluidPhysics';

test('computeTriggerOriginGeometry anchors dialog to all four quadrant triggers instead of center', () => {
  const panelRect = {left: 420, top: 150, width: 600, height: 600};

  // Top-left trigger
  const tl = computeTriggerOriginGeometry(
    panelRect,
    {left: 40, top: 40, width: 80, height: 36, cx: 80, cy: 58},
    'dialog'
  );
  assert.equal(tl.source, 'trigger');
  assert.equal(tl.originX, 0);
  assert.equal(tl.originY, 0);
  assert.ok(tl.fromX < 0);
  assert.ok(tl.fromY < 0);

  // Top-right trigger
  const tr = computeTriggerOriginGeometry(
    panelRect,
    {left: 1200, top: 40, width: 100, height: 40, cx: 1250, cy: 60},
    'dialog'
  );
  assert.equal(tr.originX, 600);
  assert.equal(tr.originY, 0);
  assert.ok(tr.fromX > 0);
  assert.ok(tr.fromY < 0);

  // Bottom-left trigger (footer Privacy link on mobile/desktop)
  const bl = computeTriggerOriginGeometry(
    panelRect,
    {left: 460, top: 820, width: 80, height: 24, cx: 500, cy: 832},
    'dialog'
  );
  assert.equal(bl.originX, 80);
  assert.equal(bl.originY, 600);
  assert.ok(bl.fromX < 0);
  assert.ok(bl.fromY > 0);

  // Bottom-right trigger (FAB / Done CTA)
  const br = computeTriggerOriginGeometry(
    panelRect,
    {left: 960, top: 720, width: 60, height: 60, cx: 990, cy: 750},
    'dialog'
  );
  assert.equal(br.originX, 570);
  assert.equal(br.originY, 600);
  assert.ok(br.fromX > 0);
  assert.ok(br.fromY > 0);
});

test('computeTriggerOriginGeometry anchors inline disclosures horizontally to trigger center', () => {
  const panelRect = {left: 16, top: 220, width: 358, height: 200};
  const triggerBelowLeft = computeTriggerOriginGeometry(
    panelRect,
    {left: 24, top: 440, width: 60, height: 32, cx: 54, cy: 456},
    'disclosure'
  );
  assert.equal(triggerBelowLeft.source, 'trigger');
  assert.equal(triggerBelowLeft.originX, 38);
  assert.equal(triggerBelowLeft.originY, 200);
  assert.equal(triggerBelowLeft.fromY, 8);
});

test('computePopoverPosition computes exact trigger origin on right-aligned desktop dropdown', () => {
  const layout = computePopoverPosition({
    anchorRect: {left: 428, right: 560, top: 688, bottom: 734, width: 132, height: 46},
    viewport: {width: 1440, height: 900},
    measuredWidth: 320,
    measuredHeight: 330,
    align: 'right',
    minWidth: 264,
    maxWidth: 340,
    offset: 8,
  });

  // Trigger center is 494, popover left is 560 - 320 = 240 -> originX = 254 (not center 160!)
  assert.equal(layout.left, 240);
  assert.equal(layout.placement, 'top');
  assert.equal(layout.originY, '100%');
  assert.equal(layout.originX, 254);
  assert.ok(layout.top + 330 <= 688 - 8 + 1);
});

test('computePopoverPosition never overlaps trigger on 768x1024 tablet or 360x780 mobile', () => {
  // 768x1024 tablet scenario where trigger is near lower half of viewport
  const tablet = computePopoverPosition({
    anchorRect: {left: 543, right: 675, top: 676, bottom: 722, width: 132, height: 46},
    viewport: {width: 768, height: 1024},
    measuredWidth: 320,
    measuredHeight: 330,
    align: 'right',
    minWidth: 264,
    maxWidth: 340,
    offset: 8,
  });
  const tabletBottom = tablet.top + Math.min(330, tablet.maxHeight);
  const overlapsTablet = !(tabletBottom <= 676 || tablet.top >= 722);
  assert.equal(overlapsTablet, false);
  assert.equal(tablet.placement, 'top');
  assert.equal(tablet.originX, 254);

  // 360x780 narrow mobile with viewport clamping
  const mobile = computePopoverPosition({
    anchorRect: {left: 159, right: 279, top: 540, bottom: 586, width: 120, height: 46},
    viewport: {width: 360, height: 780},
    measuredWidth: 320,
    measuredHeight: 330,
    align: 'right',
    minWidth: 264,
    maxWidth: 340,
    offset: 8,
  });
  assert.ok(mobile.left >= 12);
  assert.ok(mobile.left + 320 <= 360 - 12);
  const mobileBottom = mobile.top + Math.min(330, mobile.maxHeight);
  const overlapsMobile = !(mobileBottom <= 540 || mobile.top >= 586);
  assert.equal(overlapsMobile, false);
  // Trigger center is 219, clamped left is 12 -> originX = 207 (tracks right-offset trigger)
  assert.equal(mobile.originX, 207);
});

test('shouldAcceptDragPointerDown ignores secondary pointers during an active drag', () => {
  assert.equal(shouldAcceptDragPointerDown(null, true, false), true);
  assert.equal(shouldAcceptDragPointerDown(1, true, false), false);
  assert.equal(shouldAcceptDragPointerDown(null, false, false), false);
  assert.equal(shouldAcceptDragPointerDown(null, true, true), false);
});
