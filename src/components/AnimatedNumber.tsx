import React, {useEffect, useRef, useState} from 'react';
import NumberFlow, {type Format} from '@number-flow/react';
import {useReducedMotion, useSpring} from 'motion/react';
import {CURRENCIES, type CurrencyCode} from '../types/finance';

const NUMBER_FLOW_TIMING: EffectTiming = {
  duration: 420,
  easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
};

const INTL_CURRENCY_SUPPORT_CACHE = new Map<string, boolean>();

function isIntlCurrencySupported(currency: CurrencyCode): boolean {
  if (currency === 'USDT') return false;
  const cached = INTL_CURRENCY_SUPPORT_CACHE.get(currency);
  if (cached !== undefined) return cached;
  let supported = false;
  try {
    new Intl.NumberFormat('en-US', {style: 'currency', currency});
    supported = true;
  } catch {
    supported = false;
  }
  INTL_CURRENCY_SUPPORT_CACHE.set(currency, supported);
  return supported;
}

interface AnimatedNumberProps {
  value: number;
  format: (val: number) => string;
  masked?: boolean;
  maskedText?: string;
  className?: string;
}

/**
 * Generic spring-driven ticker for custom formatter callbacks.
 * - Immediately masks without mid-animation leaks when Privacy Mode is enabled
 * - Respects `prefers-reduced-motion` by snapping instantaneously
 */
export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  format,
  masked = false,
  maskedText = '•••••',
  className = '',
}) => {
  const prefersReduced = useReducedMotion();
  const safeValue = Number.isFinite(value) ? value : 0;
  const spring = useSpring(safeValue, {
    stiffness: 220,
    damping: 30,
    mass: 0.7,
  });

  const [displayValue, setDisplayValue] = useState(safeValue);
  const hasMountedRef = useRef(false);

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      spring.jump(safeValue);
      setDisplayValue(safeValue);
      return;
    }
    if (prefersReduced || masked) {
      spring.jump(safeValue);
      setDisplayValue(safeValue);
      return;
    }
    spring.set(safeValue);
  }, [safeValue, prefersReduced, masked, spring]);

  useEffect(() => {
    const unsubscribe = spring.on('change', (latest) => {
      if (Math.abs(latest - safeValue) < 0.005) {
        setDisplayValue(safeValue);
      } else {
        setDisplayValue(latest);
      }
    });
    return unsubscribe;
  }, [spring, safeValue]);

  const text = masked ? maskedText : format(displayValue);

  return (
    <span
      className={`privacy-dissolve tabular-nums ${className}`}
      data-masked={masked ? 'true' : 'false'}
    >
      {text}
    </span>
  );
};

interface AnimatedCurrencyProps {
  value: number;
  currency: CurrencyCode;
  masked?: boolean;
  compact?: boolean;
  signed?: boolean;
  className?: string;
}

export const AnimatedCurrency: React.FC<AnimatedCurrencyProps> = ({
  value,
  currency,
  masked = false,
  compact = false,
  signed = false,
  className = '',
}) => {
  if (masked) {
    return (
      <span
        className={`privacy-dissolve tabular-nums ${className}`}
        data-masked="true"
      >
        •••••
      </span>
    );
  }

  const safeValue = Number.isFinite(value) ? value : 0;
  const meta = CURRENCIES.find((c) => c.code === currency);
  const zeroDec = Boolean(meta && 'zeroDecimal' in meta && meta.zeroDecimal);
  const maxDecimals = zeroDec ? 0 : compact ? 1 : 2;
  const minDecimals = zeroDec ? 0 : compact ? 0 : 2;

  if (isIntlCurrencySupported(currency)) {
    const formatOpts: Format = {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      notation: compact ? 'compact' : 'standard',
      signDisplay: signed ? 'exceptZero' : 'auto',
      maximumFractionDigits: maxDecimals,
      minimumFractionDigits: minDecimals,
    };

    return (
      <NumberFlow
        value={safeValue}
        locales="en-US"
        format={formatOpts}
        transformTiming={NUMBER_FLOW_TIMING}
        spinTiming={NUMBER_FLOW_TIMING}
        respectMotionPreference
        className={`privacy-dissolve tabular-nums ${className}`}
        data-masked="false"
      />
    );
  }

  const signPrefix = safeValue < 0 ? '-' : signed && safeValue > 0 ? '+' : '';
  const symbolPrefix =
    currency === 'USDT' ? 'USDT ' : `${meta?.symbol?.trim() || currency} `;
  const fallbackFormatOpts: Format = {
    style: 'decimal',
    notation: compact ? 'compact' : 'standard',
    maximumFractionDigits: maxDecimals,
    minimumFractionDigits: minDecimals,
  };

  return (
    <NumberFlow
      value={Math.abs(safeValue)}
      locales="en-US"
      prefix={`${signPrefix}${symbolPrefix}`}
      format={fallbackFormatOpts}
      transformTiming={NUMBER_FLOW_TIMING}
      spinTiming={NUMBER_FLOW_TIMING}
      respectMotionPreference
      className={`privacy-dissolve tabular-nums ${className}`}
      data-masked="false"
    />
  );
};

interface AnimatedPercentProps {
  value: number;
  masked?: boolean;
  signed?: boolean;
  className?: string;
}

export const AnimatedPercent: React.FC<AnimatedPercentProps> = ({
  value,
  masked = false,
  signed = false,
  className = '',
}) => {
  if (masked) {
    return (
      <span
        className={`privacy-dissolve tabular-nums ${className}`}
        data-masked="true"
      >
        •••
      </span>
    );
  }

  const safeValue = Number.isFinite(value) ? value : 0;
  const formatOpts: Format = {
    style: 'decimal',
    signDisplay: signed ? 'exceptZero' : 'auto',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  };

  return (
    <NumberFlow
      value={safeValue}
      locales="en-US"
      suffix="%"
      format={formatOpts}
      transformTiming={NUMBER_FLOW_TIMING}
      spinTiming={NUMBER_FLOW_TIMING}
      respectMotionPreference
      className={`privacy-dissolve tabular-nums ${className}`}
      data-masked="false"
    />
  );
};
