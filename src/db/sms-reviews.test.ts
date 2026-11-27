/**
 * @jest-environment node
 */
import { listCategories } from './categories.repo';
import { getDataVersion } from './data-version';
import { migrate, SCHEMA_VERSION } from './migrations';
import { addSmsReview, deleteSmsReview, getSmsReview, isSmsKnown, listSmsReviews } from './sms-reviews.repo';
import { openMemoryDatabase } from './testing/memory-db';
import { addTransaction, getTransaction } from './transactions.repo';
import { TransactionSource } from './types';

const SMS = 'Rs.450.00 debited from A/c XX1234 to VPA swiggy@ybl (UPI Ref 532114567890)';

function foodId(): string {
  const food = listCategories().find((category) => category.name === 'Food');
  if (!food) throw new Error('No Food category');
  return food.id;
}

describe('migration to bank SMS (v1 → v2)', () => {
  it('keeps existing expenses and allows the sms source', () => {
    const adapter = openMemoryDatabase(1);
    // Raw SQL: the repository code expects the latest schema.
    adapter.run(
      `INSERT INTO transactions (id, amount_paise, category_id, note, source, raw_text, occurred_at, created_at, updated_at)
       VALUES ('kept', 2000, ?, 'Chai', 'voice', 'chai 20', 1, 1, 1)`,
      [foodId()],
    );
    expect(() =>
      adapter.run(
        `INSERT INTO transactions (id, amount_paise, category_id, note, source, occurred_at, created_at, updated_at)
         VALUES ('x', 100, ?, '', 'sms', 1, 1, 1)`,
        [foodId()],
      ),
    ).toThrow();

    migrate(adapter);

    expect(adapter.get<{ user_version: number }>('PRAGMA user_version')?.user_version).toBe(SCHEMA_VERSION);
    expect(getTransaction('kept')).toMatchObject({ amountPaise: 2000, note: 'Chai', source: TransactionSource.Voice, rawText: 'chai 20' });
    const sms = addTransaction({ amountPaise: 45000, categoryId: foodId(), note: 'Swiggy', source: TransactionSource.Sms, rawText: SMS });
    expect(getTransaction(sms.id)?.source).toBe(TransactionSource.Sms);
    const indexes = adapter.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'transactions' AND name LIKE 'idx_%'");
    expect(indexes.map((index) => index.name).sort()).toEqual(['idx_transactions_activity', 'idx_transactions_category', 'idx_transactions_future', 'idx_transactions_occurred', 'idx_transactions_payment']);
  });

  it('still rejects unknown sources', () => {
    const adapter = openMemoryDatabase();
    expect(() =>
      adapter.run(
        `INSERT INTO transactions (id, amount_paise, category_id, note, source, occurred_at, created_at, updated_at)
         VALUES ('x', 100, ?, '', 'email', 1, 1, 1)`,
        [foodId()],
      ),
    ).toThrow();
  });
});

describe('sms reviews', () => {
  beforeEach(() => {
    openMemoryDatabase();
  });

  it('adds, lists oldest first, reads and deletes', () => {
    const before = getDataVersion();
    const later = addSmsReview({ rawText: ' later ', amountPaise: null, categoryId: null, paymentMethodId: null, note: '', receivedAt: 2000 });
    const earlier = addSmsReview({ rawText: SMS, amountPaise: 45000, categoryId: foodId(), note: 'Swiggy', receivedAt: 1000 });
    expect(getDataVersion()).toBeGreaterThan(before);

    expect(listSmsReviews().map((review) => review.id)).toEqual([earlier.id, later.id]);
    expect(getSmsReview(later.id)).toEqual({ id: later.id, rawText: 'later', amountPaise: null, categoryId: null, paymentMethodId: null, note: '', receivedAt: 2000 });

    deleteSmsReview(earlier.id);
    expect(listSmsReviews().map((review) => review.id)).toEqual([later.id]);
  });

  it('knows an SMS that was saved or is waiting for a check', () => {
    expect(isSmsKnown(SMS)).toBe(false);
    addSmsReview({ rawText: SMS, amountPaise: null, categoryId: null, note: '', receivedAt: 1 });
    expect(isSmsKnown(`  ${SMS} `)).toBe(true);

    openMemoryDatabase();
    addTransaction({ amountPaise: 45000, categoryId: foodId(), note: 'Swiggy', source: TransactionSource.Sms, rawText: SMS });
    expect(isSmsKnown(SMS)).toBe(true);
  });

  it('does not treat a voice sentence with the same text as a known SMS', () => {
    addTransaction({ amountPaise: 45000, categoryId: foodId(), note: 'Swiggy', source: TransactionSource.Voice, rawText: SMS });
    expect(isSmsKnown(SMS)).toBe(false);
  });
});
