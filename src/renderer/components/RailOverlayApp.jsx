// Spec 02 §6: Transparent overlay view rendering the exact same Sidebar above live WebContentsViews.
// Never resizes the website on hover; opens/closes bounds via narrow IPC.

import React, { useCallback, useEffect, useState } from 'react';
import Sidebar from './Sidebar.jsx';

export default function RailOverlayApp() {
  const [synced, setSynced] = useState({
    screen: 'platform',
    openGroups: [],
    pinned: false,
    account: null,
    theme: 'light',
    fetchedIcons: {},
  });

  useEffect(() => {
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    document.documentElement.setAttribute('data-theme', synced.theme === 'dark' ? 'dark' : 'light');
  }, [synced.theme]);

  useEffect(() => {
    const unsub = window.deskhub?.events?.onRailState?.((payload) => {
      if (payload && typeof payload === 'object') setSynced((prev) => ({ ...prev, ...payload }));
    });
    return () => { if (unsub) unsub(); };
  }, []);

  const handleOpenChange = useCallback((isOpen) => {
    window.deskhub?.rail?.setOpen?.(Boolean(isOpen));
  }, []);

  const sendCommand = useCallback((cmd) => {
    window.deskhub?.rail?.command?.(cmd);
  }, []);

  return (
    <Sidebar
      pinned={synced.pinned}
      onTogglePin={() => sendCommand({ type: 'togglePin' })}
      account={synced.account}
      theme={synced.theme}
      onToggleTheme={() => sendCommand({ type: 'toggleTheme' })}
      onToggleAccountMenu={() => sendCommand({ type: 'toggleAccount' })}
      fetchedIcons={synced.fetchedIcons}
      overlayState={{ screen: synced.screen, openGroups: synced.openGroups, open: [], platforms: [] }}
      onOpenChange={handleOpenChange}
      onCommand={sendCommand}
    />
  );
}
