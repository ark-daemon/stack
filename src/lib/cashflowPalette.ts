import {useCallback, useEffect, useState} from 'react';

export type CashflowPalette = 'green-red' | 'blue-orange';

const STORAGE_KEY = 'stakd_cashflow_palette_v1';
const CHANGE_EVENT = 'stakd:cashflow-palette-change';

export interface CashflowHexTokens {
  pos: string;
  neg: string;
  warn: string;
  posSoft: string;
  negSoft: string;
}

export function getCashflowPalette(): CashflowPalette {
  if (typeof window === 'undefined') return 'green-red';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw === 'blue-orange' ? 'blue-orange' : 'green-red';
  } catch {
    return 'green-red';
  }
}

export function applyCashflowPalette(palette: CashflowPalette): void {
  if (typeof document !== 'undefined') {
    if (palette === 'blue-orange') {
      document.documentElement.setAttribute('data-cashflow-palette', 'blue-orange');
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
    if (current === 'blue-orange') {
      document.documentElement.setAttribute('data-cashflow-palette', 'blue-orange');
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
  if (palette === 'blue-orange') {
    return isDark
      ? {
          pos: '#38BDF8',
          neg: '#FB923C',
          warn: '#F0B95B',
          posSoft: '#102636',
          negSoft: '#362012',
        }
      : {
          pos: '#0284C7',
          neg: '#EA580C',
          warn: '#B87318',
          posSoft: '#E6F4FC',
          negSoft: '#FFF0E6',
        };
  }
  return isDark
    ? {
        pos: '#2EC9A6',
        neg: '#F26D63',
        warn: '#F0B95B',
        posSoft: '#112B26',
        negSoft: '#351A1A',
      }
    : {
        pos: '#0F8A70',
        neg: '#D64545',
        warn: '#B87318',
        posSoft: '#E6F6F2',
        negSoft: '#FDECEC',
      };
}

export function useCashflowPalette(): [CashflowPalette, (next: CashflowPalette) => void] {
  const [palette, setPaletteState] = useState<CashflowPalette>(() => getCashflowPalette());

  useEffect(() => {
    const onChange = (e: Event) => {
      const custom = e as CustomEvent<CashflowPalette>;
      if (custom.detail === 'green-red' || custom.detail === 'blue-orange') {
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
