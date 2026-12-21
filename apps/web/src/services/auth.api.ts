import type {
  ApiSuccess,
  AuthUserDto,
  ChangePasswordInput,
  LoginInput,
  MemberCardDto,
  RegisterInput,
  UpdateProfileInput,
} from '@perpus/shared';
import { http, refreshSessionSingleFlight, type SessionRefreshPayload } from './http';

export interface MeResponse {
  user: AuthUserDto;
  memberCard: MemberCardDto | null;
}

export const authApi = {
  async register(input: RegisterInput): Promise<SessionRefreshPayload> {
    const { data } = await http.post<ApiSuccess<SessionRefreshPayload>>('/auth/register', input);
    return data.data;
  },

  async login(input: LoginInput): Promise<SessionRefreshPayload> {
    const { data } = await http.post<ApiSuccess<SessionRefreshPayload>>('/auth/login', input);
    return data.data;
  },

  async refresh(): Promise<SessionRefreshPayload | null> {
    return refreshSessionSingleFlight();
  },

  async logout(): Promise<void> {
    await http.post('/auth/logout');
  },

  async getMe(): Promise<MeResponse> {
    const { data } = await http.get<ApiSuccess<MeResponse>>('/auth/me');
    return data.data;
  },

  async updateMe(input: UpdateProfileInput): Promise<AuthUserDto> {
    const { data } = await http.patch<ApiSuccess<{ user: AuthUserDto }>>('/auth/me', input);
    return data.data.user;
  },

  async uploadAvatar(file: File): Promise<AuthUserDto> {
    const formData = new FormData();
    formData.append('avatar', file);
    const { data } = await http.put<ApiSuccess<{ user: AuthUserDto }>>('/auth/me/avatar', formData);
    return data.data.user;
  },

  async deleteAvatar(): Promise<AuthUserDto> {
    const { data } = await http.delete<ApiSuccess<{ user: AuthUserDto }>>('/auth/me/avatar');
    return data.data.user;
  },

  async changePassword(input: ChangePasswordInput): Promise<string> {
    const { data } = await http.patch<ApiSuccess<{ accessToken: string }>>(
      '/auth/change-password',
      input,
    );
    return data.data.accessToken;
  },
};
