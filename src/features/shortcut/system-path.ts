// The "Log Expense" App Intent (Back Tap, Action Button, Siri) opens
// kharcha://record?src=shortcut. That lands on the Add tab, which listens
// at once, and marks expenses saved from it as coming from the shortcut.
export const SHORTCUT_TARGET = '/?src=shortcut';

const RECORD_PATH = /^(?:kharcha:\/\/\/?|\/)?record\/?(?:\?.*)?$/;

// The payment editor reads full numbers from the Keychain, and only the
// detail screen asks for Face ID before it opens. A link must not open the
// editor directly, so it goes to the payment list instead.
const PAYMENT_EDITOR_PATH = /^(?:kharcha:\/\/\/?|\/)?payment-method-editor\b/;
export const PAYMENT_LIST_PATH = '/settings/payment-methods';

export function rewriteSystemPath(path: string): string {
  if (PAYMENT_EDITOR_PATH.test(path)) return PAYMENT_LIST_PATH;
  return RECORD_PATH.test(path) ? SHORTCUT_TARGET : path;
}
