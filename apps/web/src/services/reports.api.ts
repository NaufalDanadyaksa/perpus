import type {
  ApiSuccess,
  DashboardDto,
  FineStatus,
  FineType,
  LoanStatus,
  Paginated,
  PaginatedMeta,
  ReturnCondition,
} from '@perpus/shared';
import { parseContentDispositionFilename } from '@/utils/download';
import { http } from './http';

export interface LoanReportRowDto {
  id: string;
  loanCode: string;
  borrowedAt: string;
  dueDate: string;
  returnedAt: string | null;
  status: LoanStatus;
  memberName: string;
  memberQrCode: string | null;
  bookTitle: string;
  copyQrCode: string;
  borrowedByStaffName: string;
  returnedByStaffName: string | null;
  returnCondition: ReturnCondition | null;
  renewalCount: number;
}

export interface FineReportRowDto {
  id: string;
  receiptNumber: string | null;
  loanCode: string;
  memberName: string;
  bookTitle: string;
  type: FineType;
  overdueDays: number;
  amount: number;
  status: FineStatus;
  paidAt: string | null;
  staffName: string | null;
  waiveReason: string | null;
  createdAt: string;
}

export interface FineReportTotalsDto {
  unpaid: { count: number; amount: number };
  paid: { count: number; amount: number };
  waived: { count: number; amount: number };
  overall: { count: number; amount: number };
}

export interface LoanReportParams {
  from: string;
  to: string;
  status?: LoanStatus;
  staffId?: string;
  page?: number;
  limit?: number;
}

export interface FineReportParams {
  from: string;
  to: string;
  status?: FineStatus;
  type?: FineType;
  page?: number;
  limit?: number;
}

export interface CsvDownloadResult {
  blob: Blob;
  filename: string;
  truncated: boolean;
}

export const reportsApi = {
  async getDashboard(range: '7d' | '30d' | '12m' = '30d'): Promise<DashboardDto> {
    const { data } = await http.get<ApiSuccess<DashboardDto>>('/reports/dashboard', {
      params: { range },
    });
    return data.data;
  },

  async getLoanReport(params: LoanReportParams): Promise<Paginated<LoanReportRowDto>> {
    const { data } = await http.get<ApiSuccess<LoanReportRowDto[], PaginatedMeta>>(
      '/reports/loans',
      { params },
    );
    return {
      items: data.data,
      meta: data.meta ?? { page: 1, limit: 20, total: data.data.length, totalPages: 1 },
    };
  },

  async exportLoanCsv(
    params: Omit<LoanReportParams, 'page' | 'limit'>,
  ): Promise<CsvDownloadResult> {
    const response = await http.get<Blob>('/reports/loans', {
      params: { ...params, export: 'csv' },
      responseType: 'blob',
    });
    const disposition = response.headers['content-disposition'] as string | undefined;
    const truncated = response.headers['x-truncated'] === 'true';
    const fallback = `laporan-peminjaman-${params.from}_${params.to}.csv`;
    return {
      blob: response.data,
      filename: parseContentDispositionFilename(disposition, fallback),
      truncated,
    };
  },

  async getFineReport(
    params: FineReportParams,
  ): Promise<{ items: FineReportRowDto[]; totals: FineReportTotalsDto; meta: PaginatedMeta }> {
    const { data } = await http.get<
      ApiSuccess<{ items: FineReportRowDto[]; totals: FineReportTotalsDto }, PaginatedMeta>
    >('/reports/fines', { params });
    return {
      items: data.data.items,
      totals: data.data.totals,
      meta: data.meta ?? { page: 1, limit: 20, total: data.data.items.length, totalPages: 1 },
    };
  },

  async exportFineCsv(
    params: Omit<FineReportParams, 'page' | 'limit'>,
  ): Promise<CsvDownloadResult> {
    const response = await http.get<Blob>('/reports/fines', {
      params: { ...params, export: 'csv' },
      responseType: 'blob',
    });
    const disposition = response.headers['content-disposition'] as string | undefined;
    const truncated = response.headers['x-truncated'] === 'true';
    const fallback = `laporan-denda-${params.from}_${params.to}.csv`;
    return {
      blob: response.data,
      filename: parseContentDispositionFilename(disposition, fallback),
      truncated,
    };
  },
};
