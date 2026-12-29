import type {
  ApiSuccess,
  BorrowInput,
  LoanDetailDto,
  LoanDto,
  LoanStatus,
  Paginated,
  PaginatedMeta,
  ReturnInput,
  ReturnPreviewDto,
  ReturnResultDto,
} from '@perpus/shared';
import { http } from './http';

export interface LoansQueryParams {
  page?: number;
  limit?: number;
  status?: LoanStatus;
  overdue?: boolean;
  memberId?: string;
  search?: string;
  from?: string;
  to?: string;
}

export const loansApi = {
  async borrow(input: BorrowInput): Promise<LoanDto[]> {
    const { data } = await http.post<ApiSuccess<LoanDto[]>>('/loans/borrow', input);
    return data.data;
  },

  async getReturnPreview(copyQrCode: string): Promise<ReturnPreviewDto> {
    // Case-sensitive QR code
    const { data } = await http.get<ApiSuccess<ReturnPreviewDto>>(
      `/loans/return-preview/${encodeURIComponent(copyQrCode)}`,
    );
    return data.data;
  },

  async returnLoan(loanId: string, input: ReturnInput): Promise<ReturnResultDto> {
    const { data } = await http.post<ApiSuccess<ReturnResultDto>>(
      `/loans/${encodeURIComponent(loanId)}/return`,
      input,
    );
    return data.data;
  },

  async renewLoan(loanId: string): Promise<LoanDetailDto> {
    const { data } = await http.post<ApiSuccess<LoanDetailDto>>(
      `/loans/${encodeURIComponent(loanId)}/renew`,
    );
    return data.data;
  },

  async list(params: LoansQueryParams = {}): Promise<Paginated<LoanDto>> {
    const { data } = await http.get<ApiSuccess<LoanDto[], PaginatedMeta>>('/loans', { params });
    return {
      items: data.data,
      meta: data.meta ?? { page: 1, limit: 20, total: data.data.length, totalPages: 1 },
    };
  },

  async getDetail(loanId: string): Promise<LoanDetailDto> {
    const { data } = await http.get<ApiSuccess<LoanDetailDto>>(
      `/loans/${encodeURIComponent(loanId)}`,
    );
    return data.data;
  },
};
