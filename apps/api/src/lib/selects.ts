import type { Prisma } from '../generated/prisma/client.js';

export const userPublicSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  address: true,
  avatarUrl: true,
  role: true,
  status: true,
  memberQrCode: true,
  suspendedReason: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export type PublicUserRecord = Prisma.UserGetPayload<{
  select: typeof userPublicSelect;
}>;
