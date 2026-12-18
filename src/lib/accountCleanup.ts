import {clearAllLocalReceipts} from './localReceipts';
import {unregisterBrowserPushSubscription} from './pushNotifications';

export interface StorageLike {
  readonly length: number;
  key(index: number): string | null;
  removeItem(key: string): void;
}

export interface LocalDeviceWipeDeps {
  localStorage?: StorageLike | null;
  sessionStorage?: StorageLike | null;
  clearReceipts?: () => Promise<void>;
  unregisterPush?: () => Promise<boolean>;
  resetCache?: () => void;
}

export function isStakdManagedStorageKey(key: string): boolean {
  return (
    key.startsWith('stakd_') ||
    key.startsWith('vela_') ||
    key.startsWith('sb-') ||
    key.includes('supabase.auth.token')
  );
}

function removeManagedKeys(storage: StorageLike | null | undefined): string[] {
  if (!storage) return [];
  const removed: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && isStakdManagedStorageKey(k)) {
        removed.push(k);
      }
    }
    for (const k of removed) {
      storage.removeItem(k);
    }
  } catch {
    // Ignore restricted storage environments
  }
  return removed;
}

/**
 * Completely erases local Stakd state on this device:
 * - All Stakd / Supabase localStorage & sessionStorage keys
 * - Local `stakd_receipts` IndexedDB store
 * - Active browser Web Push subscription (if present)
 * - In-memory store cache
 */
export async function wipeLocalDeviceData(deps?: LocalDeviceWipeDeps): Promise<{
  removedLocalKeys: string[];
  removedSessionKeys: string[];
  clearedReceipts: boolean;
  unregisteredPush: boolean;
}> {
  const ls =
    deps && 'localStorage' in deps
      ? deps.localStorage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  const ss =
    deps && 'sessionStorage' in deps
      ? deps.sessionStorage
      : typeof window !== 'undefined'
        ? window.sessionStorage
        : null;

  const removedLocalKeys = removeManagedKeys(ls);
  const removedSessionKeys = removeManagedKeys(ss);

  let clearedReceipts = false;
  try {
    const clearFn = deps?.clearReceipts ?? clearAllLocalReceipts;
    await clearFn();
    clearedReceipts = true;
  } catch {
    clearedReceipts = false;
  }

  let unregisteredPush = false;
  try {
    const pushFn = deps?.unregisterPush ?? unregisterBrowserPushSubscription;
    unregisteredPush = await pushFn();
  } catch {
    unregisteredPush = false;
  }

  try {
    deps?.resetCache?.();
  } catch {
    // ignore cache reset errors
  }

  return {
    removedLocalKeys,
    removedSessionKeys,
    clearedReceipts,
    unregisteredPush,
  };
}
