import {
  buildPaginationMeta,
  toSkipTake,
  type AuditAction,
  type AuditLogDto,
  type AuditLogQuery,
  type PaginatedMeta,
} from '@perpus/shared';
import { prisma } from '../../config/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { Db } from '../../lib/db-types.js';

export interface RecordAuditInput {
  actorId: string | null;
  action: AuditAction;
  entityType: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonValue;
  ip?: string | null;
}

export async function recordAudit(db: Db, input: RecordAuditInput): Promise<void> {
  await db.auditLog.create({
    data: {
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
      ipAddress: input.ip ?? null,
    },
  });
}

function toMetadataRecord(value: Prisma.JsonValue | null): Record<string, unknown> | null {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return value;
  }
  return null;
}

export async function listAuditLogs(
  query: AuditLogQuery,
): Promise<{ items: AuditLogDto[]; meta: PaginatedMeta }> {
  const { skip, take } = toSkipTake(query.page, query.limit);

  const createdAtFilter: Prisma.DateTimeFilter = {};
  if (query.from) {
    createdAtFilter.gte = new Date(`${query.from}T00:00:00.000+07:00`);
  }
  if (query.to) {
    createdAtFilter.lte = new Date(`${query.to}T23:59:59.999+07:00`);
  }

  const where: Prisma.AuditLogWhereInput = {
    ...(query.actorId ? { actorId: query.actorId } : {}),
    ...(query.action ? { action: query.action } : {}),
    ...(query.entityType ? { entityType: query.entityType } : {}),
    ...(query.from || query.to ? { createdAt: createdAtFilter } : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      skip,
      take,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        actor: {
          select: {
            id: true,
            name: true,
            role: true,
          },
        },
      },
    }),
  ]);

  const items: AuditLogDto[] = rows.map((row) => ({
    id: row.id,
    actorId: row.actorId,
    actorName: row.actor?.name ?? null,
    actorRole: row.actor?.role ?? null,
    action: row.action as AuditAction,
    entityType: row.entityType,
    entityId: row.entityId,
    metadata: toMetadataRecord(row.metadata),
    ipAddress: row.ipAddress,
    createdAt: row.createdAt.toISOString(),
  }));

  return {
    items,
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}
