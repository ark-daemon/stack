import {useCallback, useEffect, useState} from 'react';

export type CashflowPalette = 'blue-coral' | 'teal-coral';

const STORAGE_KEY = 'stakd_cashflow_palette_v2';
const LEGACY_STORAGE_KEY = 'stakd_cashflow_palette_v1';
const CHANGE_EVENT = 'stakd:cashflow-palette-change';

export interface CashflowHexTokens {
  pos: string;
  neg: string;
  warn: string;
  posSoft: string;
  negSoft: string;
}

export function getCashflowPalette(): CashflowPalette {
  if (typeof window === 'undefined') return 'blue-coral';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'teal-coral' || raw === 'blue-coral') return raw;
    // Migrate older v1 users cleanly to our harmonized default unless they explicitly pick teal
    const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy === 'blue-orange') return 'blue-coral';
    return 'blue-coral';
  } catch {
    return 'blue-coral';
  }
}

export function applyCashflowPalette(palette: CashflowPalette): void {
  if (typeof document !== 'undefined') {
    if (palette === 'teal-coral') {
      document.documentElement.setAttribute('data-cashflow-palette', 'teal-coral');
    } else {
      document.documentElement.removeAttribute('data-cashflow-palette');
    }
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, palette);
    } catch {
      // ignore storage errors in private browsing
    }
    window.dispatchEvent(new CustomEvent<CashflowPalette>(CHANGE_EVENT, {detail: palette}));
  }
}

export function initCashflowPalette(): CashflowPalette {
  const current = getCashflowPalette();
  if (typeof document !== 'undefined') {
    if (current === 'teal-coral') {
      document.documentElement.setAttribute('data-cashflow-palette', 'teal-coral');
    } else {
      document.documentElement.removeAttribute('data-cashflow-palette');
    }
  }
  return current;
}

export function getCashflowHex(
  isDark: boolean,
  palette: CashflowPalette = getCashflowPalette()
): CashflowHexTokens {
  if (palette === 'teal-coral') {
    return isDark
      ? {
          pos: '#2DD4BF',
          neg: '#FB7185',
          warn: '#F59E0B',
          posSoft: '#102A29',
          negSoft: '#351822',
        }
      : {
          pos: '#0F766E',
          neg: '#DC4C4C',
          warn: '#D97706',
          posSoft: '#E6F7F5',
          negSoft: '#FEF2F2',
        };
  }
  // Default: Cool Cerulean Blue & Warm Coral harmonized with Soft Lilac
  return isDark
    ? {
        pos: '#60A5FA',
        neg: '#FB7185',
        warn: '#F59E0B',
        posSoft: '#13223A',
        negSoft: '#351822',
      }
    : {
        pos: '#2563EB',
        neg: '#DC4C4C',
        warn: '#D97706',
        posSoft: '#EFF6FF',
        negSoft: '#FEF2F2',
      };
}

export function useCashflowPalette(): [CashflowPalette, (next: CashflowPalette) => void] {
  const [palette, setPaletteState] = useState<CashflowPalette>(() => getCashflowPalette());

  useEffect(() => {
    const onChange = (e: Event) => {
      const custom = e as CustomEvent<CashflowPalette>;
      if (custom.detail === 'blue-coral' || custom.detail === 'teal-coral') {
        setPaletteState(custom.detail);
      } else {
        setPaletteState(getCashflowPalette());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        const next = getCashflowPalette();
        initCashflowPalette();
        setPaletteState(next);
      }
    };
    window.addEventListener(CHANGE_EVENT, onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setPalette = useCallback((next: CashflowPalette) => {
    applyCashflowPalette(next);
    setPaletteState(next);
  }, []);

  return [palette, setPalette];
}
