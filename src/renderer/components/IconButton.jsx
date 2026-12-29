// Shared 32x32 icon-only button for the Phase 1 top bar (spec 08 §5, TB-06, TB-09).
// Uses aria-label only — no tooltips.

import React, { forwardRef } from 'react';

const IconButton = forwardRef(function IconButton(
  {
    label,
    className = '',
    busy = false,
    disabled = false,
    onClick,
    children,
    ...rest
  },
  ref,
) {
  const isDisabled = Boolean(disabled || busy);
  return (
    <button
      ref={ref}
      type="button"
      className={`p1-btn p1-icon-btn${className ? ` ${className}` : ''}`}
      aria-label={label}
      aria-busy={busy ? 'true' : undefined}
      aria-disabled={isDisabled ? 'true' : undefined}
      onClick={(e) => {
        if (isDisabled) {
          e.preventDefault();
          return;
        }
        if (onClick) onClick(e);
      }}
      {...rest}
    >
      {children}
    </button>
  );
});

export default IconButton;
