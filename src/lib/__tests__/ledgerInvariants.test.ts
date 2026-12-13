import assert from 'node:assert/strict';
import test from 'node:test';
import fc from 'fast-check';
import {computeSafeToSpend, isExcludedFromCashflow} from '../financeMetrics';
import {convertAmount, FALLBACK_USD_RATES, type FxRatesMap} from '../fx';
import {
  buildHistoricalFxSnapshot,
  buildReconciliationTxDraft,
  computeMonthlyCashflowTotals,
  computeTransactionBalanceDeltas,
  computeTransactionEditDeltas,
  isAccountExcludedFromSafeToSpend,
  replayLedgerBalances,
  resolveTransactionBaseAmount,
} from '../ledgerEngine';
import {addMoney, fromCents, roundMoney, subMoney, toCents} from '../moneyMath';
import type {Account, CurrencyCode, Transaction, TransactionType} from '../../types/finance';

const BASE_CURRENCY: CurrencyCode = 'PHP';

function makeWallet(
  id: string,
  name: string,
  balance: number,
  opts?: Partial<Account>
): Account {
  return {
    id,
    ownerId: 'u1',
    name,
    preset: opts?.preset ?? 'custom',
    accountType: opts?.accountType ?? 'bank',
    currency: opts?.currency ?? 'PHP',
    balance: roundMoney(balance),
    institution: opts?.institution ?? name,
    color: opts?.color ?? 'teal',
    note: '',
    ...opts,
  };
}

function applyDeltasToMap(
  balances: Record<string, number>,
  deltas: Map<string, number>
): Record<string, number> {
  const next = {...balances};
  for (const [accId, deltaCents] of deltas.entries()) {
    next[accId] = fromCents(toCents(next[accId] ?? 0) + deltaCents);
  }
  return next;
}

const centAmountArb = fc.integer({min: 1, max: 500_000}).map((c) => fromCents(c));
const optionalFeeArb = fc.oneof(
  fc.constant(0),
  fc.integer({min: 100, max: 5_000}).map((c) => fromCents(c))
);

type LedgerOp =
  | {
      kind: 'add';
      txType: TransactionType;
      amount: number;
      fee: number;
      cashback: number;
      accIdx: number;
      toAccIdx: number;
    }
  | {
      kind: 'edit';
      targetSeed: number;
      txType: TransactionType;
      amount: number;
      fee: number;
      cashback: number;
      accIdx: number;
      toAccIdx: number;
    }
  | {
      kind: 'delete';
      targetSeed: number;
    }
  | {
      kind: 'restore_last';
    }
  | {
      kind: 'reconcile';
      accIdx: number;
      actualBalance: number;
    };

const ledgerOpArb: fc.Arbitrary<LedgerOp> = fc.oneof(
  {
    weight: 4,
    arbitrary: fc.record({
      kind: fc.constant('add' as const),
      txType: fc.constantFrom<TransactionType>('expense', 'income', 'transfer'),
      amount: centAmountArb,
      fee: optionalFeeArb,
      cashback: fc.oneof(fc.constant(0), fc.integer({min: 50, max: 2_500}).map(fromCents)),
      accIdx: fc.integer({min: 0, max: 3}),
      toAccIdx: fc.integer({min: 0, max: 3}),
    }),
  },
  {
    weight: 3,
    arbitrary: fc.record({
      kind: fc.constant('edit' as const),
      targetSeed: fc.integer({min: 0, max: 1000}),
      txType: fc.constantFrom<TransactionType>('expense', 'income', 'transfer'),
      amount: centAmountArb,
      fee: optionalFeeArb,
      cashback: fc.oneof(fc.constant(0), fc.integer({min: 50, max: 2_500}).map(fromCents)),
      accIdx: fc.integer({min: 0, max: 3}),
      toAccIdx: fc.integer({min: 0, max: 3}),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      kind: fc.constant('delete' as const),
      targetSeed: fc.integer({min: 0, max: 1000}),
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      kind: fc.constant('restore_last' as const),
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      kind: fc.constant('reconcile' as const),
      accIdx: fc.integer({min: 0, max: 3}),
      actualBalance: fc.integer({min: -50_000, max: 2_000_000}).map(fromCents),
    }),
  }
);

test('Invariant 1: Replay Equivalence across 50-150 randomized ledger operations', () => {
  fc.assert(
    fc.property(
      fc.tuple(
        fc.integer({min: 0, max: 1_000_000}).map(fromCents),
        fc.integer({min: 0, max: 1_000_000}).map(fromCents),
        fc.integer({min: 0, max: 500_000}).map(fromCents),
        fc.integer({min: 0, max: 100_000}).map(fromCents)
      ),
      fc.array(ledgerOpArb, {minLength: 50, maxLength: 150}),
      (openingTuple, ops) => {
        const accounts: Account[] = [
          makeWallet('acc_bpi', 'BPI', openingTuple[0]),
          makeWallet('acc_gotyme', 'GoTyme', openingTuple[1]),
          makeWallet('acc_gcash', 'GCash', openingTuple[2], {accountType: 'ewallet'}),
          makeWallet('acc_beep', 'Beep Card', openingTuple[3], {
            accountType: 'stored_value',
            excludeFromSafeToSpend: true,
          }),
        ];
        const openingBalances: Record<string, number> = Object.fromEntries(
          accounts.map((a) => [a.id, a.balance])
        );
        let liveBalances: Record<string, number> = {...openingBalances};
        let txs: Transaction[] = [];
        const deletedStack: Transaction[] = [];
        let seq = 1;

        for (const op of ops) {
          if (op.kind === 'add') {
            const fromAcc = accounts[op.accIdx];
            const toAcc =
              op.txType === 'transfer'
                ? accounts[op.toAccIdx === op.accIdx ? (op.accIdx + 1) % accounts.length : op.toAccIdx]
                : undefined;
            const tx: Transaction = {
              id: `tx_${seq++}`,
              ownerId: 'u1',
              type: op.txType,
              amount: op.amount,
              categoryId: op.txType === 'transfer' ? 'transfer' : 'cat_food',
              categoryName: op.txType === 'transfer' ? 'Transfer' : 'Food',
              merchant: `Op ${seq}`,
              note: '',
              date: '2026-12-10',
              monthKey: '2026-12',
              accountId: fromAcc.id,
              accountName: fromAcc.name,
              ...(toAcc ? {toAccountId: toAcc.id, toAccountName: toAcc.name, toAmount: op.amount, toCurrency: toAcc.currency} : {}),
              ...(op.txType === 'transfer' && op.fee > 0 ? {transferFee: op.fee} : {}),
              ...(op.txType === 'expense' && op.fee > 0 ? {fee: op.fee} : {}),
              ...(op.txType === 'expense' && op.cashback > 0
                ? {cashback: op.cashback, cashbackAccountId: fromAcc.id}
                : {}),
              currency: 'PHP',
            };
            const deltas = computeTransactionBalanceDeltas({
              tx,
              direction: 1,
              accounts,
              creditCards: [],
              baseCurrency: BASE_CURRENCY,
              fxRates: FALLBACK_USD_RATES,
            });
            liveBalances = applyDeltasToMap(liveBalances, deltas.accountDeltasCents);
            txs = [...txs, tx];
          } else if (op.kind === 'edit' && txs.length > 0) {
            const idx = op.targetSeed % txs.length;
            const oldTx = txs[idx];
            const fromAcc = accounts[op.accIdx];
            const toAcc =
              op.txType === 'transfer'
                ? accounts[op.toAccIdx === op.accIdx ? (op.accIdx + 1) % accounts.length : op.toAccIdx]
                : undefined;
            const newTx: Transaction = {
              ...oldTx,
              type: op.txType,
              amount: op.amount,
              accountId: fromAcc.id,
              accountName: fromAcc.name,
              toAccountId: toAcc?.id,
              toAccountName: toAcc?.name,
              toAmount: toAcc ? op.amount : undefined,
              toCurrency: toAcc?.currency,
              transferFee: op.txType === 'transfer' && op.fee > 0 ? op.fee : undefined,
              fee: op.txType === 'expense' && op.fee > 0 ? op.fee : undefined,
              cashback: op.txType === 'expense' && op.cashback > 0 ? op.cashback : undefined,
              cashbackAccountId: op.txType === 'expense' && op.cashback > 0 ? fromAcc.id : undefined,
            };
            const editDeltas = computeTransactionEditDeltas({
              oldTx,
              newTx,
              accounts,
              creditCards: [],
              baseCurrency: BASE_CURRENCY,
              fxRates: FALLBACK_USD_RATES,
            });
            liveBalances = applyDeltasToMap(liveBalances, editDeltas.accountDeltasCents);
            txs = txs.map((t, i) => (i === idx ? newTx : t));
          } else if (op.kind === 'delete' && txs.length > 0) {
            const idx = op.targetSeed % txs.length;
            const target = txs[idx];
            const deltas = computeTransactionBalanceDeltas({
              tx: target,
              direction: -1,
              accounts,
              creditCards: [],
              baseCurrency: BASE_CURRENCY,
              fxRates: FALLBACK_USD_RATES,
            });
            liveBalances = applyDeltasToMap(liveBalances, deltas.accountDeltasCents);
            txs = txs.filter((_, i) => i !== idx);
            deletedStack.push(target);
          } else if (op.kind === 'restore_last' && deletedStack.length > 0) {
            const restored = deletedStack.pop()!;
            const deltas = computeTransactionBalanceDeltas({
              tx: restored,
              direction: 1,
              accounts,
              creditCards: [],
              baseCurrency: BASE_CURRENCY,
              fxRates: FALLBACK_USD_RATES,
            });
            liveBalances = applyDeltasToMap(liveBalances, deltas.accountDeltasCents);
            txs = [...txs, restored];
          } else if (op.kind === 'reconcile') {
            const acc = accounts[op.accIdx];
            const currentBal = liveBalances[acc.id];
            const draft = buildReconciliationTxDraft({
              id: `rec_${seq++}`,
              ownerId: 'u1',
              account: {...acc, balance: currentBal},
              actualBalance: op.actualBalance,
              date: '2026-12-10',
              baseCurrency: BASE_CURRENCY,
              fxRates: FALLBACK_USD_RATES,
            });
            if (draft.tx) {
              const deltas = computeTransactionBalanceDeltas({
                tx: draft.tx,
                direction: 1,
                accounts,
                creditCards: [],
                baseCurrency: BASE_CURRENCY,
                fxRates: FALLBACK_USD_RATES,
              });
              liveBalances = applyDeltasToMap(liveBalances, deltas.accountDeltasCents);
              txs = [...txs, draft.tx];
            }
          }
        }

        const replayed = replayLedgerBalances({
          openingAccountBalances: openingBalances,
          accounts,
          transactions: txs,
          baseCurrency: BASE_CURRENCY,
          fxRates: FALLBACK_USD_RATES,
        });

        for (const acc of accounts) {
          assert.equal(
            toCents(liveBalances[acc.id]),
            toCents(replayed.accountBalances[acc.id]),
            `Account ${acc.id} drifted from replay`
          );
        }
      }
    ),
    {numRuns: 60}
  );
});

test('Invariant 2: Transfer Conservation (with and without transfer/reload fee)', () => {
  fc.assert(
    fc.property(
      fc.integer({min: 0, max: 2_000_000}).map(fromCents),
      fc.integer({min: 0, max: 2_000_000}).map(fromCents),
      centAmountArb,
      optionalFeeArb,
      (balA, balB, amount, fee) => {
        const accA = makeWallet('acc_a', 'GCash', balA, {accountType: 'ewallet'});
        const accB = makeWallet('acc_b', 'Beep Card', balB, {accountType: 'stored_value'});
        const accounts = [accA, accB];

        const tx: Transaction = {
          id: 'tx_transfer',
          ownerId: 'u1',
          type: 'transfer',
          amount,
          transferFee: fee > 0 ? fee : undefined,
          categoryId: 'transfer',
          categoryName: 'Transfer',
          merchant: 'Reload Beep Card',
          note: '',
          date: '2026-12-10',
          monthKey: '2026-12',
          accountId: accA.id,
          toAccountId: accB.id,
          toAmount: amount,
          toCurrency: 'PHP',
          currency: 'PHP',
        };

        const deltas = computeTransactionBalanceDeltas({
          tx,
          direction: 1,
          accounts,
          creditCards: [],
          baseCurrency: BASE_CURRENCY,
          fxRates: FALLBACK_USD_RATES,
        });

        const nextA = fromCents(toCents(balA) + (deltas.accountDeltasCents.get(accA.id) ?? 0));
        const nextB = fromCents(toCents(balB) + (deltas.accountDeltasCents.get(accB.id) ?? 0));

        assert.equal(toCents(nextA), toCents(subMoney(balA, addMoney(amount, fee))));
        assert.equal(toCents(nextB), toCents(addMoney(balB, amount)));

        const beforeCombined = addMoney(balA, balB);
        const afterCombined = addMoney(nextA, nextB);
        assert.equal(toCents(subMoney(afterCombined, beforeCombined)), toCents(subMoney(0, fee)));
      }
    ),
    {numRuns: 100}
  );
});

test('Invariant 3: Edit & Delete Reversibility (including wallet swap + type change + Undo restore)', () => {
  fc.assert(
    fc.property(
      fc.integer({min: 10_000, max: 1_000_000}).map(fromCents),
      fc.integer({min: 10_000, max: 1_000_000}).map(fromCents),
      fc.constantFrom<TransactionType>('expense', 'income', 'transfer'),
      fc.constantFrom<TransactionType>('expense', 'income', 'transfer'),
      centAmountArb,
      centAmountArb,
      optionalFeeArb,
      optionalFeeArb,
      (bal1, bal2, type1, type2, amt1, amt2, fee1, fee2) => {
        const accounts = [makeWallet('a1', 'BPI', bal1), makeWallet('a2', 'GoTyme', bal2)];
        const initial: Record<string, number> = {a1: bal1, a2: bal2};

        const tx1: Transaction = {
          id: 'tx_rev',
          ownerId: 'u1',
          type: type1,
          amount: amt1,
          fee: type1 === 'expense' && fee1 > 0 ? fee1 : undefined,
          transferFee: type1 === 'transfer' && fee1 > 0 ? fee1 : undefined,
          categoryId: 'cat',
          categoryName: 'Food',
          merchant: 'Initial',
          note: '',
          date: '2026-12-10',
          monthKey: '2026-12',
          accountId: 'a1',
          toAccountId: type1 === 'transfer' ? 'a2' : undefined,
          toAmount: type1 === 'transfer' ? amt1 : undefined,
          toCurrency: 'PHP',
          currency: 'PHP',
        };

        // 1. Add tx1
        const afterAdd = applyDeltasToMap(
          initial,
          computeTransactionBalanceDeltas({
            tx: tx1,
            direction: 1,
            accounts,
            creditCards: [],
            baseCurrency: BASE_CURRENCY,
            fxRates: FALLBACK_USD_RATES,
          }).accountDeltasCents
        );

        // 2. Edit tx1 -> tx2 (swapping wallet to a2, changing type, amount, and fee)
        const tx2: Transaction = {
          ...tx1,
          type: type2,
          amount: amt2,
          accountId: 'a2',
          toAccountId: type2 === 'transfer' ? 'a1' : undefined,
          toAmount: type2 === 'transfer' ? amt2 : undefined,
          fee: type2 === 'expense' && fee2 > 0 ? fee2 : undefined,
          transferFee: type2 === 'transfer' && fee2 > 0 ? fee2 : undefined,
        };
        const afterEdit = applyDeltasToMap(
          afterAdd,
          computeTransactionEditDeltas({
            oldTx: tx1,
            newTx: tx2,
            accounts,
            creditCards: [],
            baseCurrency: BASE_CURRENCY,
            fxRates: FALLBACK_USD_RATES,
          }).accountDeltasCents
        );

        // 3. Delete tx2 -> must return EVERY wallet to exact initial centavo
        const afterDelete = applyDeltasToMap(
          afterEdit,
          computeTransactionBalanceDeltas({
            tx: tx2,
            direction: -1,
            accounts,
            creditCards: [],
            baseCurrency: BASE_CURRENCY,
            fxRates: FALLBACK_USD_RATES,
          }).accountDeltasCents
        );
        assert.equal(toCents(afterDelete.a1), toCents(initial.a1));
        assert.equal(toCents(afterDelete.a2), toCents(initial.a2));

        // 4. Undo / Restore tx2 -> must return EVERY wallet to exact post-edit centavo
        const afterUndo = applyDeltasToMap(
          afterDelete,
          computeTransactionBalanceDeltas({
            tx: tx2,
            direction: 1,
            accounts,
            creditCards: [],
            baseCurrency: BASE_CURRENCY,
            fxRates: FALLBACK_USD_RATES,
          }).accountDeltasCents
        );
        assert.equal(toCents(afterUndo.a1), toCents(afterEdit.a1));
        assert.equal(toCents(afterUndo.a2), toCents(afterEdit.a2));
      }
    ),
    {numRuns: 100}
  );
});

test('Invariant 4: Historical FX Immutability when live FX rates shift later', () => {
  fc.assert(
    fc.property(
      fc.array(
        fc.record({
          type: fc.constantFrom<'expense' | 'income'>('expense', 'income'),
          amount: centAmountArb,
          txCurrency: fc.constantFrom<CurrencyCode>('USD', 'JPY', 'SGD', 'EUR'),
          overrideKind: fc.constantFrom<'live' | 'manual' | 'implied'>('live', 'manual', 'implied'),
          manualRate: fc.double({min: 0.25, max: 90, noNaN: true}),
          manualBaseBilled: fc.integer({min: 100, max: 5_000_000}).map(fromCents),
        }),
        {minLength: 5, maxLength: 30}
      ),
      fc.double({min: 0.5, max: 2.5, noNaN: true}),
      (entries, fxShockMultiplier) => {
        const lockedTxs: Transaction[] = entries.map((entry, idx) => {
          const snap = buildHistoricalFxSnapshot({
            amount: entry.amount,
            txCurrency: entry.txCurrency,
            baseCurrency: BASE_CURRENCY,
            fxRates: FALLBACK_USD_RATES,
            manualFxRate: entry.overrideKind === 'manual' ? entry.manualRate : undefined,
            manualBaseAmount: entry.overrideKind === 'implied' ? entry.manualBaseBilled : undefined,
            fxRateSource: entry.overrideKind,
          });
          return {
            id: `fx_${idx}`,
            ownerId: 'u1',
            type: entry.type,
            amount: entry.amount,
            currency: entry.txCurrency,
            categoryId: 'cat_travel',
            categoryName: 'Travel',
            merchant: `Foreign Merchant ${idx}`,
            note: '',
            date: '2026-11-15',
            monthKey: '2026-11',
            ...snap,
          };
        });

        const shockedRates: FxRatesMap = {...FALLBACK_USD_RATES};
        for (const key of Object.keys(shockedRates) as CurrencyCode[]) {
          if (key === 'USD') continue;
          shockedRates[key] = Math.max(0.01, FALLBACK_USD_RATES[key] * fxShockMultiplier);
        }

        const beforeTotals = computeMonthlyCashflowTotals({
          transactions: lockedTxs,
          baseCurrency: BASE_CURRENCY,
          fxRates: FALLBACK_USD_RATES,
          monthKey: '2026-11',
        });
        const afterTotals = computeMonthlyCashflowTotals({
          transactions: lockedTxs,
          baseCurrency: BASE_CURRENCY,
          fxRates: shockedRates,
          monthKey: '2026-11',
        });

        assert.equal(toCents(afterTotals.income), toCents(beforeTotals.income));
        assert.equal(toCents(afterTotals.expenses), toCents(beforeTotals.expenses));
        assert.equal(toCents(afterTotals.net), toCents(beforeTotals.net));

        for (const tx of lockedTxs) {
          assert.equal(
            toCents(resolveTransactionBaseAmount(tx, BASE_CURRENCY, shockedRates)),
            toCents(resolveTransactionBaseAmount(tx, BASE_CURRENCY, FALLBACK_USD_RATES))
          );
        }
      }
    ),
    {numRuns: 60}
  );
});

test('Invariant 5: Reconciliation Exactness & Isolation from Income/Expenses/Budgets', () => {
  fc.assert(
    fc.property(
      fc.integer({min: 0, max: 1_000_000}).map(fromCents),
      fc.integer({min: -50_000, max: 2_000_000}).map(fromCents),
      fc.array(
        fc.record({
          type: fc.constantFrom<'expense' | 'income'>('expense', 'income'),
          amount: centAmountArb,
        }),
        {minLength: 1, maxLength: 20}
      ),
      (openingBal, targetActual, baseEntries) => {
        const wallet = makeWallet('acc_cash', 'Physical Cash', openingBal, {accountType: 'cash'});
        const existingTxs: Transaction[] = baseEntries.map((e, i) => ({
          id: `t_${i}`,
          ownerId: 'u1',
          type: e.type,
          amount: e.amount,
          currency: 'PHP',
          categoryId: 'cat_food',
          categoryName: 'Food',
          merchant: `Row ${i}`,
          note: '',
          date: '2026-12-05',
          monthKey: '2026-12',
          accountId: wallet.id,
        }));

        const replayedBefore = replayLedgerBalances({
          openingAccountBalances: {[wallet.id]: openingBal},
          accounts: [wallet],
          transactions: existingTxs,
          baseCurrency: BASE_CURRENCY,
          fxRates: FALLBACK_USD_RATES,
        });
        const balBefore = replayedBefore.accountBalances[wallet.id];

        const cashflowBefore = computeMonthlyCashflowTotals({
          transactions: existingTxs,
          baseCurrency: BASE_CURRENCY,
          fxRates: FALLBACK_USD_RATES,
          monthKey: '2026-12',
        });

        const rec = buildReconciliationTxDraft({
          id: 'rec_1',
          ownerId: 'u1',
          account: {...wallet, balance: balBefore},
          actualBalance: targetActual,
          date: '2026-12-10',
          baseCurrency: BASE_CURRENCY,
          fxRates: FALLBACK_USD_RATES,
        });

        const nextTxs = rec.tx ? [...existingTxs, rec.tx] : existingTxs;

        if (rec.tx) {
          assert.equal(isExcludedFromCashflow(rec.tx), true);
          assert.equal(rec.tx.isBalanceAdjustment, true);
          assert.equal(rec.tx.isReconciliation, true);
        }

        const replayedAfter = replayLedgerBalances({
          openingAccountBalances: {[wallet.id]: openingBal},
          accounts: [wallet],
          transactions: nextTxs,
          baseCurrency: BASE_CURRENCY,
          fxRates: FALLBACK_USD_RATES,
        });
        assert.equal(toCents(replayedAfter.accountBalances[wallet.id]), toCents(targetActual));

        const cashflowAfter = computeMonthlyCashflowTotals({
          transactions: nextTxs,
          baseCurrency: BASE_CURRENCY,
          fxRates: FALLBACK_USD_RATES,
          monthKey: '2026-12',
        });
        assert.equal(toCents(cashflowAfter.income), toCents(cashflowBefore.income));
        assert.equal(toCents(cashflowAfter.expenses), toCents(cashflowBefore.expenses));
        assert.equal(toCents(cashflowAfter.net), toCents(cashflowBefore.net));
      }
    ),
    {numRuns: 100}
  );
});

test('Invariant 6: Safe-to-Spend Exclusion for stored_value and archived wallets (while kept in Net Worth)', () => {
  fc.assert(
    fc.property(
      fc.integer({min: 1_000, max: 500_000}).map(fromCents),
      fc.integer({min: 100, max: 50_000}).map(fromCents),
      fc.integer({min: 100, max: 50_000}).map(fromCents),
      fc.integer({min: 100, max: 50_000}).map(fromCents),
      fc.boolean(),
      (bankBal, beepBal, rfidBal, archivedBal, includeBeepInSafe) => {
        const bank = makeWallet('acc_bank', 'BPI Payroll', bankBal, {accountType: 'bank'});
        const beep = makeWallet('acc_beep', 'Beep Card', beepBal, {
          accountType: 'stored_value',
          excludeFromSafeToSpend: includeBeepInSafe ? false : undefined,
        });
        const autosweep = makeWallet('acc_rfid', 'Autosweep RFID', rfidBal, {
          accountType: 'stored_value',
        });
        const archived = makeWallet('acc_old', 'Old E-Wallet', archivedBal, {
          accountType: 'ewallet',
          archived: true,
        });

        assert.equal(isAccountExcludedFromSafeToSpend(bank), false);
        assert.equal(isAccountExcludedFromSafeToSpend(autosweep), true);
        assert.equal(isAccountExcludedFromSafeToSpend(archived), true);
        assert.equal(isAccountExcludedFromSafeToSpend(beep), !includeBeepInSafe);

        const accounts = [bank, beep, autosweep, archived];
        const safe = computeSafeToSpend({
          accounts,
          holdings: [],
          recurringItems: [],
          todayISO: '2026-12-10',
          convertToBase: (amt, cur) => convertAmount(amt, cur, BASE_CURRENCY, FALLBACK_USD_RATES),
          baseCurrency: BASE_CURRENCY,
        });

        const expectedSafe = includeBeepInSafe ? addMoney(bankBal, beepBal) : bankBal;
        assert.equal(toCents(safe.liquidTotal), toCents(expectedSafe));
        assert.equal(toCents(safe.safeToSpend), toCents(expectedSafe));

        // Net Worth includes bank + stored_value balances
        const totalNetWorthAssets = addMoney(addMoney(bankBal, beepBal), rfidBal);
        assert.ok(toCents(totalNetWorthAssets) >= toCents(safe.safeToSpend));
      }
    ),
    {numRuns: 100}
  );
});
