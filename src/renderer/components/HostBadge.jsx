// Page identity, read-only (Box 1 2.6): reload button, padlock and the real host name.
// It is not an address bar: it cannot be edited or typed into. Click copies the host.

import React from 'react';
import { useApp } from '../state/AppContext.jsx';
import Icon from './Icon.jsx';

export default function HostBadge({ item }) {
  const { actions } = useApp();
  const host = item.host || '';
  if (!host) return null;
  return (
    <button type="button" className={`host-text${item.secure ? '' : ' insecure'}`} onClick={() => actions.copyHost(host)} aria-label={`Page host ${host}${item.secure ? ', secure' : ', not secure'}. Click to copy.`}>
      <Icon name={item.secure ? 'lock' : 'warning'} size={14} />
      <span>{host}</span>
    </button>
  );
}
