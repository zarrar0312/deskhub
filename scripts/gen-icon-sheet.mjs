// Generates docs/qa/icon-weights/icons-data.js from the exact installed @phosphor-icons/react@2.1.10 package.
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  Bell,
  ArrowClockwise,
  CaretLeft,
  CaretRight,
  X,
  Check,
  Plus,
  PencilSimple,
} from '@phosphor-icons/react';

const ICONS = [
  ['Bell', Bell],
  ['ArrowClockwise', ArrowClockwise],
  ['CaretLeft', CaretLeft],
  ['CaretRight', CaretRight],
  ['X', X],
  ['Check', Check],
  ['Plus', Plus],
  ['PencilSimple', PencilSimple],
];

const WEIGHTS = ['light', 'regular', 'duotone'];

const rows = ICONS.map(([name, Comp]) => ({
  name,
  svgs: Object.fromEntries(
    WEIGHTS.map((w) => [
      w,
      renderToStaticMarkup(React.createElement(Comp, { size: 20, weight: w, 'aria-hidden': 'true' })),
    ]),
  ),
}));

const out = `// Auto-generated offline from @phosphor-icons/react@2.1.10 (MIT)
(function () {
  const ROWS = ${JSON.stringify(rows, null, 2)};
  const root = document.getElementById('root');
  for (const theme of ['light', 'dark']) {
    const panel = document.createElement('section');
    panel.className = 'panel ' + theme;
    const h2 = document.createElement('h2');
    h2.textContent = theme === 'light' ? 'Light (#FFFFFF / #0A0A0A)' : 'Dark (#0A0A0A / #EDEDED)';
    panel.appendChild(h2);
    const table = document.createElement('table');
    table.innerHTML = '<thead><tr><th>Icon</th><th>Light (0.94px)</th><th>Regular (1.25px)</th><th>Duotone</th></tr></thead>';
    const tbody = document.createElement('tbody');
    for (const row of ROWS) {
      const tr = document.createElement('tr');
      const tdName = document.createElement('td');
      tdName.textContent = row.name;
      tr.appendChild(tdName);
      for (const w of ['light', 'regular', 'duotone']) {
        const td = document.createElement('td');
        const box = document.createElement('span');
        box.className = 'cell-box';
        box.innerHTML = row.svgs[w];
        td.appendChild(box);
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    panel.appendChild(table);
    root.appendChild(panel);
  }
})();
`;

const target = path.resolve('docs/qa/icon-weights/icons-data.js');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, out, 'utf8');
console.log('Wrote', target, 'with', rows.length, 'icons x', WEIGHTS.length, 'weights.');
