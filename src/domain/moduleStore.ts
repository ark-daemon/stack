import {
  db,
  type CreditCard,
  type CurrencyCode,
  type ForexPosition,
  type InsuranceKind,
  type InsurancePolicy,
  type PremiumCycle,
} from '../db';
import { resolveActiveActorIdentity } from '../services/household';
import { writeTransactionInActiveTx } from './ledger';
import { advancePremiumDueDate, type ModuleId } from './modules';

const HIDDEN_MODULES_KEY = 'hidden_modules';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function loadHiddenModules(): Promise<ModuleId[]> {
  const row = await db.settings.get(HIDDEN_MODULES_KEY);
  return Array.isArray(row?.value) ? (row.value as ModuleId[]) : [];
}

export async function saveHiddenModules(hidden: ModuleId[]): Promise<void> {
  await db.settings.put({
    key: HIDDEN_MODULES_KEY,
    value: Array.from(new Set(hidden)),
  });
}

export async function setModuleHidden(
  id: ModuleId,
  hidden: boolean
): Promise<ModuleId[]> {
  const current = await loadHiddenModules();
  const next = hidden
    ? Array.from(new Set([...current, id]))
    : current.filter((m) => m !== id);
  await saveHiddenModules(next);
  return next;
}

// ---------------------------------------------------------------------------
// Credit cards
// ---------------------------------------------------------------------------

export interface CreateCreditCardInput {
  name: string;
  issuer?: string;
  creditLimit: number;
  statementBalance: number;
  currency: CurrencyCode;
  statementDay: number;
  dueDay: number;
}

export async function createCreditCard(
  input: CreateCreditCardInput
): Promise<CreditCard> {
  const name = input.name.trim();
  if (!name) throw new Error('Card name is required');
  if (!Number.isFinite(input.creditLimit) || input.creditLimit <= 0) {
    throw new Error('Credit limit must be greater than zero');
  }
  const balance = Number.isFinite(input.statementBalance)
    ? Math.max(0, round2(input.statementBalance))
    : 0;

  const card: CreditCard = {
    id: `cc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    issuer: input.issuer?.trim() || undefined,
    creditLimit: round2(input.creditLimit),
    statementBalance: balance,
    currency: (input.currency || 'PHP').trim().toUpperCase(),
    statementDay: Math.min(31, Math.max(1, Math.round(input.statementDay || 1))),
    dueDay: Math.min(31, Math.max(1, Math.round(input.dueDay || 20))),
    createdAt: new Date().toISOString(),
  };

  await db.creditCards.put(card);
  await setModuleHidden('creditCards', false);
  return card;
}

export async function updateCreditCard(
  id: string,
  patch: Partial<Omit<CreditCard, 'id' | 'createdAt'>>
): Promise<void> {
  const existing = await db.creditCards.get(id);
  if (!existing) throw new Error('Credit card not found');
  await db.creditCards.update(id, {
    ...patch,
    ...(patch.creditLimit !== undefined
      ? { creditLimit: Math.max(1, round2(patch.creditLimit)) }
      : {}),
    ...(patch.statementBalance !== undefined
      ? { statementBalance: Math.max(0, round2(patch.statementBalance)) }
      : {}),
    ...(patch.statementDay !== undefined
      ? { statementDay: Math.min(31, Math.max(1, Math.round(patch.statementDay))) }
      : {}),
    ...(patch.dueDay !== undefined
      ? { dueDay: Math.min(31, Math.max(1, Math.round(patch.dueDay))) }
      : {}),
  });
}

export async function recordCreditCardCharge(
  cardId: string,
  amount: number
): Promise<void> {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Charge amount must be positive');
  }
  const card = await db.creditCards.get(cardId);
  if (!card) throw new Error('Credit card not found');
  await db.creditCards.update(cardId, {
    statementBalance: round2(Math.max(0, card.statementBalance + amount)),
  });
}

export async function payCreditCardStatement(params: {
  cardId: string;
  amount: number;
  paymentAccountId: string;
  usdToPhpRate?: number;
}): Promise<void> {
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    throw new Error('Payment amount must be greater than zero');
  }

  const actor = await resolveActiveActorIdentity();
  await db.transaction(
    'rw',
    [db.creditCards, db.transactions, db.accounts],
    async () => {
      const card = await db.creditCards.get(params.cardId);
      if (!card) throw new Error('Credit card not found');
      const paid = round2(params.amount);

      await writeTransactionInActiveTx(
        {
          amount: paid,
          currency: card.currency,
          type: 'expense',
          category: 'Credit Card Payment',
          sourceAccountId: params.paymentAccountId,
          note: `Card payment · ${card.name}`,
          usdToPhpRate: params.usdToPhpRate,
        },
        actor
      );

      await db.creditCards.update(card.id, {
        statementBalance: Math.max(0, round2(card.statementBalance - paid)),
      });
    }
  );
}

export async function deleteCreditCard(id: string): Promise<void> {
  await db.creditCards.delete(id);
}

// ---------------------------------------------------------------------------
// Insurance policies
// ---------------------------------------------------------------------------

export interface CreateInsurancePolicyInput {
  name: string;
  provider: string;
  kind: InsuranceKind;
  coverageAmount: number;
  premiumAmount: number;
  premiumCycle: PremiumCycle;
  currency: CurrencyCode;
  nextDueDate: string;
}

export async function createInsurancePolicy(
  input: CreateInsurancePolicyInput
): Promise<InsurancePolicy> {
  const name = input.name.trim();
  const provider = input.provider.trim();
  if (!name) throw new Error('Policy name is required');
  if (!provider) throw new Error('Provider name is required');
  if (!Number.isFinite(input.premiumAmount) || input.premiumAmount <= 0) {
    throw new Error('Premium amount must be greater than zero');
  }

  const policy: InsurancePolicy = {
    id: `ins-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    provider,
    kind: input.kind,
    coverageAmount: Math.max(0, round2(input.coverageAmount || 0)),
    premiumAmount: round2(input.premiumAmount),
    premiumCycle: input.premiumCycle,
    currency: (input.currency || 'PHP').trim().toUpperCase(),
    nextDueDate: input.nextDueDate || new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };

  await db.insurancePolicies.put(policy);
  await setModuleHidden('insurance', false);
  return policy;
}

export async function updateInsurancePolicy(
  id: string,
  patch: Partial<Omit<InsurancePolicy, 'id' | 'createdAt'>>
): Promise<void> {
  const existing = await db.insurancePolicies.get(id);
  if (!existing) throw new Error('Insurance policy not found');
  await db.insurancePolicies.update(id, {
    ...patch,
    ...(patch.coverageAmount !== undefined
      ? { coverageAmount: Math.max(0, round2(patch.coverageAmount)) }
      : {}),
    ...(patch.premiumAmount !== undefined
      ? { premiumAmount: Math.max(1, round2(patch.premiumAmount)) }
      : {}),
  });
}

export async function recordInsurancePremiumPayment(params: {
  policyId: string;
  paymentAccountId: string;
  usdToPhpRate?: number;
}): Promise<void> {
  const actor = await resolveActiveActorIdentity();
  await db.transaction(
    'rw',
    [db.insurancePolicies, db.transactions, db.accounts],
    async () => {
      const policy = await db.insurancePolicies.get(params.policyId);
      if (!policy) throw new Error('Insurance policy not found');

      await writeTransactionInActiveTx(
        {
          amount: round2(policy.premiumAmount),
          currency: policy.currency,
          type: 'expense',
          category: 'Insurance',
          sourceAccountId: params.paymentAccountId,
          note: `${policy.provider} · ${policy.name}`,
          usdToPhpRate: params.usdToPhpRate,
        },
        actor
      );

      await db.insurancePolicies.update(policy.id, {
        nextDueDate: advancePremiumDueDate(policy),
      });
    }
  );
}

export async function deleteInsurancePolicy(id: string): Promise<void> {
  await db.insurancePolicies.delete(id);
}

// ---------------------------------------------------------------------------
// Forex positions
// ---------------------------------------------------------------------------

export interface CreateForexPositionInput {
  currency: CurrencyCode;
  amount: number;
  entryRate: number;
  baseCurrency: CurrencyCode;
  label?: string;
}

export async function createForexPosition(
  input: CreateForexPositionInput
): Promise<ForexPosition> {
  const currency = (input.currency || '').trim().toUpperCase();
  const baseCurrency = (input.baseCurrency || 'PHP').trim().toUpperCase();
  if (!currency) throw new Error('Currency code is required');
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Units held must be greater than zero');
  }
  if (!Number.isFinite(input.entryRate) || input.entryRate <= 0) {
    throw new Error('Entry rate must be greater than zero');
  }

  const pos: ForexPosition = {
    id: `fx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    currency,
    amount: round2(input.amount),
    entryRate: Math.round(input.entryRate * 10000) / 10000,
    baseCurrency,
    label: input.label?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };

  await db.forexPositions.put(pos);
  await setModuleHidden('forex', false);
  return pos;
}

export async function updateForexPosition(
  id: string,
  patch: Partial<Omit<ForexPosition, 'id' | 'createdAt'>>
): Promise<void> {
  const existing = await db.forexPositions.get(id);
  if (!existing) throw new Error('Forex position not found');
  await db.forexPositions.update(id, {
    ...patch,
    ...(patch.currency !== undefined
      ? { currency: patch.currency.trim().toUpperCase() }
      : {}),
    ...(patch.baseCurrency !== undefined
      ? { baseCurrency: patch.baseCurrency.trim().toUpperCase() }
      : {}),
    ...(patch.amount !== undefined ? { amount: Math.max(0, round2(patch.amount)) } : {}),
    ...(patch.entryRate !== undefined
      ? { entryRate: Math.max(0.0001, Math.round(patch.entryRate * 10000) / 10000) }
      : {}),
  });
}

export async function deleteForexPosition(id: string): Promise<void> {
  await db.forexPositions.delete(id);
}
