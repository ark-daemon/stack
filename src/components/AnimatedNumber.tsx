import React, {useEffect, useRef, useState} from 'react';
import {useReducedMotion, useSpring} from 'motion/react';
import {formatCurrency, formatPercent} from '../lib/format';
import type {CurrencyCode} from '../types/finance';

interface AnimatedNumberProps {
  value: number;
  format: (val: number) => string;
  masked?: boolean;
  maskedText?: string;
  className?: string;
}

/**
 * Critically damped spring numeric ticker for balances, KPIs, and percentages.
 * - Zero layout jitter when paired with `font-mono tabular-nums`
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
}) => (
  <AnimatedNumber
    value={value}
    masked={masked}
    format={(val) => formatCurrency(val, currency, {compact, signed, masked: false})}
    className={className}
  />
);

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
}) => (
  <AnimatedNumber
    value={value}
    masked={masked}
    maskedText="•••"
    format={(val) => formatPercent(val, signed)}
    className={className}
  />
);
