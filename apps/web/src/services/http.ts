import type { ApiSuccess, AuthUserDto } from '@perpus/shared';
import axios, {
  AxiosHeaders,
  type AxiosError,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from 'axios';

export interface SessionRefreshPayload {
  user: AuthUserDto;
  accessToken: string;
}

export interface HttpAuthBridge {
  getAccessToken: () => string | null;
  onRefreshed: (session: SessionRefreshPayload) => void;
  onSessionExpired: () => void;
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

interface ErrorResponseBody {
  error?: {
    code?: string;
  };
}

const AUTH_BYPASS_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

function isAuthBypassUrl(url: string | undefined): boolean {
  if (!url) {
    return false;
  }
  return AUTH_BYPASS_PATHS.some((segment) => url.includes(segment));
}

export function createHttpClient(baseURL?: string): {
  http: AxiosInstance;
  configureAuth: (bridge: HttpAuthBridge) => void;
  refreshOnce: () => Promise<SessionRefreshPayload | null>;
} {
  let authBridge: HttpAuthBridge = {
    getAccessToken: () => null,
    onRefreshed: () => undefined,
    onSessionExpired: () => undefined,
  };

  let refreshPromise: Promise<SessionRefreshPayload | null> | null = null;

  const instance = axios.create({
    baseURL: baseURL ?? import.meta.env.VITE_API_BASE_URL ?? '/api',
    withCredentials: true,
    timeout: 15000,
  });

  async function executeRefresh(): Promise<SessionRefreshPayload | null> {
    try {
      const response = await instance.post<ApiSuccess<SessionRefreshPayload>>('/auth/refresh');
      const payload = response.data.data;
      authBridge.onRefreshed(payload);
      return payload;
    } catch {
      return null;
    }
  }

  function refreshOnce(): Promise<SessionRefreshPayload | null> {
    refreshPromise ??= executeRefresh().finally(() => {
      refreshPromise = null;
    });
    return refreshPromise;
  }

  instance.interceptors.request.use((config) => {
    const token = authBridge.getAccessToken();
    if (token && !isAuthBypassUrl(config.url)) {
      const headers = AxiosHeaders.from(config.headers);
      headers.set('Authorization', `Bearer ${token}`);
      config.headers = headers;
    }
    return config;
  });

  instance.interceptors.response.use(
    (response) => response,
    async (error: AxiosError<ErrorResponseBody>) => {
      const originalConfig = error.config as RetryableRequestConfig | undefined;
      const status = error.response?.status;
      const errorCode = error.response?.data?.error?.code;

      const isTokenError =
        errorCode === 'TOKEN_EXPIRED' ||
        errorCode === 'UNAUTHENTICATED' ||
        errorCode === undefined;

      if (
        status === 401 &&
        isTokenError &&
        originalConfig &&
        !originalConfig._retry &&
        !isAuthBypassUrl(originalConfig.url)
      ) {
        originalConfig._retry = true;
        const refreshed = await refreshOnce();
        if (refreshed) {
          const headers = AxiosHeaders.from(originalConfig.headers);
          headers.set('Authorization', `Bearer ${refreshed.accessToken}`);
          originalConfig.headers = headers;
          return instance.request(originalConfig);
        }
        authBridge.onSessionExpired();
      }

      return Promise.reject(error);
    },
  );

  return {
    http: instance,
    configureAuth(bridge: HttpAuthBridge) {
      authBridge = bridge;
    },
    refreshOnce,
  };
}

const defaultClient = createHttpClient();

export const http = defaultClient.http;
export const configureHttpAuth = defaultClient.configureAuth;
export const refreshSessionSingleFlight = defaultClient.refreshOnce;
