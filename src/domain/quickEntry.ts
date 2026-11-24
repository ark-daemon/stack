import { type Account, type Transaction } from '../db';
import { recordTransaction } from './ledger';
import {
  parseWithRegex,
  parseWithGemini,
  type ParsedQuickEntry,
} from '../services/parser';

export interface QuickEntryOptions {
  aiParsingEnabled?: boolean;
  geminiApiKey?: string;
  usdToPhpRate?: number;
}

export interface QuickEntryExecutionResult {
  entry: ParsedQuickEntry;
  transaction: Transaction;
}

/**
 * Deep Quick-Entry Intake Module:
 * Unifies instant 0ms offline regex parsing with optional Tier 2 Gemini 2.5 Flash AI fallback.
 * Encapsulates the entire ingestion cascade and ledger recording behind a clean, deterministic seam.
 */

/**
 * Generates an instant, zero-latency preview for typing inputs using Tier 1 Regex.
 */
export function previewQuickEntry(
  rawInput: string,
  accounts: Account[],
  usdToPhpRate?: number
): ParsedQuickEntry | null {
  if (!rawInput.trim()) return null;
  return parseWithRegex(rawInput, accounts, usdToPhpRate);
}

/**
 * Resolves a quick-entry submission by evaluating Tier 1 regex first,
 * falling back to Tier 2 Gemini Flash AI if enabled.
 */
export async function ingestQuickEntry(
  rawInput: string,
  accounts: Account[],
  options?: QuickEntryOptions
): Promise<ParsedQuickEntry | null> {
  const input = rawInput.trim();
  if (!input) return null;

  // Tier 1: Instant local regex
  const localMatch = parseWithRegex(input, accounts, options?.usdToPhpRate);
  if (localMatch) {
    return localMatch;
  }

  // Tier 2: Gemini Flash AI Fallback
  if (options?.aiParsingEnabled && options?.geminiApiKey?.trim()) {
    return parseWithGemini(input, accounts, options.geminiApiKey);
  }

  return null;
}

/**
 * Atomically parses and records a quick-entry string into the ledger.
 */
export async function executeQuickEntry(
  rawInput: string,
  accounts: Account[],
  options?: QuickEntryOptions
): Promise<QuickEntryExecutionResult | null> {
  const entry = await ingestQuickEntry(rawInput, accounts, options);
  if (!entry) return null;

  const srcAccount = accounts.find((a) => a.id === entry.sourceAccountId);
  const currency = srcAccount?.currency || 'PHP';

  const transaction = await recordTransaction({
    amount: entry.amount,
    usdToPhpRate: options?.usdToPhpRate,
    currency,
    type: entry.type,
    category: entry.category,
    sourceAccountId: entry.sourceAccountId,
    targetAccountId: entry.targetAccountId,
    date: entry.dateIso || new Date().toISOString(),
    note: entry.note,
    tags: entry.tags,
  });

  return { entry, transaction };
}

export type { ParsedQuickEntry };
