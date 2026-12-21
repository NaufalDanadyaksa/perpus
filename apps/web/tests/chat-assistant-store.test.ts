import {
  CHAT_ASSISTANT_NAME,
  CHAT_BUSY_MESSAGE,
  CHAT_LIMITS,
  type AuthUserDto,
  type ChatReplyDto,
} from '@perpus/shared';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

const MEMBER_A: AuthUserDto = {
  id: '00000000-0000-4000-8000-000000000101',
  name: 'Rina Wijaya',
  email: 'rina@perpus.id',
  role: 'MEMBER',
  status: 'ACTIVE',
  memberQrCode: 'Ab12C',
  phone: null,
  address: null,
  avatarUrl: null,
  createdAt: '2026-12-01T00:00:00.000Z',
};

const MEMBER_B: AuthUserDto = {
  id: '00000000-0000-4000-8000-000000000202',
  name: 'Budi Santoso',
  email: 'budi@perpus.id',
  role: 'MEMBER',
  status: 'ACTIVE',
  memberQrCode: 'Xy98Z',
  phone: null,
  address: null,
  avatarUrl: null,
  createdAt: '2026-12-02T00:00:00.000Z',
};

function makeAxiosError(status?: number, code?: string, message?: string): Error {
  const error = new Error(message ?? 'Request failed');
  return Object.assign(error, {
    isAxiosError: true,
    response:
      status !== undefined
        ? {
            status,
            data: {
              success: false,
              error: {
                code: code ?? 'API_ERROR',
                message: message ?? 'Terjadi kesalahan',
                details: [],
              },
            },
          }
        : undefined,
  });
}

function makeAnsweredReply(overrides: Partial<ChatReplyDto> = {}): ChatReplyDto {
  return {
    status: 'answered',
    reply: 'Buku Laskar Pelangi tersedia sebanyak 2 eksemplar di rak F-01.',
    books: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        title: 'Laskar Pelangi',
        author: 'Andrea Hirata',
        coverUrl: null,
        availableCopies: 2,
        rackCode: 'F-01',
      },
    ],
    links: [{ label: 'Lihat Katalog', to: '/books' }],
    usedTools: ['search_books'],
    scope: 'guest',
    ...overrides,
  };
}

describe('useChatAssistantStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    window.sessionStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    window.sessionStorage.clear();
  });

  it('loads chat availability status and handles status failure gracefully', async () => {
    vi.mocked(chatApi.getChatStatus).mockResolvedValueOnce({
      assistantName: CHAT_ASSISTANT_NAME,
      available: true,
    });

    const store = useChatAssistantStore();
    await store.loadStatus();

    expect(store.assistantName).toBe(CHAT_ASSISTANT_NAME);
    expect(store.available).toBe(true);
    expect(store.statusLoaded).toBe(true);

    vi.mocked(chatApi.getChatStatus).mockRejectedValueOnce(new Error('Network down'));
    await store.loadStatus();

    expect(store.available).toBe(false);
  });

  it('toggles panel open/closed state cleanly', () => {
    const store = useChatAssistantStore();
    expect(store.isOpen).toBe(false);

    store.toggle();
    expect(store.isOpen).toBe(true);

    store.toggle(false);
    expect(store.isOpen).toBe(false);

    store.open();
    expect(store.isOpen).toBe(true);

    store.close();
    expect(store.isOpen).toBe(false);
  });

  it('sends a message, appends answered reply with books & links, and persists to sessionStorage', async () => {
    vi.mocked(chatApi.sendChatMessage).mockResolvedValueOnce(makeAnsweredReply());

    const store = useChatAssistantStore();
    const ok = await store.send('  Ada buku Laskar Pelangi?  ');

    expect(ok).toBe(true);
    expect(store.isSending).toBe(false);
    expect(store.messages).toHaveLength(2);
    expect(store.messages[0]).toMatchObject({
      role: 'user',
      content: 'Ada buku Laskar Pelangi?',
      status: 'local',
    });
    expect(store.messages[1]).toMatchObject({
      role: 'assistant',
      status: 'answered',
      content: 'Buku Laskar Pelangi tersedia sebanyak 2 eksemplar di rak F-01.',
    });
    expect(store.messages[1]?.books).toHaveLength(1);
    expect(store.messages[1]?.links).toHaveLength(1);
    expect(chatApi.sendChatMessage).toHaveBeenCalledWith([
      { role: 'user', content: 'Ada buku Laskar Pelangi?' },
    ]);

    const rawStored = window.sessionStorage.getItem('perpus.chat.guest');
    expect(rawStored).toBeTruthy();
    expect(JSON.parse(rawStored ?? '[]')).toHaveLength(2);
  });

  it('rejects empty messages, overly long messages, and concurrent double submissions', async () => {
    const store = useChatAssistantStore();

    expect(await store.send('   ')).toBe(false);
    expect(chatApi.sendChatMessage).not.toHaveBeenCalled();

    const tooLong = 'a'.repeat(CHAT_LIMITS.MAX_MESSAGE_CHARS + 1);
    expect(await store.send(tooLong)).toBe(false);
    expect(store.validationError).toContain(String(CHAT_LIMITS.MAX_MESSAGE_CHARS));
    expect(chatApi.sendChatMessage).not.toHaveBeenCalled();

    let resolveReply: ((value: ChatReplyDto) => void) | undefined;
    vi.mocked(chatApi.sendChatMessage).mockImplementationOnce(
      () =>
        new Promise<ChatReplyDto>((resolve) => {
          resolveReply = resolve;
        }),
    );

    const firstPromise = store.send('Jam buka hari ini?');
    const secondResult = await store.send('Kirim ganda');

    expect(secondResult).toBe(false);
    expect(chatApi.sendChatMessage).toHaveBeenCalledTimes(1);

    resolveReply?.(makeAnsweredReply({ reply: 'Hari ini buka pukul 08.00–17.00.' }));
    await firstPromise;
    expect(store.messages).toHaveLength(2);
  });

  it('handles server busy reply neutrally and allows retryLast without duplicating user bubble', async () => {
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
        makeAnsweredReply({
          reply: 'Perpustakaan buka Senin–Jumat pukul 08.00–17.00.',
          books: [],
          links: [],
        }),
      );

    const store = useChatAssistantStore();
    const firstOk = await store.send('Jam buka kapan?');

    expect(firstOk).toBe(false);
    expect(store.messages).toHaveLength(2);
    expect(store.messages[1]).toMatchObject({
      role: 'assistant',
      status: 'busy',
      content: CHAT_BUSY_MESSAGE,
    });
    expect(store.canRetryLast).toBe(true);

    const retryOk = await store.retryLast();

    expect(retryOk).toBe(true);
    expect(store.messages).toHaveLength(2);
    expect(store.messages[0]?.role).toBe('user');
    expect(store.messages[1]).toMatchObject({
      role: 'assistant',
      status: 'answered',
      content: 'Perpustakaan buka Senin–Jumat pukul 08.00–17.00.',
    });
    expect(store.canRetryLast).toBe(false);
    expect(chatApi.sendChatMessage).toHaveBeenLastCalledWith([
      { role: 'user', content: 'Jam buka kapan?' },
    ]);
  });

  it('falls back to local CHAT_BUSY_MESSAGE on network error, 429, 500, and unexpected payload', async () => {
    const store = useChatAssistantStore();

    // 1. Network error
    vi.mocked(chatApi.sendChatMessage).mockRejectedValueOnce(makeAxiosError());
    await store.send('Tes jaringan');
    expect(store.messages.at(-1)).toMatchObject({
      role: 'assistant',
      status: 'busy',
      content: CHAT_BUSY_MESSAGE,
    });

    // 2. HTTP 429 rate limit
    vi.mocked(chatApi.sendChatMessage).mockRejectedValueOnce(
      makeAxiosError(429, 'CHAT_RATE_LIMITED', CHAT_BUSY_MESSAGE),
    );
    await store.send('Tes rate limit');
    expect(store.messages.at(-1)).toMatchObject({
      role: 'assistant',
      status: 'busy',
      content: CHAT_BUSY_MESSAGE,
    });

    // 3. HTTP 500 server error
    vi.mocked(chatApi.sendChatMessage).mockRejectedValueOnce(
      makeAxiosError(500, 'INTERNAL_ERROR', 'Database stack trace'),
    );
    await store.send('Tes error 500');
    expect(store.messages.at(-1)).toMatchObject({
      role: 'assistant',
      status: 'busy',
      content: CHAT_BUSY_MESSAGE,
    });
    expect(store.messages.at(-1)?.content).not.toContain('Database');

    // 4. Unexpected malformed response
    vi.mocked(chatApi.sendChatMessage).mockResolvedValueOnce({} as unknown as ChatReplyDto);
    await store.send('Tes respons rusak');
    expect(store.messages.at(-1)).toMatchObject({
      role: 'assistant',
      status: 'busy',
      content: CHAT_BUSY_MESSAGE,
    });
  });

  it('surfaces server validation error on HTTP 400 and rolls back rejected user message', async () => {
    vi.mocked(chatApi.sendChatMessage).mockRejectedValueOnce(
      makeAxiosError(400, 'VALIDATION_ERROR', 'Pesan tidak boleh kosong'),
    );

    const store = useChatAssistantStore();
    const ok = await store.send('Pesan invalid');

    expect(ok).toBe(false);
    expect(store.validationError).toBe('Pesan tidak boleh kosong');
    expect(store.messages).toHaveLength(0);
  });

  it('excludes busy messages from history and trims payload to at most 12 messages', async () => {
    const store = useChatAssistantStore();

    // Send 6 successful exchanges (12 messages) + 1 busy exchange + 1 final user message
    for (let i = 1; i <= 6; i += 1) {
      vi.mocked(chatApi.sendChatMessage).mockResolvedValueOnce(
        makeAnsweredReply({
          reply: `Jawaban ${String(i)}`,
          books: [],
          links: [],
        }),
      );
      await store.send(`Pertanyaan ${String(i)}`);
    }

    // Trigger a busy reply
    vi.mocked(chatApi.sendChatMessage).mockResolvedValueOnce({
      status: 'busy',
      reply: CHAT_BUSY_MESSAGE,
      books: [],
      links: [],
      usedTools: [],
      scope: 'guest',
    });
    await store.send('Pertanyaan sibuk');

    // Send final question
    vi.mocked(chatApi.sendChatMessage).mockResolvedValueOnce(
      makeAnsweredReply({
        reply: 'Jawaban terakhir',
        books: [],
        links: [],
      }),
    );
    await store.send('Pertanyaan terakhir');

    const lastCallArg = vi.mocked(chatApi.sendChatMessage).mock.calls.at(-1)?.[0] ?? [];
    expect(lastCallArg).toHaveLength(CHAT_LIMITS.MAX_HISTORY_MESSAGES);
    expect(lastCallArg.at(-1)).toEqual({ role: 'user', content: 'Pertanyaan terakhir' });
    expect(lastCallArg.some((m) => m.content === CHAT_BUSY_MESSAGE)).toBe(false);
  });

  it('isolates sessionStorage per user and resets conversation when user changes or logs out', async () => {
    const auth = useAuthStore();
    const store = useChatAssistantStore();

    // Guest sends a message
    vi.mocked(chatApi.sendChatMessage).mockResolvedValueOnce(
      makeAnsweredReply({ reply: 'Halo pengunjung!', books: [], links: [] }),
    );
    await store.send('Halo');
    expect(store.messages).toHaveLength(2);
    expect(window.sessionStorage.getItem('perpus.chat.guest')).toBeTruthy();

    // Member A logs in → guest messages do not carry over
    auth.setSession({ user: MEMBER_A, accessToken: 'token-a' });
    expect(store.messages).toHaveLength(0);

    vi.mocked(chatApi.sendChatMessage).mockResolvedValueOnce(
      makeAnsweredReply({ reply: 'Anda meminjam 1 buku.', scope: 'member', books: [], links: [] }),
    );
    await store.send('Pinjaman saya?');
    expect(store.messages).toHaveLength(2);
    expect(window.sessionStorage.getItem(`perpus.chat.${MEMBER_A.id}`)).toBeTruthy();

    // Switch to Member B → Member A storage is cleared and Member B starts clean
    auth.setSession({ user: MEMBER_B, accessToken: 'token-b' });
    expect(store.messages).toHaveLength(0);
    expect(window.sessionStorage.getItem(`perpus.chat.${MEMBER_A.id}`)).toBeNull();

    vi.mocked(chatApi.sendChatMessage).mockResolvedValueOnce(
      makeAnsweredReply({ reply: 'Tidak ada denda.', scope: 'member', books: [], links: [] }),
    );
    await store.send('Denda saya?');
    expect(store.messages).toHaveLength(2);
    expect(window.sessionStorage.getItem(`perpus.chat.${MEMBER_B.id}`)).toBeTruthy();

    // Logout → Member B storage cleared and messages empty
    auth.clearSession();
    expect(store.messages).toHaveLength(0);
    expect(window.sessionStorage.getItem(`perpus.chat.${MEMBER_B.id}`)).toBeNull();
  });

  it('discards stale in-flight response if reset or user switch happens before reply resolves', async () => {
    const auth = useAuthStore();
    auth.setSession({ user: MEMBER_A, accessToken: 'token-a' });
    const store = useChatAssistantStore();

    let resolvePending: ((value: ChatReplyDto) => void) | undefined;
    vi.mocked(chatApi.sendChatMessage).mockImplementationOnce(
      () =>
        new Promise<ChatReplyDto>((resolve) => {
          resolvePending = resolve;
        }),
    );

    const pendingSend = store.send('Pinjaman saya?');
    auth.clearSession();

    resolvePending?.(
      makeAnsweredReply({
        reply: 'Data pinjaman rahasia Rina',
        scope: 'member',
        books: [],
        links: [],
      }),
    );
    await pendingSend;

    expect(store.messages).toHaveLength(0);
    expect(store.isSending).toBe(false);
  });
});
