import {
  buildPaginationMeta,
  toSkipTake,
  type CreateRackInput,
  type ListRacksQuery,
  type PaginatedMeta,
  type RackDto,
  type UpdateRackInput,
} from '@perpus/shared';
import { prisma } from '../../config/prisma.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { recordAudit } from '../audit-logs/audit.service.js';

export async function listRacks(
  query: ListRacksQuery,
): Promise<{ items: RackDto[]; meta?: PaginatedMeta }> {
  const search = query.search?.trim();
  const where: Prisma.RackWhereInput = search
    ? {
        OR: [
          { code: { contains: search, mode: 'insensitive' } },
          { name: { contains: search, mode: 'insensitive' } },
          { location: { contains: search, mode: 'insensitive' } },
        ],
      }
    : {};

  if (!query.all && (query.page !== undefined || query.limit !== undefined)) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const { skip, take } = toSkipTake(page, limit);

    const [total, rows] = await Promise.all([
      prisma.rack.count({ where }),
      prisma.rack.findMany({
        where,
        orderBy: [{ code: 'asc' }, { id: 'asc' }],
        skip,
        take,
        include: {
          _count: { select: { books: true } },
        },
      }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        location: row.location,
        bookCount: row._count.books,
      })),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  const rows = await prisma.rack.findMany({
    where,
    orderBy: [{ code: 'asc' }, { id: 'asc' }],
    include: {
      _count: { select: { books: true } },
    },
  });

  return {
    items: rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      location: row.location,
      bookCount: row._count.books,
    })),
  };
}

export async function createRack(
  actorId: string,
  input: CreateRackInput,
  ip: string | null,
): Promise<RackDto> {
  const existing = await prisma.rack.findUnique({
    where: { code: input.code },
    select: { id: true },
  });
  if (existing) {
    throw new AppError('RACK_CODE_EXISTS');
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const rack = await tx.rack.create({
        data: {
          code: input.code,
          name: input.name,
          location: input.location,
        },
      });

      await recordAudit(tx, {
        actorId,
        action: 'RACK_CREATE',
        entityType: 'Rack',
        entityId: rack.id,
        metadata: { code: rack.code, name: rack.name },
        ip,
      });

      return rack;
    });

    return {
      id: created.id,
      code: created.code,
      name: created.name,
      location: created.location,
      bookCount: 0,
    };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError('RACK_CODE_EXISTS');
    }
    throw err;
  }
}

export async function updateRack(
  actorId: string,
  id: string,
  input: UpdateRackInput,
  ip: string | null,
): Promise<RackDto> {
  const existing = await prisma.rack.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('NOT_FOUND', 'Rak tidak ditemukan');
  }

  if (input.code !== undefined && input.code !== existing.code) {
    const duplicate = await prisma.rack.findUnique({
      where: { code: input.code },
      select: { id: true },
    });
    if (duplicate) {
      throw new AppError('RACK_CODE_EXISTS');
    }
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const rack = await tx.rack.update({
        where: { id },
        data: {
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.location !== undefined ? { location: input.location } : {}),
        },
        include: {
          _count: { select: { books: true } },
        },
      });

      await recordAudit(tx, {
        actorId,
        action: 'RACK_UPDATE',
        entityType: 'Rack',
        entityId: id,
        metadata: { changedFields: Object.keys(input) },
        ip,
      });

      return rack;
    });

    return {
      id: updated.id,
      code: updated.code,
      name: updated.name,
      location: updated.location,
      bookCount: updated._count.books,
    };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError('RACK_CODE_EXISTS');
    }
    throw err;
  }
}

export async function deleteRack(actorId: string, id: string, ip: string | null): Promise<void> {
  const existing = await prisma.rack.findUnique({
    where: { id },
    select: { id: true, code: true, name: true },
  });
  if (!existing) {
    throw new AppError('NOT_FOUND', 'Rak tidak ditemukan');
  }

  await prisma.$transaction(async (tx) => {
    // Relasi books.rackId diset null secara otomatis oleh onDelete: SetNull
    await tx.rack.delete({ where: { id } });

    await recordAudit(tx, {
      actorId,
      action: 'RACK_DELETE',
      entityType: 'Rack',
      entityId: id,
      metadata: { code: existing.code, name: existing.name },
      ip,
    });
  });
}
