import { router } from 'expo-router';

import { getTransaction } from '@/db/transactions.repo';
import { BillStep, openBillEditor } from '@/features/bills/bill-navigation';
import type { SentenceSplit } from '@/features/extract/extraction.types';

import { applySentenceSplit, SplitNext } from './sentence-split';

// Split screens are root screens, so they open the same way from the Split
// tab, the expense sheet and History. A bill is split by its items, so it
// opens the bill editor at "Who had what".
export function openSplitEditor(transactionId: string) {
  if ((getTransaction(transactionId)?.billItemCount ?? 0) > 0) openBillEditor(transactionId, BillStep.People);
  else router.push({ pathname: '/split-editor', params: { transactionId } });
}

export function openSplitDetail(transactionId: string) {
  router.push({ pathname: '/split-detail', params: { transactionId } });
}

// A split said with the expense: saved, then shown; or the editor, when the
// user still has to pick people.
export function openSentenceSplit(transactionId: string, split: SentenceSplit) {
  if (applySentenceSplit(transactionId, split) === SplitNext.Detail) openSplitDetail(transactionId);
  else openSplitEditor(transactionId);
}

export function openSplitPerson(personId: string) {
  router.push({ pathname: '/split-person', params: { personId } });
}

// One person's share of one expense, everything one person owes (no
// transactionId), or the whole split for a group (no personId).
export function openSplitShare(params: { transactionId?: string; personId?: string }) {
  router.push({ pathname: '/split-share', params });
}
