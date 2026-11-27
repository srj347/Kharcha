import { bumpDataVersion } from './data-version';
import { db } from './sql-adapter';

// Small app settings (feature flags, the ongoing activity), kept in the same
// database so that screens refresh after a change, like after any other write.

export function getSetting(key: string): string | null {
  return db().get<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', [key])?.value ?? null;
}

// `null` removes the setting.
export function setSetting(key: string, value: string | null): void {
  if (value === null) {
    db().run('DELETE FROM app_settings WHERE key = ?', [key]);
  } else {
    db().run('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [key, value]);
  }
  bumpDataVersion();
}
