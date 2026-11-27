// Pure helpers for the Payment methods list: groups by bank and search.
import { PaymentKind, type PaymentMethod } from '@/db/types';

// UPI apps that are not banks. A UPI ID saved with one of these goes in the
// "Other" group, not in a bank group of its own.
export const UPI_APP_NAMES = ['GPay', 'PhonePe', 'Paytm', 'BHIM', 'Amazon Pay', 'CRED'];

export const OTHER_GROUP_KEY = 'other';

export interface BankGroup {
  key: string;
  title: string;
  methods: PaymentMethod[];
}

// "HDFC", "HDFC Bank" and " hdfc  bank " are the same bank.
export function bankKey(issuer: string): string {
  return issuer
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\s*\bbank$/, '')
    .trim();
}

function groupKeyOf(method: PaymentMethod): string {
  if (method.kind === PaymentKind.Cash) return OTHER_GROUP_KEY;
  const key = bankKey(method.issuer);
  if (!key) return OTHER_GROUP_KEY;
  if (method.kind === PaymentKind.Upi && UPI_APP_NAMES.some((name) => bankKey(name) === key)) return OTHER_GROUP_KEY;
  return key;
}

// Banks in alphabetical order, with "Other" (cash, UPI apps, no bank) last.
// Inside a group, methods keep the order they come in. The group title is
// the longest spelling the user typed, so "HDFC Bank" wins over "HDFC".
export function groupByBank(methods: PaymentMethod[]): BankGroup[] {
  const groups = new Map<string, BankGroup>();
  for (const method of methods) {
    const key = groupKeyOf(method);
    const group = groups.get(key) ?? { key, title: key === OTHER_GROUP_KEY ? 'Other' : method.issuer.trim(), methods: [] };
    if (key !== OTHER_GROUP_KEY && method.issuer.trim().length > group.title.length) group.title = method.issuer.trim();
    group.methods.push(method);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => {
    if (a.key === OTHER_GROUP_KEY) return 1;
    if (b.key === OTHER_GROUP_KEY) return -1;
    return a.title.localeCompare(b.title);
  });
}

// Matches the name in Kharcha, the bank, the last 4 digits or the UPI ID.
export function matchesSearch(method: PaymentMethod, query: string): boolean {
  const text = query.trim().toLowerCase();
  if (!text) return true;
  return [method.label, method.issuer, method.last4 ?? '', method.upiId ?? ''].some((value) => value.toLowerCase().includes(text));
}
