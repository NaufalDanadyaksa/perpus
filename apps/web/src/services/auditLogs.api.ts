import type {
  ApiSuccess,
  AuditAction,
  AuditLogDto,
  Paginated,
  PaginatedMeta,
} from '@perpus/shared';
import { http } from './http';

export interface AuditLogsQueryParams {
  page?: number;
  limit?: number;
  actorId?: string;
  action?: AuditAction;
  entityType?: string;
  from?: string;
  to?: string;
}

export const auditLogsApi = {
  async list(params: AuditLogsQueryParams = {}): Promise<Paginated<AuditLogDto>> {
    const { data } = await http.get<ApiSuccess<AuditLogDto[], PaginatedMeta>>('/audit-logs', {
      params,
    });
    return {
      items: data.data,
      meta: data.meta ?? { page: 1, limit: 20, total: data.data.length, totalPages: 1 },
    };
  },
};
