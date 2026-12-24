import {
  CHAT_ASSISTANT_NAME,
  CHAT_BUSY_MESSAGE,
  CHAT_LIMITS,
  CHAT_TOOL_NAMES,
  DAY_OF_WEEK_LABEL,
  getDayOfWeek,
  type AiChatAdminStatusDto,
  type AiChatHealthCheckDto,
  type ChatBookCardDto,
  type ChatLinkDto,
  type ChatMessageInput,
  type ChatReplyDto,
  type ChatScope,
  type ChatStatusDto,
  type ChatToolName,
  type DayOfWeek,
} from '@perpus/shared';
import { env, getAiProviderHost, isAiConfigured } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import {
  AiUnavailableError,
  getAiClient,
  type AiMessage,
  type AiUsage,
} from '../../lib/ai-client.js';
import { now, todayLocal } from '../../lib/clock.js';
import { logger } from '../../lib/logger.js';
import { getSettings } from '../settings/settings.service.js';
import { buildSystemPrompt } from './chat.prompt.js';
import { executeToolCall, getToolsForActor, type ChatActor } from './chat.tools.js';

type InternalBusyReason =
  | 'DISABLED'
  | 'NOT_CONFIGURED'
  | 'TIMEOUT'
  | 'PROVIDER_RATE_LIMITED'
  | 'PROVIDER_ERROR'
  | 'EMPTY_REPLY'
  | 'UNEXPECTED';

const MAX_TOOL_CALLS_PER_ROUND = 4;
const HEALTH_CHECK_MAX_TOKENS = 16;

const CHAT_TOOL_NAME_SET: ReadonlySet<string> = new Set<string>(CHAT_TOOL_NAMES);

const ALLOWED_LINK_PATTERNS: readonly RegExp[] = [
  /^\/books\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  /^\/member\/loans$/,
  /^\/operating-hours$/,
  /^\/login$/,
  /^\/register$/,
  /^\/profile$/,
];

function isAllowedInternalLink(to: string): boolean {
  return ALLOWED_LINK_PATTERNS.some((pattern) => pattern.test(to));
}

function isChatToolName(name: string): name is ChatToolName {
  return CHAT_TOOL_NAME_SET.has(name);
}

function busyReply(scope: ChatScope): ChatReplyDto {
  return {
    status: 'busy',
    reply: CHAT_BUSY_MESSAGE,
    books: [],
    links: [],
    usedTools: [],
    scope,
  };
}

export async function runChat(
  actor: ChatActor,
  messages: ChatMessageInput[],
  requestId?: string,
): Promise<ChatReplyDto> {
  const scope: ChatScope = actor?.role === 'MEMBER' ? 'member' : 'guest';
  const startedAt = Date.now();

  try {
    const settings = await getSettings(prisma);

    if (!settings.aiChatEnabled) {
      logger.info(
        { requestId, scope, status: 'busy', reason: 'DISABLED', latencyMs: Date.now() - startedAt },
        'Sastra sedang dinonaktifkan dari pengaturan admin',
      );
      return busyReply(scope);
    }

    if (!isAiConfigured()) {
      logger.warn(
        {
          requestId,
          scope,
          status: 'busy',
          reason: 'NOT_CONFIGURED',
          latencyMs: Date.now() - startedAt,
        },
        'Sastra aktif di pengaturan namun konfigurasi AI server belum lengkap',
      );
      return busyReply(scope);
    }

    const today = todayLocal();
    const dayOfWeek: DayOfWeek = getDayOfWeek(today);
    const dayName = DAY_OF_WEEK_LABEL[dayOfWeek] ?? '';

    const systemPrompt = buildSystemPrompt({
      libraryName: settings.libraryName,
      today,
      dayName,
      timezone: env.APP_TIMEZONE,
      scope,
    });

    const trimmedHistory: AiMessage[] = messages
      .slice(-CHAT_LIMITS.MAX_HISTORY_MESSAGES)
      .map((item) =>
        item.role === 'user'
          ? { role: 'user', content: item.content }
          : { role: 'assistant', content: item.content },
      );

    const conversation: AiMessage[] = [
      { role: 'system', content: systemPrompt },
      ...trimmedHistory,
    ];

    const tools = getToolsForActor(actor);
    const client = getAiClient();

    const usedToolsSet = new Set<ChatToolName>();
    const booksById = new Map<string, ChatBookCardDto>();
    const linksByTo = new Map<string, ChatLinkDto>();

    let rounds = 0;
    let lastUsage: AiUsage | undefined;
    let finalReply: string | null = null;

    for (let round = 0; round < env.AI_MAX_TOOL_ROUNDS; round += 1) {
      rounds += 1;
      const completion = await client.complete({
        messages: conversation,
        tools,
        toolChoice: 'auto',
      });

      if (completion.usage) {
        lastUsage = completion.usage;
      }

      if (completion.toolCalls.length === 0) {
        finalReply = completion.content?.trim() ?? '';
        break;
      }

      const batch = completion.toolCalls.slice(0, MAX_TOOL_CALLS_PER_ROUND);
      conversation.push({
        role: 'assistant',
        content: completion.content,
        toolCalls: batch,
        ...(completion.extraContent ? { extraContent: completion.extraContent } : {}),
      });

      const results = await Promise.all(batch.map((call) => executeToolCall({ actor }, call)));

      for (let index = 0; index < batch.length; index += 1) {
        const call = batch[index];
        const result = results[index];
        if (!call || !result) {
          continue;
        }

        if (result.ok && isChatToolName(result.toolName)) {
          usedToolsSet.add(result.toolName);
        }

        if (result.books) {
          for (const book of result.books) {
            if (booksById.size >= CHAT_LIMITS.MAX_BOOK_CARDS) {
              break;
            }
            if (!booksById.has(book.id)) {
              booksById.set(book.id, book);
            }
          }
        }

        if (result.links) {
          for (const link of result.links) {
            if (isAllowedInternalLink(link.to) && !linksByTo.has(link.to)) {
              linksByTo.set(link.to, link);
            }
          }
        }

        conversation.push({
          role: 'tool',
          toolCallId: call.id,
          content: JSON.stringify(result.data),
        });
      }
    }

    if (finalReply === null) {
      rounds += 1;
      const finalCompletion = await client.complete({
        messages: conversation,
        tools,
        toolChoice: 'none',
      });

      if (finalCompletion.usage) {
        lastUsage = finalCompletion.usage;
      }
      finalReply = finalCompletion.content?.trim() ?? null;
    }

    if (!finalReply) {
      logger.warn(
        {
          requestId,
          scope,
          status: 'busy',
          reason: 'EMPTY_REPLY' satisfies InternalBusyReason,
          rounds,
          usedTools: Array.from(usedToolsSet),
          latencyMs: Date.now() - startedAt,
        },
        'Layanan AI mengembalikan jawaban kosong',
      );
      return busyReply(scope);
    }

    logger.info(
      {
        requestId,
        scope,
        status: 'answered',
        rounds,
        usedTools: Array.from(usedToolsSet),
        latencyMs: Date.now() - startedAt,
        usage: lastUsage,
      },
      'Sastra berhasil menjawab pertanyaan pengguna',
    );

    return {
      status: 'answered',
      reply: finalReply,
      books: Array.from(booksById.values()).slice(0, CHAT_LIMITS.MAX_BOOK_CARDS),
      links: Array.from(linksByTo.values()),
      usedTools: Array.from(usedToolsSet),
      scope,
    };
  } catch (err: unknown) {
    const reason: InternalBusyReason =
      err instanceof AiUnavailableError ? err.reason : 'UNEXPECTED';
    const meta = {
      requestId,
      scope,
      status: 'busy',
      reason,
      latencyMs: Date.now() - startedAt,
    };

    if (err instanceof AiUnavailableError) {
      logger.warn(meta, 'Sastra tidak dapat menjawab karena gangguan layanan AI');
    } else {
      logger.error({ ...meta, err }, 'Kesalahan tak terduga pada orkestrator Sastra');
    }

    return busyReply(scope);
  }
}

export async function getChatStatus(): Promise<ChatStatusDto> {
  const settings = await getSettings(prisma);
  return {
    assistantName: CHAT_ASSISTANT_NAME,
    available: settings.aiChatEnabled && isAiConfigured(),
  };
}

export async function getAiAdminStatus(): Promise<AiChatAdminStatusDto> {
  const settings = await getSettings(prisma);
  const configured = isAiConfigured();
  const enabled = settings.aiChatEnabled;

  return {
    enabled,
    configured,
    available: enabled && configured,
    model: env.AI_MODEL.trim().length > 0 ? env.AI_MODEL : null,
    providerHost: getAiProviderHost(),
  };
}

export async function runAiHealthCheck(): Promise<AiChatHealthCheckDto> {
  const checkedAt = now().toISOString();

  if (!isAiConfigured()) {
    return {
      ok: false,
      latencyMs: null,
      checkedAt,
      message:
        'Sastra belum dapat terhubung ke layanan AI. Periksa konfigurasi server atau coba beberapa saat lagi.',
    };
  }

  const startedAt = Date.now();
  try {
    await getAiClient().complete({
      messages: [{ role: 'user', content: 'Balas singkat: siap' }],
      tools: [],
      maxOutputTokens: HEALTH_CHECK_MAX_TOKENS,
    });

    return {
      ok: true,
      latencyMs: Date.now() - startedAt,
      checkedAt,
      message: 'Sastra siap menjawab pertanyaan pelanggan.',
    };
  } catch (err: unknown) {
    const reason: InternalBusyReason =
      err instanceof AiUnavailableError ? err.reason : 'UNEXPECTED';
    logger.warn(
      { reason, latencyMs: Date.now() - startedAt },
      'Uji koneksi layanan AI Sastra gagal',
    );

    return {
      ok: false,
      latencyMs: Date.now() - startedAt,
      checkedAt,
      message:
        'Sastra belum dapat terhubung ke layanan AI. Periksa konfigurasi server atau coba beberapa saat lagi.',
    };
  }
}
