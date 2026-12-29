import type { Request } from 'express';

const IPV6_MAPPED_IPV4_PREFIX = '::ffff:';
const MAX_IP_LENGTH = 45;

export function getClientIp(req: Request): string | null {
  const raw = req.ip ?? req.socket.remoteAddress ?? null;
  if (!raw) {
    return null;
  }

  const normalized = raw.startsWith(IPV6_MAPPED_IPV4_PREFIX)
    ? raw.slice(IPV6_MAPPED_IPV4_PREFIX.length)
    : raw;

  return normalized.slice(0, MAX_IP_LENGTH);
}
