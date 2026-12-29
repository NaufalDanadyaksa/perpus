import OpenAI from 'openai';
import type {
  ChatCompletion,
  ChatCompletionAssistantMessageParam,
  ChatCompletionCreateParamsNonStreaming,
  ChatCompletionMessageFunctionToolCall,
  ChatCompletionMessageParam,
  ChatCompletionTool,
} from 'openai/resources/chat/completions';
import { env, getAiProviderHost } from '../config/env.js';
import { logger } from './logger.js';

export type AiUnavailableReason = 'TIMEOUT' | 'PROVIDER_RATE_LIMITED' | 'PROVIDER_ERROR';

export type AiExtraContent = Record<string, unknown>;

export interface AiToolCall {
  id: string;
  name: string;
  arguments: string;
  extraContent?: AiExtraContent;
}

export type AiMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | {
      role: 'assistant';
      content: string | null;
      toolCalls?: AiToolCall[];
      extraContent?: AiExtraContent;
    }
  | { role: 'tool'; toolCallId: string; content: string };

export interface AiToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface AiUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface AiCompletion {
  content: string | null;
  toolCalls: AiToolCall[];
  extraContent?: AiExtraContent;
  usage?: AiUsage;
}

export interface AiCompleteInput {
  messages: AiMessage[];
  tools: AiToolDefinition[];
  toolChoice?: 'auto' | 'none';
  maxOutputTokens?: number;
  signal?: AbortSignal;
}

export interface AiChatClient {
  complete(input: AiCompleteInput): Promise<AiCompletion>;
}

export interface AiClientConfig {
  baseURL: string;
  apiKey: string;
  model: string;
  temperature: number;
  maxOutputTokens: number;
  timeoutMs: number;
  maxRetries?: number;
}

export interface OpenAiCompletionsAdapter {
  chat: {
    completions: {
      create(
        body: ChatCompletionCreateParamsNonStreaming,
        options?: { signal?: AbortSignal; timeout?: number },
      ): Promise<ChatCompletion>;
    };
  };
}

export class AiUnavailableError extends Error {
  public readonly reason: AiUnavailableReason;

  constructor(reason: AiUnavailableReason, message?: string) {
    super(message ?? `Layanan AI tidak tersedia (${reason})`);
    this.name = 'AiUnavailableError';
    this.reason = reason;
  }
}

function sanitizeSecret(text: string, secret: string): string {
  const trimmed = secret.trim();
  if (!trimmed) {
    return text;
  }
  return text.split(trimmed).join('[REDACTED]');
}

type OpenAiToolCallWithExtra = ChatCompletionMessageFunctionToolCall & {
  extra_content?: AiExtraContent;
};

type OpenAiAssistantMessageWithExtra = ChatCompletionAssistantMessageParam & {
  extra_content?: AiExtraContent;
};

function extractExtraContent(raw: unknown): AiExtraContent | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return undefined;
  }
  const record = raw as AiExtraContent;
  return Object.keys(record).length > 0 ? record : undefined;
}

function toOpenAiMessages(messages: AiMessage[]): ChatCompletionMessageParam[] {
  return messages.map((message): ChatCompletionMessageParam => {
    if (message.role === 'system') {
      return { role: 'system', content: message.content };
    }
    if (message.role === 'user') {
      return { role: 'user', content: message.content };
    }
    if (message.role === 'tool') {
      return {
        role: 'tool',
        tool_call_id: message.toolCallId,
        content: message.content,
      };
    }

    if (message.toolCalls && message.toolCalls.length > 0) {
      const assistantMsg: OpenAiAssistantMessageWithExtra = {
        role: 'assistant',
        content: message.content,
        tool_calls: message.toolCalls.map((toolCall): OpenAiToolCallWithExtra => ({
          id: toolCall.id,
          type: 'function',
          function: {
            name: toolCall.name,
            arguments: toolCall.arguments,
          },
          ...(toolCall.extraContent ? { extra_content: toolCall.extraContent } : {}),
        })),
        ...(message.extraContent ? { extra_content: message.extraContent } : {}),
      };
      return assistantMsg;
    }

    const assistantMsg: OpenAiAssistantMessageWithExtra = {
      role: 'assistant',
      content: message.content,
      ...(message.extraContent ? { extra_content: message.extraContent } : {}),
    };
    return assistantMsg;
  });
}

function toOpenAiTools(tools: AiToolDefinition[]): ChatCompletionTool[] {
  return tools.map((tool) => ({
    type: 'function' as const,
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  }));
}

function normalizeMessageContent(rawContent: unknown): string | null {
  if (typeof rawContent === 'string') {
    return rawContent.trim().length > 0 ? rawContent : null;
  }

  if (Array.isArray(rawContent)) {
    const parts: string[] = [];
    for (const item of rawContent) {
      if (
        typeof item === 'object' &&
        item !== null &&
        'text' in item &&
        typeof (item as { text: unknown }).text === 'string'
      ) {
        parts.push((item as { text: string }).text);
      }
    }
    const joined = parts.join('');
    return joined.trim().length > 0 ? joined : null;
  }

  return null;
}

function normalizeToolArguments(rawArguments: unknown): string {
  if (typeof rawArguments === 'string') {
    return rawArguments;
  }
  if (rawArguments !== null && typeof rawArguments === 'object') {
    try {
      return JSON.stringify(rawArguments);
    } catch {
      return '{}';
    }
  }
  return '{}';
}

function normalizeToolCalls(rawToolCalls: unknown): AiToolCall[] {
  if (!Array.isArray(rawToolCalls)) {
    return [];
  }

  const normalized: AiToolCall[] = [];
  for (let index = 0; index < rawToolCalls.length; index += 1) {
    const candidate: unknown = rawToolCalls[index];
    if (typeof candidate !== 'object' || candidate === null) {
      continue;
    }

    const record = candidate as Record<string, unknown>;
    const fn = record['function'];
    if (typeof fn !== 'object' || fn === null) {
      continue;
    }

    const fnRecord = fn as Record<string, unknown>;
    const rawName = fnRecord['name'];
    if (typeof rawName !== 'string' || rawName.trim().length === 0) {
      continue;
    }

    const rawId = record['id'];
    const id =
      typeof rawId === 'string' && rawId.trim().length > 0 ? rawId.trim() : `call_${String(index)}`;
    const extraContent = extractExtraContent(record['extra_content']);

    normalized.push({
      id,
      name: rawName.trim(),
      arguments: normalizeToolArguments(fnRecord['arguments']),
      ...(extraContent ? { extraContent } : {}),
    });
  }

  return normalized;
}

function extractHttpStatus(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null || !('status' in error)) {
    return undefined;
  }
  const { status } = error;
  return typeof status === 'number' ? status : undefined;
}

function classifyProviderError(error: unknown, signal?: AbortSignal): AiUnavailableReason {
  if (signal?.aborted) {
    return 'TIMEOUT';
  }

  if (
    error instanceof OpenAI.APIConnectionTimeoutError ||
    error instanceof OpenAI.APIUserAbortError
  ) {
    return 'TIMEOUT';
  }

  if (error instanceof OpenAI.RateLimitError) {
    return 'PROVIDER_RATE_LIMITED';
  }

  const status = extractHttpStatus(error);
  if (status === 429) {
    return 'PROVIDER_RATE_LIMITED';
  }
  if (status === 408 || status === 504) {
    return 'TIMEOUT';
  }

  if (error instanceof Error) {
    if (
      error.name === 'AbortError' ||
      error.name === 'TimeoutError' ||
      error.name === 'APIConnectionTimeoutError' ||
      error.name === 'APIUserAbortError' ||
      /timed?\s*out|aborted/i.test(error.message)
    ) {
      return 'TIMEOUT';
    }
  }

  return 'PROVIDER_ERROR';
}

export function createOpenAiCompatibleClient(
  config: AiClientConfig,
  sdkOverride?: OpenAiCompletionsAdapter,
): AiChatClient {
  const sdk: OpenAiCompletionsAdapter =
    sdkOverride ??
    new OpenAI({
      baseURL: config.baseURL,
      apiKey: config.apiKey,
      timeout: config.timeoutMs,
      maxRetries: config.maxRetries ?? 1,
    });

  const providerHost = getAiProviderHost({ AI_BASE_URL: config.baseURL });

  return {
    async complete(input: AiCompleteInput): Promise<AiCompletion> {
      const requestBody: ChatCompletionCreateParamsNonStreaming = {
        model: config.model,
        messages: toOpenAiMessages(input.messages),
        temperature: config.temperature,
        max_completion_tokens: input.maxOutputTokens ?? config.maxOutputTokens,
        ...(input.tools.length > 0
          ? {
              tools: toOpenAiTools(input.tools),
              tool_choice: input.toolChoice ?? 'auto',
            }
          : {}),
      };

      try {
        const response = await sdk.chat.completions.create(requestBody, {
          ...(input.signal ? { signal: input.signal } : {}),
          timeout: config.timeoutMs,
        });

        const firstChoice = response.choices[0];
        if (!firstChoice) {
          throw new AiUnavailableError(
            'PROVIDER_ERROR',
            'Provider AI mengembalikan pilihan kosong',
          );
        }

        const content = normalizeMessageContent(firstChoice.message.content);
        const toolCalls = normalizeToolCalls(firstChoice.message.tool_calls);
        const rawMessage = firstChoice.message as unknown as Record<string, unknown>;
        const extraContent = extractExtraContent(rawMessage['extra_content']);

        const usage: AiUsage | undefined = response.usage
          ? {
              promptTokens: response.usage.prompt_tokens,
              completionTokens: response.usage.completion_tokens,
              totalTokens: response.usage.total_tokens,
            }
          : undefined;

        return {
          content,
          toolCalls,
          ...(extraContent ? { extraContent } : {}),
          ...(usage ? { usage } : {}),
        };
      } catch (error: unknown) {
        if (error instanceof AiUnavailableError) {
          logger.warn(
            {
              reason: error.reason,
              providerHost,
              model: config.model,
              errorMessage: sanitizeSecret(error.message, config.apiKey),
            },
            'Respons layanan AI tidak valid',
          );
          throw error;
        }

        const reason = classifyProviderError(error, input.signal);
        const status = extractHttpStatus(error);
        const rawMessage = error instanceof Error ? error.message : 'Unknown AI provider error';
        const errorName = error instanceof Error ? error.name : 'UnknownError';

        logger.warn(
          {
            reason,
            status,
            providerHost,
            model: config.model,
            errorName,
            errorMessage: sanitizeSecret(rawMessage, config.apiKey),
          },
          'Gagal menghubungi layanan AI',
        );

        throw new AiUnavailableError(reason);
      }
    },
  };
}

let singletonClient: AiChatClient | null = null;
let testingClientOverride: AiChatClient | null = null;

export function getAiClient(): AiChatClient {
  if (testingClientOverride) {
    return testingClientOverride;
  }

  singletonClient ??= createOpenAiCompatibleClient({
    baseURL: env.AI_BASE_URL,
    apiKey: env.AI_API_KEY,
    model: env.AI_MODEL,
    temperature: env.AI_TEMPERATURE,
    maxOutputTokens: env.AI_MAX_OUTPUT_TOKENS,
    timeoutMs: env.AI_TIMEOUT_MS,
    maxRetries: 1,
  });

  return singletonClient;
}

export function setAiClientForTesting(client: AiChatClient | null): void {
  testingClientOverride = client;
  if (client === null) {
    singletonClient = null;
  }
}
