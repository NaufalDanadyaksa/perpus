import {
  CHAT_ASSISTANT_NAME,
  CHAT_ASSISTANT_TAGLINE,
  CHAT_BUSY_MESSAGE,
  CHAT_GREETING,
  CHAT_SUGGESTIONS_GUEST,
  CHAT_SUGGESTIONS_MEMBER,
  type AuthUserDto,
  type ChatReplyDto,
} from '@perpus/shared';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import ChatAssistantWidget from '@/components/chat/ChatAssistantWidget.vue';
import { chatApi } from '@/services/chat.api';
import { useAuthStore } from '@/stores/auth';
import { useChatAssistantStore } from '@/stores/chatAssistant';

vi.mock('@/services/chat.api', () => ({
  chatApi: {
    getChatStatus: vi.fn(),
    sendChatMessage: vi.fn(),
    getAiAdminStatus: vi.fn(),
    runAiHealthCheck: vi.fn(),
  },
}));

const MEMBER_USER: AuthUserDto = {
  id: '00000000-0000-4000-8000-000000000303',
  name: 'Siti Rahma',
  email: 'siti@perpus.id',
  role: 'MEMBER',
  status: 'ACTIVE',
  memberQrCode: 'Sr12K',
  phone: null,
  address: null,
  avatarUrl: null,
  createdAt: '2026-12-01T00:00:00.000Z',
};

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div>Home</div>' } },
      { path: '/books', component: { template: '<div>Books</div>' } },
      { path: '/books/:id', component: { template: '<div>Book Detail</div>' } },
      { path: '/operating-hours', component: { template: '<div>Hours</div>' } },
    ],
  });
}

function makeBookReply(overrides: Partial<ChatReplyDto> = {}): ChatReplyDto {
  return {
    status: 'answered',
    reply: 'Berikut buku yang tersedia untuk Anda.',
    books: [
      {
        id: '22222222-2222-4222-8222-222222222222',
        title: 'Bumi Manusia',
        author: 'Pramoedya Ananta Toer',
        coverUrl: null,
        availableCopies: 3,
        rackCode: 'S-04',
      },
    ],
    links: [
      { label: 'Buka Katalog', to: '/books' },
      { label: 'Unsafe Link', to: 'javascript:alert(1)' },
    ],
    usedTools: ['search_books'],
    scope: 'guest',
    ...overrides,
  };
}

describe('ChatAssistantWidget', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    window.sessionStorage.clear();
    vi.clearAllMocks();
    vi.mocked(chatApi.getChatStatus).mockResolvedValue({
      assistantName: CHAT_ASSISTANT_NAME,
      available: true,
    });
  });

  afterEach(() => {
    window.sessionStorage.clear();
  });

  it('opens dialog showing Sastra identity, status indicator, greeting, and guest suggestions', async () => {
    const router = createTestRouter();
    await router.push('/');
    await router.isReady();

    const wrapper = mount(ChatAssistantWidget, {
      global: { plugins: [router] },
    });
    await flushPromises();

    const triggerBtn = wrapper.find('button[aria-label="Buka chat dengan Sastra"]');
    expect(triggerBtn.exists()).toBe(true);

    await triggerBtn.trigger('click');
    await flushPromises();

    const dialog = wrapper.find('[role="dialog"]');
    expect(dialog.exists()).toBe(true);
    expect(dialog.text()).toContain(CHAT_ASSISTANT_NAME);
    expect(dialog.text()).toContain(CHAT_ASSISTANT_TAGLINE);
    expect(dialog.text()).toContain('Siap membantu');
    expect(dialog.text()).toContain(CHAT_GREETING);
    expect(dialog.text()).toContain(
      'Sastra menjawab berdasarkan data perpustakaan. Untuk kepastian, hubungi petugas.',
    );

    for (const suggestion of CHAT_SUGGESTIONS_GUEST) {
      expect(dialog.text()).toContain(suggestion);
    }

    expect(wrapper.find('[aria-live="polite"]').exists()).toBe(true);
    wrapper.unmount();
  });

  it('renders member suggestions when authenticated as MEMBER', async () => {
    const auth = useAuthStore();
    auth.setSession({ user: MEMBER_USER, accessToken: 'member-token' });

    const router = createTestRouter();
    await router.push('/');
    await router.isReady();

    const wrapper = mount(ChatAssistantWidget, {
      global: { plugins: [router] },
    });
    await flushPromises();

    await wrapper.find('button[aria-label="Buka chat dengan Sastra"]').trigger('click');
    await flushPromises();

    const text = wrapper.find('[role="dialog"]').text();
    for (const suggestion of CHAT_SUGGESTIONS_MEMBER) {
      expect(text).toContain(suggestion);
    }
    wrapper.unmount();
  });

  it('sends a message and renders answer bubble, book card with mono rack code, and safe links', async () => {
    vi.mocked(chatApi.sendChatMessage).mockResolvedValueOnce(makeBookReply());

    const router = createTestRouter();
    await router.push('/');
    await router.isReady();

    const wrapper = mount(ChatAssistantWidget, {
      global: { plugins: [router] },
    });
    await flushPromises();

    await wrapper.find('button[aria-label="Buka chat dengan Sastra"]').trigger('click');
    await flushPromises();

    const textarea = wrapper.find('textarea');
    await textarea.setValue('Carikan Bumi Manusia');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    const dialogText = wrapper.find('[role="dialog"]').text();
    expect(dialogText).toContain('Carikan Bumi Manusia');
    expect(dialogText).toContain('Berikut buku yang tersedia untuk Anda.');
    expect(dialogText).toContain('Bumi Manusia');
    expect(dialogText).toContain('Pramoedya Ananta Toer');
    expect(dialogText).toContain('Tersedia 3');
    expect(dialogText).toContain('Rak S-04');

    const bookLink = wrapper.find('a[href="/books/22222222-2222-4222-8222-222222222222"]');
    expect(bookLink.exists()).toBe(true);
    expect(bookLink.find('.font-mono').text()).toContain('Rak S-04');

    // Safe internal link rendered, unsafe javascript: link filtered out
    expect(wrapper.find('a[href="/books"]').exists()).toBe(true);
    expect(dialogText).not.toContain('Unsafe Link');

    wrapper.unmount();
  });

  it('renders neutral busy bubble with "Coba lagi" button and retries successfully', async () => {
    vi.mocked(chatApi.getChatStatus).mockResolvedValue({
      assistantName: CHAT_ASSISTANT_NAME,
      available: false,
    });
    vi.mocked(chatApi.sendChatMessage)
      .mockResolvedValueOnce({
        status: 'busy',
        reply: CHAT_BUSY_MESSAGE,
        books: [],
        links: [],
        usedTools: [],
        scope: 'guest',
      })
      .mockResolvedValueOnce(
        makeBookReply({
          reply: 'Sastra sudah kembali siap membantu.',
          books: [],
          links: [],
        }),
      );

    const router = createTestRouter();
    await router.push('/');
    await router.isReady();

    const wrapper = mount(ChatAssistantWidget, {
      global: { plugins: [router] },
    });
    await flushPromises();

    // Widget stays visible even when available === false
    const triggerBtn = wrapper.find('button[aria-label="Buka chat dengan Sastra"]');
    expect(triggerBtn.exists()).toBe(true);

    await triggerBtn.trigger('click');
    await flushPromises();
    expect(wrapper.find('[role="dialog"]').text()).toContain('Sedang sibuk');

    await wrapper.find('textarea').setValue('Jam buka hari ini?');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(wrapper.find('[role="dialog"]').text()).toContain(CHAT_BUSY_MESSAGE);

    const retryBtn = wrapper.findAll('button').find((btn) => btn.text().includes('Coba lagi'));
    expect(retryBtn).toBeDefined();
    expect(wrapper.html()).not.toContain('bg-error');

    await retryBtn?.trigger('click');
    await flushPromises();

    expect(wrapper.find('[role="dialog"]').text()).toContain('Sastra sudah kembali siap membantu.');
    wrapper.unmount();
  });

  it('renders HTML/script tags safely as plain text without executing or injecting DOM nodes', async () => {
    const xssPayload = '<script>window.__xss = true</script><img src="x" onerror="alert(1)" />';
    vi.mocked(chatApi.sendChatMessage).mockResolvedValueOnce(
      makeBookReply({
        reply: xssPayload,
        books: [],
        links: [],
      }),
    );

    const router = createTestRouter();
    await router.push('/');
    await router.isReady();

    const wrapper = mount(ChatAssistantWidget, {
      global: { plugins: [router] },
    });
    await flushPromises();

    await wrapper.find('button[aria-label="Buka chat dengan Sastra"]').trigger('click');
    await flushPromises();

    await wrapper.find('textarea').setValue('Tes XSS');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    const dialog = wrapper.find('[role="dialog"]');
    expect(dialog.find('script').exists()).toBe(false);
    expect(dialog.find('img').exists()).toBe(false);
    expect(dialog.text()).toContain(xssPayload);

    wrapper.unmount();
  });

  it('closes dialog on Escape key and clears conversation on reset button click', async () => {
    vi.mocked(chatApi.sendChatMessage).mockResolvedValueOnce(
      makeBookReply({ reply: 'Halo!', books: [], links: [] }),
    );

    const router = createTestRouter();
    await router.push('/');
    await router.isReady();

    const wrapper = mount(ChatAssistantWidget, {
      global: { plugins: [router] },
      attachTo: document.body,
    });
    await flushPromises();

    const store = useChatAssistantStore();
    await wrapper.find('button[aria-label="Buka chat dengan Sastra"]').trigger('click');
    await flushPromises();

    await wrapper.find('textarea').setValue('Halo Sastra');
    await wrapper.find('textarea').trigger('keydown', { key: 'Enter', shiftKey: false });
    await flushPromises();

    expect(store.messages).toHaveLength(2);

    const resetBtn = wrapper.find('button[aria-label="Mulai percakapan baru"]');
    await resetBtn.trigger('click');
    await nextTick();

    expect(store.messages).toHaveLength(0);
    expect(wrapper.find('[role="dialog"]').text()).toContain(CHAT_GREETING);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await nextTick();

    expect(store.isOpen).toBe(false);
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);

    wrapper.unmount();
  });
});
