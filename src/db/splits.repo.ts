import { createId } from '@/shared/utils/id';

import { bumpDataVersion } from './data-version';
import { splitCustom, splitEqually } from './split-math';
import { db } from './sql-adapter';
import { getTransaction } from './transactions.repo';
import { SplitMode, type Person, type PersonBalance, type SplitShare, type SplitSummary, type TransactionRow } from './types';

const PERSON_COLUMNS = 'p.id, p.name, p.phone, p.created_at AS createdAt';

const SHARE_SELECT = `
  SELECT s.transaction_id AS transactionId, s.person_id AS personId, p.name AS personName, p.phone AS personPhone,
         s.share_paise AS sharePaise, s.paid_at AS paidAt
  FROM split_shares s JOIN people p ON p.id = s.person_id`;

// ---------------------------------------------------------------- people

// The phone number is digits only, with the country code. A person picked
// again from Contacts is found by phone; a typed name, by name.
export function findOrCreatePerson(input: { name: string; phone: string | null }): Person {
  const name = input.name.trim();
  if (!name) throw new Error('A person needs a name.');
  const byPhone = input.phone ? db().get<Person>(`SELECT ${PERSON_COLUMNS} FROM people p WHERE p.phone = ?`, [input.phone]) : null;
  if (byPhone) return byPhone;
  const byName = input.phone
    ? null
    : db().get<Person>(`SELECT ${PERSON_COLUMNS} FROM people p WHERE p.name = ? COLLATE NOCASE ORDER BY p.phone IS NULL DESC LIMIT 1`, [name]);
  if (byName) return byName;
  const person: Person = { id: createId(), name, phone: input.phone, createdAt: Date.now() };
  db().run('INSERT INTO people (id, name, phone, created_at) VALUES (?, ?, ?, ?)', [person.id, person.name, person.phone, person.createdAt]);
  bumpDataVersion();
  return person;
}

export function getPerson(id: string): Person | null {
  return db().get<Person>(`SELECT ${PERSON_COLUMNS} FROM people p WHERE p.id = ?`, [id]);
}

// People the user split with, the most recent first; then people added but
// not used yet.
export function listRecentPeople(limit: number): Person[] {
  return db().all<Person>(
    `SELECT ${PERSON_COLUMNS}
     FROM people p
     LEFT JOIN split_shares s ON s.person_id = p.id
     LEFT JOIN transactions t ON t.id = s.transaction_id
     GROUP BY p.id
     ORDER BY MAX(t.occurred_at) IS NULL, MAX(t.occurred_at) DESC, p.created_at DESC
     LIMIT ?`,
    [limit],
  );
}

// ---------------------------------------------------------------- splits

export interface SplitDraft {
  mode: SplitMode;
  includeMe: boolean; // equal splits only; a custom split gives the user what is left
  people: { personId: string; sharePaise: number }[]; // sharePaise is read in custom mode only
}

// Saves (or replaces) the split of an expense. A person who stays in the
// split keeps their paid mark.
export function saveSplit(transactionId: string, draft: SplitDraft): void {
  const expense = getTransaction(transactionId);
  if (!expense) throw new Error(`Unknown expense: ${transactionId}`);
  const amounts =
    draft.mode === SplitMode.Equal
      ? splitEqually(expense.amountPaise, draft.people.length, draft.includeMe)
      : splitCustom(
          expense.amountPaise,
          draft.people.map((person) => person.sharePaise),
        );
  db().transaction(() => {
    writeSplitShares(
      transactionId,
      draft.mode,
      amounts.mySharePaise,
      draft.people.map((person, index) => ({ personId: person.personId, sharePaise: amounts.sharesPaise[index] })),
    );
  });
  bumpDataVersion();
}

// Replaces the shares of an expense. A person who stays in the split keeps
// their paid mark. Runs inside the caller's database transaction: expo-sqlite
// cannot nest them.
export function writeSplitShares(transactionId: string, mode: SplitMode, mySharePaise: number, shares: { personId: string; sharePaise: number }[]): void {
  const paidAt = new Map(
    db()
      .all<{ personId: string; paidAt: number | null }>('SELECT person_id AS personId, paid_at AS paidAt FROM split_shares WHERE transaction_id = ?', [transactionId])
      .map((row) => [row.personId, row.paidAt]),
  );
  db().run('DELETE FROM split_shares WHERE transaction_id = ?', [transactionId]);
  shares.forEach((share, index) => {
    db().run('INSERT INTO split_shares (transaction_id, person_id, share_paise, paid_at, position) VALUES (?, ?, ?, ?, ?)', [
      transactionId,
      share.personId,
      share.sharePaise,
      paidAt.get(share.personId) ?? null,
      index,
    ]);
  });
  db().run('UPDATE transactions SET my_share_paise = ?, split_mode = ? WHERE id = ?', [mySharePaise, mode, transactionId]);
}

// The expense counts in full again. The people on a bill's items go too, so
// every item is the user's.
export function removeSplit(transactionId: string): void {
  db().transaction(() => {
    db().run('DELETE FROM bill_item_people WHERE item_id IN (SELECT id FROM bill_items WHERE transaction_id = ?)', [transactionId]);
    clearSplitShares(transactionId);
  });
  bumpDataVersion();
}

// Runs inside the caller's database transaction, as writeSplitShares does.
export function clearSplitShares(transactionId: string): void {
  db().run('DELETE FROM split_shares WHERE transaction_id = ?', [transactionId]);
  db().run('UPDATE transactions SET my_share_paise = NULL, split_mode = NULL WHERE id = ?', [transactionId]);
}

export function getSplitShares(transactionId: string): SplitShare[] {
  return db().all<SplitShare>(`${SHARE_SELECT} WHERE s.transaction_id = ? ORDER BY s.position`, [transactionId]);
}

export function setSharePaid(transactionId: string, personId: string, paid: boolean): void {
  db().run('UPDATE split_shares SET paid_at = ? WHERE transaction_id = ? AND person_id = ?', [paid ? Date.now() : null, transactionId, personId]);
  bumpDataVersion();
}

// Marks every unpaid share of one person as paid. Returns the expenses it
// changed, so Undo can mark them unpaid again.
export function markPersonPaid(personId: string): string[] {
  const ids = db()
    .all<{ transactionId: string }>('SELECT transaction_id AS transactionId FROM split_shares WHERE person_id = ? AND paid_at IS NULL', [personId])
    .map((row) => row.transactionId);
  if (ids.length === 0) return [];
  db().run('UPDATE split_shares SET paid_at = ? WHERE person_id = ? AND paid_at IS NULL', [Date.now(), personId]);
  bumpDataVersion();
  return ids;
}

export function markPersonUnpaid(personId: string, transactionIds: string[]): void {
  db().transaction(() => {
    transactionIds.forEach((id) => {
      db().run('UPDATE split_shares SET paid_at = NULL WHERE person_id = ? AND transaction_id = ?', [personId, id]);
    });
  });
  bumpDataVersion();
}

// People who still owe the user something, the largest amount first.
export function listPersonBalances(): PersonBalance[] {
  return db().all<PersonBalance>(
    `SELECT ${PERSON_COLUMNS}, SUM(s.share_paise) AS owedPaise, COUNT(*) AS openCount, MAX(t.occurred_at) AS lastAt
     FROM split_shares s
     JOIN people p ON p.id = s.person_id
     JOIN transactions t ON t.id = s.transaction_id
     WHERE s.paid_at IS NULL
     GROUP BY p.id
     ORDER BY owedPaise DESC, lastAt DESC`,
  );
}

export interface PersonShare extends SplitShare {
  expense: TransactionRow;
}

// Every share of one person, the newest expense first.
export function listPersonShares(personId: string): PersonShare[] {
  return db()
    .all<SplitShare>(
      `${SHARE_SELECT} JOIN transactions t ON t.id = s.transaction_id
       WHERE s.person_id = ? ORDER BY t.occurred_at DESC`,
      [personId],
    )
    .flatMap((share) => {
      const expense = getTransaction(share.transactionId);
      return expense ? [{ ...share, expense }] : [];
    });
}

function toSummary(expense: TransactionRow): SplitSummary {
  const shares = getSplitShares(expense.id);
  return {
    transaction: expense,
    peopleCount: shares.length,
    paidCount: shares.filter((share) => share.paidAt !== null).length,
    owedPaise: shares.filter((share) => share.paidAt === null).reduce((sum, share) => sum + share.sharePaise, 0),
    names: shares.map((share) => share.personName),
  };
}

function expensesWhere(where: string, limit: number): TransactionRow[] {
  return db()
    .all<{ id: string }>(`SELECT t.id FROM transactions t WHERE ${where} ORDER BY t.occurred_at DESC, t.created_at DESC LIMIT ?`, [limit])
    .flatMap((row) => {
      const expense = getTransaction(row.id);
      return expense ? [expense] : [];
    });
}

// Split expenses, the newest first.
export function listSplits(limit: number): SplitSummary[] {
  return expensesWhere('t.split_mode IS NOT NULL', limit).map(toSummary);
}

export function getSplitSummary(transactionId: string): SplitSummary | null {
  const expense = getTransaction(transactionId);
  return expense?.splitMode ? toSummary(expense) : null;
}

// Recent expenses that are not split yet: one tap away from a split.
export function listRecentUnsplit(limit: number): TransactionRow[] {
  return expensesWhere('t.split_mode IS NULL', limit);
}
