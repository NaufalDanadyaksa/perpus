import type {
  AuthUserDto,
  ChangePasswordInput,
  LoginInput,
  MemberCardDto,
  RegisterInput,
  UpdateProfileInput,
} from '@perpus/shared';
import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { deleteAvatarFile, deleteUploadedFile } from '../../lib/files.js';
import { userPublicSelect } from '../../lib/selects.js';
import { recordAudit } from '../audit-logs/audit.service.js';
import { generateUniqueQrCodes } from '../qr/qr-code.service.js';
import { getSettings } from '../settings/settings.service.js';
import { toAuthUserDto } from './auth.mapper.js';
import {
  issueRefreshToken,
  revokeAllUserTokens,
  revokeRefreshToken,
  rotateRefreshToken,
  signAccessToken,
  type RotatedSession,
} from './token.service.js';

// Hash bcrypt valid konstan untuk menjaga waktu respons konstan saat email tidak ditemukan
const DUMMY_PASSWORD_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKxGhu6P6fL.6sY0qF1m8xU0H1qE9sJ0e1t8u';

export interface MePayload {
  user: AuthUserDto;
  memberCard: MemberCardDto | null;
}

export async function register(input: RegisterInput, ip: string | null): Promise<RotatedSession> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });

  if (existing) {
    throw new AppError('EMAIL_TAKEN');
  }

  // Hash password di luar transaksi agar tidak menahan koneksi/lock DB
  const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);

  try {
    return await prisma.$transaction(async (tx) => {
      const [memberQrCode] = await generateUniqueQrCodes(tx, 1);
      if (!memberQrCode) {
        throw new AppError('QR_GENERATION_FAILED');
      }

      const created = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash,
          phone: input.phone ?? null,
          address: input.address ?? null,
          role: 'MEMBER',
          status: 'ACTIVE',
          memberQrCode,
        },
        select: userPublicSelect,
      });

      const refresh = await issueRefreshToken(tx, created.id);
      await recordAudit(tx, {
        actorId: created.id,
        action: 'USER_CREATE',
        entityType: 'User',
        entityId: created.id,
        metadata: { self: true },
        ip,
      });

      return {
        user: toAuthUserDto(created),
        accessToken: signAccessToken(created),
        rawRefreshToken: refresh.rawToken,
      };
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError('EMAIL_TAKEN');
    }
    throw err;
  }
}

export async function login(input: LoginInput): Promise<RotatedSession> {
  const userWithHash = await prisma.user.findUnique({
    where: { email: input.email },
    select: {
      ...userPublicSelect,
      passwordHash: true,
    },
  });

  if (!userWithHash) {
    await bcrypt.compare(input.password, DUMMY_PASSWORD_HASH);
    throw new AppError('INVALID_CREDENTIALS');
  }

  const isPasswordValid = await bcrypt.compare(input.password, userWithHash.passwordHash);
  if (!isPasswordValid) {
    throw new AppError('INVALID_CREDENTIALS');
  }

  // Member berstatus SUSPENDED tetap boleh login untuk melihat status akun & denda
  const refresh = await issueRefreshToken(prisma, userWithHash.id);

  return {
    user: toAuthUserDto(userWithHash),
    accessToken: signAccessToken(userWithHash),
    rawRefreshToken: refresh.rawToken,
  };
}

export async function refreshSession(rawToken: string | undefined): Promise<RotatedSession> {
  if (!rawToken) {
    throw new AppError('UNAUTHENTICATED');
  }
  return rotateRefreshToken(rawToken);
}

export async function logout(rawToken: string | undefined): Promise<void> {
  if (rawToken) {
    await revokeRefreshToken(rawToken);
  }
}

export async function getMe(userId: string): Promise<MePayload> {
  const [user, activeLoansCount, settings] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: userPublicSelect,
    }),
    prisma.loan.count({
      where: {
        memberId: userId,
        status: 'BORROWED',
      },
    }),
    getSettings(prisma),
  ]);

  if (!user) {
    throw new AppError('UNAUTHENTICATED');
  }

  const memberCard: MemberCardDto | null =
    user.role === 'MEMBER' && user.memberQrCode
      ? {
          id: user.id,
          name: user.name,
          email: user.email,
          status: user.status,
          memberQrCode: user.memberQrCode,
          avatarUrl: user.avatarUrl,
          activeLoansCount,
          maxBooksPerMember: settings.maxBooksPerMember,
          joinedAt: user.createdAt.toISOString(),
          libraryName: settings.libraryName,
        }
      : null;

  return {
    user: toAuthUserDto(user),
    memberCard,
  };
}

export async function updateMe(userId: string, input: UpdateProfileInput): Promise<AuthUserDto> {
  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
    },
    select: userPublicSelect,
  });

  return toAuthUserDto(updated);
}

export async function changePassword(
  userId: string,
  input: ChangePasswordInput,
): Promise<{ accessToken: string; rawRefreshToken: string }> {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      passwordHash: true,
    },
  });

  if (!existing) {
    throw new AppError('UNAUTHENTICATED');
  }

  const matches = await bcrypt.compare(input.currentPassword, existing.passwordHash);
  if (!matches) {
    throw new AppError('INVALID_CREDENTIALS', 'Password saat ini salah');
  }

  const nextPasswordHash = await bcrypt.hash(input.newPassword, env.BCRYPT_ROUNDS);

  const issued = await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash: nextPasswordHash },
    });

    await revokeAllUserTokens(tx, userId);
    return issueRefreshToken(tx, userId);
  });

  return {
    accessToken: signAccessToken(existing),
    rawRefreshToken: issued.rawToken,
  };
}

export async function updateAvatar(
  userId: string,
  file: Express.Multer.File | undefined,
  ip: string | null,
): Promise<AuthUserDto> {
  if (!file) {
    throw new AppError('BAD_REQUEST', 'Silakan pilih file foto profil terlebih dahulu');
  }

  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, avatarUrl: true },
  });

  if (!existing) {
    await deleteUploadedFile(file.path);
    throw new AppError('UNAUTHENTICATED');
  }

  const nextAvatarUrl = `/uploads/avatars/${file.filename}`;

  let updated;
  try {
    updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: userId },
        data: { avatarUrl: nextAvatarUrl },
        select: userPublicSelect,
      });

      await recordAudit(tx, {
        actorId: userId,
        action: 'USER_UPDATE',
        entityType: 'User',
        entityId: userId,
        metadata: { self: true, changedFields: ['avatarUrl'] },
        ip,
      });

      return user;
    });
  } catch (err) {
    await deleteUploadedFile(file.path);
    throw err;
  }

  if (existing.avatarUrl && existing.avatarUrl !== nextAvatarUrl) {
    await deleteAvatarFile(existing.avatarUrl);
  }

  return toAuthUserDto(updated);
}

export async function deleteAvatar(userId: string, ip: string | null): Promise<AuthUserDto> {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, avatarUrl: true },
  });

  if (!existing) {
    throw new AppError('UNAUTHENTICATED');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: userId },
      data: { avatarUrl: null },
      select: userPublicSelect,
    });

    await recordAudit(tx, {
      actorId: userId,
      action: 'USER_UPDATE',
      entityType: 'User',
      entityId: userId,
      metadata: { self: true, changedFields: ['avatarUrl'], removedAvatar: true },
      ip,
    });

    return user;
  });

  if (existing.avatarUrl) {
    await deleteAvatarFile(existing.avatarUrl);
  }

  return toAuthUserDto(updated);
}
