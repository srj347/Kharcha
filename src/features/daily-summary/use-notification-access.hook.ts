import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

export enum NotificationAccess {
  Unknown = 'unknown', // still reading
  Allowed = 'allowed',
  CanAsk = 'canAsk',
  Blocked = 'blocked', // refused; only iOS Settings can turn it on
}

async function readAccess(): Promise<NotificationAccess> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return NotificationAccess.Allowed;
  return current.canAskAgain ? NotificationAccess.CanAsk : NotificationAccess.Blocked;
}

// Read again on each return to the app, as the user may have changed it in
// iOS Settings. `refresh` reads it after Kharcha asked.
export function useNotificationAccess(): { access: NotificationAccess; refresh: () => void } {
  const [access, setAccess] = useState(NotificationAccess.Unknown);

  const refresh = useCallback(() => {
    readAccess()
      .then(setAccess)
      .catch(() => setAccess(NotificationAccess.Blocked));
  }, []);

  useEffect(() => {
    refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  return { access, refresh };
}
