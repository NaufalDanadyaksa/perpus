import type { AuthUserDto } from '@perpus/shared';
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';
import { createHttpClient } from '@/services/http';

const SAMPLE_USER: AuthUserDto = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Nadia Kusuma',
  email: 'nadia@perpus.id',
  role: 'MEMBER',
  status: 'ACTIVE',
  memberQrCode: 'mK92p',
  phone: null,
  address: null,
  avatarUrl: null,
  createdAt: '2026-12-14T00:00:00.000Z',
};

function makeResponse<T>(
  config: InternalAxiosRequestConfig,
  status: number,
  data: T,
): AxiosResponse<T> {
  return {
    data,
    status,
    statusText: String(status),
    headers: {},
    config,
  };
}

describe('HTTP single-flight 401 refresh interceptor', () => {
  it('only invokes /auth/refresh once when 3 protected requests fail with 401 simultaneously', async () => {
    let currentToken: string | null = 'expired-token';
    let refreshCallCount = 0;

    const client = createHttpClient('/api');
    client.configureAuth({
      getAccessToken: () => currentToken,
      onRefreshed: (session) => {
        currentToken = session.accessToken;
      },
      onSessionExpired: () => {
        currentToken = null;
      },
    });

    const mockAdapter: AxiosAdapter = async (config) => {
      if (config.url?.includes('/auth/refresh')) {
        refreshCallCount += 1;
        await new Promise((resolve) => setTimeout(resolve, 25));
        return makeResponse(config, 200, {
          success: true,
          data: {
            user: SAMPLE_USER,
            accessToken: 'fresh-token-123',
          },
        });
      }

      const authHeader = config.headers.get('Authorization');
      if (authHeader !== 'Bearer fresh-token-123') {
        const error = Object.assign(new Error('Token expired'), {
          isAxiosError: true,
          config,
          response: makeResponse(config, 401, {
            success: false,
            error: {
              code: 'TOKEN_EXPIRED',
              message: 'Expired',
              details: [],
            },
          }),
        });
        return Promise.reject(error);
      }

      return makeResponse(config, 200, {
        success: true,
        data: { endpoint: config.url },
      });
    };

    client.http.defaults.adapter = mockAdapter;

    const [r1, r2, r3] = await Promise.all([
      client.http.get<{ data: { endpoint: string } }>('/loans'),
      client.http.get<{ data: { endpoint: string } }>('/fines'),
      client.http.get<{ data: { endpoint: string } }>('/notifications'),
    ]);

    expect(refreshCallCount).toBe(1);
    expect(currentToken).toBe('fresh-token-123');
    expect(r1.data.data.endpoint).toBe('/loans');
    expect(r2.data.data.endpoint).toBe('/fines');
    expect(r3.data.data.endpoint).toBe('/notifications');
  });
});
