import type {
  ApiSuccess,
  BookDetailDto,
  BookListItemDto,
  CreateBookInput,
  Paginated,
  PaginatedMeta,
  UpdateBookInput,
} from '@perpus/shared';
import type { z } from 'zod';
import type { createBookSchema } from '@perpus/shared';
import { http } from './http';

export type CreateBookPayload = z.input<typeof createBookSchema> | CreateBookInput;

export interface BooksCatalogParams {
  page?: number;
  limit?: number;
  search?: string;
  categoryIds?: string;
  rackId?: string;
  availability?: 'all' | 'available';
  yearFrom?: number;
  yearTo?: number;
  sort?: 'newest' | 'title' | 'rating' | 'popular';
}

export const booksApi = {
  async list(params: BooksCatalogParams = {}): Promise<Paginated<BookListItemDto>> {
    const { data } = await http.get<ApiSuccess<BookListItemDto[], PaginatedMeta>>('/books', {
      params,
    });
    return {
      items: data.data,
      meta: data.meta ?? { page: 1, limit: 20, total: data.data.length, totalPages: 1 },
    };
  },

  async getDetail(id: string): Promise<BookDetailDto> {
    const { data } = await http.get<ApiSuccess<BookDetailDto>>(`/books/${encodeURIComponent(id)}`);
    return data.data;
  },

  async create(input: CreateBookPayload): Promise<BookDetailDto> {
    const { data } = await http.post<ApiSuccess<BookDetailDto>>('/books', input);
    return data.data;
  },

  async update(id: string, input: UpdateBookInput): Promise<BookDetailDto> {
    const { data } = await http.patch<ApiSuccess<BookDetailDto>>(
      `/books/${encodeURIComponent(id)}`,
      input,
    );
    return data.data;
  },

  async uploadCover(id: string, file: File): Promise<string> {
    const formData = new FormData();
    formData.append('cover', file);
    const { data } = await http.put<ApiSuccess<{ coverUrl: string }>>(
      `/books/${encodeURIComponent(id)}/cover`,
      formData,
    );
    return data.data.coverUrl;
  },

  async deleteCover(id: string): Promise<void> {
    await http.delete(`/books/${encodeURIComponent(id)}/cover`);
  },

  async remove(id: string): Promise<void> {
    await http.delete(`/books/${encodeURIComponent(id)}`);
  },
};
