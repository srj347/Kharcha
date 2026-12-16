import { router } from 'expo-router';

export enum BillStep {
  Items = 'items',
  People = 'people',
}

// A new bill (no transactionId), or the items of an expense.
export function openBillEditor(transactionId?: string, step: BillStep = BillStep.Items) {
  router.push({ pathname: '/bill-editor', params: transactionId ? { transactionId, step } : { step } });
}
