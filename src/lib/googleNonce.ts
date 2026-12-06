export interface GoogleNoncePair {
  rawNonce: string;
  hashedNonce: string | null;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Generates a cryptographically random raw nonce (`crypto.getRandomValues`)
 * and its SHA-256 hex digest (`crypto.subtle.digest`) for Google Identity Services.
 *
 * Pass `hashedNonce` to `google.accounts.id.initialize({ nonce: hashedNonce })`,
 * and pass `rawNonce` to `supabase.auth.signInWithIdToken({ provider: 'google', token, nonce: rawNonce })`.
 */
export async function generateGoogleNonce(): Promise<GoogleNoncePair> {
  if (typeof globalThis.crypto?.getRandomValues !== 'function') {
    return {rawNonce: '', hashedNonce: null};
  }

  const buf = new Uint8Array(32);
  globalThis.crypto.getRandomValues(buf);
  const rawNonce = bytesToHex(buf);

  if (!globalThis.crypto?.subtle?.digest) {
    return {rawNonce, hashedNonce: null};
  }

  const encoded = new TextEncoder().encode(rawNonce);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  return {
    rawNonce,
    hashedNonce: bytesToHex(new Uint8Array(digest)),
  };
}

export const generateGoogleNoncePair = generateGoogleNonce;
