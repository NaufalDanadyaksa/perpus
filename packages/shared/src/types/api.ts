import type { PaginationMeta } from '../utils/pagination.js';

export type PaginatedMeta = PaginationMeta;

export interface ApiSuccess<T, M = undefined> {
  success: true;
  message?: string;
  data: T;
  meta?: M;
}

export interface Paginated<T> {
  items: T[];
  meta: PaginatedMeta;
}
