import {
  buildPaginationMeta,
  toSkipTake,
  type ListNotificationsQuery,
  type NotificationDto,
  type NotificationType,
  type PaginatedMeta,
} from '@perpus/shared';
import { prisma } from '../../config/prisma.js';
import type { Notification, Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import type { Db } from '../../lib/db-types.js';

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  metadata?: Prisma.InputJsonValue;
  referenceKey?: string | null;
}

function toNotificationDto(row: Notification): NotificationDto {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    message: row.message,
    isRead: row.isRead,
    readAt: null,
    referenceKey: row.referenceKey,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function notify(db: Db, input: CreateNotificationInput): Promise<void> {
  if (input.referenceKey) {
    await db.notification.createMany({
      data: [
        {
          userId: input.userId,
          type: input.type,
          title: input.title,
          message: input.message,
          ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
          referenceKey: input.referenceKey,
        },
      ],
      skipDuplicates: true,
    });
    return;
  }

  await db.notification.create({
    data: {
      userId: input.userId,
      type: input.type,
      title: input.title,
      message: input.message,
      ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
      referenceKey: null,
    },
  });
}

export async function notifyMany(
  db: Db,
  items: readonly CreateNotificationInput[],
): Promise<number> {
  if (items.length === 0) {
    return 0;
  }

  const result = await db.notification.createMany({
    data: items.map((item) => ({
      userId: item.userId,
      type: item.type,
      title: item.title,
      message: item.message,
      ...(item.metadata !== undefined ? { metadata: item.metadata } : {}),
      referenceKey: item.referenceKey ?? null,
    })),
    skipDuplicates: true,
  });

  return result.count;
}

export interface ListNotificationsResult {
  items: NotificationDto[];
  unreadCount: number;
  meta: PaginatedMeta;
}

export async function listNotifications(
  userId: string,
  query: ListNotificationsQuery,
): Promise<ListNotificationsResult> {
  const { skip, take } = toSkipTake(query.page, query.limit);

  const where: Prisma.NotificationWhereInput = {
    userId,
    ...(query.unreadOnly === true ? { isRead: false } : {}),
  };

  const [total, rows, unreadCount] = await Promise.all([
    prisma.notification.count({ where }),
    prisma.notification.findMany({
      where,
      skip,
      take,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    }),
    prisma.notification.count({
      where: { userId, isRead: false },
    }),
  ]);

  return {
    items: rows.map(toNotificationDto),
    unreadCount,
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function getUnreadCount(userId: string): Promise<number> {
  return prisma.notification.count({
    where: { userId, isRead: false },
  });
}

export async function markNotificationAsRead(userId: string, id: string): Promise<void> {
  const updated = await prisma.notification.updateMany({
    where: { id, userId },
    data: { isRead: true },
  });

  if (updated.count === 0) {
    throw new AppError('NOT_FOUND', 'Notifikasi tidak ditemukan');
  }
}

export async function markAllNotificationsAsRead(userId: string): Promise<number> {
  const updated = await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });
  return updated.count;
}
