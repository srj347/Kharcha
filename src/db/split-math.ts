// Pure split arithmetic, in integer paise. No database or native imports, so
// unit tests run it directly. The rule everywhere: the user's share plus the
// others' shares is exactly the expense amount.

import { SplitMode } from './types';

const PAISE_PER_RUPEE = 100;

export interface SplitAmounts {
  mySharePaise: number;
  sharesPaise: number[]; // one per other person, in order
}

export class SplitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SplitError';
  }
}

// Equal parts. When the user is in the split, the others pay whole rupees and
// the user takes the odd rupees and paise: ₹1,000 among 3 is ₹333, ₹333 and
// ₹334 for the user. That keeps the amounts easy to pay by UPI. Without the
// user, the paise go one each to the first people.
export function splitEqually(totalPaise: number, othersCount: number, includeMe: boolean): SplitAmounts {
  if (othersCount < 1) throw new SplitError('Add at least one person.');
  const count = othersCount + (includeMe ? 1 : 0);
  if (includeMe) {
    const wholeRupees = Math.floor(totalPaise / count / PAISE_PER_RUPEE) * PAISE_PER_RUPEE;
    const each = wholeRupees > 0 ? wholeRupees : Math.floor(totalPaise / count);
    if (each <= 0) throw new SplitError('The amount is too small to split.');
    return { mySharePaise: totalPaise - each * othersCount, sharesPaise: Array.from({ length: othersCount }, () => each) };
  }
  const base = Math.floor(totalPaise / count);
  if (base <= 0) throw new SplitError('The amount is too small to split.');
  const leftover = totalPaise - base * count;
  return { mySharePaise: 0, sharesPaise: Array.from({ length: othersCount }, (_, index) => base + (index < leftover ? 1 : 0)) };
}

// Amounts the user typed for each person. The user's share is what is left.
export function splitCustom(totalPaise: number, sharesPaise: number[]): SplitAmounts {
  if (sharesPaise.length < 1) throw new SplitError('Add at least one person.');
  if (sharesPaise.some((share) => !Number.isInteger(share) || share <= 0)) throw new SplitError('Give each person an amount.');
  const othersPaise = sharesPaise.reduce((sum, share) => sum + share, 0);
  if (othersPaise > totalPaise) throw new SplitError('The shares add up to more than the expense.');
  return { mySharePaise: totalPaise - othersPaise, sharesPaise };
}

// In an equal split, the user is in it when their share is not zero.
export function includesMe(mySharePaise: number): boolean {
  return mySharePaise > 0;
}

export interface Rebalanced extends SplitAmounts {
  mode: SplitMode;
  reset: boolean; // a custom split no longer fitted and is now equal
}

// The expense amount changed. An equal split is split again. A custom split
// keeps the others' amounts when they still fit, and the user's share takes
// the change; when they do not fit, it becomes an equal split.
export function rebalance(totalPaise: number, mode: SplitMode, mySharePaise: number, sharesPaise: number[]): Rebalanced {
  if (mode === SplitMode.Custom) {
    const othersPaise = sharesPaise.reduce((sum, share) => sum + share, 0);
    if (othersPaise <= totalPaise) return { mode, reset: false, mySharePaise: totalPaise - othersPaise, sharesPaise };
    return { mode: SplitMode.Equal, reset: true, ...splitEqually(totalPaise, sharesPaise.length, true) };
  }
  return { mode, reset: false, ...splitEqually(totalPaise, sharesPaise.length, includesMe(mySharePaise)) };
}
