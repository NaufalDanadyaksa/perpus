import type {
  ApiSuccess,
  CategoryDto,
  CreateCategoryInput,
  PaginatedMeta,
  UpdateCategoryInput,
} from '@perpus/shared';
import { http } from './http';

export interface CategoriesQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  all?: boolean;
}

export const categoriesApi = {
  async list(
    params: CategoriesQueryParams = { all: true },
  ): Promise<{ items: CategoryDto[]; meta?: PaginatedMeta }> {
    const { data } = await http.get<ApiSuccess<CategoryDto[], PaginatedMeta>>('/categories', {
      params,
    });
    return data.meta ? { items: data.data, meta: data.meta } : { items: data.data };
  },

  async create(input: CreateCategoryInput): Promise<CategoryDto> {
    const { data } = await http.post<ApiSuccess<CategoryDto>>('/categories', input);
    return data.data;
  },

  async update(id: string, input: UpdateCategoryInput): Promise<CategoryDto> {
    const { data } = await http.patch<ApiSuccess<CategoryDto>>(
      `/categories/${encodeURIComponent(id)}`,
      input,
    );
    return data.data;
  },

  async remove(id: string): Promise<void> {
    await http.delete(`/categories/${encodeURIComponent(id)}`);
  },
};
