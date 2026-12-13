/**
 * Exact integer minor-unit (centavo) arithmetic utility.
 * Prevents IEEE-754 floating-point drift (e.g. 0.1 + 0.2 = 0.30000000000000004)
 * across repeated ledger edits, transfers, reconciliations, and balance replays.
 */

export function toCents(amount: number): number {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return 0;
  // Add a tiny epsilon scaled by sign to avoid binary float boundary errors like 1.005 * 100 = 100.49999999999999
  const scaled = amount * 100;
  return Math.round(scaled + Math.sign(scaled) * 1e-9);
}

export function fromCents(cents: number): number {
  if (typeof cents !== 'number' || !Number.isFinite(cents)) return 0;
  const normalized = Math.round(cents) / 100;
  return Object.is(normalized, -0) ? 0 : normalized;
}

export function roundMoney(amount: number): number {
  return fromCents(toCents(amount));
}

export function addMoney(...values: number[]): number {
  let totalCents = 0;
  for (const val of values) {
    totalCents += toCents(val);
  }
  return fromCents(totalCents);
}

export function subMoney(a: number, b: number): number {
  return fromCents(toCents(a) - toCents(b));
}

export function mulMoney(amount: number, factor: number): number {
  if (!Number.isFinite(amount) || !Number.isFinite(factor)) return 0;
  return roundMoney(amount * factor);
}

export function sumMoney(values: Iterable<number>): number {
  let totalCents = 0;
  for (const val of values) {
    totalCents += toCents(val);
  }
  return fromCents(totalCents);
}

export function isZeroMoney(amount: number): boolean {
  return toCents(amount) === 0;
}
