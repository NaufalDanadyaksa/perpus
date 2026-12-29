import type {
  ApiSuccess,
  CreateRackInput,
  PaginatedMeta,
  RackDto,
  UpdateRackInput,
} from '@perpus/shared';
import { http } from './http';

export interface RacksQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  all?: boolean;
}

export const racksApi = {
  async list(
    params: RacksQueryParams = { all: true },
  ): Promise<{ items: RackDto[]; meta?: PaginatedMeta }> {
    const { data } = await http.get<ApiSuccess<RackDto[], PaginatedMeta>>('/racks', {
      params,
    });
    return data.meta ? { items: data.data, meta: data.meta } : { items: data.data };
  },

  async create(input: CreateRackInput): Promise<RackDto> {
    const { data } = await http.post<ApiSuccess<RackDto>>('/racks', input);
    return data.data;
  },

  async update(id: string, input: UpdateRackInput): Promise<RackDto> {
    const { data } = await http.patch<ApiSuccess<RackDto>>(
      `/racks/${encodeURIComponent(id)}`,
      input,
    );
    return data.data;
  },

  async remove(id: string): Promise<void> {
    await http.delete(`/racks/${encodeURIComponent(id)}`);
  },
};
