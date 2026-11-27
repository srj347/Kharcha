import { createId } from '@/shared/utils/id';

import { getSetting, setSetting } from './app-settings.repo';
import { bumpDataVersion } from './data-version';
import { db } from './sql-adapter';
import { SPEND_EXPR } from './transactions.repo';
import {
  CardNetwork,
  CATEGORY_TINTS,
  PaymentKind,
  PerkKind,
  type CategoryTint,
  type PaymentAttachment,
  type PaymentMethod,
  type PaymentPerk,
  type PaymentTotal,
} from './types';

// The AI answers "None" when no payment method fits, so no method can have that name.
export const NO_PAYMENT_METHOD_NAME = 'None';
export const MAX_PAYMENT_LABEL_LENGTH = 30;
const DEFAULT_KEY = 'payment.default';

interface MethodRecord {
  id: string;
  kind: string;
  label: string;
  issuer: string;
  holderName: string;
  last4: string | null;
  network: string | null;
  expiry: string | null;
  ifsc: string | null;
  upiId: string | null;
  tint: string;
  statementDay: number | null;
  dueDay: number | null;
  note: string;
  billPaidFor: string | null;
  sortOrder: number;
  createdAt: number;
}

const METHOD_COLUMNS = `p.id, p.kind, p.label, p.issuer, p.holder_name AS holderName, p.last4, p.network, p.expiry, p.ifsc,
  p.upi_id AS upiId, p.tint, p.statement_day AS statementDay, p.due_day AS dueDay, p.note, p.bill_paid_for AS billPaidFor, p.sort_order AS sortOrder,
  p.created_at AS createdAt`;

// Cards first, then accounts, UPI and cash; inside a kind, the user's order.
const KIND_ORDER = `CASE p.kind WHEN 'credit_card' THEN 0 WHEN 'debit_card' THEN 1 WHEN 'bank_account' THEN 2 WHEN 'upi' THEN 3 ELSE 4 END`;

function toTint(value: string): CategoryTint {
  return (CATEGORY_TINTS as readonly string[]).includes(value) ? (value as CategoryTint) : 'slate';
}

function toKind(value: string): PaymentKind {
  return (Object.values(PaymentKind) as string[]).includes(value) ? (value as PaymentKind) : PaymentKind.Cash;
}

function toNetwork(value: string | null): CardNetwork | null {
  if (value === null) return null;
  return (Object.values(CardNetwork) as string[]).includes(value) ? (value as CardNetwork) : CardNetwork.Other;
}

function toMethod(record: MethodRecord): PaymentMethod {
  return { ...record, kind: toKind(record.kind), network: toNetwork(record.network), tint: toTint(record.tint) };
}

export function listPaymentMethods(): PaymentMethod[] {
  return db()
    .all<MethodRecord>(`SELECT ${METHOD_COLUMNS} FROM payment_methods p WHERE p.archived = 0 ORDER BY ${KIND_ORDER}, p.sort_order, p.created_at`)
    .map(toMethod);
}

// Archived methods too: an old expense can still point to one.
export function getPaymentMethod(id: string): PaymentMethod | null {
  const record = db().get<MethodRecord>(`SELECT ${METHOD_COLUMNS} FROM payment_methods p WHERE p.id = ?`, [id]);
  return record ? toMethod(record) : null;
}

export interface PaymentMethodInput {
  kind: PaymentKind;
  label: string;
  issuer?: string;
  holderName?: string;
  last4?: string | null;
  network?: CardNetwork | null;
  expiry?: string | null;
  ifsc?: string | null;
  upiId?: string | null;
  tint: CategoryTint;
  statementDay?: number | null; // credit cards only
  dueDay?: number | null;
}

export class PaymentLabelError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PaymentLabelError';
  }
}

function cleanLabel(label: string): string {
  const trimmed = label.trim().replace(/\s+/g, ' ').slice(0, MAX_PAYMENT_LABEL_LENGTH);
  if (!trimmed) {
    throw new PaymentLabelError('Give it a name.');
  }
  if (trimmed.toLowerCase() === NO_PAYMENT_METHOD_NAME.toLowerCase()) {
    throw new PaymentLabelError(`"${NO_PAYMENT_METHOD_NAME}" cannot be a name.`);
  }
  return trimmed;
}

function assertLabelFree(label: string, exceptId?: string): void {
  const clash = db().get<{ id: string }>('SELECT id FROM payment_methods WHERE archived = 0 AND label = ? COLLATE NOCASE AND id != ?', [
    label,
    exceptId ?? '',
  ]);
  if (clash) {
    throw new PaymentLabelError(`"${label}" is already saved. Use another name.`);
  }
}

function emptyToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

// A day of the month, 1 to 31, or null.
function toDay(value: number | null | undefined): number | null {
  return value !== null && value !== undefined && Number.isInteger(value) && value >= 1 && value <= 31 ? value : null;
}

function rowValues(input: PaymentMethodInput, label: string) {
  return [
    input.kind,
    label,
    input.issuer?.trim() ?? '',
    input.holderName?.trim() ?? '',
    emptyToNull(input.last4),
    input.network ?? null,
    emptyToNull(input.expiry),
    emptyToNull(input.ifsc)?.toUpperCase() ?? null,
    emptyToNull(input.upiId),
    input.tint,
    input.kind === PaymentKind.CreditCard ? toDay(input.statementDay) : null,
    input.kind === PaymentKind.CreditCard ? toDay(input.dueDay) : null,
  ];
}

export function createPaymentMethod(input: PaymentMethodInput): PaymentMethod {
  const label = cleanLabel(input.label);
  assertLabelFree(label);
  const id = createId();
  const order = db().get<{ next: number }>('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM payment_methods')?.next ?? 0;
  db().run(
    `INSERT INTO payment_methods (kind, label, issuer, holder_name, last4, network, expiry, ifsc, upi_id, tint, statement_day, due_day,
       id, sort_order, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [...rowValues(input, label), id, order, Date.now()],
  );
  bumpDataVersion();
  const created = getPaymentMethod(id);
  if (!created) {
    throw new Error('Payment method was not saved.');
  }
  return created;
}

export function updatePaymentMethod(id: string, input: PaymentMethodInput): void {
  const label = cleanLabel(input.label);
  assertLabelFree(label, id);
  db().run(
    `UPDATE payment_methods SET kind = ?, label = ?, issuer = ?, holder_name = ?, last4 = ?, network = ?, expiry = ?, ifsc = ?,
       upi_id = ?, tint = ?, statement_day = ?, due_day = ? WHERE id = ?`,
    [...rowValues(input, label), id],
  );
  bumpDataVersion();
}

// A method that expenses use is archived: it leaves the lists and pickers,
// and Insights keeps its name. An unused method is deleted. The caller removes
// the Keychain secret and the attachment files.
export function removePaymentMethod(id: string): void {
  if (getDefaultPaymentMethodId() === id) {
    setDefaultPaymentMethodId(null);
  }
  const used = db().get<{ found: number }>('SELECT 1 AS found FROM transactions WHERE payment_method_id = ? LIMIT 1', [id]) !== null;
  db().transaction(() => {
    db().run('DELETE FROM payment_attachments WHERE method_id = ?', [id]);
    db().run('DELETE FROM payment_perks WHERE method_id = ?', [id]);
    db().run('UPDATE sms_reviews SET payment_method_id = NULL WHERE payment_method_id = ?', [id]);
    if (used) {
      db().run('UPDATE payment_methods SET archived = 1 WHERE id = ?', [id]);
    } else {
      db().run('DELETE FROM payment_methods WHERE id = ?', [id]);
    }
  });
  bumpDataVersion();
}

// The method every new expense gets when the sentence or SMS names none.
export function getDefaultPaymentMethodId(): string | null {
  const id = getSetting(DEFAULT_KEY);
  if (!id) return null;
  const found = db().get<{ id: string }>('SELECT id FROM payment_methods WHERE id = ? AND archived = 0', [id]);
  return found ? id : null;
}

export function setDefaultPaymentMethodId(id: string | null): void {
  setSetting(DEFAULT_KEY, id);
}

// Expenses per method for one local month, largest first. Expenses with no
// method come as one row with a null id, so the rows add up to the month total.
export function monthPaymentTotals(monthKeyValue: string): PaymentTotal[] {
  return db()
    .all<{ paymentMethodId: string | null; label: string | null; kind: string | null; tint: string | null; totalPaise: number }>(
      `SELECT p.id AS paymentMethodId, p.label, p.kind, p.tint, SUM(${SPEND_EXPR}) AS totalPaise
       FROM transactions t LEFT JOIN payment_methods p ON p.id = t.payment_method_id
       WHERE strftime('%Y-%m', t.occurred_at / 1000, 'unixepoch', 'localtime') = ?
       GROUP BY p.id HAVING totalPaise > 0 ORDER BY totalPaise DESC`,
      [monthKeyValue],
    )
    .map((row) => ({
      paymentMethodId: row.paymentMethodId,
      label: row.label ?? 'Not set',
      kind: row.kind === null ? null : toKind(row.kind),
      tint: row.tint === null ? 'slate' : toTint(row.tint),
      totalPaise: row.totalPaise,
    }));
}

export function countExpensesFor(id: string): number {
  return db().get<{ count: number }>('SELECT COUNT(*) AS count FROM transactions WHERE payment_method_id = ?', [id])?.count ?? 0;
}

// Attachments: the rows point to files under the app's document directory.

const ATTACHMENT_COLUMNS = 'id, method_id AS methodId, name, mime_type AS mimeType, path, created_at AS createdAt';

export function listPaymentAttachments(methodId: string): PaymentAttachment[] {
  return db().all<PaymentAttachment>(`SELECT ${ATTACHMENT_COLUMNS} FROM payment_attachments WHERE method_id = ? ORDER BY created_at`, [methodId]);
}

export function addPaymentAttachment(input: Omit<PaymentAttachment, 'createdAt'>): PaymentAttachment {
  const attachment = { ...input, createdAt: Date.now() };
  db().run('INSERT INTO payment_attachments (id, method_id, name, mime_type, path, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
    attachment.id,
    attachment.methodId,
    attachment.name,
    attachment.mimeType,
    attachment.path,
    attachment.createdAt,
  ]);
  bumpDataVersion();
  return attachment;
}

export function deletePaymentAttachment(id: string): void {
  db().run('DELETE FROM payment_attachments WHERE id = ?', [id]);
  bumpDataVersion();
}

// `dueOn` is the bill's due date as a day key, or null to undo.
export function setBillPaid(id: string, dueOn: string | null): void {
  db().run('UPDATE payment_methods SET bill_paid_for = ? WHERE id = ?', [dueOn, id]);
  bumpDataVersion();
}

export function setPaymentNote(id: string, note: string): void {
  db().run('UPDATE payment_methods SET note = ? WHERE id = ?', [note.trim(), id]);
  bumpDataVersion();
}

// Benefits and offers. Benefits keep the order they were added in; offers
// that end sooner come first, and offers with no end date come last.

const PERK_COLUMNS = 'id, method_id AS methodId, kind, headline, detail, ends_on AS endsOn, created_at AS createdAt';

export interface PaymentPerkInput {
  kind: PerkKind;
  headline: string;
  detail: string;
  endsOn: string | null;
}

export class PaymentPerkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PaymentPerkError';
  }
}

function perkValues(input: PaymentPerkInput) {
  const headline = input.headline.trim().replace(/\s+/g, ' ');
  if (!headline) {
    throw new PaymentPerkError('Type what you get, like “5x” or “10% off”.');
  }
  return [input.kind, headline, input.detail.trim(), input.kind === PerkKind.Offer ? input.endsOn : null];
}

export function listPaymentPerks(methodId: string): PaymentPerk[] {
  return db()
    .all<PaymentPerk>(
      `SELECT ${PERK_COLUMNS} FROM payment_perks WHERE method_id = ?
       ORDER BY kind, CASE WHEN kind = 'offer' THEN COALESCE(ends_on, '9999-12-31') END, created_at`,
      [methodId],
    )
    .map((perk) => ({ ...perk, kind: perk.kind === PerkKind.Offer ? PerkKind.Offer : PerkKind.Benefit }));
}

export function getPaymentPerk(id: string): PaymentPerk | null {
  const perk = db().get<PaymentPerk>(`SELECT ${PERK_COLUMNS} FROM payment_perks WHERE id = ?`, [id]);
  return perk ? { ...perk, kind: perk.kind === PerkKind.Offer ? PerkKind.Offer : PerkKind.Benefit } : null;
}

export function addPaymentPerk(methodId: string, input: PaymentPerkInput): string {
  const id = createId();
  db().run('INSERT INTO payment_perks (kind, headline, detail, ends_on, id, method_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [
    ...perkValues(input),
    id,
    methodId,
    Date.now(),
  ]);
  bumpDataVersion();
  return id;
}

export function updatePaymentPerk(id: string, input: PaymentPerkInput): void {
  db().run('UPDATE payment_perks SET kind = ?, headline = ?, detail = ?, ends_on = ? WHERE id = ?', [...perkValues(input), id]);
  bumpDataVersion();
}

export function deletePaymentPerk(id: string): void {
  db().run('DELETE FROM payment_perks WHERE id = ?', [id]);
  bumpDataVersion();
}
