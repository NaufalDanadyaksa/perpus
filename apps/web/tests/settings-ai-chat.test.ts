import type { AuthUserDto, SystemSettingsDto } from '@perpus/shared';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import SettingsView from '@/views/admin/SettingsView.vue';

const mockSettingsApi = vi.hoisted(() => ({
  getPublic: vi.fn(),
  getAll: vi.fn(),
  update: vi.fn(),
}));

const mockChatApi = vi.hoisted(() => ({
  getChatStatus: vi.fn(),
  sendChatMessage: vi.fn(),
  getAiAdminStatus: vi.fn(),
  runAiHealthCheck: vi.fn(),
}));

vi.mock('@/services/settings.api', () => ({
  settingsApi: mockSettingsApi,
}));

vi.mock('@/services/chat.api', () => ({
  chatApi: mockChatApi,
}));

const ADMIN_USER: AuthUserDto = {
  id: '00000000-0000-4000-8000-000000000901',
  name: 'Admin Perpus',
  email: 'admin@perpus.id',
  role: 'ADMIN',
  status: 'ACTIVE',
  memberQrCode: null,
  phone: null,
  address: null,
  avatarUrl: null,
  createdAt: '2026-12-01T00:00:00.000Z',
};

const STAFF_USER: AuthUserDto = {
  ...ADMIN_USER,
  id: '00000000-0000-4000-8000-000000000902',
  name: 'Petugas Perpus',
  email: 'staff@perpus.id',
  role: 'STAFF',
};

function makeSettings(overrides: Partial<SystemSettingsDto> = {}): SystemSettingsDto {
  return {
    libraryName: 'Pustaka Aksara',
    libraryAddress: 'Jl. Merdeka No. 10',
    maxBooksPerMember: 3,
    loanDurationDays: 7,
    maxRenewals: 1,
    renewalDurationDays: 7,
    lateFinePerDay: 2000,
    damagedFineDefault: 25000,
    lostFineDefault: 75000,
    aiChatEnabled: false,
    ...overrides,
  };
}

describe('SettingsView — Kartu Asisten CS AI Sastra', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    mockSettingsApi.getAll.mockResolvedValue(makeSettings());
  });

  it('disables switch and health-check button with setup instructions when AI is not configured', async () => {
    const auth = useAuthStore();
    auth.setSession({ user: ADMIN_USER, accessToken: 'admin-token' });

    mockChatApi.getAiAdminStatus.mockResolvedValueOnce({
      enabled: false,
      configured: false,
      available: false,
      model: null,
      providerHost: null,
    });

    const wrapper = mount(SettingsView);
    await flushPromises();

    expect(wrapper.text()).toContain('Asisten CS AI — Sastra');
    expect(wrapper.text()).toContain('Belum dikonfigurasi');
    expect(wrapper.text()).toContain('AI_BASE_URL');
    expect(wrapper.text()).toContain('AI_API_KEY');
    expect(wrapper.text()).toContain('AI_MODEL');

    const switchBtn = wrapper.find('button[role="switch"]');
    expect(switchBtn.exists()).toBe(true);
    expect(switchBtn.attributes('aria-checked')).toBe('false');
    expect(switchBtn.attributes('disabled')).toBeDefined();

    const healthBtn = wrapper.findAll('button').find((b) => b.text().includes('Uji Koneksi'));
    expect(healthBtn).toBeDefined();
    expect(healthBtn?.attributes('disabled')).toBeDefined();

    wrapper.unmount();
  });

  it('toggles Sastra on and off via settingsApi.update and shows status toasts', async () => {
    const auth = useAuthStore();
    auth.setSession({ user: ADMIN_USER, accessToken: 'admin-token' });
    const toast = useToastStore();

    mockChatApi.getAiAdminStatus.mockResolvedValueOnce({
      enabled: false,
      configured: true,
      available: false,
      model: 'gemini-2.5-flash',
      providerHost: 'generativelanguage.googleapis.com',
    });
    mockSettingsApi.update
      .mockResolvedValueOnce(makeSettings({ aiChatEnabled: true }))
      .mockResolvedValueOnce(makeSettings({ aiChatEnabled: false }));

    const wrapper = mount(SettingsView);
    await flushPromises();

    expect(wrapper.text()).toContain('Siap');
    expect(wrapper.text()).toContain('gemini-2.5-flash');
    expect(wrapper.text()).toContain('generativelanguage.googleapis.com');

    const switchBtn = wrapper.find('button[role="switch"]');
    expect(switchBtn.attributes('disabled')).toBeUndefined();
    expect(switchBtn.attributes('aria-checked')).toBe('false');

    // Enable Sastra
    await switchBtn.trigger('click');
    await flushPromises();

    expect(mockSettingsApi.update).toHaveBeenNthCalledWith(1, { aiChatEnabled: true });
    expect(switchBtn.attributes('aria-checked')).toBe('true');
    expect(toast.items.some((t) => t.title.includes('Sastra berhasil diaktifkan'))).toBe(true);

    // Disable Sastra
    await switchBtn.trigger('click');
    await flushPromises();

    expect(mockSettingsApi.update).toHaveBeenNthCalledWith(2, { aiChatEnabled: false });
    expect(switchBtn.attributes('aria-checked')).toBe('false');
    expect(
      toast.items.some((t) =>
        t.message?.includes('Pelanggan akan menerima pesan pustakawan sedang sibuk'),
      ),
    ).toBe(true);

    wrapper.unmount();
  });

  it('handles 422 AI_NOT_CONFIGURED on toggle by reverting switch and showing server message', async () => {
    const auth = useAuthStore();
    auth.setSession({ user: ADMIN_USER, accessToken: 'admin-token' });

    mockChatApi.getAiAdminStatus.mockResolvedValueOnce({
      enabled: false,
      configured: true,
      available: false,
      model: 'gemini-2.5-flash',
      providerHost: 'generativelanguage.googleapis.com',
    });

    const err422 = Object.assign(new Error('AI not configured'), {
      isAxiosError: true,
      response: {
        status: 422,
        data: {
          success: false,
          error: {
            code: 'AI_NOT_CONFIGURED',
            message: 'Konfigurasi layanan AI di server belum lengkap.',
            details: [],
          },
        },
      },
    });
    mockSettingsApi.update.mockRejectedValueOnce(err422);

    const wrapper = mount(SettingsView);
    await flushPromises();

    const switchBtn = wrapper.find('button[role="switch"]');
    await switchBtn.trigger('click');
    await flushPromises();

    expect(switchBtn.attributes('aria-checked')).toBe('false');
    expect(wrapper.find('[role="alert"]').text()).toContain(
      'Konfigurasi layanan AI di server belum lengkap.',
    );

    wrapper.unmount();
  });

  it('runs AI health check and displays non-technical result and latency', async () => {
    const auth = useAuthStore();
    auth.setSession({ user: ADMIN_USER, accessToken: 'admin-token' });

    mockChatApi.getAiAdminStatus.mockResolvedValueOnce({
      enabled: true,
      configured: true,
      available: true,
      model: 'gemini-2.5-flash',
      providerHost: 'generativelanguage.googleapis.com',
    });
    mockChatApi.runAiHealthCheck
      .mockResolvedValueOnce({
        ok: true,
        latencyMs: 342,
        checkedAt: '2026-12-21T14:00:00.000Z',
        message: 'Koneksi ke layanan AI berhasil.',
      })
      .mockResolvedValueOnce({
        ok: false,
        latencyMs: 1200,
        checkedAt: '2026-12-21T14:01:00.000Z',
        message: 'Layanan AI tidak merespons dalam batas waktu.',
      });

    const wrapper = mount(SettingsView);
    await flushPromises();

    const healthBtn = wrapper.findAll('button').find((b) => b.text().includes('Uji Koneksi'));
    expect(healthBtn).toBeDefined();
    expect(healthBtn?.attributes('disabled')).toBeUndefined();

    await healthBtn?.trigger('click');
    await flushPromises();

    expect(mockChatApi.runAiHealthCheck).toHaveBeenCalledTimes(1);
    expect(wrapper.text()).toContain('Koneksi ke layanan AI berhasil.');
    expect(wrapper.text()).toContain('342 ms');

    await healthBtn?.trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('Layanan AI tidak merespons dalam batas waktu.');
    expect(wrapper.text()).toContain('1200 ms');

    wrapper.unmount();
  });

  it('does not call admin-only AI status endpoint for STAFF users and keeps switch disabled', async () => {
    const auth = useAuthStore();
    auth.setSession({ user: STAFF_USER, accessToken: 'staff-token' });

    const wrapper = mount(SettingsView);
    await flushPromises();

    expect(mockChatApi.getAiAdminStatus).not.toHaveBeenCalled();
    const switchBtn = wrapper.find('button[role="switch"]');
    expect(switchBtn.attributes('disabled')).toBeDefined();
    expect(wrapper.findAll('button').some((b) => b.text().includes('Uji Koneksi'))).toBe(false);

    wrapper.unmount();
  });
});
