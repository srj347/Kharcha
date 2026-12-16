export const CATEGORY_TINTS = ['green', 'amber', 'blue', 'purple', 'slate', 'rose', 'teal', 'orange'] as const;
export type CategoryTint = (typeof CATEGORY_TINTS)[number];

export enum TransactionSource {
  Manual = 'manual',
  Voice = 'voice',
  Shortcut = 'shortcut',
  Sms = 'sms', // read from a bank SMS
}

// A bank SMS the model could not read clearly; the user finishes it on the
// confirm card. The draft fields are what the model found, if anything.
export interface SmsReview {
  id: string;
  rawText: string;
  amountPaise: number | null;
  categoryId: string | null;
  paymentMethodId: string | null; // matched from the card or account digits in the SMS
  note: string;
  receivedAt: number;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  tint: CategoryTint;
  description: string;
  keywords: string;
  sortOrder: number;
  archived: boolean;
}

export interface Transaction {
  id: string;
  amountPaise: number;
  categoryId: string;
  activityId: string | null;
  paymentMethodId: string | null;
  note: string;
  source: TransactionSource;
  rawText: string | null;
  occurredAt: number;
  createdAt: number;
  updatedAt: number;
  mySharePaise: number | null; // the user's part of a split expense; null when not split
  splitMode: SplitMode | null;
}

export enum SplitMode {
  Equal = 'equal',
  Custom = 'custom',
}

// Someone the user splits expenses with. The phone number (digits only, with
// the country code) comes from Contacts and opens their WhatsApp chat.
export interface Person {
  id: string;
  name: string;
  phone: string | null;
  createdAt: number;
}

// One person's part of a split expense.
export interface SplitShare {
  transactionId: string;
  personId: string;
  personName: string;
  personPhone: string | null;
  sharePaise: number;
  paidAt: number | null;
}

// What one person still owes the user, across all splits.
export interface PersonBalance extends Person {
  owedPaise: number; // unpaid shares
  openCount: number; // splits with an unpaid share
  lastAt: number; // the time of their latest split expense
}

// A split expense with its progress, for lists.
export interface SplitSummary {
  transaction: TransactionRow;
  peopleCount: number;
  paidCount: number;
  owedPaise: number; // still unpaid
  names: string[]; // in split order
}

// ── Bills: an expense with item lines ──────────────────────────────────────

// Someone who had a bill line. A null personId is the user.
export interface BillItemPerson {
  personId: string | null;
  name: string | null; // null for the user
}

export interface BillItem {
  id: string;
  name: string;
  quantity: number;
  amountPaise: number; // the line amount: quantity × price
  people: BillItemPerson[]; // empty: the user's
}

// Tax, service charge, discount (negative) or round-off.
export interface BillExtra {
  label: string;
  amountPaise: number;
}

export interface Bill {
  transactionId: string;
  items: BillItem[];
  extras: BillExtra[];
  photoPath: string | null; // relative to the app's document directory
}

// A transaction joined with the fields of its category that lists need.
export interface TransactionRow extends Transaction {
  categoryName: string;
  categoryIcon: string;
  categoryTint: CategoryTint;
  activityName: string | null;
  paymentMethodLabel: string | null;
  billItemCount: number; // 0 when the expense is not a bill
}

// Something the user spends on across categories: a trip, a temple visit, a
// fitness goal. An expense belongs to one activity or to none.
export interface Activity {
  id: string;
  name: string;
  icon: string;
  tint: CategoryTint;
  description: string; // a hint for the AI, e.g. "beach holiday in Goa"
  budgetPaise: number | null;
  done: boolean; // finished: kept for its totals, left out of pickers and the AI
  createdAt: number;
}

export interface ActivitySummary extends Activity {
  totalPaise: number;
  count: number;
  firstAt: number | null; // the first and last expense times
  lastAt: number | null;
}

export interface CategoryTotal {
  categoryId: string;
  name: string;
  icon: string;
  tint: CategoryTint;
  totalPaise: number;
}

export interface MonthTotal {
  monthKey: string; // YYYY-MM, local time
  totalPaise: number;
}

// How the user pays. Cards, bank accounts and UPI IDs can be shared; cash
// is only a label for expenses.
export enum PaymentKind {
  CreditCard = 'credit_card',
  DebitCard = 'debit_card',
  BankAccount = 'bank_account',
  Upi = 'upi',
  Cash = 'cash',
}

export enum CardNetwork {
  Visa = 'visa',
  Mastercard = 'mastercard',
  Rupay = 'rupay',
  Amex = 'amex',
  Diners = 'diners',
  Discover = 'discover',
  Other = 'other',
}

// The parts of a payment method that are not secret. The full card or
// account number and the CVV live in the iOS Keychain (payment-secrets.ts).
export interface PaymentMethod {
  id: string;
  kind: PaymentKind;
  label: string; // unique among active methods, e.g. "HDFC Regalia"
  issuer: string; // bank name
  holderName: string;
  last4: string | null; // cards and bank accounts
  network: CardNetwork | null; // cards only
  expiry: string | null; // MM/YY, cards only
  ifsc: string | null; // bank accounts only
  upiId: string | null; // UPI only
  tint: CategoryTint;
  statementDay: number | null; // credit cards only: day of the month the bill is made
  dueDay: number | null; // credit cards only: day of the month the bill is due
  note: string;
  billPaidFor: string | null; // due date (day key) of the bill marked as paid
  sortOrder: number;
  createdAt: number;
}

export enum PerkKind {
  Benefit = 'benefit',
  Offer = 'offer',
}

// A card benefit ("5x" · "Points on SmartBuy") or an offer with an optional
// end date ("10% off" · "Myntra, min ₹3,000").
export interface PaymentPerk {
  id: string;
  methodId: string;
  kind: PerkKind;
  headline: string;
  detail: string;
  endsOn: string | null; // local day key, offers only
  createdAt: number;
}

export interface PaymentAttachment {
  id: string;
  methodId: string;
  name: string;
  mimeType: string;
  path: string; // relative to the app's document directory
  createdAt: number;
}

export interface PaymentTotal {
  paymentMethodId: string | null; // null: expenses with no payment method
  label: string;
  kind: PaymentKind | null;
  tint: CategoryTint;
  totalPaise: number;
}

// ── Plan: income, recurring payments and future expenses ──────────────────

export enum IncomeRepeat {
  Monthly = 'monthly',
  Once = 'once',
}

// Money that comes in. The salary sets the plan's month: it starts on the
// salary day.
export interface Income {
  id: string;
  name: string;
  amountPaise: number;
  repeat: IncomeRepeat;
  day: number | null; // monthly: day of the month
  onDate: string | null; // once: local day key
  isSalary: boolean;
  createdAt: number;
}

export enum RecurringKind {
  Loan = 'loan',
  Rent = 'rent',
  Bill = 'bill',
  Subscription = 'subscription',
  Insurance = 'insurance',
  Investment = 'investment',
  Other = 'other',
}

// A payment that repeats: an EMI, rent, a bill. The account or loan number
// lives in the Keychain (recurring-secrets.ts); only its last 4 digits are here.
export interface RecurringPayment {
  id: string;
  name: string;
  kind: RecurringKind;
  icon: string;
  tint: CategoryTint;
  amountPaise: number; // an estimate when `amountVaries`
  amountVaries: boolean;
  everyMonths: number; // 1, 3, 6 or 12
  firstDue: string; // day key of the first payment; sets the day of the month
  paymentsCount: number | null; // total payments (loan tenure); null = no end
  categoryId: string;
  paymentMethodId: string | null;
  autoLog: boolean; // log as an expense on the due date
  remindDays: number | null; // days before the due date; null = no reminder
  provider: string; // lender, landlord, company
  accountLast4: string | null;
  principalPaise: number | null; // loans
  rateBp: number | null; // yearly interest rate in basis points: 8.5% → 850
  supportPhone: string;
  supportEmail: string;
  note: string;
  trackedFrom: string; // day key: payments before this day are never auto-logged
  createdAt: number;
}

export enum OccurrenceStatus {
  Paid = 'paid',
  Skipped = 'skipped', // not paid this time, on purpose: does not count
  Manual = 'manual', // the user undid the auto-log; it waits for a tap
}

// What happened to one due date of a recurring payment. Due dates with no
// row are still to come, or passed with nothing logged.
export interface Occurrence {
  recurringId: string;
  dueOn: string;
  status: OccurrenceStatus;
  transactionId: string | null;
  amountPaise: number | null; // the linked expense's amount (the user's share), or what was paid
}

// A big cost ahead: a trip, school fees. Kharcha sets aside an equal part of
// it in every plan month until its date.
export interface FutureExpense {
  id: string;
  name: string;
  icon: string;
  tint: CategoryTint;
  amountPaise: number;
  dueOn: string;
  categoryId: string;
  activityId: string | null; // expenses in this activity count as spent on it
  reserveFrom: string; // day key: the plan month where the current saving plan starts
  reservedBeforePaise: number; // set aside before `reserveFrom`
  doneOn: string | null; // day key; no more saving after this day's plan month
  note: string;
  createdAt: number;
}

// The real amount of a credit card bill, when the user typed it.
export interface CardBillAmount {
  methodId: string;
  dueOn: string;
  amountPaise: number;
}

// ── AI rules: words the user taught the AI ─────────────────────────────────

export enum CategoryRuleSource {
  Correction = 'correction', // the user changed the category the AI chose
  Text = 'text', // the user wrote the rule
}

// A word in the sentence that always picks one category ("salon" → Personal Care).
export interface CategoryRule {
  id: string;
  term: string; // lowercase, single spaces
  categoryId: string;
  categoryName: string;
  source: CategoryRuleSource;
  createdAt: number;
  updatedAt: number;
}
