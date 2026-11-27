import { Settings } from 'react-native';

// LogExpenseIntent (plugins/ios/LogExpenseIntent.swift) writes the time it ran,
// in seconds, to UserDefaults under this key, after iOS opens the app.
export const SHORTCUT_REQUEST_KEY = 'kharcha.shortcutRequestedAt';

// A request older than this was left over (for example, the app was closed
// before it read it), so it must not send a later normal launch to the Add tab.
const MAX_REQUEST_AGE_MS = 60_000;

export function isFreshRequest(value: unknown, nowMs: number): boolean {
  if (typeof value !== 'number' || value <= 0) return false;
  const ageMs = nowMs - value * 1000;
  return Math.abs(ageMs) <= MAX_REQUEST_AGE_MS;
}

// True after a shortcut run (the intent or a kharcha://record link) until the
// next voice expense is handled, so that expense is saved as "shortcut".
// Kept here, not in route params: going to an Add tab that is already shown
// does not deliver new params.
let shortcutLaunchPending = false;

export function markShortcutLaunch() {
  shortcutLaunchPending = true;
}

export function isShortcutLaunchPending(): boolean {
  return shortcutLaunchPending;
}

export function clearShortcutLaunch() {
  shortcutLaunchPending = false;
}

// Reads and clears the request, so each shortcut run is used once.
export function takeShortcutRequest(): boolean {
  const value = Settings.get(SHORTCUT_REQUEST_KEY);
  if (value === undefined || value === 0) return false;
  Settings.set({ [SHORTCUT_REQUEST_KEY]: 0 });
  return isFreshRequest(value, Date.now());
}
