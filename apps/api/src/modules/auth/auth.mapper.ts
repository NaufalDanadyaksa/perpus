import type { AuthUserDto } from '@perpus/shared';
import type { PublicUserRecord } from '../../lib/selects.js';

export function toAuthUserDto(user: PublicUserRecord): AuthUserDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    memberQrCode: user.memberQrCode,
    phone: user.phone,
    address: user.address,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt.toISOString(),
  };
}
