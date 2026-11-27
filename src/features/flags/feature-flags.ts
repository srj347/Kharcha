import { getSetting, setSetting } from '@/db/app-settings.repo';

// Features that can be turned on and off. Activities will be part of a paid
// plan later; until then the user turns it on in Settings. To gate a feature
// by purchase, change `isFeatureOn` only: every screen asks through it.
export enum Feature {
  Activities = 'activities',
  Split = 'split',
  Plan = 'plan',
}

function keyFor(feature: Feature): string {
  return `feature.${feature}`;
}

export function isFeatureOn(feature: Feature): boolean {
  return getSetting(keyFor(feature)) === '1';
}

// Turning a feature off hides it. Its data stays, so turning it on again
// brings everything back.
export function setFeatureOn(feature: Feature, on: boolean): void {
  setSetting(keyFor(feature), on ? '1' : null);
}
