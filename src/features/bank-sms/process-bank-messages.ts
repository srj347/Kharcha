import { addSmsReview, isSmsKnown } from '@/db/sms-reviews.repo';
import { addTransaction, recentNoteExamples } from '@/db/transactions.repo';
import { TransactionSource, type TransactionRow } from '@/db/types';
import { ongoingActivityIdAt } from '@/features/activities/activity-hints';
import { describeSaved } from '@/features/entry/save-expense';
import { decideExtraction } from '@/features/extract/decide';
import { ExtractionDecision, type ExtractFn } from '@/features/extract/extraction.types';
import { categoryHints, ruleHints } from '@/features/extract/run-extraction';
import { Feature, isFeatureOn } from '@/features/flags/feature-flags';
import { smsNamedPaymentMethodId, smsPaymentMethodId } from '@/features/payments/payment-hints';
import { matchRecurringSms, payFromSms } from '@/features/plan/recurring-payments';

import type { QueuedMessage } from './bank-message-queue';

const HISTORY_EXAMPLES = 20;

export interface ProcessSummary {
  saved: TransactionRow[];
  toCheck: number;
  skipped: number; // not an expense, or an SMS already seen
}

// Reads each SMS with the model, oldest first. Clear expenses are saved with
// the time the SMS arrived; unclear ones wait in the check list; the rest are
// dropped. `onProcessed` runs after each SMS, so a stop half-way does not read
// the finished ones again.
export async function processBankMessages(
  messages: QueuedMessage[],
  extract: ExtractFn,
  onProcessed: (seq: number) => void,
): Promise<ProcessSummary> {
  const summary: ProcessSummary = { saved: [], toCheck: 0, skipped: 0 };
  for (const message of messages) {
    await processOne(message, extract, summary);
    onProcessed(message.seq);
  }
  return summary;
}

async function processOne(message: QueuedMessage, extract: ExtractFn, summary: ProcessSummary): Promise<void> {
  const text = message.text.trim();
  if (isSmsKnown(text)) {
    summary.skipped += 1;
    return;
  }

  const hints = categoryHints();
  // The card or account digits in the SMS pick the method; no AI needed.
  const paymentMethodId = smsPaymentMethodId(text);
  try {
    const model = await extract(text, hints, recentNoteExamples(HISTORY_EXAMPLES));
    // The user's rules apply to SMS too ("swiggy" → Fun beats the model).
    const { decision, draft } = decideExtraction(text, model, hints, [], [], ruleHints());
    if (decision === ExtractionDecision.Ignore) {
      summary.skipped += 1;
      return;
    }
    if (payRecurringFromSms(text, draft.amountPaise, draft.categoryId, smsNamedPaymentMethodId(text), message.receivedAt, summary)) return;
    if (decision === ExtractionDecision.AutoSave && draft.amountPaise !== null && draft.categoryId !== null) {
      summary.saved.push(
        addTransaction({
          amountPaise: draft.amountPaise,
          categoryId: draft.categoryId,
          // The AI does not pick activities for SMS; the ongoing one applies.
          activityId: ongoingActivityIdAt(message.receivedAt),
          paymentMethodId,
          note: draft.note,
          source: TransactionSource.Sms,
          rawText: text,
          occurredAt: message.receivedAt,
        }),
      );
      return;
    }
    addSmsReview({
      rawText: text,
      amountPaise: draft.amountPaise,
      categoryId: draft.categoryId,
      paymentMethodId,
      note: draft.note,
      receivedAt: message.receivedAt,
    });
  } catch (error: unknown) {
    // The model could not run (Apple Intelligence off, busy). Keep the SMS so
    // the user can finish it by hand.
    console.warn('[bank-sms] model failed; the SMS waits for a check', error);
    addSmsReview({ rawText: text, amountPaise: null, categoryId: null, paymentMethodId, note: '', receivedAt: message.receivedAt });
  }
  summary.toCheck += 1;
}

// A debit SMS that pays a recurring payment from the plan (an EMI, rent) is
// saved as that payment, or dropped when the payment was already logged on
// its due date. Returns true when the SMS was handled here.
function payRecurringFromSms(
  text: string,
  amountPaise: number | null,
  categoryId: string | null,
  namedPaymentMethodId: string | null, // from the SMS digits only, never the default
  receivedAt: number,
  summary: ProcessSummary,
): boolean {
  if (amountPaise === null || !isFeatureOn(Feature.Plan)) return false;
  const sms = { amountPaise, receivedAt, paymentMethodId: namedPaymentMethodId, categoryId };
  const match = matchRecurringSms(sms);
  if (!match) return false;
  const saved = match.kind === 'pay' ? payFromSms(match, sms, text) : null;
  if (saved) summary.saved.push(saved);
  else summary.skipped += 1;
  return true;
}

// The toast text after a run, or null when there is nothing to say.
export function summaryMessage(summary: ProcessSummary): string | null {
  const parts: string[] = [];
  const [first] = summary.saved;
  if (summary.saved.length === 1 && first) {
    parts.push(`Saved ${describeSaved(first)} from SMS`);
  } else if (summary.saved.length > 1) {
    parts.push(`Saved ${summary.saved.length} expenses from bank SMS`);
  }
  if (summary.toCheck > 0) {
    parts.push(`${summary.toCheck} bank SMS to check`);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}
