import type { PeriodTotals } from './plan-math';

// The money flow: income at the top, each deduction as a bar that starts
// where the money left by the step above ends, and what is free at the bottom.
// Positions are fractions of the widest amount (income, or all deductions
// when they are more than income).

export enum FlowStep {
  Income = 'income',
  Recurring = 'recurring',
  Reserve = 'reserve',
  Spent = 'spent',
  Free = 'free',
}

export interface FlowRow {
  step: FlowStep;
  amountPaise: number; // positive; deductions are shown with a minus sign
  start: number; // 0 to 1, left edge of the bar
  width: number; // 0 to 1
}

// `keepEmpty` keeps the empty plan parts, so an empty plan shows every step.
export function flowRows(totals: PeriodTotals, keepEmpty = false): FlowRow[] {
  const spentPaise = totals.spentPaise + totals.cardGapPaise;
  const deductions: [FlowStep, number][] = [
    [FlowStep.Recurring, totals.recurringPaise],
    [FlowStep.Reserve, totals.reservePaise],
    [FlowStep.Spent, spentPaise],
  ];
  const out = deductions.reduce((sum, [, amount]) => sum + amount, 0);
  const scale = Math.max(totals.incomePaise, out, 1);
  const rows: FlowRow[] = [{ step: FlowStep.Income, amountPaise: totals.incomePaise, start: 0, width: totals.incomePaise / scale }];

  // Deductions take money from the right end of what is left. Past zero
  // (more out than in) they continue from the left edge.
  let left = Math.max(totals.incomePaise, out);
  deductions.forEach(([step, amount]) => {
    // Spent always shows, so the user can open it; empty plan parts are hidden.
    if (amount === 0 && step !== FlowStep.Spent && !keepEmpty) return;
    left -= amount;
    rows.push({ step, amountPaise: amount, start: Math.max(0, left) / scale, width: amount / scale });
  });

  const free = totals.incomePaise - out;
  rows.push({ step: FlowStep.Free, amountPaise: Math.abs(free), start: 0, width: Math.abs(free) / scale });
  return rows;
}
