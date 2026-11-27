import { router } from 'expo-router';
import { useEffect } from 'react';
import { Settings } from 'react-native';

import { markShortcutLaunch, SHORTCUT_REQUEST_KEY, takeShortcutRequest } from './shortcut-request';

const ADD_TAB = '/';

// dismissTo closes any open sheet (Settings, entry) on the way to the Add tab;
// navigate would open the tabs again inside the sheet.
function openAddTabIfRequested() {
  if (!takeShortcutRequest()) return;
  markShortcutLaunch();
  router.dismissTo(ADD_TAB);
}

// Sends a "Log Expense" shortcut run to the Add tab. The intent can write its
// request before JS starts (cold launch) or while the app runs, so check once
// on mount and then on every change.
export function useShortcutRequests() {
  useEffect(() => {
    openAddTabIfRequested();
    const watchId = Settings.watchKeys(SHORTCUT_REQUEST_KEY, openAddTabIfRequested);
    return () => Settings.clearWatch(watchId);
  }, []);
}
