import OpenAI from 'openai';
import type { ChatCompletion } from 'openai/resources/chat/completions';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { envSchema, getAiProviderHost, isAiConfigured } from '../../config/env.js';
import {
  AiUnavailableError,
  createOpenAiCompatibleClient,
  getAiClient,
  setAiClientForTesting,
  type AiChatClient,
  type AiClientConfig,
  type OpenAiCompletionsAdapter,
} from '../ai-client.js';
import { logger } from '../logger.js';

const BASE_CONFIG: AiClientConfig = {
  baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai',
  apiKey: 'sk-test-secret-key-9999',
  model: 'gemini-2.5-flash',
  temperature: 0.2,
  maxOutputTokens: 700,
  timeoutMs: 15_000,
  maxRetries: 1,
};

function makeFakeCompletion(overrides: Partial<ChatCompletion> = {}): ChatCompletion {
  return {
    id: 'chatcmpl-test',
    object: 'chat.completion',
    created: 1_700_000_000,
    model: 'gemini-2.5-flash',
    choices: [
      {
        index: 0,
        finish_reason: 'stop',
        logprobs: null,
        message: {
          role: 'assistant',
          content: 'Halo, saya Sastra.',
          refusal: null,
        },
      },
    ],
    usage: {
      prompt_tokens: 20,
      completion_tokens: 10,
      total_tokens: 30,
    },
    ...overrides,
  };
}

describe('AI env configuration helpers', () => {
  const baseValidEnv: Record<string, string> = {
    DATABASE_URL: 'postgresql://perpus:perpus@localhost:5432/perpus_db?schema=public',
    JWT_ACCESS_SECRET: 'a-very-long-random-secret-key-at-least-32-chars',
  };

  it('boots cleanly with empty AI_API_KEY and reports isAiConfigured() as false', () => {
    const parsed = envSchema.safeParse(baseValidEnv);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.AI_API_KEY).toBe('');
      expect(parsed.data.AI_MODEL).toBe('gemini-2.5-flash');
      expect(parsed.data.AI_BASE_URL).toBe(
        'https://generativelanguage.googleapis.com/v1beta/openai',
      );
      expect(parsed.data.AI_TEMPERATURE).toBe(0.2);
      expect(parsed.data.AI_MAX_OUTPUT_TOKENS).toBe(700);
      expect(parsed.data.AI_TIMEOUT_MS).toBe(20_000);
      expect(parsed.data.AI_MAX_TOOL_ROUNDS).toBe(3);
      expect(parsed.data.CHAT_RATE_LIMIT_PER_10_MIN).toBe(20);
      expect(isAiConfigured(parsed.data)).toBe(false);
      expect(getAiProviderHost(parsed.data)).toBe('generativelanguage.googleapis.com');
    }
  });

  it('reports isAiConfigured() true when base URL, API key, and model are valid', () => {
    const gemini = envSchema.parse({
      ...baseValidEnv,
      AI_API_KEY: 'AIza-demo-key',
    });
    expect(isAiConfigured(gemini)).toBe(true);
    expect(getAiProviderHost(gemini)).toBe('generativelanguage.googleapis.com');

    const ollama = envSchema.parse({
      ...baseValidEnv,
      AI_BASE_URL: 'http://localhost:11434/v1',
      AI_API_KEY: 'ollama',
      AI_MODEL: 'qwen2.5:7b',
    });
    expect(isAiConfigured(ollama)).toBe(true);
    expect(getAiProviderHost(ollama)).toBe('localhost');
  });

  it('returns false when AI_MODEL is empty and rejects non-http(s) AI_BASE_URL', () => {
    const emptyModel = envSchema.parse({
      ...baseValidEnv,
      AI_API_KEY: 'some-key',
      AI_MODEL: '   ',
    });
    expect(isAiConfigured(emptyModel)).toBe(false);

    expect(
      envSchema.safeParse({
        ...baseValidEnv,
        AI_BASE_URL: 'not-a-valid-url',
      }).success,
    ).toBe(false);

    expect(
      envSchema.safeParse({
        ...baseValidEnv,
        AI_BASE_URL: 'file:///etc/passwd',
      }).success,
    ).toBe(false);

    expect(getAiProviderHost({ AI_BASE_URL: 'file:///etc/passwd' })).toBeNull();
  });
});

describe('createOpenAiCompatibleClient', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setAiClientForTesting(null);
  });

  it('sends messages without tools/tool_choice when tools array is empty and maps usage', async () => {
    const createMock = vi.fn().mockResolvedValue(makeFakeCompletion());
    const sdk: OpenAiCompletionsAdapter = {
      chat: { completions: { create: createMock } },
    };

    const client = createOpenAiCompatibleClient(BASE_CONFIG, sdk);
    const result = await client.complete({
      messages: [
        { role: 'system', content: 'Kamu Sastra' },
        { role: 'user', content: 'Halo' },
      ],
      tools: [],
      maxOutputTokens: 16,
    });

    expect(result).toEqual({
      content: 'Halo, saya Sastra.',
      toolCalls: [],
      usage: {
        promptTokens: 20,
        completionTokens: 10,
        totalTokens: 30,
      },
    });

    expect(createMock).toHaveBeenCalledTimes(1);
    const [requestBody, requestOptions] = createMock.mock.calls[0] as [
      Record<string, unknown>,
      Record<string, unknown>,
    ];
    expect(requestBody['model']).toBe('gemini-2.5-flash');
    expect(requestBody['max_completion_tokens']).toBe(16);
    expect(requestBody['tools']).toBeUndefined();
    expect(requestBody['tool_choice']).toBeUndefined();
    expect(requestOptions['timeout']).toBe(15_000);
  });

  it('normalizes null content, missing tool_call IDs, malformed JSON args, and object args', async () => {
    const completion = makeFakeCompletion({
      choices: [
        {
          index: 0,
          finish_reason: 'tool_calls',
          logprobs: null,
          message: {
            role: 'assistant',
            content: null,
            refusal: null,
            tool_calls: [
              {
                id: '',
                type: 'function',
                function: {
                  name: 'search_books',
                  arguments: '{"query":"laskar"}',
                },
              },
              {
                id: 'call_custom_2',
                type: 'function',
                function: {
                  name: 'get_library_schedule',
                  arguments: '{broken-json',
                },
              },
              {
                id: '   ',
                type: 'function',
                function: {
                  name: 'list_categories',
                  arguments: { limit: 5 } as unknown as string,
                },
              },
            ],
          },
        },
      ],
    });

    const createMock = vi.fn().mockResolvedValue(completion);
    const client = createOpenAiCompatibleClient(BASE_CONFIG, {
      chat: { completions: { create: createMock } },
    });

    const result = await client.complete({
      messages: [
        { role: 'user', content: 'Cari buku laskar' },
        {
          role: 'assistant',
          content: null,
          toolCalls: [{ id: 'call_prev', name: 'list_categories', arguments: '{}' }],
        },
        { role: 'tool', toolCallId: 'call_prev', content: '[]' },
      ],
      tools: [
        {
          name: 'search_books',
          description: 'Cari buku di katalog',
          parameters: { type: 'object', properties: { query: { type: 'string' } } },
        },
      ],
      toolChoice: 'auto',
    });

    expect(result.content).toBeNull();
    expect(result.toolCalls).toEqual([
      { id: 'call_0', name: 'search_books', arguments: '{"query":"laskar"}' },
      { id: 'call_custom_2', name: 'get_library_schedule', arguments: '{broken-json' },
      { id: 'call_2', name: 'list_categories', arguments: '{"limit":5}' },
    ]);

    const [requestBody] = createMock.mock.calls[0] as [Record<string, unknown>];
    expect(requestBody['tool_choice']).toBe('auto');
    expect(Array.isArray(requestBody['tools'])).toBe(true);
    // Standard messages without extraContent must not include extra_content
    const sentMessages = requestBody['messages'] as Array<Record<string, unknown>>;
    const sentAssistant = sentMessages[1];
    expect(sentAssistant?.['extra_content']).toBeUndefined();
    const sentToolCalls = sentAssistant?.['tool_calls'] as Array<Record<string, unknown>>;
    expect(sentToolCalls[0]?.['extra_content']).toBeUndefined();
  });

  it('preserves Gemini extra_content (thought_signature) on tool_calls and assistant message across turns', async () => {
    const toolExtraContent = {
      google: { thought_signature: 'opaque-thought-sig-tool-1' },
    };
    const messageExtraContent = {
      google: { thought_signature: 'opaque-thought-sig-msg-1' },
    };

    const rawGeminiMessage = {
      role: 'assistant' as const,
      content: null,
      refusal: null,
      extra_content: messageExtraContent,
      tool_calls: [
        {
          id: 'call_gemini_1',
          type: 'function' as const,
          function: {
            name: 'search_books',
            arguments: '{"query":"fiksi"}',
          },
          extra_content: toolExtraContent,
        },
      ],
    };

    const createMock = vi
      .fn()
      .mockResolvedValueOnce(
        makeFakeCompletion({
          choices: [
            {
              index: 0,
              finish_reason: 'tool_calls',
              logprobs: null,
              message: rawGeminiMessage,
            },
          ],
        }),
      )
      .mockResolvedValueOnce(makeFakeCompletion());

    const client = createOpenAiCompatibleClient(BASE_CONFIG, {
      chat: { completions: { create: createMock } },
    });

    const round1 = await client.complete({
      messages: [{ role: 'user', content: 'Carikan buku fiksi' }],
      tools: [
        {
          name: 'search_books',
          description: 'Cari buku',
          parameters: { type: 'object', properties: { query: { type: 'string' } } },
        },
      ],
    });

    expect(round1.extraContent).toEqual(messageExtraContent);
    expect(round1.toolCalls).toEqual([
      {
        id: 'call_gemini_1',
        name: 'search_books',
        arguments: '{"query":"fiksi"}',
        extraContent: toolExtraContent,
      },
    ]);

    await client.complete({
      messages: [
        { role: 'user', content: 'Carikan buku fiksi' },
        {
          role: 'assistant',
          content: round1.content,
          toolCalls: round1.toolCalls,
          ...(round1.extraContent ? { extraContent: round1.extraContent } : {}),
        },
        { role: 'tool', toolCallId: 'call_gemini_1', content: '{"totalFound":1}' },
      ],
      tools: [
        {
          name: 'search_books',
          description: 'Cari buku',
          parameters: { type: 'object', properties: { query: { type: 'string' } } },
        },
      ],
    });

    const [round2Body] = createMock.mock.calls[1] as [Record<string, unknown>];
    const round2Messages = round2Body['messages'] as Array<Record<string, unknown>>;
    const replayedAssistant = round2Messages[1];
    expect(replayedAssistant?.['extra_content']).toEqual(messageExtraContent);
    const replayedToolCalls = replayedAssistant?.['tool_calls'] as Array<Record<string, unknown>>;
    expect(replayedToolCalls[0]?.['extra_content']).toEqual(toolExtraContent);
  });

  it('maps timeout and abort errors to AiUnavailableError(TIMEOUT)', async () => {
    const timeoutErr = new OpenAI.APIConnectionTimeoutError({ message: 'Request timed out.' });
    const createMock = vi.fn().mockRejectedValueOnce(timeoutErr);

    const client = createOpenAiCompatibleClient(BASE_CONFIG, {
      chat: { completions: { create: createMock } },
    });

    await expect(
      client.complete({
        messages: [{ role: 'user', content: 'Halo' }],
        tools: [],
      }),
    ).rejects.toSatisfy(
      (err: unknown) => err instanceof AiUnavailableError && err.reason === 'TIMEOUT',
    );

    const controller = new AbortController();
    controller.abort();
    const abortCreateMock = vi.fn().mockRejectedValueOnce(new Error('canceled'));
    const abortClient = createOpenAiCompatibleClient(BASE_CONFIG, {
      chat: { completions: { create: abortCreateMock } },
    });

    await expect(
      abortClient.complete({
        messages: [{ role: 'user', content: 'Halo' }],
        tools: [],
        signal: controller.signal,
      }),
    ).rejects.toSatisfy(
      (err: unknown) => err instanceof AiUnavailableError && err.reason === 'TIMEOUT',
    );
  });

  it('maps HTTP 429 errors to AiUnavailableError(PROVIDER_RATE_LIMITED)', async () => {
    const rateLimitErr = Object.assign(new Error('Too Many Requests'), { status: 429 });
    const createMock = vi.fn().mockRejectedValueOnce(rateLimitErr);

    const client = createOpenAiCompatibleClient(BASE_CONFIG, {
      chat: { completions: { create: createMock } },
    });

    await expect(
      client.complete({
        messages: [{ role: 'user', content: 'Halo' }],
        tools: [],
      }),
    ).rejects.toSatisfy(
      (err: unknown) => err instanceof AiUnavailableError && err.reason === 'PROVIDER_RATE_LIMITED',
    );
  });

  it('maps 5xx/401/empty-choices errors to PROVIDER_ERROR and redacts API key in logs', async () => {
    const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);

    const serverErr = Object.assign(
      new Error(`Upstream 503 with key ${BASE_CONFIG.apiKey} rejected`),
      { status: 503 },
    );
    const createMock = vi
      .fn()
      .mockRejectedValueOnce(serverErr)
      .mockResolvedValueOnce(makeFakeCompletion({ choices: [] }));

    const client = createOpenAiCompatibleClient(BASE_CONFIG, {
      chat: { completions: { create: createMock } },
    });

    await expect(
      client.complete({
        messages: [{ role: 'user', content: 'Halo' }],
        tools: [],
      }),
    ).rejects.toSatisfy(
      (err: unknown) => err instanceof AiUnavailableError && err.reason === 'PROVIDER_ERROR',
    );

    expect(warnSpy).toHaveBeenCalledTimes(1);
    const loggedMeta = JSON.stringify(warnSpy.mock.calls[0]?.[0] ?? {});
    expect(loggedMeta).not.toContain(BASE_CONFIG.apiKey);
    expect(loggedMeta).toContain('[REDACTED]');

    await expect(
      client.complete({
        messages: [{ role: 'user', content: 'Halo' }],
        tools: [],
      }),
    ).rejects.toSatisfy(
      (err: unknown) => err instanceof AiUnavailableError && err.reason === 'PROVIDER_ERROR',
    );
  });

  it('supports injecting a fake client via setAiClientForTesting', async () => {
    const fakeClient: AiChatClient = {
      complete: vi.fn().mockResolvedValue({
        content: 'Jawaban dari fake client',
        toolCalls: [],
      }),
    };

    setAiClientForTesting(fakeClient);
    expect(getAiClient()).toBe(fakeClient);

    const reply = await getAiClient().complete({
      messages: [{ role: 'user', content: 'Tes' }],
      tools: [],
    });
    expect(reply.content).toBe('Jawaban dari fake client');
  });
});
