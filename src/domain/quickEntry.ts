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
}

export interface QuickEntryExecutionResult {
  entry: ParsedQuickEntry;
  transaction: Transaction;
}

/**
 * Deep Quick-Entry Intake Module:
 * Unifies instant 0ms offline regex parsing with optional Tier 2 Gemini 1.5 Flash AI fallback.
 * Encapsulates the entire ingestion cascade and ledger recording behind a clean, deterministic seam.
 */

/**
 * Generates an instant, zero-latency preview for typing inputs using Tier 1 Regex.
 */
export function previewQuickEntry(
  rawInput: string,
  accounts: Account[]
): ParsedQuickEntry | null {
  if (!rawInput.trim()) return null;
  return parseWithRegex(rawInput, accounts);
}

/**
 * Resolves a quick-entry submission by evaluating Tier 1 regex first,
 * falling back to Tier 2 Gemini 1.5 Flash if enabled.
 */
export async function ingestQuickEntry(
  rawInput: string,
  accounts: Account[],
  options?: QuickEntryOptions
): Promise<ParsedQuickEntry | null> {
  const input = rawInput.trim();
  if (!input) return null;

  // Tier 1: Instant local regex
  const localMatch = parseWithRegex(input, accounts);
  if (localMatch) {
    return localMatch;
  }

  // Tier 2: Gemini 1.5 Flash AI Fallback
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
    currency,
    type: entry.type,
    category: entry.category,
    sourceAccountId: entry.sourceAccountId,
    targetAccountId: entry.targetAccountId,
    date: new Date().toISOString(),
    note: entry.note,
  });

  return { entry, transaction };
}

export type { ParsedQuickEntry };
