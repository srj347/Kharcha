# Bills — Implementation Plan

Status: phases 1 to 4 built · 2026-12-16 · decisions in §9
Goal: log a restaurant bill with its items (typed, or read from a photo), then split it by who ordered what.

---

## 1. The problem

At a dine-out, the user pays one bill. Each person ordered different items. Today Kharcha can split one expense equally or by typed amounts. It cannot:

- keep the items of a bill,
- read a bill from a photo,
- work out each person's share from the items they had, with tax spread fairly.

## 2. The model: a bill is one expense with items

A bill is a normal expense (one row in `transactions`, amount = grand total) plus item lines.

Why one expense and not one expense per item:

| Reason | Detail |
|---|---|
| One charge | The card is charged once (₹5,819). Payment-method totals, card bills and bank SMS all expect one transaction. |
| Splits already work | Item shares become normal rows in `split_shares` (custom mode), and `my_share_paise` is the user's part. |
| No change to totals | `SPEND_EXPR`, Insights, activities, balances, "mark paid" and the WhatsApp share keep working as they are. |

An expense with no items is an expense. An expense with items is a bill. A bill does not need a split: a grocery bill with items is also fine.

## 3. Data (one new migration, appended)

```sql
CREATE TABLE bill_items (
  id             TEXT PRIMARY KEY NOT NULL,
  transaction_id TEXT NOT NULL REFERENCES transactions (id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  quantity       INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  amount_paise   INTEGER NOT NULL CHECK (amount_paise > 0), -- line amount (qty × price)
  position       INTEGER NOT NULL
);
CREATE INDEX idx_bill_items_transaction ON bill_items (transaction_id, position);

-- Who had an item. person_id NULL = the user. Several rows = shared equally.
-- No UNIQUE: SQLite lets NULLs repeat in one, so the repository removes duplicates.
CREATE TABLE bill_item_people (
  item_id   TEXT NOT NULL REFERENCES bill_items (id) ON DELETE CASCADE,
  person_id TEXT REFERENCES people (id),
  position  INTEGER NOT NULL
);

-- Tax, service charge, discount and round-off: everything between the
-- items' sum and the grand total. Kept so the bill screen can show them.
ALTER TABLE transactions ADD COLUMN bill_extras TEXT; -- JSON: [{ "label": "CGST 2.5%", "amountPaise": 13850 }]
```

Note on `split_mode`: SQLite cannot change the existing CHECK on `split_mode`, and the `addPlan` migration says a table copy deletes split shares. So a bill split saves `split_mode = 'custom'`, and "split by items" is known from the presence of item assignments. No table copy.

The receipt photo is kept (§9). It goes to the document folder with the same pattern as `payment-attachments.ts`, and its relative path goes in a new column:

```sql
ALTER TABLE transactions ADD COLUMN bill_photo_path TEXT; -- relative to the document folder
```

Deleting the bill deletes the photo file.

## 4. Split math (pure, unit-tested) — `src/db/bill-math.ts`

Input: items with their people, the grand total. Output: `SplitAmounts` (the existing type), so `saveSplit` and the rest stay the same.

1. Each item's amount is shared equally by its people. The 4 × Sea Salt Matcha (₹1,800) with 4 people gives ₹450 each.
2. Each person's item subtotal is the sum of their parts.
3. Extras (grand total − items' sum) are split **equally** among everyone who has at least one item, the user included when the user has items. A discount is a negative extra. If a person's share goes to zero or below because of a discount, the editor shows an error.
4. The existing rounding rule: others pay whole rupees, rounded down, and the user takes the rest. When the user had no items, everyone pays exact paise.
5. People with a zero share are dropped (`share_paise > 0` CHECK).
6. Items with nobody assigned count as the user's.

First test case: the bill in the chat. Items sum to ₹5,542. CGST and SGST are 2.5% each, which is ₹138.55 (the receipt prints one decimal: "138.5"). ₹5,542 + ₹277.10 − ₹0.10 round-off = ₹5,819. The receipt adds up.

`saveBill` is strict: items + extras must equal the expense amount to the paisa. Because receipts print shortened amounts, the bill editor (phase 2) and the reader (phase 3) must reconcile first. When items + extras differ from the grand total by ₹1 or less, they put the difference in a "Round off" line before saving. A bigger difference shows a warning that the user must fix.

## 5. Reading a photo

```
photo ──► Apple Vision text recognition (on device) ──► text boxes ──► receipt parser (rules) ──► bill editor
```

Built in phase 3 (2026-12-16). The plan first named the Apple language model for text → items. The parser replaced it:

| Reason | Detail |
|---|---|
| Receipts check themselves | On an item row, quantity × price = amount. The items and charges add up to the grand total, and the bill editor checks that sum. A model can invent or move a number; the parser cannot. |
| Testable | Vision runs in the simulator and the parser runs in jest. Foundation Models run in neither. |
| Every iPhone | No Apple Intelligence needed. |

| Part | Where |
|---|---|
| Vision text recognition (`VNRecognizeTextRequest`, accurate, no language correction) | `modules/receipt-text` (local Expo module, iOS only) |
| Boxes → lines → items, charges, total, merchant, date | `src/features/bills/receipt-parser.ts`, tests with the real Vision output of the Karafa bill |
| Photo files | `src/features/bills/bill-photos.ts`: `Documents/bill-photos/`, relative path in `bill_photo_path` |

Parser rules (from the Karafa output):

- Vision returns boxes column by column. Boxes that share most of their height are one printed line.
- Item rows sit between the column header ("Item Qty Price Amount") and the first total line. "qty price amount" and "price qty amount" rows are checked with quantity × price = amount. A price joined to the amount ("450.001800.0") is split.
- A line with no numbers continues the item name above it ("With Chicken Toast"). When it is indented, it is a modifier ("Regular Milk, Iced") and is left out.
- Charges: lines with a label and an amount between the items and the grand total. A discount is negative. A label alone on its line takes the amount on the next line.
- Date: DD/MM/YY. A date in the future is ignored.
- The merchant is the tallest line above the header. The user can edit it.

The photo is never saved without the bill editor: the user checks the items against the photo (tap the thumbnail to zoom). A photo that the user does not save is deleted when the editor closes. Deleting the bill deletes its photo.

Entry points: "Scan the bill" in the bill editor (from "Split a bill by item" and "Add items"), and "Scan bill" next to "Type instead" on the Add screen. A photo file that no bill uses is deleted at app start.

Later, if real bills fail the parser: add the Apple model as a second reader for those bills only.

## 6. Screens and flow

| Screen | What it does |
|---|---|
| **Bill editor** (`src/app/bill-editor.tsx`, new) | Header: merchant (note), date, category, payment method. Item list: name, qty, amount; add, edit, delete rows. Extras list. Grand total with the check result. |
| **Assign items** (step 2 of the editor, or a section) | People chips at the top (Me + recent people + Contacts, same pickers as the split editor). Tap an item, then tap the people who had it. Live per-person totals at the bottom. |
| **Split detail** (existing) | For a bill, each person's row shows their items. The share message lists their items, the tax part and the total. |
| **History / Split rows** | A bill shows "9 items" in its meta line. |

Entry points (defaults, not questions):

- Add screen: a "Scan bill" action next to "Type instead". Opens the camera or photos, then the bill editor with the draft.
- Split tab: "New bill" button.
- An existing expense: "Add items" on its edit screen turns it into a bill.

Edits that must change:

- The expense editor calls `rebalance()` when the amount changes (`transactions.repo.ts:180`). For a bill, the amount comes from the bill editor, so the expense editor opens the bill editor (or locks the amount).
- The split editor (`saveSplit`, `removeSplit`) replaces the item shares but keeps the item people, so they no longer match. Every "Split" and "Edit split" entry point for a bill opens the bill editor instead. This includes the Split tab's recent unsplit list (`listRecentUnsplit`).
- `app.json`: the camera and photo permission texts only talk about cards and UPI QR codes. Add bills to the text, then run `expo prebuild --platform ios`.
- CSV export: one row per expense, as now. Items are not exported in v1.

## 7. Phases

1. **Data + math** → migration, `bills.repo.ts`, `bill-math.ts` with tests (this bill as fixture). Verify: `jest`, `tsc`, lint.
2. **Manual bill** → bill editor, assign items, save as expense + split. Verify in the simulator: type this bill, assign items, check shares and balances.
3. **Photo reading** → Vision text, receipt parser, review in the bill editor. Verify: parser tests with real Vision output; the simulator (Vision runs there). Still to do: 5+ more real bill photos as test cases.
4. **Polish** → built: each person's items on the split page, on the share card and in the WhatsApp message (items, then their part of the tax); "N items" in History, Just added, activity, Split and person rows; "Scan bill" on the Add screen; permission texts.

## 8. Out of scope (v1)

- Several payers on one bill (someone else paid part).
- Items with different categories inside one bill (§9, decision 2).
- Splitting units of one line unevenly (2 of 4 matchas to one person). Workaround: edit the line into two lines.
- Multiple currencies.

## 9. Decisions (2026-12-14)

1. A bill is **one expense with item lines**.
2. A bill has **one category**.
3. Tax, charges and discounts are split **equally** among the people on the bill.
4. The bill photo is **kept** with the expense, on the phone only.
