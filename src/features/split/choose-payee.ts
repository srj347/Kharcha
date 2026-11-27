import { ActionSheetIOS } from 'react-native';

import { PaymentKind } from '@/db/types';
import { openPaymentEditor } from '@/features/payments/payment-navigation';

import { listUpiMethods, setCollectMethod } from './payee';

// Which UPI ID friends pay to. With none saved, it opens the UPI editor.
export function chooseCollectMethod() {
  const methods = listUpiMethods();
  if (methods.length === 0) {
    openPaymentEditor({ kind: PaymentKind.Upi });
    return;
  }
  const options = [...methods.map((method) => `${method.label} · ${method.upiId ?? ''}`), 'Add another UPI ID…', 'Cancel'];
  ActionSheetIOS.showActionSheetWithOptions(
    { title: 'Friends pay you on', options, cancelButtonIndex: options.length - 1 },
    (index) => {
      const picked = methods[index];
      if (picked) setCollectMethod(picked.id);
      else if (index === methods.length) openPaymentEditor({ kind: PaymentKind.Upi });
    },
  );
}
