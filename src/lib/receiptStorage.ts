import {supabase} from './supabase';
import {
  deleteLocalReceiptBlobs,
  getLocalReceiptBlob,
  putLocalReceiptBlob,
} from './localReceipts';

export const RECEIPTS_BUCKET = 'transaction-receipts';

// Cache signed URLs / object URLs in memory for the current session so re-opening
// the same receipt lightbox costs zero extra Supabase Storage egress.
const SIGNED_URL_TTL_SECONDS = 60 * 60; // 1 hour
const CACHE_BUFFER_MS = 60 * 1000;

interface CachedReceiptUrl {
  url: string;
  expiresAt: number;
  isObjectUrl: boolean;
}

const receiptUrlCache = new Map<string, CachedReceiptUrl>();

export function evictCachedReceiptUrl(path: string): void {
  const entry = receiptUrlCache.get(path);
  if (!entry) return;
  receiptUrlCache.delete(path);
  if (entry.isObjectUrl) {
    try {
      URL.revokeObjectURL(entry.url);
    } catch {
      // ignore revoke errors
    }
  }
}

function setCachedReceiptUrl(path: string, entry: CachedReceiptUrl): void {
  evictCachedReceiptUrl(path);
  receiptUrlCache.set(path, entry);
}

export function clearCachedReceiptUrls(): void {
  for (const path of Array.from(receiptUrlCache.keys())) {
    evictCachedReceiptUrl(path);
  }
}

export async function uploadReceiptBlob(params: {
  path: string;
  blob: Blob;
  mime: string;
  useSupabase: boolean;
  /** When true (e.g. Wallet Payment QR), always mirror compressed blob to local IndexedDB for zero-signal instant viewing. */
  mirrorLocal?: boolean;
}): Promise<{ok: true; previewUrl: string} | {ok: false; error: string}> {
  const {path, blob, mime, useSupabase, mirrorLocal = false} = params;

  if (useSupabase && supabase) {
    const {error} = await supabase.storage.from(RECEIPTS_BUCKET).upload(path, blob, {
      contentType: mime,
      upsert: true,
      cacheControl: '31536000',
    });
    if (error) {
      return {
        ok: false,
        error: error.message || 'Could not upload image. Please try again.',
      };
    }
    if (mirrorLocal) {
      await putLocalReceiptBlob(path, blob, {synced: true});
    }
    // Cache an object URL locally for the current session so immediately viewing
    // the just-uploaded photo costs zero egress!
    const localObjUrl = URL.createObjectURL(blob);
    setCachedReceiptUrl(path, {
      url: localObjUrl,
      expiresAt: Date.now() + SIGNED_URL_TTL_SECONDS * 1000,
      isObjectUrl: true,
    });
    return {ok: true, previewUrl: localObjUrl};
  }

  // Local / Demo IndexedDB fallback (unsynced local-only — never evicted by LRU)
  await putLocalReceiptBlob(path, blob, {synced: false});
  const objectUrl = URL.createObjectURL(blob);
  setCachedReceiptUrl(path, {
    url: objectUrl,
    expiresAt: Number.POSITIVE_INFINITY,
    isObjectUrl: true,
  });
  return {ok: true, previewUrl: objectUrl};
}

export async function resolveReceiptUrl(params: {
  path: string;
  useSupabase: boolean;
  /** When true (e.g. Wallet Payment QR), check local IndexedDB first for instant offline display. */
  preferLocal?: boolean;
}): Promise<string | null> {
  const {path, useSupabase, preferLocal = false} = params;
  if (!path) return null;

  const cached = receiptUrlCache.get(path);
  if (cached && cached.expiresAt - CACHE_BUFFER_MS > Date.now()) {
    return cached.url;
  }
  if (cached) {
    evictCachedReceiptUrl(path);
  }

  if (preferLocal) {
    const localBlob = await getLocalReceiptBlob(path);
    if (localBlob) {
      const objectUrl = URL.createObjectURL(localBlob);
      setCachedReceiptUrl(path, {
        url: objectUrl,
        expiresAt: Number.POSITIVE_INFINITY,
        isObjectUrl: true,
      });
      return objectUrl;
    }
  }

  if (useSupabase && supabase) {
    const {data, error} = await supabase.storage
      .from(RECEIPTS_BUCKET)
      .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
    if (!error && data?.signedUrl) {
      setCachedReceiptUrl(path, {
        url: data.signedUrl,
        expiresAt: Date.now() + SIGNED_URL_TTL_SECONDS * 1000,
        isObjectUrl: false,
      });
      return data.signedUrl;
    }
    // Fall back to local IndexedDB just in case the file was stored offline
  }

  const blob = await getLocalReceiptBlob(path);
  if (!blob) return null;
  const objectUrl = URL.createObjectURL(blob);
  setCachedReceiptUrl(path, {
    url: objectUrl,
    expiresAt: Number.POSITIVE_INFINITY,
    isObjectUrl: true,
  });
  return objectUrl;
}

export async function deleteReceiptObjects(params: {
  paths: string[];
  useSupabase: boolean;
}): Promise<void> {
  const uniquePaths = Array.from(new Set(params.paths.filter(Boolean)));
  if (uniquePaths.length === 0) return;

  for (const p of uniquePaths) {
    evictCachedReceiptUrl(p);
  }

  // Always clean local IndexedDB as well
  await deleteLocalReceiptBlobs(uniquePaths);

  if (params.useSupabase && supabase) {
    try {
      await supabase.storage.from(RECEIPTS_BUCKET).remove(uniquePaths);
    } catch {
      // Non-fatal: storage cleanup failure must not block ledger operations
    }
  }
}

export async function downloadReceiptImage(params: {
  url: string;
  filename: string;
}): Promise<void> {
  const {url, filename} = params;
  try {
    // Fetch into a blob so cross-origin signed Supabase URLs download cleanly instead of navigating
    const res = await fetch(url);
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  } catch {
    // Fallback direct anchor
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
}
