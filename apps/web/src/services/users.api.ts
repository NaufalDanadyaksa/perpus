import type {
  ApiSuccess,
  CreateUserInput,
  Paginated,
  PaginatedMeta,
  Role,
  UpdateUserInput,
  UpdateUserStatusInput,
  UserDetailDto,
  UserListItemDto,
  UserStatus,
} from '@perpus/shared';
import { http } from './http';

export interface UsersQueryParams {
  page?: number;
  limit?: number;
  role?: Role;
  status?: UserStatus;
  search?: string;
}

export const usersApi = {
  async list(params: UsersQueryParams = {}): Promise<Paginated<UserListItemDto>> {
    const { data } = await http.get<ApiSuccess<UserListItemDto[], PaginatedMeta>>('/users', {
      params,
    });
    return {
      items: data.data,
      meta: data.meta ?? { page: 1, limit: 20, total: data.data.length, totalPages: 1 },
    };
  },

  async getDetail(id: string): Promise<UserDetailDto> {
    const { data } = await http.get<ApiSuccess<UserDetailDto>>(`/users/${encodeURIComponent(id)}`);
    return data.data;
  },

  async create(input: CreateUserInput): Promise<UserDetailDto> {
    const { data } = await http.post<ApiSuccess<UserDetailDto>>('/users', input);
    return data.data;
  },

  async update(id: string, input: UpdateUserInput): Promise<UserDetailDto> {
    const { data } = await http.patch<ApiSuccess<UserDetailDto>>(
      `/users/${encodeURIComponent(id)}`,
      input,
    );
    return data.data;
  },

  async updateStatus(id: string, input: UpdateUserStatusInput): Promise<UserDetailDto> {
    const { data } = await http.patch<ApiSuccess<UserDetailDto>>(
      `/users/${encodeURIComponent(id)}/status`,
      input,
    );
    return data.data;
  },

  async remove(id: string): Promise<void> {
    await http.delete(`/users/${encodeURIComponent(id)}`);
  },
};
