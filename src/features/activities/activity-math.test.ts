// Runs with TZ=Asia/Kolkata (see the "test" npm script).
import { budgetStatus, describeSummary } from './activity-math';

const NOW = new Date(2026, 11, 10, 12, 0).getTime();

describe('describeSummary', () => {
  it('describes no, one and many expenses', () => {
    expect(describeSummary({ count: 0, firstAt: null, lastAt: null }, NOW)).toBe('No expenses yet');
    const day = new Date(2026, 11, 3, 9, 0).getTime();
    expect(describeSummary({ count: 1, firstAt: day, lastAt: day }, NOW)).toBe('1 expense · 3 Dec');
    expect(describeSummary({ count: 12, firstAt: day, lastAt: new Date(2026, 11, 7, 22, 0).getTime() }, NOW)).toBe(
      '12 expenses · 3 Dec – 7 Dec',
    );
  });

  it('adds the year for an older activity', () => {
    const day = new Date(2025, 9, 20).getTime();
    expect(describeSummary({ count: 2, firstAt: day, lastAt: day }, NOW)).toBe('2 expenses · 20 Oct 2025');
  });
});

describe('budgetStatus', () => {
  it('shows what is left, or how much is over', () => {
    expect(budgetStatus(1_240_000, null)).toBeNull();
    expect(budgetStatus(1_240_000, 2_000_000)).toEqual({ fraction: 0.62, over: false, label: '₹7,600 left of ₹20,000' });
    expect(budgetStatus(2_200_000, 2_000_000)).toEqual({ fraction: 1, over: true, label: '₹2,000 over ₹20,000' });
  });
});
