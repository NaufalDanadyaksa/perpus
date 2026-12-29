import type {
  ApiSuccess,
  PublicSettingsDto,
  SystemSettingsDto,
  UpdateSettingsInput,
} from '@perpus/shared';
import { http } from './http';

export const settingsApi = {
  async getPublic(): Promise<PublicSettingsDto> {
    const { data } = await http.get<ApiSuccess<PublicSettingsDto>>('/settings');
    return data.data;
  },

  async getAll(): Promise<SystemSettingsDto> {
    const { data } = await http.get<ApiSuccess<SystemSettingsDto>>('/settings');
    return data.data;
  },

  async update(input: UpdateSettingsInput): Promise<SystemSettingsDto> {
    const { data } = await http.put<ApiSuccess<SystemSettingsDto>>('/settings', input);
    return data.data;
  },
};
