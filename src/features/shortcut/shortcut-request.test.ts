import { Settings } from 'react-native';

import {
  clearShortcutLaunch,
  isFreshRequest,
  isShortcutLaunchPending,
  markShortcutLaunch,
  SHORTCUT_REQUEST_KEY,
  takeShortcutRequest,
} from './shortcut-request';

// Jest has no native SettingsManager (UserDefaults), so stand in for it.
jest.mock('react-native/Libraries/Settings/Settings', () => ({
  __esModule: true,
  default: { get: jest.fn(), set: jest.fn(), watchKeys: jest.fn(), clearWatch: jest.fn() },
}));

const NOW_MS = Date.UTC(2026, 10, 18, 6, 0, 0);
const NOW_S = NOW_MS / 1000;

describe('isFreshRequest', () => {
  it.each([NOW_S, NOW_S - 5, NOW_S - 60, NOW_S + 2])('accepts a request written at %p', (value) => {
    expect(isFreshRequest(value, NOW_MS)).toBe(true);
  });

  it.each([0, -1, NOW_S - 61, NOW_S - 86_400, '123', null, undefined])('ignores %p', (value) => {
    expect(isFreshRequest(value, NOW_MS)).toBe(false);
  });
});

describe('takeShortcutRequest', () => {
  let stored: Record<string, unknown>;

  beforeEach(() => {
    jest.clearAllMocks();
    stored = {};
    jest.mocked(Settings.get).mockImplementation((key: string) => stored[key]);
    jest.mocked(Settings.set).mockImplementation((values: object) => Object.assign(stored, values));
    jest.spyOn(Date, 'now').mockReturnValue(NOW_MS);
  });

  afterEach(() => jest.restoreAllMocks());

  it('uses a fresh request once', () => {
    stored[SHORTCUT_REQUEST_KEY] = NOW_S - 1;
    expect(takeShortcutRequest()).toBe(true);
    expect(stored[SHORTCUT_REQUEST_KEY]).toBe(0);
    expect(takeShortcutRequest()).toBe(false);
  });

  it('clears an old request without using it', () => {
    stored[SHORTCUT_REQUEST_KEY] = NOW_S - 3600;
    expect(takeShortcutRequest()).toBe(false);
    expect(stored[SHORTCUT_REQUEST_KEY]).toBe(0);
  });

  it('does nothing when no request was written', () => {
    expect(takeShortcutRequest()).toBe(false);
    expect(Settings.set).not.toHaveBeenCalled();
  });
});

describe('shortcut launch mark', () => {
  it('stays set until the next expense clears it', () => {
    expect(isShortcutLaunchPending()).toBe(false);
    markShortcutLaunch();
    expect(isShortcutLaunchPending()).toBe(true);
    clearShortcutLaunch();
    expect(isShortcutLaunchPending()).toBe(false);
  });
});
