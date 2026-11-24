import { addDays, addMonths, addWeeks, parseISO } from 'date-fns';
import { db, type OlaLoan, type OlaPaymentFrequency } from '../db';
import { resolveActiveActorIdentity } from '../services/household';
import { writeTransactionInActiveTx } from './ledger';

export interface PresetOlaApp {
  id: string;
  name: string;
  accentColor: string;
}

export const PRESET_OLA_APPS: PresetOlaApp[] = [
  { id: 'gloan', name: 'GLoan (GCash)', accentColor: '#2F5D8A' },
  { id: 'ggives', name: 'GGives (GCash)', accentColor: '#3B7EB8' },
  { id: 'gcredit', name: 'GCredit (GCash)', accentColor: '#3B6FA0' },
  { id: 'maya-credit', name: 'Maya Credit / Loan', accentColor: '#247A5C' },
  { id: 'spaylater', name: 'SPayLater (Shopee)', accentColor: '#C4482D' },
  { id: 'sloan', name: 'SLoan (Shopee)', accentColor: '#B55828' },
  { id: 'billease', name: 'Billease', accentColor: '#3B6FA0' },
  { id: 'tala', name: 'Tala', accentColor: '#2C8C74' },
  { id: 'home-credit', name: 'Home Credit', accentColor: '#B64652' },
  { id: 'atome', name: 'Atome', accentColor: '#B37E22' },
  { id: 'juanhand', name: 'JuanHand', accentColor: '#6B5B95' },
  { id: 'lazpaylater', name: 'LazPayLater', accentColor: '#B85C8A' },
  { id: 'custom', name: 'Custom OLA', accentColor: '#6B5B95' },
];

export const OLA_FREQUENCY_LABELS: Record<OlaPaymentFrequency, string> = {
  monthly: 'Monthly (Every month)',
  bimonthly: 'Bi-Monthly (Every 15 days / Kinsenas)',
  biweekly: 'Bi-Weekly (Every 2 weeks)',
  weekly: 'Weekly (Every 7 days)',
  onetime: 'One-Time Due Date',
};

export const OLA_FREQUENCY_SHORT_LABELS: Record<OlaPaymentFrequency, string> = {
  monthly: 'Monthly',
  bimonthly: 'Every 15 days',
  biweekly: 'Every 2 weeks',
  weekly: 'Weekly',
  onetime: 'One-Time',
};

export interface OlaLoanMetrics {
  totalPayable: number;
  amountPaid: number;
  remainingInstallments: number;
  remainingBalance: number;
  interestAndFees: number;
  interestPercentage: number;
  progressPercentage: number;
}

export interface OlaPayoffRecommendation {
  loan: OlaLoan;
  metrics: OlaLoanMetrics;
  rank: number;
  reason: string;
}

export interface CreateOlaLoanParams {
  appName: string;
  loanLabel?: string;
  principalReceived: number;
  installmentAmount: number;
  totalInstallments: number;
  paidInstallments?: number;
  frequency: OlaPaymentFrequency;
  nextDueDate: string;
  paymentAccountId: string;
  accentColor?: string;
  creditReceivedToAccountId?: string;
}

/**
 * Pure computation of totals, remaining debt, interest cost, and completion % for an OLA loan.
 */
export function computeOlaLoanMetrics(
  loan: Pick<
    OlaLoan,
    | 'principalReceived'
    | 'installmentAmount'
    | 'totalInstallments'
    | 'paidInstallments'
  >
): OlaLoanMetrics {
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const totalPayable = round2(loan.installmentAmount * loan.totalInstallments);
  const clampedPaid = Math.max(
    0,
    Math.min(loan.paidInstallments, loan.totalInstallments)
  );
  const amountPaid = round2(loan.installmentAmount * clampedPaid);
  const remainingInstallments = Math.max(0, loan.totalInstallments - clampedPaid);
  const remainingBalance = round2(loan.installmentAmount * remainingInstallments);
  const interestAndFees = round2(totalPayable - loan.principalReceived);
  const interestPercentage =
    loan.principalReceived > 0
      ? Math.round((interestAndFees / loan.principalReceived) * 1000) / 10
      : 0;
  const progressPercentage =
    loan.totalInstallments > 0
      ? Math.min(100, Math.round((clampedPaid / loan.totalInstallments) * 100))
      : 100;

  return {
    totalPayable,
    amountPaid,
    remainingInstallments,
    remainingBalance,
    interestAndFees,
    interestPercentage,
    progressPercentage,
  };
}

/**
 * Advances an ISO due date according to the OLA repayment cadence.
 */
function advanceDueDate(currentDueIso: string, frequency: OlaPaymentFrequency): string {
  const baseDate = parseISO(currentDueIso);
  switch (frequency) {
    case 'monthly':
      return addMonths(baseDate, 1).toISOString();
    case 'bimonthly':
      return addDays(baseDate, 15).toISOString();
    case 'biweekly':
      return addWeeks(baseDate, 2).toISOString();
    case 'weekly':
      return addWeeks(baseDate, 1).toISOString();
    case 'onetime':
    default:
      return baseDate.toISOString();
  }
}

/**
 * Creates a new OLA loan record and optionally credits the cash received into a wallet/bank.
 */
export async function createOlaLoan(params: CreateOlaLoanParams): Promise<OlaLoan> {
  const cleanApp = params.appName.trim();
  if (!cleanApp) {
    throw new Error('OLA app name is required');
  }
  if (!Number.isFinite(params.principalReceived) || params.principalReceived < 0) {
    throw new Error(`Invalid principal received: ${params.principalReceived}`);
  }
  if (!Number.isFinite(params.installmentAmount) || params.installmentAmount <= 0) {
    throw new Error(`Invalid installment amount: ${params.installmentAmount}`);
  }
  const totalInst = Math.floor(params.totalInstallments);
  if (!Number.isFinite(totalInst) || totalInst < 1) {
    throw new Error(`Invalid total installments: ${params.totalInstallments}`);
  }

  const paidInst = Math.max(
    0,
    Math.min(Math.floor(params.paidInstallments || 0), totalInst)
  );
  const matchedPreset = PRESET_OLA_APPS.find(
    (p) => p.name.toLowerCase() === cleanApp.toLowerCase()
  );

  const loan: OlaLoan = {
    id: `ola-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    appName: cleanApp,
    loanLabel: params.loanLabel?.trim() || undefined,
    principalReceived: Math.round(params.principalReceived * 100) / 100,
    installmentAmount: Math.round(params.installmentAmount * 100) / 100,
    totalInstallments: totalInst,
    paidInstallments: paidInst,
    frequency: params.frequency,
    nextDueDate: params.nextDueDate,
    paymentAccountId: params.paymentAccountId,
    accentColor: params.accentColor || matchedPreset?.accentColor || '#6B5B95',
    status: paidInst >= totalInst ? 'paid' : 'active',
    createdAt: new Date().toISOString(),
  };

  const actor = await resolveActiveActorIdentity();

  await db.transaction('rw', [db.loans, db.transactions, db.accounts], async () => {
    await db.loans.put(loan);

    // Optionally deposit borrowed funds into chosen account atomically
    if (params.creditReceivedToAccountId && loan.principalReceived > 0) {
      const destAcc = await db.accounts.get(params.creditReceivedToAccountId);
      if (destAcc) {
        await writeTransactionInActiveTx(
          {
            amount: loan.principalReceived,
            currency: destAcc.currency,
            type: 'income',
            category: 'Loan Proceeds',
            sourceAccountId: destAcc.id,
            date: new Date().toISOString(),
            note: `OLA Loan received from ${loan.appName}${
              loan.loanLabel ? ` (${loan.loanLabel})` : ''
            }`,
          },
          actor
        );
      }
    }
  });

  return loan;
}

/**
 * Pays the next installment for an OLA loan inside one atomic transaction:
 * logs the expense, debits the account, increments paid count, and advances the due date.
 */
export async function payOlaInstallment(loanId: string): Promise<OlaLoan | null> {
  const actor = await resolveActiveActorIdentity();

  return db.transaction(
    'rw',
    [db.loans, db.transactions, db.accounts],
    async () => {
      const loan = await db.loans.get(loanId);
      if (!loan || loan.status === 'paid') return null;

      const account =
        (await db.accounts.get(loan.paymentAccountId)) ||
        (await db.accounts.toCollection().first());

      const nextPaid = Math.min(loan.totalInstallments, loan.paidInstallments + 1);

      if (account) {
        await writeTransactionInActiveTx(
          {
            amount: loan.installmentAmount,
            currency: account.currency,
            type: 'expense',
            category: 'Loan & OLA',
            sourceAccountId: account.id,
            date: new Date().toISOString(),
            note: `OLA Payment (${nextPaid}/${loan.totalInstallments}): ${loan.appName}${
              loan.loanLabel ? ` - ${loan.loanLabel}` : ''
            }`,
          },
          actor
        );
      }

      const isCompleted = nextPaid >= loan.totalInstallments;
      const nextDue = isCompleted
        ? loan.nextDueDate
        : advanceDueDate(loan.nextDueDate, loan.frequency);

      await db.loans.update(loan.id, {
        paidInstallments: nextPaid,
        nextDueDate: nextDue,
        status: isCompleted ? 'paid' : 'active',
      });

      return (await db.loans.get(loan.id)) || null;
    }
  );
}

/**
 * Ranks active OLA loans from highest total fee percentage to lowest so users
 * know which loan costs them the most and should be cleared first.
 */
export function rankOlaLoansForPayoff(loans: OlaLoan[]): OlaPayoffRecommendation[] {
  const evaluated = loans
    .filter((l) => l.status !== 'paid')
    .map((loan) => ({
      loan,
      metrics: computeOlaLoanMetrics(loan),
    }))
    .sort((a, b) => {
      if (b.metrics.interestPercentage !== a.metrics.interestPercentage) {
        return b.metrics.interestPercentage - a.metrics.interestPercentage;
      }
      if (b.metrics.interestAndFees !== a.metrics.interestAndFees) {
        return b.metrics.interestAndFees - a.metrics.interestAndFees;
      }
      return a.metrics.remainingBalance - b.metrics.remainingBalance;
    });

  return evaluated.map((entry, idx) => {
    const { interestPercentage } = entry.metrics;
    let reason = `${interestPercentage}% total fee on borrowed cash`;
    if (interestPercentage <= 0) {
      reason = '0% extra fee — safe to pay on normal schedule';
    } else if (idx === 0) {
      reason = 'Costliest loan rate — clearing this first saves the most';
    }
    return {
      loan: entry.loan,
      metrics: entry.metrics,
      rank: idx + 1,
      reason,
    };
  });
}

/**
 * Deletes an OLA loan record from local storage.
 */
export async function deleteOlaLoan(loanId: string): Promise<void> {
  await db.loans.delete(loanId);
}
