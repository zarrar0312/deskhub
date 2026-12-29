// Notification bell button replacing the top-bar theme icon (spec 03 §5, 08 TB-01, 09 §3).

import React, { forwardRef } from 'react';
import { Bell } from '@phosphor-icons/react';
import IconButton from './IconButton.jsx';

const NotificationButton = forwardRef(function NotificationButton(
  { unreadCount = 0, isOpen = false, onClick },
  ref,
) {
  const count = Math.max(0, Number(unreadCount) || 0);
  const label = count > 0 ? `Notifications, ${count} unread` : 'Notifications';

  return (
    <IconButton
      ref={ref}
      label={label}
      className="p1-bell-btn"
      aria-haspopup="dialog"
      aria-expanded={isOpen ? 'true' : 'false'}
      data-testid="p1-notif-bell"
      onClick={onClick}
    >
      <Bell size={20} weight="duotone" aria-hidden="true" />
      {count > 0 && <span className="p1-unread-dot" data-testid="p1-unread-dot" aria-hidden="true" />}
    </IconButton>
  );
});

export default NotificationButton;
