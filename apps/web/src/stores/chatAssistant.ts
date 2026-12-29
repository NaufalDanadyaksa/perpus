import {
  CHAT_ASSISTANT_NAME,
  CHAT_BUSY_MESSAGE,
  CHAT_LIMITS,
  type ChatBookCardDto,
  type ChatLinkDto,
  type ChatMessageInput,
  type ChatReplyDto,
  type ChatRole,
} from '@perpus/shared';
import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { chatApi } from '@/services/chat.api';
import { extractApiError } from '@/utils/api-error';
import { useAuthStore } from './auth';

export type UiChatMessageStatus = 'answered' | 'busy' | 'local';

export interface UiChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  status: UiChatMessageStatus;
  books: ChatBookCardDto[];
  links: ChatLinkDto[];
  createdAt: string;
}

const STORAGE_PREFIX = 'perpus.chat.';
const MAX_STORED_MESSAGES = 50;

let idSequence = 0;

function createMessageId(): string {
  idSequence += 1;
  return `chat-${String(Date.now())}-${String(idSequence)}`;
}

function getStorageKey(userId: string | null | undefined): string {
  return `${STORAGE_PREFIX}${userId && userId.length > 0 ? userId : 'guest'}`;
}

function isValidBookCard(value: unknown): value is ChatBookCardDto {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const rec = value as Record<string, unknown>;
  return (
    typeof rec['id'] === 'string' &&
    typeof rec['title'] === 'string' &&
    typeof rec['author'] === 'string' &&
    (rec['coverUrl'] === null || typeof rec['coverUrl'] === 'string') &&
    typeof rec['availableCopies'] === 'number' &&
    (rec['rackCode'] === null || typeof rec['rackCode'] === 'string')
  );
}

function isValidLink(value: unknown): value is ChatLinkDto {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const rec = value as Record<string, unknown>;
  return typeof rec['label'] === 'string' && typeof rec['to'] === 'string';
}

function isValidStoredMessage(value: unknown): value is UiChatMessage {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const rec = value as Record<string, unknown>;
  const validRole = rec['role'] === 'user' || rec['role'] === 'assistant';
  const validStatus =
    rec['status'] === 'answered' || rec['status'] === 'busy' || rec['status'] === 'local';

  return (
    typeof rec['id'] === 'string' &&
    validRole &&
    typeof rec['content'] === 'string' &&
    validStatus &&
    Array.isArray(rec['books']) &&
    rec['books'].every(isValidBookCard) &&
    Array.isArray(rec['links']) &&
    rec['links'].every(isValidLink) &&
    typeof rec['createdAt'] === 'string'
  );
}

function readFromSessionStorage(key: string): UiChatMessage[] {
  try {
    if (typeof window === 'undefined') {
      return [];
    }
    const raw = window.sessionStorage.getItem(key);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isValidStoredMessage).slice(-MAX_STORED_MESSAGES);
  } catch {
    return [];
  }
}

function writeToSessionStorage(key: string, items: UiChatMessage[]): void {
  try {
    if (typeof window === 'undefined') {
      return;
    }
    if (items.length === 0) {
      window.sessionStorage.removeItem(key);
      return;
    }
    window.sessionStorage.setItem(key, JSON.stringify(items.slice(-MAX_STORED_MESSAGES)));
  } catch {
    // Abaikan kegagalan storage (misal mode privat / kuota penuh)
  }
}

function removeFromSessionStorage(key: string): void {
  try {
    if (typeof window === 'undefined') {
      return;
    }
    window.sessionStorage.removeItem(key);
  } catch {
    // Abaikan kegagalan storage
  }
}

function isValidReplyPayload(reply: unknown): reply is ChatReplyDto {
  if (typeof reply !== 'object' || reply === null) {
    return false;
  }
  const rec = reply as Record<string, unknown>;
  const validStatus = rec['status'] === 'answered' || rec['status'] === 'busy';
  return validStatus && typeof rec['reply'] === 'string' && rec['reply'].trim().length > 0;
}

function createBusyMessage(content: string = CHAT_BUSY_MESSAGE): UiChatMessage {
  return {
    id: createMessageId(),
    role: 'assistant',
    content,
    status: 'busy',
    books: [],
    links: [],
    createdAt: new Date().toISOString(),
  };
}

export const useChatAssistantStore = defineStore('chatAssistant', () => {
  const auth = useAuthStore();

  const assistantName = ref<string>(CHAT_ASSISTANT_NAME);
  const available = ref<boolean>(true);
  const statusLoaded = ref<boolean>(false);
  const isOpen = ref<boolean>(false);
  const isSending = ref<boolean>(false);
  const validationError = ref<string | null>(null);
  const messages = ref<UiChatMessage[]>(readFromSessionStorage(getStorageKey(auth.user?.id)));

  let sessionEpoch = 0;

  const currentStorageKey = computed(() => getStorageKey(auth.user?.id));

  const canRetryLast = computed(() => {
    if (isSending.value || messages.value.length === 0) {
      return false;
    }
    const last = messages.value[messages.value.length - 1];
    return last?.status === 'busy' && messages.value.some((m) => m.role === 'user');
  });

  function persistMessages(): void {
    writeToSessionStorage(currentStorageKey.value, messages.value);
  }

  function clearValidationError(): void {
    validationError.value = null;
  }

  function buildHistoryPayload(): ChatMessageInput[] {
    return messages.value
      .filter((item) => item.status !== 'busy')
      .map((item) => ({
        role: item.role,
        content: item.content,
      }))
      .slice(-CHAT_LIMITS.MAX_HISTORY_MESSAGES);
  }

  async function loadStatus(): Promise<void> {
    try {
      const status = await chatApi.getChatStatus();
      const trimmedName = status.assistantName.trim();
      assistantName.value = trimmedName.length > 0 ? trimmedName : CHAT_ASSISTANT_NAME;
      available.value = status.available;
    } catch {
      available.value = false;
    } finally {
      statusLoaded.value = true;
    }
  }

  function toggle(force?: boolean): void {
    isOpen.value = typeof force === 'boolean' ? force : !isOpen.value;
  }

  function open(): void {
    isOpen.value = true;
  }

  function close(): void {
    isOpen.value = false;
  }

  function reset(): void {
    sessionEpoch += 1;
    messages.value = [];
    validationError.value = null;
    isSending.value = false;
    removeFromSessionStorage(currentStorageKey.value);
  }

  async function requestReply(rollbackUserMessageId?: string): Promise<boolean> {
    const epoch = sessionEpoch;
    isSending.value = true;

    try {
      const history = buildHistoryPayload();
      const reply = await chatApi.sendChatMessage(history);

      if (epoch !== sessionEpoch) {
        return false;
      }

      if (!isValidReplyPayload(reply)) {
        messages.value.push(createBusyMessage());
        persistMessages();
        return false;
      }

      if (reply.status === 'busy') {
        messages.value.push(createBusyMessage(reply.reply));
        persistMessages();
        return false;
      }

      available.value = true;
      messages.value.push({
        id: createMessageId(),
        role: 'assistant',
        content: reply.reply,
        status: 'answered',
        books: Array.isArray(reply.books) ? reply.books.filter(isValidBookCard) : [],
        links: Array.isArray(reply.links) ? reply.links.filter(isValidLink) : [],
        createdAt: new Date().toISOString(),
      });
      persistMessages();
      return true;
    } catch (err) {
      if (epoch !== sessionEpoch) {
        return false;
      }

      const parsed = extractApiError(err);
      if (parsed.status === 400) {
        if (rollbackUserMessageId) {
          messages.value = messages.value.filter((item) => item.id !== rollbackUserMessageId);
          persistMessages();
        }
        validationError.value = parsed.message;
        return false;
      }

      messages.value.push(createBusyMessage());
      persistMessages();
      return false;
    } finally {
      if (epoch === sessionEpoch) {
        isSending.value = false;
      }
    }
  }

  async function send(rawText: string): Promise<boolean> {
    if (isSending.value) {
      return false;
    }

    validationError.value = null;
    const content = rawText.trim();

    if (content.length === 0) {
      return false;
    }

    if (content.length > CHAT_LIMITS.MAX_MESSAGE_CHARS) {
      validationError.value = `Pesan maksimal ${String(CHAT_LIMITS.MAX_MESSAGE_CHARS)} karakter`;
      return false;
    }

    const userMessage: UiChatMessage = {
      id: createMessageId(),
      role: 'user',
      content,
      status: 'local',
      books: [],
      links: [],
      createdAt: new Date().toISOString(),
    };

    messages.value.push(userMessage);
    persistMessages();

    return requestReply(userMessage.id);
  }

  async function retryLast(): Promise<boolean> {
    if (isSending.value) {
      return false;
    }

    let lastUserIndex = -1;
    for (let i = messages.value.length - 1; i >= 0; i -= 1) {
      if (messages.value[i]?.role === 'user') {
        lastUserIndex = i;
        break;
      }
    }

    if (lastUserIndex === -1) {
      return false;
    }

    const trailingMessages = messages.value.slice(lastUserIndex + 1);
    const hasOnlyBusyTrailing =
      trailingMessages.length > 0 && trailingMessages.every((item) => item.status === 'busy');

    if (!hasOnlyBusyTrailing) {
      return false;
    }

    validationError.value = null;
    messages.value = messages.value.slice(0, lastUserIndex + 1);
    persistMessages();

    return requestReply();
  }

  watch(
    () => auth.user?.id ?? null,
    (nextUserId, prevUserId) => {
      if (nextUserId === prevUserId) {
        return;
      }

      sessionEpoch += 1;
      isSending.value = false;
      validationError.value = null;

      if (prevUserId) {
        removeFromSessionStorage(getStorageKey(prevUserId));
      }

      if (nextUserId) {
        messages.value = readFromSessionStorage(getStorageKey(nextUserId));
      } else {
        removeFromSessionStorage(getStorageKey(null));
        messages.value = [];
      }
    },
    { flush: 'sync' },
  );

  return {
    assistantName,
    available,
    statusLoaded,
    isOpen,
    isSending,
    validationError,
    messages,
    canRetryLast,
    loadStatus,
    toggle,
    open,
    close,
    send,
    retryLast,
    reset,
    clearValidationError,
  };
});
