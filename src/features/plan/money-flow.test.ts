import { flowRows, FlowStep } from './money-flow';

const L = 100;

function totals(income: number, recurring: number, reserve: number, spent: number, cardGap = 0) {
  return { incomePaise: income * L, recurringPaise: recurring * L, reservePaise: reserve * L, spentPaise: spent * L, cardGapPaise: cardGap * L };
}

function round(rows: ReturnType<typeof flowRows>) {
  return rows.map((row) => [row.step, row.amountPaise / L, Math.round(row.start * 1000) / 1000, Math.round(row.width * 1000) / 1000]);
}

describe('money flow', () => {
  it('pours each deduction from where the money left ends', () => {
    expect(round(flowRows(totals(1_00_000, 40_000, 10_000, 5_000)))).toEqual([
      [FlowStep.Income, 1_00_000, 0, 1],
      [FlowStep.Recurring, 40_000, 0.6, 0.4],
      [FlowStep.Reserve, 10_000, 0.5, 0.1],
      [FlowStep.Spent, 5_000, 0.45, 0.05],
      [FlowStep.Free, 45_000, 0, 0.45],
    ]);
  });

  it('hides empty plan parts but always shows spent, with card gaps in it', () => {
    expect(round(flowRows(totals(1_000, 0, 0, 0, 200))).map((row) => row[0])).toEqual([FlowStep.Income, FlowStep.Spent, FlowStep.Free]);
    expect(flowRows(totals(1_000, 0, 0, 0, 200))[1].amountPaise).toBe(200 * L);
  });

  it('keeps every step for an empty plan', () => {
    expect(flowRows(totals(0, 0, 0, 3_000), true).map((row) => row.step)).toEqual([
      FlowStep.Income,
      FlowStep.Recurring,
      FlowStep.Reserve,
      FlowStep.Spent,
      FlowStep.Free,
    ]);
  });

  it('fits everything when more goes out than comes in', () => {
    const rows = flowRows(totals(50_000, 40_000, 0, 20_000));
    expect(round(rows)).toEqual([
      [FlowStep.Income, 50_000, 0, 0.833],
      [FlowStep.Recurring, 40_000, 0.333, 0.667],
      [FlowStep.Spent, 20_000, 0, 0.333],
      [FlowStep.Free, 10_000, 0, 0.167],
    ]);
  });

  it('works with no income', () => {
    expect(flowRows(totals(0, 0, 0, 0)).every((row) => row.width === 0)).toBe(true);
  });
});
