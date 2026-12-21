<script setup lang="ts">
import { CHAT_ASSISTANT_NAME } from '@perpus/shared';
import { ArrowUpRight, RefreshCw } from 'lucide-vue-next';
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import type { UiChatMessage } from '@/stores/chatAssistant';
import ChatBookCard from './ChatBookCard.vue';

const props = withDefaults(
  defineProps<{
    message: UiChatMessage;
    assistantName?: string;
    showRetry?: boolean;
    isSending?: boolean;
  }>(),
  {
    assistantName: CHAT_ASSISTANT_NAME,
    showRetry: false,
    isSending: false,
  },
);

const emit = defineEmits<{
  retry: [];
  navigate: [];
}>();

const isUser = computed(() => props.message.role === 'user');
const isBusy = computed(
  () => props.message.role === 'assistant' && props.message.status === 'busy',
);

const safeLinks = computed(() =>
  props.message.links.filter((link) => link.to.startsWith('/') && !link.to.startsWith('//')),
);
</script>

<template>
  <div :class="['flex flex-col gap-1.5', isUser ? 'items-end' : 'items-start']">
    <span v-if="!isUser" class="text-label-sm text-on-surface-variant font-medium px-1">
      {{ props.assistantName }}
    </span>

    <div
      :class="[
        'rounded-lg px-3.5 py-2.5 max-w-[90%] text-body-md',
        isUser
          ? 'bg-primary text-on-primary rounded-br-sm'
          : isBusy
            ? 'bg-surface-container text-on-surface border border-outline-variant/70 rounded-bl-sm'
            : 'bg-surface-container-lowest text-on-surface border border-outline-variant/60 rounded-bl-sm shadow-xs',
      ]"
    >
      <p class="whitespace-pre-line break-words">{{ props.message.content }}</p>

      <div v-if="isBusy && props.showRetry" class="mt-2.5 pt-2 border-t border-outline-variant/50">
        <button
          type="button"
          :disabled="props.isSending"
          class="inline-flex items-center gap-1.5 text-label-md font-medium text-primary hover:text-primary-container transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          @click="emit('retry')"
        >
          <RefreshCw class="w-3.5 h-3.5" aria-hidden="true" />
          <span>Coba lagi</span>
        </button>
      </div>
    </div>

    <div
      v-if="!isUser && !isBusy && props.message.books.length > 0"
      class="flex flex-col gap-2 w-full max-w-[95%]"
    >
      <ChatBookCard
        v-for="book in props.message.books"
        :key="book.id"
        :book="book"
        @navigate="emit('navigate')"
      />
    </div>

    <div
      v-if="!isUser && !isBusy && safeLinks.length > 0"
      class="flex flex-wrap items-center gap-1.5 max-w-[95%]"
    >
      <RouterLink
        v-for="link in safeLinks"
        :key="link.to"
        :to="link.to"
        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-outline-variant/80 bg-surface-container-low text-label-md text-primary hover:bg-surface-variant/60 transition-colors"
        @click="emit('navigate')"
      >
        <span>{{ link.label }}</span>
        <ArrowUpRight class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      </RouterLink>
    </div>
  </div>
</template>
