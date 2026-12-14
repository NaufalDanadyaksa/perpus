import { describe, expect, it } from 'vitest';
import { calculateLateFine, calculateReturnFines } from '../utils/fine.js';

const DEFAULTS = { damaged: 25_000, lost: 75_000 };

describe('fine utilities', () => {
  it('returns zero fine for GOOD condition without overdue', () => {
    const result = calculateReturnFines({
      overdueDays: 0,
      lateFinePerDay: 2000,
      condition: 'GOOD',
      defaults: DEFAULTS,
    });
    expect(result.total).toBe(0);
    expect(result.lines).toEqual([]);
  });

  it('calculates late fine for GOOD condition with overdue days', () => {
    expect(calculateLateFine(3, 2000)).toBe(6000);
    const result = calculateReturnFines({
      overdueDays: 3,
      lateFinePerDay: 2000,
      condition: 'GOOD',
      defaults: DEFAULTS,
    });
    expect(result.total).toBe(6000);
    expect(result.lines).toEqual([{ type: 'LATE', amount: 6000, overdueDays: 3 }]);
  });

  it('combines late fine and default damaged fine', () => {
    const result = calculateReturnFines({
      overdueDays: 2,
      lateFinePerDay: 2000,
      condition: 'DAMAGED',
      defaults: DEFAULTS,
    });
    expect(result.total).toBe(29_000);
    expect(result.lines).toEqual([
      { type: 'LATE', amount: 4000, overdueDays: 2 },
      { type: 'DAMAGED', amount: 25_000, overdueDays: 0 },
    ]);
  });

  it('uses custom extraFineAmount for LOST condition', () => {
    const result = calculateReturnFines({
      overdueDays: 0,
      lateFinePerDay: 2000,
      condition: 'LOST',
      extraFineAmount: 50_000,
      defaults: DEFAULTS,
    });
    expect(result.total).toBe(50_000);
    expect(result.lines).toEqual([{ type: 'LOST', amount: 50_000, overdueDays: 0 }]);
  });

  it('ignores extraFineAmount for GOOD condition', () => {
    const result = calculateReturnFines({
      overdueDays: 0,
      lateFinePerDay: 2000,
      condition: 'GOOD',
      extraFineAmount: 50_000,
      defaults: DEFAULTS,
    });
    expect(result.total).toBe(0);
    expect(result.lines).toEqual([]);
  });
});
