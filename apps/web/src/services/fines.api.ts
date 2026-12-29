import type {
  ApiSuccess,
  FineDto,
  FineReceiptDto,
  FineStatus,
  FineType,
  PaginatedMeta,
  WaiveFineInput,
} from '@perpus/shared';
import { http } from './http';

export interface FinesQueryParams {
  page?: number;
  limit?: number;
  status?: FineStatus;
  type?: FineType;
  memberId?: string;
  search?: string;
  from?: string;
  to?: string;
}

export interface FinesListPayload {
  items: FineDto[];
  summary: {
    unpaidTotal: number;
  };
  meta: PaginatedMeta;
}

export const finesApi = {
  async list(params: FinesQueryParams = {}): Promise<FinesListPayload> {
    const { data } = await http.get<
      ApiSuccess<{ items: FineDto[]; summary: { unpaidTotal: number } }, PaginatedMeta>
    >('/fines', { params });
    return {
      items: data.data.items,
      summary: data.data.summary,
      meta: data.meta ?? { page: 1, limit: 20, total: data.data.items.length, totalPages: 1 },
    };
  },

  async pay(fineId: string): Promise<FineDto> {
    const { data } = await http.post<ApiSuccess<FineDto>>(
      `/fines/${encodeURIComponent(fineId)}/pay`,
    );
    return data.data;
  },

  async waive(fineId: string, input: WaiveFineInput): Promise<FineDto> {
    const { data } = await http.post<ApiSuccess<FineDto>>(
      `/fines/${encodeURIComponent(fineId)}/waive`,
      input,
    );
    return data.data;
  },

  async getReceipt(fineId: string): Promise<FineReceiptDto> {
    const { data } = await http.get<ApiSuccess<FineReceiptDto>>(
      `/fines/${encodeURIComponent(fineId)}/receipt`,
    );
    return data.data;
  },
};
