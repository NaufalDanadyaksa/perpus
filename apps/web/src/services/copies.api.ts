import type {
  AddCopiesInput,
  ApiSuccess,
  CopyDto,
  CopyStatus,
  Paginated,
  PaginatedMeta,
  PrintLabelDto,
  PrintLabelsResponseDto,
  UpdateCopyInput,
} from '@perpus/shared';
import { http } from './http';

export interface ListCopiesParams {
  page?: number;
  limit?: number;
  status?: CopyStatus;
}

export const copiesApi = {
  async listByBook(bookId: string, params: ListCopiesParams = {}): Promise<Paginated<CopyDto>> {
    const { data } = await http.get<ApiSuccess<CopyDto[], PaginatedMeta>>(
      `/books/${encodeURIComponent(bookId)}/copies`,
      { params },
    );
    return {
      items: data.data,
      meta: data.meta ?? { page: 1, limit: 20, total: data.data.length, totalPages: 1 },
    };
  },

  async addCopies(bookId: string, input: AddCopiesInput): Promise<CopyDto[]> {
    const { data } = await http.post<ApiSuccess<CopyDto[]>>(
      `/books/${encodeURIComponent(bookId)}/copies`,
      input,
    );
    return data.data;
  },

  async updateCopy(copyId: string, input: UpdateCopyInput): Promise<CopyDto> {
    const { data } = await http.patch<ApiSuccess<CopyDto>>(
      `/copies/${encodeURIComponent(copyId)}`,
      input,
    );
    return data.data;
  },

  async deleteCopy(copyId: string): Promise<void> {
    await http.delete(`/copies/${encodeURIComponent(copyId)}`);
  },

  async getPrintLabels(copyIds: string[]): Promise<PrintLabelDto[]> {
    const { data } = await http.post<ApiSuccess<PrintLabelsResponseDto | PrintLabelDto[]>>(
      '/copies/print-labels',
      {
        copyIds,
      },
    );
    if (Array.isArray(data.data)) {
      return data.data;
    }
    return Array.isArray(data.data.labels) ? data.data.labels : [];
  },
};
