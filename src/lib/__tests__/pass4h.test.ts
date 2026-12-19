import assert from 'node:assert/strict';
import test from 'node:test';
import {computeAccountReconciliation, isExcludedFromCashflow} from '../financeMetrics';
import {
  buildReconcileClassification,
  computeEstimatedNetInterest,
  resolveReconcileMode,
} from '../walletStats';
import {
  SWIPE_ACTION_WIDTH,
  SWIPE_EDGE_BUFFER_PX,
  clampSwipeOffset,
  closeAnyOpenSwipeRow,
  getOpenSwipeRowId,
  isWithinScreenEdgeBuffer,
  resolveSwipeAxis,
  setOpenSwipeRowId,
  shouldSnapOpenSwipe,
  subscribeOpenSwipeRow,
} from '../swipeRowPhysics';
import type {Transaction} from '../../types/finance';

test('Pass 4H: Reconciling positive delta with mode="interest" logs real income with exact centavo convergence and counts in cashflow', () => {
  const preview = computeAccountReconciliation({
    spendableBalance: 48500.25,
    pocketsTotal: 162000,
    actualTotal: 210625.82,
  });

  assert.equal(preview.delta, 125.57);
  assert.equal(preview.nextSpendableBalance, 48625.82);

  const interestCls = buildReconcileClassification({
    delta: preview.delta,
    requestedMode: 'interest',
    accountName: 'GoTyme Bank',
    existingInterestCategory: null,
  });

  assert.equal(interestCls.effectiveMode, 'interest');
  assert.equal(interestCls.type, 'income');
  assert.equal(interestCls.isReconciliation, false);
  assert.equal(interestCls.isBalanceAdjustment, false);
  assert.equal(interestCls.merchant, 'Interest Earned');
  assert.equal(interestCls.categoryName, 'Interest');

  // Verify real cashflow inclusion vs. default Balance Adjustment exclusion
  const baseTx: Transaction = {
    id: 'tx_int_1',
    ownerId: 'u1',
    type: interestCls.type,
    isReconciliation: interestCls.isReconciliation,
    isBalanceAdjustment: interestCls.isBalanceAdjustment,
    amount: preview.delta,
    categoryId: interestCls.categoryId,
    categoryName: interestCls.categoryName,
    merchant: interestCls.merchant,
    note: '',
    date: '2026-12-19',
    monthKey: '2026-12',
    accountId: 'acc_gotyme',
    currency: 'PHP',
  };
  assert.equal(isExcludedFromCashflow(baseTx), false);

  const defaultAdjCls = buildReconcileClassification({
    delta: preview.delta,
    requestedMode: 'adjustment',
    accountName: 'GoTyme Bank',
  });
  assert.equal(defaultAdjCls.effectiveMode, 'adjustment');
  assert.equal(defaultAdjCls.isReconciliation, true);
  assert.equal(
    isExcludedFromCashflow({
      type: defaultAdjCls.type,
      isReconciliation: defaultAdjCls.isReconciliation,
      isBalanceAdjustment: defaultAdjCls.isBalanceAdjustment,
    }),
    true
  );
});

test('Pass 4H: Negative and zero reconcile deltas never classify as interest', () => {
  assert.equal(resolveReconcileMode(-42.5, 'interest'), 'adjustment');
  assert.equal(resolveReconcileMode(0, 'interest'), 'adjustment');
  assert.equal(resolveReconcileMode(0.004, 'interest'), 'adjustment');

  const negCls = buildReconcileClassification({
    delta: -50,
    requestedMode: 'interest',
    accountName: 'MariBank',
  });
  assert.equal(negCls.effectiveMode, 'adjustment');
  assert.equal(negCls.type, 'expense');
  assert.equal(negCls.isReconciliation, true);
  assert.equal(negCls.isBalanceAdjustment, true);
});

test('Pass 4H: computeEstimatedNetInterest applies 20% PH tax, clamps negative balances, and rounds to centavos', () => {
  // 100,000 * 3.5% * 0.80 = 2,800.00/yr; /12 = 233.33/mo
  const res = computeEstimatedNetInterest(100_000, 3.5);
  assert.ok(res);
  assert.equal(res.ratePa, 3.5);
  assert.equal(res.netYearly, 2800);
  assert.equal(res.netMonthly, 233.33);

  // Negative balance clamps cleanly to 0
  const neg = computeEstimatedNetInterest(-5000, 4.0);
  assert.ok(neg);
  assert.equal(neg.netYearly, 0);
  assert.equal(neg.netMonthly, 0);

  // Unset or zero rate returns null (hides card)
  assert.equal(computeEstimatedNetInterest(50_000, undefined), null);
  assert.equal(computeEstimatedNetInterest(50_000, null), null);
  assert.equal(computeEstimatedNetInterest(50_000, 0), null);
});

test('Pass 4H: swipeRowPhysics enforces 24px edge buffer, early axis lock, rubber-band clamp, snap-open, and single-row coordination', () => {
  // 24px edge zone rejection on 430px iPhone 15 Pro Max viewport
  assert.equal(isWithinScreenEdgeBuffer(10, 430), true);
  assert.equal(isWithinScreenEdgeBuffer(SWIPE_EDGE_BUFFER_PX - 1, 430), true);
  assert.equal(isWithinScreenEdgeBuffer(SWIPE_EDGE_BUFFER_PX, 430), false);
  assert.equal(isWithinScreenEdgeBuffer(430 - SWIPE_EDGE_BUFFER_PX, 430), false);
  assert.equal(isWithinScreenEdgeBuffer(430 - SWIPE_EDGE_BUFFER_PX + 1, 430), true);

  // Early axis lock (~10px slop)
  assert.equal(resolveSwipeAxis(-4, 3), 'pending');
  assert.equal(resolveSwipeAxis(-6, 12), 'vertical');
  assert.equal(resolveSwipeAxis(-10, 10), 'vertical');
  assert.equal(resolveSwipeAxis(-14, 4), 'horizontal');

  // Rubber-band clamp (never positive, 1:1 up to -128, damped past -128)
  assert.equal(clampSwipeOffset(40), 0);
  assert.equal(clampSwipeOffset(0), 0);
  assert.equal(clampSwipeOffset(-64), -64);
  assert.equal(clampSwipeOffset(-SWIPE_ACTION_WIDTH), -SWIPE_ACTION_WIDTH);
  const over = clampSwipeOffset(-300);
  assert.ok(over < -SWIPE_ACTION_WIDTH && over > -(SWIPE_ACTION_WIDTH + 28));

  // Snap-open threshold & flick velocity
  assert.equal(shouldSnapOpenSwipe({offset: -40, velocityPxPerMs: -0.05, wasOpen: false}), false);
  assert.equal(shouldSnapOpenSwipe({offset: -60, velocityPxPerMs: -0.05, wasOpen: false}), true);
  assert.equal(shouldSnapOpenSwipe({offset: -24, velocityPxPerMs: -0.5, wasOpen: false}), true);
  assert.equal(shouldSnapOpenSwipe({offset: -110, velocityPxPerMs: 0.5, wasOpen: true}), false);

  // Single open row coordination
  const observed: Array<string | null> = [];
  const unsub = subscribeOpenSwipeRow((id) => observed.push(id));
  setOpenSwipeRowId('mine_tx1');
  assert.equal(getOpenSwipeRowId(), 'mine_tx1');
  setOpenSwipeRowId('mine_tx2');
  assert.equal(getOpenSwipeRowId(), 'mine_tx2');
  closeAnyOpenSwipeRow();
  assert.equal(getOpenSwipeRowId(), null);
  assert.deepEqual(observed, ['mine_tx1', 'mine_tx2', null]);
  unsub();
});
