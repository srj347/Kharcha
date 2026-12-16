import { createId } from '@/shared/utils/id';
import { formatINR } from '@/shared/utils/money';

import { splitBill } from './bill-math';
import { bumpDataVersion } from './data-version';
import { SplitError } from './split-math';
import { clearSplitShares, writeSplitShares } from './splits.repo';
import { db } from './sql-adapter';
import { getTransaction, insertTransaction, type NewTransaction } from './transactions.repo';
import { SplitMode, type Bill, type BillExtra, type BillItem, type BillItemPerson, type TransactionRow } from './types';

export interface BillItemDraft {
  name: string;
  quantity: number;
  amountPaise: number; // the line amount
  people: (string | null)[]; // person ids; null is the user; empty is the user's
}

export interface BillDraft {
  items: BillItemDraft[];
  extras: BillExtra[];
  photoPath: string | null;
}

function checkDraft(totalPaise: number, draft: BillDraft): BillExtra[] {
  if (draft.items.some((item) => !item.name.trim())) throw new SplitError('Give each item a name.');
  if (draft.items.some((item) => !Number.isInteger(item.quantity) || item.quantity <= 0)) throw new SplitError('Give each item a quantity.');
  const extras = draft.extras.filter((extra) => extra.amountPaise !== 0).map((extra) => ({ label: extra.label.trim() || 'Other', amountPaise: extra.amountPaise }));
  if (extras.some((extra) => !Number.isInteger(extra.amountPaise))) throw new SplitError('Check the tax and charges.');
  const sum = [...draft.items, ...extras].reduce((total, line) => total + line.amountPaise, 0);
  if (sum !== totalPaise) throw new SplitError(`The items and charges add up to ${formatINR(sum)}, not ${formatINR(totalPaise)}.`);
  return extras;
}

// Checks a bill and works out its split. Throws SplitError before anything
// is written.
function prepare(totalPaise: number, draft: BillDraft) {
  const extras = checkDraft(totalPaise, draft);
  const split = splitBill(
    totalPaise,
    draft.items.map((item) => ({ amountPaise: item.amountPaise, people: item.people })),
  );
  return { extras, split };
}

// A new expense with its items, all in one database transaction: when any
// part fails, nothing is saved.
export function addBill(expense: NewTransaction, draft: BillDraft): TransactionRow {
  const prepared = prepare(expense.amountPaise, draft);
  let id = '';
  db().transaction(() => {
    id = insertTransaction(expense);
    writeBill(id, draft, prepared);
  });
  bumpDataVersion();
  const saved = getTransaction(id);
  if (!saved) throw new Error('The bill was not saved.');
  return saved;
}

// Saves (or replaces) the items of an expense, and sets its amount to the
// bill total. The items set the split: each person pays for what they had,
// plus an equal part of the extras. A bill where no one else had anything is
// not split. A person who stays in the split keeps their paid mark.
export function saveBill(transactionId: string, totalPaise: number, draft: BillDraft): void {
  if (!getTransaction(transactionId)) throw new Error(`Unknown expense: ${transactionId}`);
  const prepared = prepare(totalPaise, draft);
  db().transaction(() => {
    db().run('UPDATE transactions SET amount_paise = ?, updated_at = ? WHERE id = ?', [totalPaise, Date.now(), transactionId]);
    writeBill(transactionId, draft, prepared);
  });
  bumpDataVersion();
}

// Runs inside the caller's database transaction.
function writeBill(transactionId: string, draft: BillDraft, { extras, split }: ReturnType<typeof prepare>): void {
  db().run('DELETE FROM bill_items WHERE transaction_id = ?', [transactionId]);
  draft.items.forEach((item, position) => {
    const itemId = createId();
    db().run('INSERT INTO bill_items (id, transaction_id, name, quantity, amount_paise, position) VALUES (?, ?, ?, ?, ?, ?)', [
      itemId,
      transactionId,
      item.name.trim(),
      item.quantity,
      item.amountPaise,
      position,
    ]);
    [...new Set(item.people)].forEach((personId, index) => {
      db().run('INSERT INTO bill_item_people (item_id, person_id, position) VALUES (?, ?, ?)', [itemId, personId, index]);
    });
  });
  db().run('UPDATE transactions SET bill_extras = ?, bill_photo_path = ? WHERE id = ?', [JSON.stringify(extras), draft.photoPath, transactionId]);
  if (split.shares.length > 0) writeSplitShares(transactionId, SplitMode.Custom, split.mySharePaise, split.shares);
  else clearSplitShares(transactionId);
}

function parseExtras(raw: string | null): BillExtra[] {
  if (!raw) return [];
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown) => {
    if (typeof entry !== 'object' || entry === null) return [];
    const { label, amountPaise } = entry as Record<string, unknown>;
    return typeof label === 'string' && typeof amountPaise === 'number' ? [{ label, amountPaise }] : [];
  });
}

// The items of an expense, or null when it has none.
export function getBill(transactionId: string): Bill | null {
  const items = db().all<Omit<BillItem, 'people'>>(
    'SELECT id, name, quantity, amount_paise AS amountPaise FROM bill_items WHERE transaction_id = ? ORDER BY position',
    [transactionId],
  );
  if (items.length === 0) return null;
  const people = db().all<BillItemPerson & { itemId: string }>(
    `SELECT bp.item_id AS itemId, bp.person_id AS personId, p.name
     FROM bill_item_people bp
     JOIN bill_items i ON i.id = bp.item_id
     LEFT JOIN people p ON p.id = bp.person_id
     WHERE i.transaction_id = ?
     ORDER BY i.position, bp.position`,
    [transactionId],
  );
  const bill = db().get<{ extras: string | null; photoPath: string | null }>('SELECT bill_extras AS extras, bill_photo_path AS photoPath FROM transactions WHERE id = ?', [
    transactionId,
  ]);
  return {
    transactionId,
    items: items.map((item) => ({
      ...item,
      people: people.filter((person) => person.itemId === item.id).map(({ personId, name }) => ({ personId, name })),
    })),
    extras: parseExtras(bill?.extras ?? null),
    photoPath: bill?.photoPath ?? null,
  };
}

// The photo files that saved bills use (paths relative to the document folder).
export function listBillPhotoPaths(): string[] {
  return db()
    .all<{ path: string }>('SELECT bill_photo_path AS path FROM transactions WHERE bill_photo_path IS NOT NULL')
    .map((row) => row.path);
}
