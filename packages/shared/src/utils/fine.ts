import type { CopyStatus, FineType, ReturnCondition } from '../constants/enums.js';

export const RETURN_CONDITION_TO_FINE_TYPE: Partial<Record<ReturnCondition, FineType>> = {
  DAMAGED: 'DAMAGED',
  LOST: 'LOST',
};

export const RETURN_CONDITION_TO_COPY_STATUS: Record<ReturnCondition, CopyStatus> = {
  GOOD: 'AVAILABLE',
  DAMAGED: 'DAMAGED',
  LOST: 'LOST',
};

export interface FineLine {
  type: FineType;
  amount: number;
  overdueDays: number;
}

export interface CalculateReturnFinesInput {
  overdueDays: number;
  lateFinePerDay: number;
  condition: ReturnCondition;
  extraFineAmount?: number;
  defaults: {
    damaged: number;
    lost: number;
  };
}

export interface CalculateReturnFinesResult {
  lines: FineLine[];
  total: number;
}

export function calculateLateFine(overdueDays: number, perDay: number): number {
  if (!Number.isInteger(overdueDays) || overdueDays < 0) {
    throw new RangeError('Hari keterlambatan harus berupa bilangan bulat >= 0');
  }
  if (!Number.isInteger(perDay) || perDay < 0) {
    throw new RangeError('Tarif denda per hari harus berupa bilangan bulat >= 0');
  }
  return overdueDays * perDay;
}

export function calculateReturnFines(input: CalculateReturnFinesInput): CalculateReturnFinesResult {
  const lines: FineLine[] = [];

  const lateAmount = calculateLateFine(input.overdueDays, input.lateFinePerDay);
  if (lateAmount > 0) {
    lines.push({
      type: 'LATE',
      amount: lateAmount,
      overdueDays: input.overdueDays,
    });
  }

  const conditionFineType = RETURN_CONDITION_TO_FINE_TYPE[input.condition];
  if (conditionFineType) {
    const defaultConditionAmount =
      conditionFineType === 'DAMAGED' ? input.defaults.damaged : input.defaults.lost;
    const conditionAmount = input.extraFineAmount ?? defaultConditionAmount;

    if (!Number.isInteger(conditionAmount) || conditionAmount < 0) {
      throw new RangeError('Nominal denda kondisi harus berupa bilangan bulat >= 0');
    }

    if (conditionAmount > 0) {
      lines.push({
        type: conditionFineType,
        amount: conditionAmount,
        overdueDays: 0,
      });
    }
  }

  const total = lines.reduce((sum, line) => sum + line.amount, 0);
  return { lines, total };
}
