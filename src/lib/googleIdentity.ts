export interface GoogleNoncePair {
  rawNonce: string;
  hashedNonce: string | null;
}

export interface GoogleCredentialResponse {
  credential?: string;
  select_by?: string;
}

export interface GooglePromptMomentNotification {
  isDisplayMoment?: () => boolean;
  isDisplayed?: () => boolean;
  isNotDisplayed?: () => boolean;
  getNotDisplayedReason?: () => string;
  isSkippedMoment?: () => boolean;
  getSkippedReason?: () => string;
  isDismissedMoment?: () => boolean;
}

export interface GoogleIdentityApi {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    nonce?: string;
    context?: 'signin' | 'signup' | 'use';
    ux_mode?: 'popup' | 'redirect';
    use_fedcm_for_prompt?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon';
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      logo_alignment?: 'left' | 'center';
      width?: number | string;
    }
  ) => void;
  prompt: (listener?: (notification: GooglePromptMomentNotification) => void) => void;
  cancel?: () => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleIdentityApi;
      };
    };
  }
}

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
let gisLoadPromise: Promise<GoogleIdentityApi> | null = null;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Generates a random raw nonce + its SHA-256 lowercase hex digest for Google Identity Services. */
export async function generateGoogleNoncePair(): Promise<GoogleNoncePair> {
  const buf = new Uint8Array(32);
  globalThis.crypto.getRandomValues(buf);
  const rawNonce = bytesToHex(buf);

  if (!globalThis.crypto?.subtle) {
    return {rawNonce, hashedNonce: null};
  }
  const encoded = new TextEncoder().encode(rawNonce);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  return {
    rawNonce,
    hashedNonce: bytesToHex(new Uint8Array(digest)),
  };
}

/** Loads Google Identity Services (`gsi/client`) once and resolves `window.google.accounts.id`. */
export function loadGoogleIdentityScript(): Promise<GoogleIdentityApi> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Google Sign-In requires a browser window.'));
  }
  const existing = window.google?.accounts?.id;
  if (existing) {
    return Promise.resolve(existing);
  }
  if (gisLoadPromise) {
    return gisLoadPromise;
  }

  gisLoadPromise = new Promise<GoogleIdentityApi>((resolve, reject) => {
    const scriptEl = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`
    );
    const finish = () => {
      const api = window.google?.accounts?.id;
      if (api) {
        resolve(api);
      } else {
        gisLoadPromise = null;
        reject(new Error('Google Sign-In did not initialize.'));
      }
    };
    const fail = () => {
      gisLoadPromise = null;
      reject(new Error('Could not load Google Sign-In script.'));
    };

    if (scriptEl) {
      scriptEl.addEventListener('load', finish, {once: true});
      scriptEl.addEventListener('error', fail, {once: true});
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = finish;
    script.onerror = fail;
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}
