import { createId } from '@/shared/utils/id';

import { bumpDataVersion } from './data-version';
import { db } from './sql-adapter';
import { TransactionSource, type SmsReview } from './types';

const SELECT_REVIEW = `
  SELECT id, raw_text AS rawText, amount_paise AS amountPaise, category_id AS categoryId,
         payment_method_id AS paymentMethodId, note,
         received_at AS receivedAt
  FROM sms_reviews`;

export interface NewSmsReview {
  rawText: string;
  amountPaise: number | null;
  categoryId: string | null;
  paymentMethodId?: string | null;
  note: string;
  receivedAt: number;
}

export function addSmsReview(input: NewSmsReview): SmsReview {
  const id = createId();
  db().run(
    `INSERT INTO sms_reviews (id, raw_text, amount_paise, category_id, payment_method_id, note, received_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, input.rawText.trim(), input.amountPaise, input.categoryId, input.paymentMethodId ?? null, input.note.trim(), input.receivedAt, Date.now()],
  );
  bumpDataVersion();
  return {
    id,
    rawText: input.rawText.trim(),
    amountPaise: input.amountPaise,
    categoryId: input.categoryId,
    paymentMethodId: input.paymentMethodId ?? null,
    note: input.note.trim(),
    receivedAt: input.receivedAt,
  };
}

// Oldest first, so the user checks them in the order the SMS arrived.
export function listSmsReviews(): SmsReview[] {
  return db().all<SmsReview>(`${SELECT_REVIEW} ORDER BY received_at ASC, created_at ASC`);
}

export function getSmsReview(id: string): SmsReview | null {
  return db().get<SmsReview>(`${SELECT_REVIEW} WHERE id = ?`, [id]);
}

export function deleteSmsReview(id: string): void {
  db().run('DELETE FROM sms_reviews WHERE id = ?', [id]);
  bumpDataVersion();
}

// True when this exact SMS was already saved or is waiting for a check. Bank
// SMS carry reference numbers, so the same text twice is the same payment.
export function isSmsKnown(rawText: string): boolean {
  const text = rawText.trim();
  const saved = db().get<{ found: number }>('SELECT 1 AS found FROM transactions WHERE source = ? AND raw_text = ? LIMIT 1', [
    TransactionSource.Sms,
    text,
  ]);
  if (saved) return true;
  return db().get<{ found: number }>('SELECT 1 AS found FROM sms_reviews WHERE raw_text = ? LIMIT 1', [text]) !== null;
}
