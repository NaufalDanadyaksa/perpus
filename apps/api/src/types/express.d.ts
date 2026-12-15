import type { Role } from '@perpus/shared';

export interface AuthRequestUser {
  id: string;
  role: Role;
}

export interface ValidatedBag {
  body?: unknown;
  query?: unknown;
  params?: unknown;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthRequestUser;
    }

    interface Locals {
      validated?: ValidatedBag;
    }
  }
}

export {};
