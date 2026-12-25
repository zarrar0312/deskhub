// A segmented choice control (for example Light / Dark / System).

import React from 'react';

export default function Segmented({ label, options, value, onChange }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button type="button" key={option.value} role="radio" aria-checked={value === option.value} className={`segment${value === option.value ? ' selected' : ''}`} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}
