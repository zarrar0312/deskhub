// Exact wording of dialogs and toasts (Box 1 2.8.2 and 2.8.3). Text only.

export function dialogContent(kind, details = {}) {
  switch (kind) {
    case 'D-01':
      return {
        title: 'Delete profile',
        body: `Delete profile '${details.name}'? Its saved logins and data on this laptop will be removed. This cannot be undone.`,
        confirm: 'Delete',
        cancel: 'Cancel',
        destructive: true,
      };
    case 'D-02':
      return {
        title: 'Clear saved logins',
        body: `Clear saved logins for '${details.name}'? You will need to sign in to each platform again.`,
        confirm: 'Clear logins',
        cancel: 'Cancel',
        destructive: true,
      };
    case 'D-03':
      return {
        title: 'Switch profile',
        body: 'Switching profile will close open platforms. Your logins stay saved. Continue?',
        confirm: 'Switch',
        cancel: 'Cancel',
        destructive: false,
      };
    case 'D-04':
      return {
        title: 'Reset settings',
        body: 'Reset Deskhub to its defaults? Profiles and logins are kept.',
        confirm: 'Reset',
        cancel: 'Cancel',
        destructive: true,
      };
    case 'D-05':
      return {
        title: 'Clear everything',
        body: 'Remove all profiles, logins, settings and logs? Deskhub will restart as new.',
        confirm: 'Clear everything',
        cancel: 'Cancel',
        destructive: true,
        requireText: 'RESET',
      };
    default:
      return null;
  }
}

export function toastContent(toast) {
  switch (toast.code) {
    case 'T-01':
      return { text: 'Copied host name.' };
    case 'T-02':
      return { text: `You have ${toast.params.count} open platforms. Sleep the one you used least?`, action: toast.params.leastRecentlyUsed ? 'Sleep it' : null };
    case 'T-03':
      return { text: `${toast.params.name} is sleeping. Reloading...` };
    case 'T-04':
      return { text: 'Settings saved.' };
    case 'T-05':
      return { text: 'Opened in your default browser.' };
    case 'cleared':
      return { text: `Saved logins cleared for ${toast.params.name}.` };
    case 'E-SIGN-002':
      return { text: `Signed out of ${toast.params.name}. ${toast.params.name} ended your session. Sign in again to continue.` };
    default:
      return { text: toast.params && toast.params.text ? toast.params.text : '' };
  }
}
