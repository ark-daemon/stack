import {generateGoogleNonce, type GoogleNoncePair} from './googleNonce';

export {generateGoogleNonce, generateGoogleNonce as generateGoogleNoncePair, type GoogleNoncePair};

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
    itp_support?: boolean;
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
const GIS_LOAD_TIMEOUT_MS = 8000;
let gisLoadPromise: Promise<GoogleIdentityApi> | null = null;

/**
 * Loads Google Identity Services (`gsi/client`) lazily once and resolves `window.google.accounts.id`.
 * Fails silently with a rejected promise (no console errors) if offline or blocked by tracker blockers.
 */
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
    let settled = false;
    let activeScript: HTMLScriptElement | null = null;
    let detachListeners = () => {};

    const cleanup = (removeScript: boolean) => {
      window.clearTimeout(timeoutId);
      detachListeners();
      if (removeScript && !window.google?.accounts?.id) {
        activeScript?.remove();
      }
    };

    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      gisLoadPromise = null;
      cleanup(true);
      reject(new Error('Google Sign-In timed out.'));
    }, GIS_LOAD_TIMEOUT_MS);

    const finish = () => {
      if (settled) return;
      settled = true;
      const api = window.google?.accounts?.id;
      if (api) {
        cleanup(false);
        resolve(api);
      } else {
        gisLoadPromise = null;
        cleanup(true);
        reject(new Error('Google Sign-In did not initialize.'));
      }
    };

    const fail = () => {
      if (settled) return;
      settled = true;
      gisLoadPromise = null;
      cleanup(true);
      reject(new Error('Could not load Google Sign-In script.'));
    };

    const scriptEl = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`
    );
    if (scriptEl) {
      activeScript = scriptEl;
      if (window.google?.accounts?.id) {
        finish();
        return;
      }
      scriptEl.addEventListener('load', finish, {once: true});
      scriptEl.addEventListener('error', fail, {once: true});
      detachListeners = () => {
        scriptEl.removeEventListener('load', finish);
        scriptEl.removeEventListener('error', fail);
      };
      return;
    }

    const script = document.createElement('script');
    activeScript = script;
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = finish;
    script.onerror = fail;
    detachListeners = () => {
      script.onload = null;
      script.onerror = null;
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}
