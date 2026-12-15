import type { NotificationType } from '@perpus/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import type { Db } from '../../lib/db-types.js';

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  metadata?: Prisma.InputJsonValue;
  referenceKey?: string | null;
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
