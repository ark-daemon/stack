import { beforeEach, describe, expect, test } from 'vitest';
import {
  convertCurrency,
  convertIsoCurrencyToAccount,
  getCachedFxRateSync,
} from './fx';

describe('fx conversion service', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('returns unchanged amount for matching currencies and 1:1 USD/USDT parity', () => {
    expect(convertCurrency(1234.56, 'PHP', 'PHP', 58)).toBe(1234.56);
    expect(convertCurrency(250, 'USD', 'USDT', 58)).toBe(250);
    expect(convertCurrency(250, 'USDT', 'USD', 58)).toBe(250);
  });

  test('converts cleanly between PHP and USD/USDT and falls back when rate <= 0', () => {
    expect(convertCurrency(5800, 'PHP', 'USD', 58)).toBe(100);
    expect(convertCurrency(100, 'USDT', 'PHP', 58)).toBe(5800);
    expect(convertCurrency(5785, 'PHP', 'USD', 0)).toBeCloseTo(100, 4);
  });

  test('converts foreign ISO travel currencies to PHP or USD using override rate', () => {
    // 10 USD -> PHP 580 using explicit override
    expect(convertIsoCurrencyToAccount(10, 'USD', 'PHP', 58)).toBe(580);
    // 13.4 SGD at fallback rate 1.34 USD -> 10 USD -> 580 PHP
    expect(convertIsoCurrencyToAccount(13.4, 'SGD', 'PHP', 58)).toBe(580);
    // 1540 JPY at fallback rate 154 -> 10 USD
    expect(convertIsoCurrencyToAccount(1540, 'JPY', 'USD', 58)).toBe(10);
  });

  test('converts across any supported currency pair cleanly', () => {
    // 13.4 SGD at fallback rate 1.34 USD -> 10 USD -> 580 PHP
    expect(convertCurrency(13.4, 'SGD', 'PHP', 58)).toBeCloseTo(580, 4);
    expect(convertCurrency(580, 'PHP', 'SGD', 58)).toBeCloseTo(13.4, 4);
    // 1540 JPY at fallback rate 154 -> 10 USD -> 13.4 SGD
    expect(convertCurrency(1540, 'JPY', 'SGD', 58)).toBeCloseTo(13.4, 4);
  });

  test('returns fallback FX rate snapshot when cache is empty', () => {
    const snap = getCachedFxRateSync();
    expect(snap.source).toBe('fallback');
    expect(snap.usdToPhp).toBeCloseTo(57.85, 2);
  });
});
