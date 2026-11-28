import { router } from 'expo-router';
import { ActionSheetIOS } from 'react-native';

import type { FutureTemplate, RecurringTemplate } from './plan-format';

// Editors are root modals and details are root screens, so they open the same
// way from the Plan tab, a reminder and a link.

export function openRecurringEditor(params: { id?: string; template?: RecurringTemplate } = {}) {
  const { id, template } = params;
  router.push({
    pathname: '/recurring-editor',
    params: id ? { id } : template ? { name: template.name, kind: template.kind, icon: template.icon, everyMonths: String(template.everyMonths), varies: template.amountVaries ? '1' : '0' } : {},
  });
}

export function openRecurring(id: string) {
  router.push({ pathname: '/recurring', params: { id } });
}

export function openFutureEditor(params: { id?: string; template?: FutureTemplate } = {}) {
  const { id, template } = params;
  router.push({ pathname: '/future-expense-editor', params: id ? { id } : template ? { ...template } : {} });
}

export function openFuture(id: string) {
  router.push({ pathname: '/future-expense', params: { id } });
}

export function openIncomeEditor(params: { id?: string; salary?: boolean } = {}) {
  router.push({ pathname: '/income-editor', params: params.id ? { id: params.id } : params.salary ? { salary: '1' } : {} });
}

// The "+" on the Plan tab.
export function chooseWhatToAdd() {
  const options = ['Recurring payment', 'Future expense', 'Income', 'Cancel'];
  ActionSheetIOS.showActionSheetWithOptions(
    {
      title: 'Add to your plan',
      message: 'Recurring payment: EMI, rent, bills\nFuture expense: a trip, school fees\nIncome: salary, freelance work',
      options,
      cancelButtonIndex: 3,
    },
    (index) => {
      if (index === 0) openRecurringEditor();
      if (index === 1) openFutureEditor();
      if (index === 2) openIncomeEditor();
    },
  );
}
