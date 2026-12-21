import type { AuthUserDto, LoginInput, MemberCardDto, RegisterInput, Role } from '@perpus/shared';
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { authApi } from '@/services/auth.api';
import type { SessionRefreshPayload } from '@/services/http';
import { useNotificationsStore } from './notifications';

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUserDto | null>(null);
  const accessToken = ref<string | null>(null);
  const memberCard = ref<MemberCardDto | null>(null);
  const bootstrapped = ref(false);

  let bootstrapPromise: Promise<void> | null = null;

  const isAuthenticated = computed(() => Boolean(user.value && accessToken.value));
  const role = computed<Role | null>(() => user.value?.role ?? null);
  const isMember = computed(() => user.value?.role === 'MEMBER');
  const isStaffOrAdmin = computed(
    () => user.value?.role === 'STAFF' || user.value?.role === 'ADMIN',
  );
  const isAdmin = computed(() => user.value?.role === 'ADMIN');

  function hasRole(...allowed: Role[]): boolean {
    if (!user.value) {
      return false;
    }
    return allowed.includes(user.value.role);
  }

  function setSession(session: SessionRefreshPayload): void {
    user.value = session.user;
    accessToken.value = session.accessToken;
  }

  function applyUpdatedUser(updatedUser: AuthUserDto): void {
    user.value = updatedUser;
    if (memberCard.value && memberCard.value.id === updatedUser.id) {
      memberCard.value = {
        ...memberCard.value,
        name: updatedUser.name,
        email: updatedUser.email,
        status: updatedUser.status,
        avatarUrl: updatedUser.avatarUrl,
      };
    }
  }

  function clearSession(): void {
    user.value = null;
    accessToken.value = null;
    memberCard.value = null;
    const notifications = useNotificationsStore();
    notifications.stopPolling();
  }

  async function bootstrap(): Promise<void> {
    if (bootstrapped.value) {
      return;
    }
    bootstrapPromise ??= authApi
      .refresh()
      .then((session) => {
        if (session) {
          setSession(session);
          useNotificationsStore().startPolling();
        } else {
          clearSession();
        }
      })
      .catch(() => {
        clearSession();
      })
      .finally(() => {
        bootstrapped.value = true;
        bootstrapPromise = null;
      });
    return bootstrapPromise;
  }

  async function login(input: LoginInput): Promise<AuthUserDto> {
    const session = await authApi.login(input);
    setSession(session);
    bootstrapped.value = true;
    useNotificationsStore().startPolling();
    return session.user;
  }

  async function register(input: RegisterInput): Promise<AuthUserDto> {
    const session = await authApi.register(input);
    setSession(session);
    bootstrapped.value = true;
    useNotificationsStore().startPolling();
    return session.user;
  }

  async function logout(): Promise<void> {
    try {
      await authApi.logout();
    } catch {
      // Tetap bersihkan sesi lokal walau cookie sudah kedaluwarsa
    } finally {
      clearSession();
    }
  }

  async function refreshMe(): Promise<void> {
    const payload = await authApi.getMe();
    user.value = payload.user;
    memberCard.value = payload.memberCard;
  }

  return {
    user,
    accessToken,
    memberCard,
    bootstrapped,
    isAuthenticated,
    role,
    isMember,
    isStaffOrAdmin,
    isAdmin,
    hasRole,
    setSession,
    applyUpdatedUser,
    clearSession,
    bootstrap,
    login,
    register,
    logout,
    refreshMe,
  };
});
