// Spec 02 §2: 44px title strip with rail toggle, verbatim DeskHub SVG wordmark, and native Windows buttons.
// Drags the window; only the rail toggle is no-drag. Nothing else sits in the strip.

import React, { useEffect, useState } from 'react';
import SpecIcon from './SpecIcon.jsx';

export function DeskHubWordmarkSvg({ className = 'dh-tb-wordmark' }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 8461 1515"
      role="img"
      aria-label="DeskHub"
      className={className}
      data-testid="dh-titlebar-wordmark"
      focusable="false"
    >
      <path fill="currentColor" d="M0 0 H264 V1490 H0 Z" />
      <path fill="currentColor" d="M404 0 H549 A745.0 745.0 0 0 1 549 1490 H404 V1226 H549 A481.0 481.0 0 0 0 549 264 H404 Z" />
      <path fill="currentColor" d="M2016.8 1514Q1858.8 1514 1742.8 1443.0Q1626.8 1372 1564.3 1247.5Q1501.8 1123 1501.8 963Q1501.8 802 1566.3 677.5Q1630.8 553 1744.8 481.5Q1858.8 410 2006.8 410Q2158.8 410 2272.8 480.0Q2386.8 550 2449.8 673.5Q2512.8 797 2512.8 959V1028H1748.8Q1753.8 1157 1824.8 1236.0Q1895.8 1315 2022.8 1315Q2117.8 1315 2179.8 1273.5Q2241.8 1232 2263.8 1164H2499.8Q2479.8 1267 2412.3 1346.0Q2344.8 1425 2242.8 1469.5Q2140.8 1514 2016.8 1514ZM1750.8 854H2270.8Q2258.8 741 2189.3 675.5Q2119.8 610 2010.8 610Q1900.8 610 1832.3 675.5Q1763.8 741 1750.8 854Z M3081.4 1515Q2888.4 1515 2758.9 1424.5Q2629.4 1334 2617.4 1164H2866.4Q2874.4 1241 2928.4 1283.5Q2982.4 1326 3077.4 1326Q3168.4 1326 3220.9 1290.0Q3273.4 1254 3273.4 1198Q3273.4 1150 3234.4 1121.0Q3195.4 1092 3129.4 1078L2949.4 1041Q2641.4 977 2641.4 736Q2641.4 590 2757.4 500.5Q2873.4 411 3066.4 411Q3258.4 411 3378.9 505.5Q3499.4 600 3503.4 763H3266.4Q3264.4 692 3211.4 646.0Q3158.4 600 3072.4 600Q2989.4 600 2941.4 637.0Q2893.4 674 2893.4 728Q2893.4 775 2930.4 804.5Q2967.4 834 3033.4 849L3223.4 888Q3380.4 921 3454.9 992.0Q3529.4 1063 3529.4 1179Q3529.4 1282 3471.9 1357.5Q3414.4 1433 3313.4 1474.0Q3212.4 1515 3081.4 1515Z M3685.0 1490V0H3937.0V862H3940.0L4351.0 434H4654.0L4225.0 890L4680.0 1490H4379.0L4033.0 1038L3937.0 1137V1490Z M4778.6 1490V0H5042.6V615H5729.6V0H5994.6V1490H5729.6V844H5042.6V1490Z M6590.2 1511Q6424.2 1511 6319.2 1404.0Q6214.2 1297 6214.2 1094V434H6466.2V1054Q6466.2 1170 6522.2 1230.0Q6578.2 1290 6679.2 1290Q6779.2 1290 6844.7 1228.0Q6910.2 1166 6910.2 1031V434H7163.2V1490H6915.2V1328Q6804.2 1511 6590.2 1511Z M7940.9 1511Q7836.9 1511 7753.4 1466.0Q7669.9 1421 7620.9 1329H7618.9V1490H7370.9V0H7622.9V584H7624.9Q7675.9 497 7757.9 455.0Q7839.9 413 7941.9 413Q8077.9 413 8180.4 482.5Q8282.9 552 8340.4 675.5Q8397.9 799 8397.9 961Q8397.9 1126 8341.4 1249.5Q8284.9 1373 8181.9 1442.0Q8078.9 1511 7940.9 1511ZM7881.9 1300Q7998.9 1300 8070.9 1212.5Q8142.9 1125 8142.9 961Q8142.9 798 8070.9 710.0Q7998.9 622 7881.9 622Q7757.9 622 7683.4 714.5Q7608.9 807 7608.9 961Q7608.9 1115 7683.4 1207.5Q7757.9 1300 7881.9 1300Z" />
    </svg>
  );
}

export default function TitleBar({ railPinned = false, onTogglePin }) {
  const [focused, setFocused] = useState(() => (typeof document !== 'undefined' ? document.hasFocus() : true));

  useEffect(() => {
    const onFocus = () => setFocused(true);
    const onBlur = () => setFocused(false);
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    const unsub = window.deskhub?.events?.onWindowFocus
      ? window.deskhub.events.onWindowFocus((payload) => {
        if (payload && typeof payload.focused === 'boolean') setFocused(payload.focused);
      })
      : () => {};
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
      unsub();
    };
  }, []);

  return (
    <div
      className="dh-titlebar-v2"
      data-focused={focused ? 'true' : 'false'}
      data-testid="dh-titlebar"
    >
      <button
        type="button"
        className="dh-tb-toggle"
        aria-label={railPinned ? 'Unpin sidebar' : 'Pin sidebar'}
        aria-pressed={railPinned ? 'true' : 'false'}
        data-testid="dh-tb-toggle"
        onClick={onTogglePin}
      >
        <SpecIcon name="sidebar-simple" size={20} />
      </button>
      <div className="dh-tb-brand">
        <DeskHubWordmarkSvg />
      </div>
    </div>
  );
}
