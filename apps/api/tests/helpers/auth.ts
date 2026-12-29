import crypto from 'node:crypto';
import type { Role } from '@perpus/shared';
import jwt from 'jsonwebtoken';
import { env } from '../../src/config/env.js';
import { prisma } from '../../src/config/prisma.js';
import { now } from '../../src/lib/clock.js';
import { userPublicSelect, type PublicUserRecord } from '../../src/lib/selects.js';
import { TEST_ADMIN_EMAIL, TEST_STAFF_EMAIL } from '../setup.js';
import { createMember, type CreateMemberOverrides } from './factories.js';

export interface TestAuthSession {
  accessToken: string;
  cookie: string;
  user: PublicUserRecord;
}

export function authHeader(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
  };
}

export async function issueTestSession(user: PublicUserRecord): Promise<TestAuthSession> {
  const accessToken = jwt.sign({ role: user.role }, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    subject: user.id,
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });

  const rawRefreshToken = crypto.randomBytes(48).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(rawRefreshToken).digest('hex');
  const expiresAt = new Date(now().getTime() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt,
    },
  });

  return {
    accessToken,
    cookie: `refresh_token=${rawRefreshToken}`,
    user,
  };
}

export async function loginAs(
  role: Role,
  memberOverrides?: CreateMemberOverrides,
): Promise<TestAuthSession> {
  if (role === 'MEMBER') {
    const { user } = await createMember(memberOverrides);
    return issueTestSession(user);
  }

  const email = role === 'ADMIN' ? TEST_ADMIN_EMAIL : TEST_STAFF_EMAIL;
  const user = await prisma.user.findUnique({
    where: { email },
    select: userPublicSelect,
  });

  if (!user) {
    throw new Error(`User test default untuk role ${role} (${email}) tidak ditemukan`);
  }

  return issueTestSession(user);
}
