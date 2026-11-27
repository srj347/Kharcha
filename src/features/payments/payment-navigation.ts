import { router } from 'expo-router';
import { ActionSheetIOS } from 'react-native';

import { PaymentKind, PerkKind } from '@/db/types';

import { KIND_LABELS } from './payment-format';

// The editor is a root modal, so it opens the same way from Settings and the
// expense sheet.
export function openPaymentEditor(params: { id?: string; kind?: PaymentKind } = {}) {
  router.push({ pathname: '/payment-method-editor', params: params.id ? { id: params.id } : params.kind ? { kind: params.kind } : {} });
}

export function openPaymentMethod(id: string) {
  router.push({ pathname: '/settings/payment-method', params: { id } });
}

// Adds a benefit or offer to a method, or edits one (root modal).
export function openPerkEditor(params: { methodId: string; kind: PerkKind } | { id: string }) {
  router.push({ pathname: '/payment-perk-editor', params });
}

const ADDABLE_KINDS = [PaymentKind.CreditCard, PaymentKind.DebitCard, PaymentKind.BankAccount, PaymentKind.Upi];

// "What do you want to add?" → the editor for that kind.
export function chooseKindToAdd() {
  const options = [...ADDABLE_KINDS.map((kind) => (kind === PaymentKind.Upi ? 'UPI ID' : KIND_LABELS[kind])), 'Cancel'];
  ActionSheetIOS.showActionSheetWithOptions({ title: 'What do you want to save?', options, cancelButtonIndex: options.length - 1 }, (index) => {
    const kind = ADDABLE_KINDS[index];
    if (kind) openPaymentEditor({ kind });
  });
}
