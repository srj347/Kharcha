import { router } from 'expo-router';

import type { CategoryTint } from '@/db/types';

export interface ActivityTemplate {
  name: string;
  icon: string;
  tint: CategoryTint;
  description: string;
}

// Starting points on the empty Activities tab. The user can change everything.
export const ACTIVITY_TEMPLATES: ActivityTemplate[] = [
  { name: 'Trip', icon: 'airplane', tint: 'blue', description: 'travel, stay, food and shopping on a trip' },
  { name: 'Temple visit', icon: 'building.columns', tint: 'orange', description: 'travel, offerings and prasad on a temple visit' },
  { name: 'Fitness', icon: 'figure.run', tint: 'green', description: 'gym, sports, protein, running gear and diet food' },
  { name: 'Wedding', icon: 'party.popper', tint: 'rose', description: 'gifts, clothes and travel for a wedding' },
];

// The editor is a root modal, so it opens the same way from Settings, the
// Activities tab and the expense sheet.
export function openActivityEditor(params: { id?: string; template?: ActivityTemplate } = {}) {
  const { id, template } = params;
  router.push({ pathname: '/activity-editor', params: id ? { id } : template ? { ...template } : {} });
}

export function openActivitiesGuide() {
  router.push('/activities-guide');
}

export function openActivity(id: string) {
  router.push({ pathname: '/activity', params: { id } });
}
