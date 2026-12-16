// Pure bill split arithmetic, in integer paise. No database or native imports,
// so unit tests run it directly. The rule from split-math.ts holds: the user's
// share plus the others' shares is exactly the bill total.

import { SplitError } from './split-math';

const PAISE_PER_RUPEE = 100;

// One line of a bill. `people` are the person ids who had it; null is the
// user. Several people share the line equally. No one means the user.
export interface BillLine {
  amountPaise: number;
  people: (string | null)[];
}

export interface BillShare {
  personId: string;
  sharePaise: number;
}

export interface BillSplit {
  itemsPaise: number; // the sum of the lines
  extrasPaise: number; // total minus items: tax, charges, discount, round-off
  mySharePaise: number;
  shares: BillShare[]; // only people with a share, in the order they first appear
}

// Splits `amount` into `count` parts that differ by at most one paisa; the
// first parts get the extra paise.
function spread(amount: number, count: number): number[] {
  const base = Math.trunc(amount / count);
  const leftover = amount - base * count;
  const step = Math.sign(leftover);
  return Array.from({ length: count }, (_, index) => base + (index < Math.abs(leftover) ? step : 0));
}

function eaters(line: BillLine): (string | null)[] {
  const unique = [...new Set(line.people)];
  return unique.length > 0 ? unique : [null];
}

// Each person pays for the lines they had. The extras (tax, service charge,
// discount, round-off) are split equally among everyone who had a line, the
// user too when the user had one. When the user is in the bill, the others
// pay whole rupees and the user takes the odd paise.
export function splitBill(totalPaise: number, lines: BillLine[]): BillSplit {
  if (lines.length === 0) throw new SplitError('Add at least one item.');
  if (lines.some((line) => !Number.isInteger(line.amountPaise) || line.amountPaise <= 0)) {
    throw new SplitError('Give each item an amount.');
  }
  if (!Number.isInteger(totalPaise) || totalPaise <= 0) throw new SplitError('The bill needs a total.');

  // Map keys keep the order in which people first appear. '' is the user.
  const owed = new Map<string, number>();
  lines.forEach((line) => {
    const people = eaters(line);
    spread(line.amountPaise, people.length).forEach((part, index) => {
      const key = people[index] ?? '';
      owed.set(key, (owed.get(key) ?? 0) + part);
    });
  });

  const itemsPaise = lines.reduce((sum, line) => sum + line.amountPaise, 0);
  const extrasPaise = totalPaise - itemsPaise;
  const keys = [...owed.keys()];
  spread(extrasPaise, keys.length).forEach((part, index) => {
    owed.set(keys[index], (owed.get(keys[index]) ?? 0) + part);
  });
  if ([...owed.values()].some((share) => share <= 0)) {
    throw new SplitError('The discount is more than what someone had.');
  }

  const others = keys.filter((key) => key !== '').map((personId) => ({ personId, sharePaise: owed.get(personId) ?? 0 }));
  const exact: BillSplit = { itemsPaise, extrasPaise, mySharePaise: owed.get('') ?? 0, shares: others };
  if (!owed.has('')) return exact;

  // Whole rupees for the others, rounded down as in splitEqually, so no one
  // pays more than their part; the user takes the difference. Kept exact
  // when rounding would leave the user with nothing or less.
  const rounded = others.map((share) => ({
    personId: share.personId,
    sharePaise: Math.max(PAISE_PER_RUPEE, Math.floor(share.sharePaise / PAISE_PER_RUPEE) * PAISE_PER_RUPEE),
  }));
  const mySharePaise = totalPaise - rounded.reduce((sum, share) => sum + share.sharePaise, 0);
  return mySharePaise > 0 ? { ...exact, mySharePaise, shares: rounded } : exact;
}

export interface LinePart {
  line: number; // the index of the line
  partPaise: number;
  sharedBy: number; // how many people had the line
}

// Each person's part of each line, counted as splitBill counts it. The key
// null is the user.
export function linePartsByPerson(lines: BillLine[]): Map<string | null, LinePart[]> {
  const parts = new Map<string | null, LinePart[]>();
  lines.forEach((line, index) => {
    const people = eaters(line);
    spread(line.amountPaise, people.length).forEach((partPaise, position) => {
      const key = people[position] ?? null;
      parts.set(key, [...(parts.get(key) ?? []), { line: index, partPaise, sharedBy: people.length }]);
    });
  });
  return parts;
}
