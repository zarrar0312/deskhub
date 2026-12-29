// Connects ProfilePill and ProfileDropdown via WAI-ARIA disclosure pattern (specs 10 & 11).

import React, { useId, useRef, useState } from 'react';
import ProfilePill from './ProfilePill.jsx';
import ProfileDropdown from './ProfileDropdown.jsx';

export default function ProfileMenu({
  open,
  onToggle,
  onClose,
  blocked = false,
  currentAccount,
  accounts = [],
  theme = 'dark',
  avatarError = null,
  onSelectAccount,
  onChooseAvatar,
  onChangeTheme,
  onLogout,
  onAddAccount,
}) {
  const dropdownId = useId();
  const pillRef = useRef(null);
  const [anchorRect, setAnchorRect] = useState(null);

  const handleToggle = () => {
    if (pillRef.current) {
      const pillRect = pillRef.current.getBoundingClientRect();
      const stripEl = document.querySelector('.strip');
      const stripBottom = stripEl ? stripEl.getBoundingClientRect().bottom : pillRect.bottom;
      setAnchorRect({ bottom: stripBottom, right: pillRect.right });
    }
    if (onToggle) onToggle();
  };

  return (
    <>
      <ProfilePill
        ref={pillRef}
        displayName={currentAccount?.displayName || 'Signed out'}
        avatarUrl={currentAccount?.avatarUrl || null}
        dropdownOpen={open}
        controlsId={dropdownId}
        blocked={blocked}
        onToggle={handleToggle}
      />
      <ProfileDropdown
        id={dropdownId}
        open={open}
        anchorRect={anchorRect}
        currentAccount={currentAccount}
        accounts={accounts}
        theme={theme}
        avatarError={avatarError}
        onSelectAccount={onSelectAccount}
        onChooseAvatar={onChooseAvatar}
        onChangeTheme={onChangeTheme}
        onLogout={onLogout}
        onAddAccount={onAddAccount}
        onClose={onClose}
        returnFocusRef={pillRef}
      />
    </>
  );
}
