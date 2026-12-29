// Refresh icon button with 700ms minimum 360deg spin and aria-busy (spec 08 TB-03..TB-10).

import React, { useEffect, useRef, useState } from 'react';
import { ArrowClockwise } from '@phosphor-icons/react';
import IconButton from './IconButton.jsx';

const MIN_SPIN_MS = 700;

export default function RefreshButton({ onRefresh }) {
  const [spinning, setSpinning] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const timerRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleClick = async () => {
    if (spinning) return;
    setSpinning(true);
    setAnnouncement('');
    const started = performance.now();
    try {
      if (typeof onRefresh === 'function') {
        await onRefresh();
      }
    } finally {
      const elapsed = performance.now() - started;
      const wait = Math.max(0, MIN_SPIN_MS - elapsed);
      timerRef.current = setTimeout(() => {
        if (!mountedRef.current) return;
        setSpinning(false);
        setAnnouncement('Updated');
      }, wait);
    }
  };

  return (
    <>
      <IconButton
        label="Refresh"
        busy={spinning}
        data-testid="p1-refresh-btn"
        onClick={handleClick}
      >
        <span className="p1-refresh-icon" data-spinning={spinning ? 'true' : 'false'}>
          <ArrowClockwise size={20} weight="regular" aria-hidden="true" />
        </span>
      </IconButton>
      <span className="p1-sr-only" aria-live="polite">{announcement}</span>
    </>
  );
}
