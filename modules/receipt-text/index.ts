import { requireNativeModule } from 'expo';

import type { TextBox } from '@/features/bills/receipt-parser';

interface ReceiptTextModule {
  recognize(uri: string): Promise<TextBox[]>;
}

// iOS only (Apple Vision). Load it only where it runs: jest has no native
// modules.
export const ReceiptText = requireNativeModule<ReceiptTextModule>('ReceiptText');
