import { CHAT_ASSISTANT_NAME, CHAT_BUSY_MESSAGE } from '@perpus/shared';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../../../config/env.js';
import { prisma } from '../../../config/prisma.js';
import {
  AiUnavailableError,
  setAiClientForTesting,
  type AiChatClient,
  type AiCompleteInput,
} from '../../../lib/ai-client.js';
import { getAiAdminStatus, getChatStatus, runAiHealthCheck, runChat } from '../chat.service.js';

async function setAiChatSetting(enabled: boolean): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key: 'ai_chat_enabled' },
    update: { value: String(enabled) },
    create: {
      key: 'ai_chat_enabled',
      value: String(enabled),
      description: 'Aktifkan Sastra',
    },
  });
}

describe('chat.service (Sastra orchestrator & busy fallback)', () => {
  const originalApiKey = env.AI_API_KEY;
  const originalModel = env.AI_MODEL;
  const originalMaxRounds = env.AI_MAX_TOOL_ROUNDS;

  let bookId = '';

  beforeAll(async () => {
    const rack = await prisma.rack.create({
      data: { code: 'SRV-01', name: 'Rak Service Chat', location: 'Lantai 1' },
    });
    const book = await prisma.book.create({
      data: {
        title: 'Filosofi Teras',
        author: 'Henry Manampiring',
        rackId: rack.id,
        copies: { create: [{ qrCode: 'SrB01', status: 'AVAILABLE' }] },
      },
    });
    bookId = book.id;
  });

  beforeEach(async () => {
    env.AI_API_KEY = 'fake-test-ai-key';
    env.AI_MODEL = 'gemini-2.5-flash';
    env.AI_MAX_TOOL_ROUNDS = 3;
    await setAiChatSetting(true);
  });

  afterEach(async () => {
    env.AI_API_KEY = originalApiKey;
    env.AI_MODEL = originalModel;
    env.AI_MAX_TOOL_ROUNDS = originalMaxRounds;
    setAiClientForTesting(null);
    await setAiChatSetting(false);
    vi.restoreAllMocks();
  });

  it('answers directly when LLM needs no tool calls and injects Sastra system prompt', async () => {
    const completeMock = vi.fn().mockResolvedValue({
      content: 'Halo, saya Sastra, asisten pustakawan virtual. Ada yang bisa saya bantu?',
      toolCalls: [],
      usage: { promptTokens: 50, completionTokens: 15, totalTokens: 65 },
    });
    setAiClientForTesting({ complete: completeMock });

    const reply = await runChat(null, [{ role: 'user', content: 'Siapa kamu?' }], 'req-1');

    expect(reply).toEqual({
      status: 'answered',
      reply: 'Halo, saya Sastra, asisten pustakawan virtual. Ada yang bisa saya bantu?',
      books: [],
      links: [],
      usedTools: [],
      scope: 'guest',
    });

    expect(completeMock).toHaveBeenCalledTimes(1);
    const firstArg = completeMock.mock.calls[0]?.[0] as AiCompleteInput;
    const systemMsg = firstArg.messages[0];
    expect(systemMsg?.role).toBe('system');
    if (systemMsg?.role === 'system') {
      expect(systemMsg.content).toContain(CHAT_ASSISTANT_NAME);
      expect(systemMsg.content).toContain(env.APP_TIMEZONE);
      expect(systemMsg.content).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });

  it('runs multi-round tool calls, replays extraContent (thought_signature) without leaking it, and constructs book cards & links', async () => {
    const toolExtraContent = {
      google: { thought_signature: 'secret-gemini-thought-sig-123' },
    };
    const msgExtraContent = {
      google: { thought_signature: 'secret-gemini-msg-sig-456' },
    };

    const completeMock = vi
      .fn()
      .mockResolvedValueOnce({
        content: null,
        extraContent: msgExtraContent,
        toolCalls: [
          {
            id: 'call_search',
            name: 'search_books',
            arguments: JSON.stringify({ query: 'Filosofi Teras' }),
            extraContent: toolExtraContent,
          },
        ],
      })
      .mockResolvedValueOnce({
        content: 'Buku Filosofi Teras karya Henry Manampiring tersedia 1 eksemplar di rak SRV-01.',
        toolCalls: [],
      });

    setAiClientForTesting({ complete: completeMock });

    const reply = await runChat(null, [{ role: 'user', content: 'Ada buku Filosofi Teras?' }]);

    expect(reply.status).toBe('answered');
    expect(reply.usedTools).toEqual(['search_books']);
    expect(reply.books).toEqual([
      {
        id: bookId,
        title: 'Filosofi Teras',
        author: 'Henry Manampiring',
        coverUrl: null,
        availableCopies: 1,
        rackCode: 'SRV-01',
      },
    ]);
    expect(completeMock).toHaveBeenCalledTimes(2);

    // Verify round 2 replays assistant & tool_call extraContent verbatim
    const round2Input = completeMock.mock.calls[1]?.[0] as AiCompleteInput;
    const replayedAssistant = round2Input.messages.find((m) => m.role === 'assistant');
    expect(replayedAssistant).toBeDefined();
    if (replayedAssistant?.role === 'assistant') {
      expect(replayedAssistant.extraContent).toEqual(msgExtraContent);
      expect(replayedAssistant.toolCalls?.[0]?.extraContent).toEqual(toolExtraContent);
    }

    // Never leak thought_signature into ChatReplyDto
    expect(JSON.stringify(reply)).not.toContain('thought_signature');
    expect(JSON.stringify(reply)).not.toContain('secret-gemini');
  });

  it('enforces AI_MAX_TOOL_ROUNDS and performs a final completion with toolChoice=none', async () => {
    env.AI_MAX_TOOL_ROUNDS = 2;
    const completeMock = vi
      .fn()
      .mockResolvedValueOnce({
        content: null,
        toolCalls: [{ id: 'c1', name: 'list_categories', arguments: '{}' }],
      })
      .mockResolvedValueOnce({
        content: null,
        toolCalls: [{ id: 'c2', name: 'get_library_rules', arguments: '{}' }],
      })
      .mockResolvedValueOnce({
        content: 'Berikut ringkasan kategori dan aturan perpustakaan.',
        toolCalls: [],
      });

    setAiClientForTesting({ complete: completeMock });

    const reply = await runChat(null, [{ role: 'user', content: 'Jelaskan kategori dan aturan' }]);

    expect(reply.status).toBe('answered');
    expect(reply.reply).toBe('Berikut ringkasan kategori dan aturan perpustakaan.');
    expect(completeMock).toHaveBeenCalledTimes(3);
    const finalCall = completeMock.mock.calls[2]?.[0] as AiCompleteInput;
    expect(finalCall.toolChoice).toBe('none');
  });

  it('returns busyReply WITHOUT calling LLM when ai_chat_enabled is false or AI is unconfigured', async () => {
    const completeMock = vi.fn();
    setAiClientForTesting({ complete: completeMock });

    await setAiChatSetting(false);
    const disabledRes = await runChat(null, [{ role: 'user', content: 'Halo' }]);
    expect(disabledRes).toEqual({
      status: 'busy',
      reply: CHAT_BUSY_MESSAGE,
      books: [],
      links: [],
      usedTools: [],
      scope: 'guest',
    });
    expect(completeMock).not.toHaveBeenCalled();

    await setAiChatSetting(true);
    env.AI_API_KEY = '';
    const unconfiguredRes = await runChat(null, [{ role: 'user', content: 'Halo' }]);
    expect(unconfiguredRes.status).toBe('busy');
    expect(unconfiguredRes.reply).toBe(CHAT_BUSY_MESSAGE);
    expect(completeMock).not.toHaveBeenCalled();
  });

  it('maps TIMEOUT, PROVIDER_RATE_LIMITED, PROVIDER_ERROR, empty reply, and unexpected errors to busyReply', async () => {
    const failures: Array<() => AiChatClient> = [
      () => ({ complete: vi.fn().mockRejectedValue(new AiUnavailableError('TIMEOUT')) }),
      () => ({
        complete: vi.fn().mockRejectedValue(new AiUnavailableError('PROVIDER_RATE_LIMITED')),
      }),
      () => ({ complete: vi.fn().mockRejectedValue(new AiUnavailableError('PROVIDER_ERROR')) }),
      () => ({ complete: vi.fn().mockRejectedValue(new Error('Unexpected crash details')) }),
      () => ({ complete: vi.fn().mockResolvedValue({ content: '   ', toolCalls: [] }) }),
    ];

    for (const factory of failures) {
      setAiClientForTesting(factory());
      const res = await runChat(null, [{ role: 'user', content: 'Tes error' }]);
      expect(res).toEqual({
        status: 'busy',
        reply: CHAT_BUSY_MESSAGE,
        books: [],
        links: [],
        usedTools: [],
        scope: 'guest',
      });
    }

    // Null content without toolCalls must not burn an extra toolChoice:'none' round
    const nullComplete = vi.fn().mockResolvedValue({ content: null, toolCalls: [] });
    setAiClientForTesting({ complete: nullComplete });
    const nullRes = await runChat(null, [{ role: 'user', content: 'Tes null reply' }]);
    expect(nullRes.status).toBe('busy');
    expect(nullRes.reply).toBe(CHAT_BUSY_MESSAGE);
    expect(nullComplete).toHaveBeenCalledTimes(1);
  });

  it('reports public status, admin status, and non-technical health check results', async () => {
    const statusOn = await getChatStatus();
    expect(statusOn).toEqual({ assistantName: CHAT_ASSISTANT_NAME, available: true });

    const adminStatus = await getAiAdminStatus();
    expect(adminStatus).toMatchObject({
      enabled: true,
      configured: true,
      available: true,
      model: 'gemini-2.5-flash',
    });

    setAiClientForTesting({
      complete: vi.fn().mockResolvedValue({ content: 'siap', toolCalls: [] }),
    });
    const healthy = await runAiHealthCheck();
    expect(healthy.ok).toBe(true);
    expect(typeof healthy.latencyMs).toBe('number');
    expect(healthy.message).toBe('Sastra siap menjawab pertanyaan pelanggan.');

    setAiClientForTesting({
      complete: vi.fn().mockRejectedValue(new AiUnavailableError('PROVIDER_ERROR', 'HTTP 401')),
    });
    const unhealthy = await runAiHealthCheck();
    expect(unhealthy.ok).toBe(false);
    expect(unhealthy.message).not.toContain('401');
    expect(unhealthy.message).toContain('Sastra belum dapat terhubung');
  });
});
