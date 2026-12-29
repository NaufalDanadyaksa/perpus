import crypto from 'node:crypto';
import type { AuthUserDto, Role } from '@perpus/shared';
import type { CookieOptions, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../lib/app-error.js';
import { now } from '../../lib/clock.js';
import type { Db } from '../../lib/db-types.js';
import { userPublicSelect } from '../../lib/selects.js';
import { toAuthUserDto } from './auth.mapper.js';

export const REFRESH_COOKIE_NAME = 'refresh_token';
const REFRESH_RACE_GRACE_MS = 10_000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const BASE_REFRESH_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: env.NODE_ENV === 'production',
  path: '/api/auth',
};

export function signAccessToken(user: { id: string; role: Role }): string {
  return jwt.sign({ role: user.role }, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    subject: user.id,
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function hashRefreshToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function readRefreshCookie(req: Request): string | undefined {
  const cookies: unknown = req.cookies;
  if (typeof cookies !== 'object' || cookies === null) {
    return undefined;
  }
  const value = (cookies as Record<string, unknown>)[REFRESH_COOKIE_NAME];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function setRefreshCookie(res: Response, rawToken: string): void {
  res.cookie(REFRESH_COOKIE_NAME, rawToken, {
    ...BASE_REFRESH_COOKIE_OPTIONS,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * MS_PER_DAY,
  });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, BASE_REFRESH_COOKIE_OPTIONS);
}

export async function issueRefreshToken(
  db: Db,
  userId: string,
): Promise<{ rawToken: string; recordId: string }> {
  const rawToken = crypto.randomBytes(48).toString('base64url');
  const tokenHash = hashRefreshToken(rawToken);
  const expiresAt = new Date(now().getTime() + env.REFRESH_TOKEN_TTL_DAYS * MS_PER_DAY);

  const created = await db.refreshToken.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
    select: { id: true },
  });

  return { rawToken, recordId: created.id };
}

export async function revokeRefreshToken(rawToken: string): Promise<void> {
  const tokenHash = hashRefreshToken(rawToken);
  await prisma.refreshToken.updateMany({
    where: {
      tokenHash,
      revokedAt: null,
    },
    data: {
      revokedAt: now(),
    },
  });
}

export async function revokeAllUserTokens(db: Db, userId: string): Promise<void> {
  await db.refreshToken.updateMany({
    where: {
      userId,
      revokedAt: null,
    },
    data: {
      revokedAt: now(),
    },
  });
}

export interface RotatedSession {
  user: AuthUserDto;
  accessToken: string;
  rawRefreshToken: string;
}

export async function rotateRefreshToken(rawToken: string): Promise<RotatedSession> {
  const currentNow = now();
  const tokenHash = hashRefreshToken(rawToken);

  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      revokedAt: true,
      replacedById: true,
    },
  });

  if (!existing || existing.expiresAt.getTime() <= currentNow.getTime()) {
    throw new AppError('UNAUTHENTICATED');
  }

  if (existing.revokedAt !== null) {
    if (existing.replacedById !== null) {
      const elapsedSinceRevoke = currentNow.getTime() - existing.revokedAt.getTime();
      if (elapsedSinceRevoke < REFRESH_RACE_GRACE_MS) {
        throw new AppError('TOKEN_EXPIRED');
      }

      // Reuse token yang sudah dirotasi di luar jendela 10 detik → cabut semua sesi user
      await revokeAllUserTokens(prisma, existing.userId);
    }
    throw new AppError('UNAUTHENTICATED');
  }

  return prisma.$transaction(async (tx) => {
    const issued = await issueRefreshToken(tx, existing.userId);

    const updated = await tx.refreshToken.updateMany({
      where: {
        id: existing.id,
        revokedAt: null,
      },
      data: {
        revokedAt: currentNow,
        replacedById: issued.recordId,
      },
    });

    if (updated.count === 0) {
      throw new AppError('TOKEN_EXPIRED');
    }

    const user = await tx.user.findUnique({
      where: { id: existing.userId },
      select: userPublicSelect,
    });

    if (!user) {
      throw new AppError('UNAUTHENTICATED');
    }

    return {
      user: toAuthUserDto(user),
      accessToken: signAccessToken(user),
      rawRefreshToken: issued.rawToken,
    };
  });
}
