import type { ApiSuccess, CreateHolidayInput, HolidayDto } from '@perpus/shared';
import { http } from './http';

export const holidaysApi = {
  async list(params: { year?: number; upcoming?: boolean } = {}): Promise<HolidayDto[]> {
    const { data } = await http.get<ApiSuccess<HolidayDto[]>>('/holidays', { params });
    return data.data;
  },

  async create(input: CreateHolidayInput): Promise<HolidayDto> {
    const { data } = await http.post<ApiSuccess<HolidayDto>>('/holidays', input);
    return data.data;
  },

  async remove(id: string): Promise<void> {
    await http.delete(`/holidays/${encodeURIComponent(id)}`);
  },
};
