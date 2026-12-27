'use client';

import { useEffect, useRef, useState } from 'react';
import { formatUZS } from '@asl/shared';

/**
 * Smooth requestAnimationFrame price counter with easeOutCubic easing.
 * Counts smoothly up or down (including back down to 0 so'm) with tabular-nums.
 */
export function AnimatedPrice({
  value = 0,
  lang = 'uz',
  duration = 420,
  className = '',
}) {
  const target = Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0;
  const [display, setDisplay] = useState(target);
  const currentRef = useRef(target);
  const rafRef = useRef(null);

  useEffect(() => {
    const startVal = currentRef.current;
    const endVal = target;

    if (startVal === endVal) {
      setDisplay(endVal);
      return;
    }

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const startTime = performance.now();

    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      // easeOutCubic for silky deceleration
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(startVal + (endVal - startVal) * eased);

      currentRef.current = next;
      setDisplay(next);

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        currentRef.current = endVal;
        setDisplay(endVal);
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [target, duration]);

  return (
    <span className={`tabular-nums ${className}`}>
      {formatUZS(display, lang)}
    </span>
  );
}
