import { createId } from '@/shared/utils/id';

import { DEFAULT_CATEGORIES } from './default-categories';
import type { SqlAdapter } from './sql-adapter';

type Migration = (adapter: SqlAdapter) => void;

// Append new migrations to the end. Never edit one that has shipped.
const MIGRATIONS: Migration[] = [
  function createInitialSchema(adapter) {
    adapter.exec(`
      CREATE TABLE categories (
        id          TEXT PRIMARY KEY NOT NULL,
        name        TEXT NOT NULL,
        icon        TEXT NOT NULL,
        tint        TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        keywords    TEXT NOT NULL DEFAULT '',
        sort_order  INTEGER NOT NULL,
        archived    INTEGER NOT NULL DEFAULT 0,
        created_at  INTEGER NOT NULL
      );
      CREATE UNIQUE INDEX idx_categories_active_name
        ON categories (name COLLATE NOCASE) WHERE archived = 0;

      CREATE TABLE transactions (
        id           TEXT PRIMARY KEY NOT NULL,
        amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
        category_id  TEXT NOT NULL REFERENCES categories (id),
        note         TEXT NOT NULL DEFAULT '',
        source       TEXT NOT NULL CHECK (source IN ('manual', 'voice', 'shortcut')),
        raw_text     TEXT,
        occurred_at  INTEGER NOT NULL,
        created_at   INTEGER NOT NULL,
        updated_at   INTEGER NOT NULL
      );
      CREATE INDEX idx_transactions_occurred ON transactions (occurred_at DESC);
      CREATE INDEX idx_transactions_category ON transactions (category_id, occurred_at);
    `);

    const now = Date.now();
    DEFAULT_CATEGORIES.forEach((category, index) => {
      adapter.run(
        `INSERT INTO categories (id, name, icon, tint, description, keywords, sort_order, archived, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
        [createId(), category.name, category.icon, category.tint, category.description, category.keywords, index, now],
      );
    });
  },

  // Bank SMS: a new "sms" source, and a list of SMS the user must check.
  // SQLite cannot change a CHECK constraint, so the table is copied.
  function addBankSms(adapter) {
    adapter.exec(`
      CREATE TABLE transactions_v2 (
        id           TEXT PRIMARY KEY NOT NULL,
        amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
        category_id  TEXT NOT NULL REFERENCES categories (id),
        note         TEXT NOT NULL DEFAULT '',
        source       TEXT NOT NULL CHECK (source IN ('manual', 'voice', 'shortcut', 'sms')),
        raw_text     TEXT,
        occurred_at  INTEGER NOT NULL,
        created_at   INTEGER NOT NULL,
        updated_at   INTEGER NOT NULL
      );
      INSERT INTO transactions_v2 (id, amount_paise, category_id, note, source, raw_text, occurred_at, created_at, updated_at)
        SELECT id, amount_paise, category_id, note, source, raw_text, occurred_at, created_at, updated_at FROM transactions;
      DROP TABLE transactions;
      ALTER TABLE transactions_v2 RENAME TO transactions;
      CREATE INDEX idx_transactions_occurred ON transactions (occurred_at DESC);
      CREATE INDEX idx_transactions_category ON transactions (category_id, occurred_at);

      CREATE TABLE sms_reviews (
        id           TEXT PRIMARY KEY NOT NULL,
        raw_text     TEXT NOT NULL,
        amount_paise INTEGER,
        category_id  TEXT REFERENCES categories (id),
        note         TEXT NOT NULL DEFAULT '',
        received_at  INTEGER NOT NULL,
        created_at   INTEGER NOT NULL
      );
      CREATE INDEX idx_sms_reviews_received ON sms_reviews (received_at);
    `);
  },

  // Activities (a trip, a goal) across categories, and a small key/value
  // table for app settings such as feature flags. A new column with a NULL
  // default can be added in place; no table copy is needed.
  function addActivities(adapter) {
    adapter.exec(`
      CREATE TABLE activities (
        id           TEXT PRIMARY KEY NOT NULL,
        name         TEXT NOT NULL,
        icon         TEXT NOT NULL,
        tint         TEXT NOT NULL,
        description  TEXT NOT NULL DEFAULT '',
        budget_paise INTEGER CHECK (budget_paise IS NULL OR budget_paise > 0),
        done         INTEGER NOT NULL DEFAULT 0,
        created_at   INTEGER NOT NULL
      );
      CREATE UNIQUE INDEX idx_activities_name ON activities (name COLLATE NOCASE);

      ALTER TABLE transactions ADD COLUMN activity_id TEXT REFERENCES activities (id) ON DELETE SET NULL;
      CREATE INDEX idx_transactions_activity ON transactions (activity_id, occurred_at);

      CREATE TABLE app_settings (
        key   TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );
    `);
  },

  // Payment methods (cards, bank accounts, UPI, cash) and their attachments.
  // Full numbers and the CVV are not here: they are in the iOS Keychain.
  // A method that expenses use is archived, not deleted, so totals keep it.
  function addPaymentMethods(adapter) {
    adapter.exec(`
      CREATE TABLE payment_methods (
        id          TEXT PRIMARY KEY NOT NULL,
        kind        TEXT NOT NULL CHECK (kind IN ('credit_card', 'debit_card', 'bank_account', 'upi', 'cash')),
        label       TEXT NOT NULL,
        issuer      TEXT NOT NULL DEFAULT '',
        holder_name TEXT NOT NULL DEFAULT '',
        last4       TEXT,
        network     TEXT,
        expiry      TEXT,
        ifsc        TEXT,
        upi_id      TEXT,
        tint        TEXT NOT NULL,
        sort_order  INTEGER NOT NULL,
        archived    INTEGER NOT NULL DEFAULT 0,
        created_at  INTEGER NOT NULL
      );
      CREATE UNIQUE INDEX idx_payment_methods_active_label
        ON payment_methods (label COLLATE NOCASE) WHERE archived = 0;

      CREATE TABLE payment_attachments (
        id         TEXT PRIMARY KEY NOT NULL,
        method_id  TEXT NOT NULL REFERENCES payment_methods (id) ON DELETE CASCADE,
        name       TEXT NOT NULL,
        mime_type  TEXT NOT NULL,
        path       TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_payment_attachments_method ON payment_attachments (method_id, created_at);

      ALTER TABLE transactions ADD COLUMN payment_method_id TEXT REFERENCES payment_methods (id) ON DELETE SET NULL;
      CREATE INDEX idx_transactions_payment ON transactions (payment_method_id, occurred_at);

      ALTER TABLE sms_reviews ADD COLUMN payment_method_id TEXT REFERENCES payment_methods (id) ON DELETE SET NULL;
    `);
    adapter.run(
      `INSERT INTO payment_methods (id, kind, label, tint, sort_order, created_at) VALUES (?, 'cash', 'Cash', 'green', 0, ?)`,
      [createId(), Date.now()],
    );
  },

  // Splits: the people an expense is shared with, and what each one owes.
  // `my_share_paise` is the user's own part; totals count it instead of the
  // full amount. NULL means the expense is not split.
  function addSplits(adapter) {
    adapter.exec(`
      CREATE TABLE people (
        id         TEXT PRIMARY KEY NOT NULL,
        name       TEXT NOT NULL,
        phone      TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE UNIQUE INDEX idx_people_phone ON people (phone) WHERE phone IS NOT NULL;

      ALTER TABLE transactions ADD COLUMN my_share_paise INTEGER CHECK (my_share_paise IS NULL OR my_share_paise >= 0);
      ALTER TABLE transactions ADD COLUMN split_mode TEXT CHECK (split_mode IS NULL OR split_mode IN ('equal', 'custom'));

      CREATE TABLE split_shares (
        transaction_id TEXT NOT NULL REFERENCES transactions (id) ON DELETE CASCADE,
        person_id      TEXT NOT NULL REFERENCES people (id),
        share_paise    INTEGER NOT NULL CHECK (share_paise > 0),
        paid_at        INTEGER,
        position       INTEGER NOT NULL,
        PRIMARY KEY (transaction_id, person_id)
      );
      CREATE INDEX idx_split_shares_person ON split_shares (person_id, paid_at);
    `);
  },

  // Credit card billing days, a free note per method, and its benefits and
  // offers. None of these go into the share message. `ends_on` is a local
  // day key ("2026-12-31") for offers; NULL means no end date.
  function addPaymentBillingAndPerks(adapter) {
    adapter.exec(`
      ALTER TABLE payment_methods ADD COLUMN statement_day INTEGER CHECK (statement_day IS NULL OR statement_day BETWEEN 1 AND 31);
      ALTER TABLE payment_methods ADD COLUMN due_day INTEGER CHECK (due_day IS NULL OR due_day BETWEEN 1 AND 31);
      ALTER TABLE payment_methods ADD COLUMN note TEXT NOT NULL DEFAULT '';

      CREATE TABLE payment_perks (
        id         TEXT PRIMARY KEY NOT NULL,
        method_id  TEXT NOT NULL REFERENCES payment_methods (id) ON DELETE CASCADE,
        kind       TEXT NOT NULL CHECK (kind IN ('benefit', 'offer')),
        headline   TEXT NOT NULL,
        detail     TEXT NOT NULL DEFAULT '',
        ends_on    TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_payment_perks_method ON payment_perks (method_id, kind, created_at);
    `);
  },

  // The due date (local day key) of the credit card bill the user marked as
  // paid. A new bill has a new due date, so it shows as unpaid again.
  function addBillPaidFor(adapter) {
    adapter.exec('ALTER TABLE payment_methods ADD COLUMN bill_paid_for TEXT');
  },

  // The plan: income, recurring payments (EMIs, rent, bills) with what
  // happened on each due date, future expenses, and typed card bill amounts.
  // Expenses link to a due date through `recurring_occurrences`, and to a
  // future expense through a new column. The transactions table is not
  // copied: with foreign keys on, a copy would delete every split share.
  function addPlan(adapter) {
    adapter.exec(`
      CREATE TABLE incomes (
        id           TEXT PRIMARY KEY NOT NULL,
        name         TEXT NOT NULL,
        amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
        repeat       TEXT NOT NULL CHECK (repeat IN ('monthly', 'once')),
        day          INTEGER CHECK (day IS NULL OR day BETWEEN 1 AND 31),
        on_date      TEXT,
        is_salary    INTEGER NOT NULL DEFAULT 0,
        created_at   INTEGER NOT NULL
      );

      CREATE TABLE recurring_payments (
        id                TEXT PRIMARY KEY NOT NULL,
        name              TEXT NOT NULL,
        kind              TEXT NOT NULL CHECK (kind IN ('loan', 'rent', 'bill', 'subscription', 'insurance', 'investment', 'other')),
        icon              TEXT NOT NULL,
        tint              TEXT NOT NULL,
        amount_paise      INTEGER NOT NULL CHECK (amount_paise > 0),
        amount_varies     INTEGER NOT NULL DEFAULT 0,
        every_months      INTEGER NOT NULL DEFAULT 1 CHECK (every_months IN (1, 3, 6, 12)),
        first_due         TEXT NOT NULL,
        payments_count    INTEGER CHECK (payments_count IS NULL OR payments_count > 0),
        category_id       TEXT NOT NULL REFERENCES categories (id),
        payment_method_id TEXT REFERENCES payment_methods (id) ON DELETE SET NULL,
        auto_log          INTEGER NOT NULL DEFAULT 1,
        remind_days       INTEGER CHECK (remind_days IS NULL OR remind_days BETWEEN 0 AND 7),
        provider          TEXT NOT NULL DEFAULT '',
        account_last4     TEXT,
        principal_paise   INTEGER CHECK (principal_paise IS NULL OR principal_paise > 0),
        rate_bp           INTEGER CHECK (rate_bp IS NULL OR rate_bp >= 0),
        support_phone     TEXT NOT NULL DEFAULT '',
        support_email     TEXT NOT NULL DEFAULT '',
        note              TEXT NOT NULL DEFAULT '',
        tracked_from      TEXT NOT NULL,
        created_at        INTEGER NOT NULL
      );

      CREATE TABLE recurring_occurrences (
        recurring_id   TEXT NOT NULL REFERENCES recurring_payments (id) ON DELETE CASCADE,
        due_on         TEXT NOT NULL,
        status         TEXT NOT NULL CHECK (status IN ('paid', 'skipped', 'manual')),
        transaction_id TEXT REFERENCES transactions (id) ON DELETE SET NULL,
        amount_paise   INTEGER CHECK (amount_paise IS NULL OR amount_paise > 0),
        updated_at     INTEGER NOT NULL,
        PRIMARY KEY (recurring_id, due_on)
      );
      CREATE UNIQUE INDEX idx_occurrences_transaction ON recurring_occurrences (transaction_id) WHERE transaction_id IS NOT NULL;

      CREATE TABLE future_expenses (
        id                    TEXT PRIMARY KEY NOT NULL,
        name                  TEXT NOT NULL,
        icon                  TEXT NOT NULL,
        tint                  TEXT NOT NULL,
        amount_paise          INTEGER NOT NULL CHECK (amount_paise > 0),
        due_on                TEXT NOT NULL,
        category_id           TEXT NOT NULL REFERENCES categories (id),
        activity_id           TEXT REFERENCES activities (id) ON DELETE SET NULL,
        reserve_from          TEXT NOT NULL,
        reserved_before_paise INTEGER NOT NULL DEFAULT 0,
        done_on               TEXT,
        note                  TEXT NOT NULL DEFAULT '',
        created_at            INTEGER NOT NULL
      );

      ALTER TABLE transactions ADD COLUMN future_expense_id TEXT REFERENCES future_expenses (id) ON DELETE SET NULL;
      CREATE INDEX idx_transactions_future ON transactions (future_expense_id) WHERE future_expense_id IS NOT NULL;

      CREATE TABLE card_bill_amounts (
        method_id    TEXT NOT NULL REFERENCES payment_methods (id) ON DELETE CASCADE,
        due_on       TEXT NOT NULL,
        amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
        PRIMARY KEY (method_id, due_on)
      );
    `);
  },

  // Rules the user taught the AI: a word in the sentence ("salon") picks a
  // category. One rule per word; `term` is stored lowercase. Rules whose
  // category is archived stay here but are not used.
  function addCategoryRules(adapter) {
    adapter.exec(`
      CREATE TABLE category_rules (
        id          TEXT PRIMARY KEY NOT NULL,
        term        TEXT NOT NULL,
        category_id TEXT NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
        source      TEXT NOT NULL CHECK (source IN ('correction', 'text')),
        created_at  INTEGER NOT NULL,
        updated_at  INTEGER NOT NULL
      );
      CREATE UNIQUE INDEX idx_category_rules_term ON category_rules (term);
    `);
  },

  // Bills: an expense with item lines, and who had each line. A NULL
  // person_id is the user; several people share a line equally. The extras
  // (tax, charges, discount, round-off) are a JSON list on the expense, and
  // the bill photo is a path relative to the document directory. The
  // transactions table is not copied (see addPlan).
  function addBills(adapter) {
    adapter.exec(`
      CREATE TABLE bill_items (
        id             TEXT PRIMARY KEY NOT NULL,
        transaction_id TEXT NOT NULL REFERENCES transactions (id) ON DELETE CASCADE,
        name           TEXT NOT NULL,
        quantity       INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
        amount_paise   INTEGER NOT NULL CHECK (amount_paise > 0),
        position       INTEGER NOT NULL
      );
      CREATE INDEX idx_bill_items_transaction ON bill_items (transaction_id, position);

      CREATE TABLE bill_item_people (
        item_id   TEXT NOT NULL REFERENCES bill_items (id) ON DELETE CASCADE,
        person_id TEXT REFERENCES people (id),
        position  INTEGER NOT NULL
      );
      CREATE INDEX idx_bill_item_people_item ON bill_item_people (item_id, position);

      ALTER TABLE transactions ADD COLUMN bill_extras TEXT;
      ALTER TABLE transactions ADD COLUMN bill_photo_path TEXT;
    `);
  },
];

export const SCHEMA_VERSION = MIGRATIONS.length;

// `toVersion` is for tests that need an older schema.
export function migrate(adapter: SqlAdapter, toVersion = MIGRATIONS.length): void {
  const row = adapter.get<{ user_version: number }>('PRAGMA user_version');
  const from = row?.user_version ?? 0;

  for (let version = from; version < toVersion; version += 1) {
    const migration = MIGRATIONS[version];
    adapter.transaction(() => {
      migration(adapter);
      // PRAGMA does not accept bound parameters; `version` is a trusted integer.
      adapter.exec(`PRAGMA user_version = ${version + 1}`);
    });
  }
}
