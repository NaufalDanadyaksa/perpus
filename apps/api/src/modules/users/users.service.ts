import {
  buildPaginationMeta,
  type CreateUserInput,
  type ListUsersQuery,
  type PaginatedMeta,
  type UpdateUserInput,
  type UpdateUserStatusInput,
  type UserDetailDto,
  type UserListItemDto,
} from '@perpus/shared';
import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { deleteAvatarFile } from '../../lib/files.js';
import { userPublicSelect, type PublicUserRecord } from '../../lib/selects.js';
import type { AuthRequestUser } from '../../types/express.d.ts';
import { recordAudit } from '../audit-logs/audit.service.js';
import { toAuthUserDto } from '../auth/auth.mapper.js';
import { revokeAllUserTokens } from '../auth/token.service.js';
import { notify } from '../notifications/notification.service.js';
import { generateUniqueQrCodes } from '../qr/qr-code.service.js';
import * as usersRepo from './users.repository.js';

function toUserListItemDto(user: PublicUserRecord): UserListItemDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    memberQrCode: user.memberQrCode,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt.toISOString(),
  };
}

function toUserDetailDto(user: PublicUserRecord, stats: UserDetailDto['stats']): UserDetailDto {
  return {
    ...toAuthUserDto(user),
    suspendedReason: user.suspendedReason,
    updatedAt: user.updatedAt.toISOString(),
    stats,
  };
}

export async function list(
  actor: AuthRequestUser,
  query: ListUsersQuery,
): Promise<{ items: UserListItemDto[]; meta: PaginatedMeta }> {
  const effectiveRole = actor.role === 'STAFF' ? 'MEMBER' : query.role;

  const { total, rows } = await usersRepo.listUsers(
    {
      ...(effectiveRole ? { role: effectiveRole } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search ? { search: query.search } : {}),
    },
    { page: query.page, limit: query.limit },
  );

  return {
    items: rows.map(toUserListItemDto),
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function create(
  actor: AuthRequestUser,
  input: CreateUserInput,
  ip: string | null,
): Promise<UserListItemDto> {
  if (actor.role === 'STAFF' && input.role !== 'MEMBER') {
    throw new AppError('FORBIDDEN', 'Petugas hanya dapat menambahkan akun member');
  }

  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (existing) {
    throw new AppError('EMAIL_TAKEN');
  }

  const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);

  try {
    const created = await prisma.$transaction(async (tx) => {
      let memberQrCode: string | null = null;
      if (input.role === 'MEMBER') {
        const [qr] = await generateUniqueQrCodes(tx, 1);
        if (!qr) {
          throw new AppError('QR_GENERATION_FAILED');
        }
        memberQrCode = qr;
      }

      const user = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash,
          role: input.role,
          status: 'ACTIVE',
          memberQrCode,
          phone: input.phone ?? null,
          address: input.address ?? null,
        },
        select: userPublicSelect,
      });

      await recordAudit(tx, {
        actorId: actor.id,
        action: 'USER_CREATE',
        entityType: 'User',
        entityId: user.id,
        metadata: { role: user.role },
        ip,
      });

      return user;
    });

    return toUserListItemDto(created);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError('EMAIL_TAKEN');
    }
    throw err;
  }
}

export async function getDetail(actor: AuthRequestUser, id: string): Promise<UserDetailDto> {
  const user = await prisma.user.findUnique({
    where: { id },
    select: userPublicSelect,
  });

  if (!user || (actor.role === 'STAFF' && user.role !== 'MEMBER')) {
    throw new AppError('NOT_FOUND', 'Pengguna tidak ditemukan');
  }

  const [activeLoans, totalLoans, unpaidFinesAgg] = await Promise.all([
    prisma.loan.count({ where: { memberId: id, status: 'BORROWED' } }),
    prisma.loan.count({ where: { memberId: id } }),
    prisma.fine.aggregate({
      where: { memberId: id, status: 'UNPAID' },
      _sum: { amount: true },
    }),
  ]);

  return toUserDetailDto(user, {
    activeLoans,
    totalLoans,
    unpaidFinesTotal: unpaidFinesAgg._sum.amount ?? 0,
  });
}

export async function update(
  actor: AuthRequestUser,
  id: string,
  input: UpdateUserInput,
  ip: string | null,
): Promise<UserListItemDto> {
  const target = await prisma.user.findUnique({
    where: { id },
    select: userPublicSelect,
  });

  if (!target || (actor.role === 'STAFF' && target.role !== 'MEMBER')) {
    throw new AppError('NOT_FOUND', 'Pengguna tidak ditemukan');
  }

  if (actor.role === 'STAFF' && input.role !== undefined && input.role !== 'MEMBER') {
    throw new AppError('FORBIDDEN', 'Petugas tidak memiliki izin mengubah role pengguna');
  }

  if (actor.id === id && input.role !== undefined && input.role !== target.role) {
    throw new AppError('BAD_REQUEST', 'Anda tidak dapat mengubah role akun sendiri');
  }

  if (input.email !== undefined && input.email !== target.email) {
    const taken = await prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });
    if (taken) {
      throw new AppError('EMAIL_TAKEN');
    }
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      let generatedQr: string | undefined;
      if (input.role === 'MEMBER' && !target.memberQrCode) {
        const [qr] = await generateUniqueQrCodes(tx, 1);
        if (!qr) {
          throw new AppError('QR_GENERATION_FAILED');
        }
        generatedQr = qr;
      }

      const user = await tx.user.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.role !== undefined ? { role: input.role } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.address !== undefined ? { address: input.address } : {}),
          ...(generatedQr !== undefined ? { memberQrCode: generatedQr } : {}),
        },
        select: userPublicSelect,
      });

      await recordAudit(tx, {
        actorId: actor.id,
        action: 'USER_UPDATE',
        entityType: 'User',
        entityId: id,
        metadata: { changedFields: Object.keys(input) },
        ip,
      });

      return user;
    });

    return toUserListItemDto(updated);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError('EMAIL_TAKEN');
    }
    throw err;
  }
}

export async function updateStatus(
  actor: AuthRequestUser,
  id: string,
  input: UpdateUserStatusInput,
  ip: string | null,
): Promise<UserDetailDto> {
  if (actor.id === id) {
    throw new AppError('BAD_REQUEST', 'Anda tidak dapat mengubah status akun sendiri');
  }

  const target = await prisma.user.findUnique({
    where: { id },
    select: userPublicSelect,
  });

  if (!target || (actor.role === 'STAFF' && target.role !== 'MEMBER')) {
    throw new AppError('NOT_FOUND', 'Pengguna tidak ditemukan');
  }

  const suspendedReason = input.status === 'SUSPENDED' ? (input.reason ?? null) : null;

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id },
      data: {
        status: input.status,
        suspendedReason,
      },
      select: userPublicSelect,
    });

    if (input.status === 'SUSPENDED') {
      await revokeAllUserTokens(tx, id);
    }

    await notify(tx, {
      userId: id,
      type: 'ACCOUNT_STATUS',
      title: input.status === 'SUSPENDED' ? 'Akun Ditangguhkan' : 'Akun Diaktifkan Kembali',
      message:
        input.status === 'SUSPENDED'
          ? `Akun perpustakaan Anda ditangguhkan. Alasan: ${suspendedReason ?? '-'}`
          : 'Akun perpustakaan Anda telah diaktifkan kembali dan dapat digunakan untuk meminjam buku.',
      metadata: {
        previousStatus: target.status,
        newStatus: input.status,
        reason: suspendedReason,
      },
    });

    await recordAudit(tx, {
      actorId: actor.id,
      action: 'USER_STATUS_CHANGE',
      entityType: 'User',
      entityId: id,
      metadata: {
        previousStatus: target.status,
        newStatus: input.status,
        reason: suspendedReason,
      },
      ip,
    });

    return user;
  });

  const [activeLoans, totalLoans, unpaidFinesAgg] = await Promise.all([
    prisma.loan.count({ where: { memberId: id, status: 'BORROWED' } }),
    prisma.loan.count({ where: { memberId: id } }),
    prisma.fine.aggregate({
      where: { memberId: id, status: 'UNPAID' },
      _sum: { amount: true },
    }),
  ]);

  return toUserDetailDto(updated, {
    activeLoans,
    totalLoans,
    unpaidFinesTotal: unpaidFinesAgg._sum.amount ?? 0,
  });
}

export async function remove(actor: AuthRequestUser, id: string, ip: string | null): Promise<void> {
  if (actor.id === id) {
    throw new AppError('BAD_REQUEST', 'Anda tidak dapat menghapus akun sendiri');
  }

  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, role: true, avatarUrl: true },
  });

  if (!target) {
    throw new AppError('NOT_FOUND', 'Pengguna tidak ditemukan');
  }

  const [loanCount, fineCount, reviewCount, renewalCount] = await Promise.all([
    prisma.loan.count({
      where: {
        OR: [{ memberId: id }, { borrowedByStaffId: id }],
      },
    }),
    prisma.fine.count({ where: { memberId: id } }),
    prisma.review.count({ where: { userId: id } }),
    prisma.loanRenewal.count({ where: { renewedByUserId: id } }),
  ]);

  if (loanCount > 0 || fineCount > 0 || reviewCount > 0 || renewalCount > 0) {
    throw new AppError('USER_HAS_HISTORY');
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.delete({ where: { id } });

    await recordAudit(tx, {
      actorId: actor.id,
      action: 'USER_DELETE',
      entityType: 'User',
      entityId: id,
      metadata: { email: target.email, role: target.role },
      ip,
    });
  });

  await deleteAvatarFile(target.avatarUrl);
}
