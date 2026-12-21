<script setup lang="ts">
import { CHAT_ASSISTANT_TAGLINE, CHAT_LIMITS } from '@perpus/shared';
import { Loader2, MessageCircle, RotateCcw, Send, X } from 'lucide-vue-next';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useAuthStore } from '@/stores/auth';
import { useChatAssistantStore } from '@/stores/chatAssistant';
import ChatMessageBubble from './ChatMessageBubble.vue';
import ChatSuggestionChips from './ChatSuggestionChips.vue';

const props = withDefaults(
  defineProps<{
    aboveBottomNav?: boolean;
  }>(),
  {
    aboveBottomNav: false,
  },
);

const auth = useAuthStore();
const chat = useChatAssistantStore();

const draft = ref('');
const messagesContainerRef = ref<HTMLDivElement | null>(null);
const inputRef = ref<HTMLTextAreaElement | null>(null);
const triggerButtonRef = ref<HTMLButtonElement | null>(null);

const canSend = computed(() => !chat.isSending && draft.value.trim().length > 0);
const showCharCount = computed(() => draft.value.length >= CHAT_LIMITS.MAX_MESSAGE_CHARS - 200);

const floatingButtonPositionClass = computed(() =>
  props.aboveBottomNav
    ? 'bottom-20 right-4 md:bottom-6 md:right-6'
    : 'bottom-5 right-4 sm:bottom-6 sm:right-6',
);

const desktopPanelPositionClass = computed(() =>
  props.aboveBottomNav ? 'sm:bottom-20 md:bottom-6 sm:right-6' : 'sm:bottom-6 sm:right-6',
);

async function scrollToBottom(): Promise<void> {
  await nextTick();
  const el = messagesContainerRef.value;
  if (el) {
    el.scrollTop = el.scrollHeight;
  }
}

async function focusInput(): Promise<void> {
  await nextTick();
  inputRef.value?.focus();
}

function handleOpen(): void {
  chat.open();
}

function handleClose(): void {
  chat.close();
  void nextTick(() => {
    triggerButtonRef.value?.focus();
  });
}

function handleReset(): void {
  chat.reset();
  draft.value = '';
  void focusInput();
}

async function handleSubmit(): Promise<void> {
  if (!canSend.value) {
    return;
  }
  const text = draft.value;
  draft.value = '';
  const sent = await chat.send(text);
  if (!sent && chat.validationError) {
    draft.value = text;
  }
  void focusInput();
}

async function handleSelectSuggestion(prompt: string): Promise<void> {
  if (chat.isSending) {
    return;
  }
  await chat.send(prompt);
  void focusInput();
}

async function handleRetry(): Promise<void> {
  await chat.retryLast();
  void focusInput();
}

function handleNavigate(): void {
  if (typeof window !== 'undefined' && window.innerWidth < 640) {
    chat.close();
  }
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    void handleSubmit();
  }
}

function handleWindowKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && chat.isOpen) {
    event.preventDefault();
    handleClose();
  }
}

watch(
  () => chat.isOpen,
  (opened) => {
    if (opened) {
      void chat.loadStatus();
      void focusInput();
      void scrollToBottom();
    }
  },
);

watch(
  () => [chat.messages.length, chat.isSending] as const,
  () => {
    if (chat.isOpen) {
      void scrollToBottom();
    }
  },
);

onMounted(() => {
  if (!chat.statusLoaded) {
    void chat.loadStatus();
  }
  window.addEventListener('keydown', handleWindowKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleWindowKeydown);
});
</script>

<template>
  <div class="print:hidden">
    <button
      v-if="!chat.isOpen"
      ref="triggerButtonRef"
      type="button"
      aria-label="Buka chat dengan Sastra"
      :aria-expanded="chat.isOpen"
      :class="[
        'fixed z-40 inline-flex items-center gap-2.5 h-12 px-3.5 sm:px-4 rounded-full bg-primary text-on-primary hover:bg-primary-container shadow-lg border border-primary-container/40 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        floatingButtonPositionClass,
      ]"
      @click="handleOpen"
    >
      <span class="relative inline-flex items-center justify-center">
        <MessageCircle class="w-5 h-5" aria-hidden="true" />
        <span
          :class="[
            'absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-primary',
            chat.available ? 'bg-success-container' : 'bg-surface-dim',
          ]"
          aria-hidden="true"
        />
      </span>
      <span class="hidden sm:inline text-label-lg font-medium">{{ chat.assistantName }}</span>
    </button>

    <section
      v-if="chat.isOpen"
      role="dialog"
      :aria-label="`Chat dengan ${chat.assistantName}`"
      :class="[
        'fixed inset-0 z-50 flex flex-col bg-surface text-on-surface overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0 sm:inset-auto sm:w-[380px] sm:h-[560px] sm:max-h-[calc(100vh-3rem)] sm:rounded-lg sm:border sm:border-outline-variant sm:shadow-xl',
        desktopPanelPositionClass,
      ]"
    >
      <header
        class="bg-surface-container-lowest border-b border-outline-variant/70 px-4 py-3 flex items-center justify-between gap-3 shrink-0"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <span
            class="w-9 h-9 rounded-full bg-primary text-on-primary font-serif text-xl inline-flex items-center justify-center shrink-0 select-none"
            aria-hidden="true"
          >
            S
          </span>
          <div class="min-w-0 flex flex-col">
            <div class="flex items-center gap-2">
              <h2 class="text-title-md text-on-surface truncate leading-tight">
                {{ chat.assistantName }}
              </h2>
              <span
                :class="[
                  'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-label-sm shrink-0',
                  chat.available
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-surface-container-high text-on-surface-variant',
                ]"
              >
                <span
                  :class="[
                    'w-1.5 h-1.5 rounded-full',
                    chat.available ? 'bg-success' : 'bg-outline',
                  ]"
                  aria-hidden="true"
                />
                <span>{{ chat.available ? 'Siap membantu' : 'Sedang sibuk' }}</span>
              </span>
            </div>
            <p class="text-body-sm text-on-surface-variant truncate">
              {{ CHAT_ASSISTANT_TAGLINE }}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label="Mulai percakapan baru"
            title="Mulai percakapan baru"
            :disabled="chat.messages.length === 0 || chat.isSending"
            class="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            @click="handleReset"
          >
            <RotateCcw class="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Tutup chat"
            title="Tutup"
            class="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
            @click="handleClose"
          >
            <X class="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <div
        ref="messagesContainerRef"
        aria-live="polite"
        aria-relevant="additions"
        class="flex-1 overflow-y-auto overflow-x-hidden px-4 py-4 space-y-3 bg-surface"
      >
        <ChatSuggestionChips
          v-if="chat.messages.length === 0"
          :is-member="auth.isMember"
          :disabled="chat.isSending"
          :assistant-name="chat.assistantName"
          @select="handleSelectSuggestion"
        />

        <template v-else>
          <ChatMessageBubble
            v-for="(msg, index) in chat.messages"
            :key="msg.id"
            :message="msg"
            :assistant-name="chat.assistantName"
            :show-retry="index === chat.messages.length - 1 && chat.canRetryLast"
            :is-sending="chat.isSending"
            @retry="handleRetry"
            @navigate="handleNavigate"
          />
        </template>

        <div v-if="chat.isSending" class="flex flex-col items-start gap-1.5">
          <span class="text-label-sm text-on-surface-variant font-medium px-1">
            {{ chat.assistantName }}
          </span>
          <div
            class="inline-flex items-center gap-2 rounded-lg rounded-bl-sm bg-surface-container-lowest border border-outline-variant/60 px-3.5 py-2.5 text-body-sm text-on-surface-variant shadow-xs"
          >
            <Loader2 class="w-4 h-4 animate-spin text-primary shrink-0" aria-hidden="true" />
            <span>Sastra sedang menyiapkan jawaban...</span>
          </div>
        </div>
      </div>

      <div
        v-if="chat.validationError"
        role="alert"
        class="px-4 py-2 bg-error-container/60 text-on-error-container text-body-sm border-t border-error/20 shrink-0"
      >
        {{ chat.validationError }}
      </div>

      <div
        class="bg-surface-container-lowest border-t border-outline-variant/70 px-3 py-2.5 shrink-0"
      >
        <form class="flex items-end gap-2" @submit.prevent="handleSubmit">
          <div class="flex-1 min-w-0 relative">
            <textarea
              ref="inputRef"
              v-model="draft"
              rows="1"
              :maxlength="CHAT_LIMITS.MAX_MESSAGE_CHARS"
              placeholder="Tulis pertanyaan untuk Sastra..."
              aria-label="Tulis pesan untuk Sastra"
              class="w-full resize-none rounded-md border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface placeholder:text-on-surface-variant/65 focus:border-primary focus:outline-none max-h-28 overflow-y-auto"
              @keydown="handleKeydown"
              @input="chat.clearValidationError()"
            />
            <span
              v-if="showCharCount"
              class="block text-right text-label-sm text-on-surface-variant tabular mt-0.5"
            >
              {{ draft.length }}/{{ CHAT_LIMITS.MAX_MESSAGE_CHARS }}
            </span>
          </div>

          <button
            type="submit"
            aria-label="Kirim pesan"
            :disabled="!canSend"
            class="inline-flex items-center justify-center w-10 h-10 rounded-md bg-primary text-on-primary hover:bg-primary-container transition-colors shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Loader2 v-if="chat.isSending" class="w-4 h-4 animate-spin" aria-hidden="true" />
            <Send v-else class="w-4 h-4" aria-hidden="true" />
          </button>
        </form>

        <p class="mt-2 text-label-sm text-on-surface-variant/85 text-center leading-snug">
          Sastra menjawab berdasarkan data perpustakaan. Untuk kepastian, hubungi petugas.
        </p>
      </div>
    </section>
  </div>
</template>
