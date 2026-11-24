/**
 * Pure Household display-name and auth/invite URL helpers.
 * Zero browser `window` or database dependencies.
 */

export function deriveDisplayName(params: {
  savedName?: string | null;
  metadataName?: string | null;
  email?: string | null;
}): string {
  const saved = params.savedName?.trim();
  if (saved && saved !== 'You') {
    return saved;
  }

  const meta = params.metadataName?.trim();
  if (meta) {
    const firstToken = meta.split(/\s+/)[0];
    if (firstToken) return firstToken;
  }

  const emailPrefix = params.email?.trim().split('@')[0]?.trim();
  if (emailPrefix) {
    return emailPrefix.charAt(0).toUpperCase() + emailPrefix.slice(1);
  }

  return 'You';
}

export function parseInviteSearchParam(search: string): {
  partnerEmail: string | null;
  cleanedSearch: string;
} {
  const params = new URLSearchParams(search);
  const raw = params.get('partner')?.trim().toLowerCase() ?? '';
  if (!raw || !raw.includes('@')) {
    return { partnerEmail: null, cleanedSearch: search };
  }

  params.delete('partner');
  const qs = params.toString();
  return {
    partnerEmail: raw,
    cleanedSearch: qs ? `?${qs}` : '',
  };
}

export function stripOAuthCallbackSearchParams(search: string): {
  changed: boolean;
  cleanedSearch: string;
} {
  const params = new URLSearchParams(search);
  const hadOAuth = params.has('code') || params.has('state');
  if (!hadOAuth) {
    return { changed: false, cleanedSearch: search };
  }

  params.delete('code');
  params.delete('state');
  const qs = params.toString();
  return {
    changed: true,
    cleanedSearch: qs ? `?${qs}` : '',
  };
}

export function buildPartnerInviteUrl(
  baseOriginAndPath: string,
  userEmail?: string | null
): string {
  const emailForInvite = userEmail?.trim().toLowerCase() ?? '';
  if (!emailForInvite) return baseOriginAndPath;
  const joiner = baseOriginAndPath.includes('?') ? '&' : '?';
  return `${baseOriginAndPath}${joiner}partner=${encodeURIComponent(emailForInvite)}`;
}
