import { useDbQuery } from '@/db/use-db-query.hook';

import { isFeatureOn, type Feature } from './feature-flags';

// True when the feature is on. Re-renders when it is turned on or off.
export function useFeature(feature: Feature): boolean {
  return useDbQuery(() => isFeatureOn(feature), `feature-${feature}`);
}
