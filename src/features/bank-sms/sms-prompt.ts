// Relative on purpose: tools/eval compiles this file with plain tsc, which does
// not know the @/ alias.
import type { CategoryHint, NoteExample } from '../extract/extraction.types';
import { describeCategory } from '../extract/prompt';

// Fixed examples that teach common Indian bank SMS formats. They use only
// default category names; examples for unknown names are dropped. They use
// other merchants than the eval set (tools/eval/bank-sms.json).
const FIXED_EXAMPLES: { sms: string; json: string; needs: string[] }[] = [
  {
    sms: 'Rs.450.00 debited from A/c XX1234 on 19-11-26 to VPA swiggy@ybl (UPI Ref 532114567890). Not you? Call 18002586161',
    needs: ['Food'],
    json: '{"note":"Swiggy","amountRupees":450,"amountUnsure":false,"category":"Food","categoryUnsure":false,"isExpense":true}',
  },
  {
    sms: 'INR 1,299.00 spent on ICICI Bank Card XX9876 on 18-Nov-26 at MYNTRA. Avl Limit: INR 85,432.10',
    needs: ['Shopping'],
    json: '{"note":"Myntra","amountRupees":1299,"amountUnsure":false,"category":"Shopping","categoryUnsure":false,"isExpense":true}',
  },
  {
    sms: 'Sent Rs.200.00 From HDFC Bank A/C x5678 To RAMESH KUMAR On 19/11/26 Ref 532198765432',
    needs: ['Other'],
    json: '{"note":"Ramesh Kumar","amountRupees":200,"amountUnsure":false,"category":"Other","categoryUnsure":true,"isExpense":true}',
  },
  {
    sms: 'Rs 5,000.00 credited to A/c XX1234 on 19-11-26 by UPI from priya@okaxis. Avl Bal Rs 23,456.78',
    needs: ['Other'],
    json: '{"note":"Priya","amountRupees":5000,"amountUnsure":false,"category":"Other","categoryUnsure":true,"isExpense":false}',
  },
  {
    sms: '123456 is your OTP for txn of Rs 999.00 at AMAZON on card XX9876. Valid 10 mins. Do not share.',
    needs: ['Shopping'],
    json: '{"note":"Amazon","amountRupees":999,"amountUnsure":false,"category":"Shopping","categoryUnsure":false,"isExpense":false}',
  },
];

export function buildSmsInstructions(categories: CategoryHint[], history: NoteExample[]): string {
  const names = new Set(categories.map((category) => category.name));
  const examples = FIXED_EXAMPLES.filter((example) => example.needs.every((name) => names.has(name)));
  const userHistory = history.filter((item) => names.has(item.categoryName));

  const sections = [
    'You read one SMS that a bank, card or UPI app in India sent to the user, and turn it into one expense record.',
    'Rules:',
    '- isExpense is true only when money has already left the user\'s account or card to pay a shop, service or person (words like debited, spent, sent, paid, purchase, txn done).',
    '- isExpense is false for: money received (credited, received, refund, reversed, cashback), OTP or verification messages, balance alerts, due-date or bill reminders, payment requests, AutoPay or mandate set-up notices, declined or failed transactions, credit card bill payments, transfers to the user\'s own account, ATM cash withdrawals, offers and ads, and messages that are not from a bank.',
    '- amountRupees is the amount of this one payment. Never use the available balance, the available limit or a due amount. Rs, Rs., INR and ₹ mean rupees. Ignore commas.',
    '- note names who was paid (the merchant or person) in 1 to 4 words, in Title Case. For a UPI ID like zomato@ybl or blinkit.payu@hdfcbank, use the name before the @ or the first dot. Leave out bank names, account numbers, card numbers, reference numbers, dates and words like Ltd or Pvt.',
    '- category must be exactly one name from the category list.',
    "- Prefer the user's own past entries, then the category descriptions and examples.",
    '- Fuel stations (Indian Oil, IOCL, HP, HPCL, Bharat Petroleum, BPCL, Shell, Nayara) are fuel.',
    '- Money sent to another person (UPI, NEFT, IMPS) is an expense. Only a transfer to the user\'s own account is not.',
    '- Set categoryUnsure to true when the payee is a person or is not clearly one of the categories.',
    '- Set amountUnsure to true only when the SMS does not show the payment amount clearly.',
    '',
    'Categories:',
    ...categories.map(describeCategory),
  ];

  if (userHistory.length > 0) {
    sections.push('', "The user's past entries (note → category):", ...userHistory.map((item) => `- ${item.note} → ${item.categoryName}`));
  }

  if (examples.length > 0) {
    sections.push('', 'Examples:', ...examples.map((example) => `SMS: "${example.sms}"\nRecord: ${example.json}`));
  }

  return sections.join('\n');
}

// Double quotes inside the SMS would end the quoted text early.
export function buildSmsPrompt(message: string): string {
  const text = message.replace(/\s+/g, ' ').trim().replace(/"/g, "'");
  return `SMS: "${text}"\nRecord:`;
}

// Measured on tools/eval/bank-sms.json (run-eval.sh sms): a description that
// lists only what is NOT an expense scored 38/38; one that said "paid" made
// card bill payments and ATM withdrawals count as expenses.
export const SMS_IS_EXPENSE_DESCRIPTION =
  'false for OTP, credit, refund, reminder, future debit, request, declined, balance, card bill payment, ATM, self transfer and offer messages';
