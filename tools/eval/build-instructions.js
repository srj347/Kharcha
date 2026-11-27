// Builds the exact instructions text the app sends to the model, from the
// compiled app sources, for the default categories and no user history.
// Writes instructions.txt (voice) and sms-instructions.txt (bank SMS).
// Usage: node build-instructions.js <compiled dir> <output dir>
const fs = require('fs');
const path = require('path');

const [, , compiledDir, outDir] = process.argv;
const { buildInstructions } = require(path.join(compiledDir, 'features/extract/prompt.js'));
const { buildSmsInstructions } = require(path.join(compiledDir, 'features/bank-sms/sms-prompt.js'));
const { DEFAULT_CATEGORIES } = require(path.join(compiledDir, 'db/default-categories.js'));

const hints = DEFAULT_CATEGORIES.map((category, index) => ({ id: String(index), ...category }));
// Sample activities for the activity eval. Keep the names the same as the
// `.anyOf` list of ActivityRecord in Eval.swift.
const ACTIVITIES = [
  { id: 'a1', name: 'Goa Trip', description: 'beach holiday in Goa' },
  { id: 'a2', name: 'Tirupati Visit', description: 'temple visit to Tirupati' },
  { id: 'a3', name: 'Fitness', description: 'gym, sports, protein, running gear and diet food' },
  { id: 'a4', name: "Riya's Wedding", description: "gifts, clothes and travel for Riya's wedding" },
];
fs.writeFileSync(path.join(outDir, 'instructions.txt'), buildInstructions(hints, []));
fs.writeFileSync(path.join(outDir, 'sms-instructions.txt'), buildSmsInstructions(hints, []));
// Sample payment methods for the payment eval, described the way
// payment-hints.ts describes them. Keep the names the same as the `.anyOf`
// list of PaymentRecord in Eval.swift.
const PAYMENTS = [
  { id: 'p1', name: 'HDFC Regalia', description: 'credit card, HDFC Bank, Visa' },
  { id: 'p2', name: 'Axis Ace', description: 'credit card, Axis Bank, Visa' },
  { id: 'p3', name: 'SBI Debit', description: 'debit card, SBI, RuPay' },
  { id: 'p4', name: 'ICICI Savings', description: 'bank account, ICICI Bank' },
  { id: 'p5', name: 'GPay', description: 'upi, GPay' },
  { id: 'p6', name: 'Cash', description: 'paid in cash' },
];
fs.writeFileSync(path.join(outDir, 'activity-instructions.txt'), buildInstructions(hints, [], ACTIVITIES));
fs.writeFileSync(path.join(outDir, 'payment-instructions.txt'), buildInstructions(hints, [], [], PAYMENTS));
fs.writeFileSync(path.join(outDir, 'payment-activity-instructions.txt'), buildInstructions(hints, [], ACTIVITIES, PAYMENTS));
// The Split feature on, with no activities and no payment methods.
fs.writeFileSync(path.join(outDir, 'split-instructions.txt'), buildInstructions(hints, [], [], [], true));
// Every optional section at once: activities, payment methods and the split.
fs.writeFileSync(path.join(outDir, 'all-instructions.txt'), buildInstructions(hints, [], ACTIVITIES, PAYMENTS, true));
// Corrections: a category the user made (a long description that says what
// does not belong, no keywords) and rules the user taught, newest first. Keep
// the names the same as the `.anyOf` list of CorrectionRecord in Eval.swift.
const PERSONAL_CARE = {
  id: 'care',
  name: 'Personal Care',
  icon: 'scissors',
  tint: 'rose',
  description: 'haircuts, salon, spa, beard trim, grooming, and skin and hair care products. Not gym or doctor, those are Health.',
  keywords: '',
};
const RULES = [
  { term: 'zepto cafe', categoryId: '0' }, // Food
  { term: 'maid', categoryId: '4' }, // Bills
  { term: 'dmart', categoryId: '3' }, // Shopping
  { term: 'salon', categoryId: 'care' },
];
const withCare = [...hints, PERSONAL_CARE];
fs.writeFileSync(path.join(outDir, 'corrections-instructions.txt'), buildInstructions(withCare, [], [], [], false, RULES));
// The same categories with no rules: what the model does without them.
fs.writeFileSync(path.join(outDir, 'corrections-baseline-instructions.txt'), buildInstructions(withCare, []));
console.log('wrote the instructions files in', outDir);
