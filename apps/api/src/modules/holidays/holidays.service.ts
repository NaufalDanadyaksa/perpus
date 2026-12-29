import {
  dateStringToUtcDate,
  utcDateToDateString,
  type CreateHolidayInput,
  type HolidayDto,
  type ListHolidaysQuery,
} from '@perpus/shared';
import { prisma } from '../../config/prisma.js';
import { Prisma, type Holiday } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { recordAudit } from '../audit-logs/audit.service.js';

function toHolidayDto(row: Holiday): HolidayDto {
  return {
    id: row.id,
    date: utcDateToDateString(row.date),
    name: row.name,
    description: row.description,
  };
}

export async function listHolidays(query: ListHolidaysQuery): Promise<HolidayDto[]> {
  let gteDate: Date | undefined;
  let lteDate: Date | undefined;

  if (query.year !== undefined) {
    gteDate = dateStringToUtcDate(`${String(query.year)}-01-01`);
    lteDate = dateStringToUtcDate(`${String(query.year)}-12-31`);
  }

  if (query.from) {
    const fromUtc = dateStringToUtcDate(query.from);
    if (!gteDate || fromUtc.getTime() > gteDate.getTime()) {
      gteDate = fromUtc;
    }
  }

  if (query.to) {
    const toUtc = dateStringToUtcDate(query.to);
    if (!lteDate || toUtc.getTime() < lteDate.getTime()) {
      lteDate = toUtc;
    }
  }

  const dateFilter: Prisma.DateTimeFilter = {
    ...(gteDate ? { gte: gteDate } : {}),
    ...(lteDate ? { lte: lteDate } : {}),
  };

  const rows = await prisma.holiday.findMany({
    ...(gteDate || lteDate ? { where: { date: dateFilter } } : {}),
    orderBy: { date: 'asc' },
  });

  return rows.map(toHolidayDto);
}

export async function createHoliday(
  actorId: string,
  input: CreateHolidayInput,
  ip: string | null,
): Promise<HolidayDto> {
  const utcDate = dateStringToUtcDate(input.date);

  const existing = await prisma.holiday.findUnique({
    where: { date: utcDate },
    select: { id: true },
  });
  if (existing) {
    throw new AppError('HOLIDAY_EXISTS');
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const holiday = await tx.holiday.create({
        data: {
          date: utcDate,
          name: input.name,
          description: input.description ?? null,
        },
      });

      await recordAudit(tx, {
        actorId,
        action: 'HOLIDAY_CREATE',
        entityType: 'Holiday',
        entityId: holiday.id,
        metadata: { date: input.date, name: input.name },
        ip,
      });

      return holiday;
    });

    return toHolidayDto(created);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError('HOLIDAY_EXISTS');
    }
    throw err;
  }
}

export async function deleteHoliday(actorId: string, id: string, ip: string | null): Promise<void> {
  const existing = await prisma.holiday.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Hari libur tidak ditemukan');
  }

  await prisma.$transaction(async (tx) => {
    await tx.holiday.delete({ where: { id } });

    await recordAudit(tx, {
      actorId,
      action: 'HOLIDAY_DELETE',
      entityType: 'Holiday',
      entityId: id,
      metadata: {
        date: utcDateToDateString(existing.date),
        name: existing.name,
      },
      ip,
    });
  });
}
