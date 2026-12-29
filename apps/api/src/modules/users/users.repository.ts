import { isValidQrCode, toSkipTake, type Role, type UserStatus } from '@perpus/shared';
import { prisma } from '../../config/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { userPublicSelect, type PublicUserRecord } from '../../lib/selects.js';

export interface ListUsersFilter {
  role?: Role;
  status?: UserStatus;
  search?: string;
}

export async function listUsers(
  filter: ListUsersFilter,
  pagination: { page: number; limit: number },
): Promise<{ total: number; rows: PublicUserRecord[] }> {
  const { skip, take } = toSkipTake(pagination.page, pagination.limit);

  const search = filter.search?.trim();
  const searchConditions: Prisma.UserWhereInput[] = [];
  if (search && search.length > 0) {
    searchConditions.push(
      { name: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
      { phone: { contains: search, mode: 'insensitive' } },
    );

    // Pencarian kode QR wajib case-sensitive tanpa normalisasi huruf
    if (isValidQrCode(search)) {
      searchConditions.push({ memberQrCode: { equals: search } });
    }
  }

  const where: Prisma.UserWhereInput = {
    ...(filter.role ? { role: filter.role } : {}),
    ...(filter.status ? { status: filter.status } : {}),
    ...(searchConditions.length > 0 ? { OR: searchConditions } : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: userPublicSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take,
    }),
  ]);

  return { total, rows };
}
