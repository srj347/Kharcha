import { getOngoingActivity, listActivities } from '@/db/activities.repo';
import type { ActivityHint } from '@/features/extract/extraction.types';
import { Feature, isFeatureOn } from '@/features/flags/feature-flags';

// The open activities the AI may choose from. Empty when the feature is off,
// so the model then gets the same prompt and schema as before activities.
export function activityHints(): ActivityHint[] {
  if (!isFeatureOn(Feature.Activities)) return [];
  return listActivities().map(({ id, name, description }) => ({ id, name, description }));
}

// The ongoing activity's id for an expense that happened at `time`, or null.
// An expense from before the activity started (a late bank SMS) does not join.
export function ongoingActivityIdAt(time: number): string | null {
  if (!isFeatureOn(Feature.Activities)) return null;
  const ongoing = getOngoingActivity();
  return ongoing && time >= ongoing.since ? ongoing.activity.id : null;
}
