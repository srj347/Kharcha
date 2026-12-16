import { ReceiptText } from '../../../modules/receipt-text';

import { parseReceipt, type ScannedBill } from './receipt-parser';

// Reads a bill photo on this iPhone: Apple Vision finds the text, and the
// receipt parser turns it into items, charges and the total.
export async function readReceipt(uri: string): Promise<ScannedBill> {
  return parseReceipt(await ReceiptText.recognize(uri));
}
