import type {
  ApiSuccess,
  ModerateReviewInput,
  Paginated,
  PaginatedMeta,
  ReviewDto,
  UpsertReviewInput,
} from '@perpus/shared';
import { http } from './http';

export interface AdminReviewsQueryParams {
  page?: number;
  limit?: number;
  isHidden?: boolean;
  rating?: number;
  search?: string;
}

export const reviewsApi = {
  async listByBook(
    bookId: string,
    params: { page?: number; limit?: number } = {},
  ): Promise<Paginated<ReviewDto>> {
    const { data } = await http.get<ApiSuccess<ReviewDto[], PaginatedMeta>>(
      `/books/${encodeURIComponent(bookId)}/reviews`,
      { params },
    );
    return {
      items: data.data,
      meta: data.meta ?? { page: 1, limit: 10, total: data.data.length, totalPages: 1 },
    };
  },

  async upsert(bookId: string, input: UpsertReviewInput): Promise<ReviewDto> {
    const { data } = await http.post<ApiSuccess<ReviewDto>>(
      `/books/${encodeURIComponent(bookId)}/reviews`,
      input,
    );
    return data.data;
  },

  async listAdmin(params: AdminReviewsQueryParams = {}): Promise<Paginated<ReviewDto>> {
    const { data } = await http.get<ApiSuccess<ReviewDto[], PaginatedMeta>>('/reviews', {
      params,
    });
    return {
      items: data.data,
      meta: data.meta ?? { page: 1, limit: 20, total: data.data.length, totalPages: 1 },
    };
  },

  async moderate(reviewId: string, input: ModerateReviewInput): Promise<ReviewDto> {
    const { data } = await http.patch<ApiSuccess<ReviewDto>>(
      `/reviews/${encodeURIComponent(reviewId)}/moderation`,
      input,
    );
    return data.data;
  },

  async remove(reviewId: string): Promise<void> {
    await http.delete(`/reviews/${encodeURIComponent(reviewId)}`);
  },
};
