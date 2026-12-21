<script setup lang="ts">
import {
  CHAT_ASSISTANT_NAME,
  CHAT_GREETING,
  CHAT_SUGGESTIONS_GUEST,
  CHAT_SUGGESTIONS_MEMBER,
} from '@perpus/shared';
import { ArrowRight } from 'lucide-vue-next';
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    isMember: boolean;
    disabled?: boolean;
    assistantName?: string;
  }>(),
  {
    disabled: false,
    assistantName: CHAT_ASSISTANT_NAME,
  },
);

const emit = defineEmits<{
  select: [prompt: string];
}>();

const suggestions = computed(() =>
  props.isMember ? CHAT_SUGGESTIONS_MEMBER : CHAT_SUGGESTIONS_GUEST,
);
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col gap-1.5 items-start">
      <span class="text-label-sm text-on-surface-variant font-medium px-1">
        {{ props.assistantName }}
      </span>
      <div
        class="rounded-lg rounded-bl-sm bg-surface-container-lowest border border-outline-variant/60 px-3.5 py-3 text-body-md text-on-surface shadow-xs"
      >
        <p class="whitespace-pre-line break-words">{{ CHAT_GREETING }}</p>
      </div>
    </div>

    <div class="flex flex-col gap-2">
      <p class="text-label-sm text-on-surface-variant uppercase tracking-wider px-1">
        Pertanyaan cepat
      </p>
      <div class="flex flex-col gap-1.5">
        <button
          v-for="item in suggestions"
          :key="item"
          type="button"
          :disabled="props.disabled"
          class="group flex items-center justify-between gap-2.5 text-left text-body-sm text-on-surface bg-surface-container-lowest hover:bg-surface-container-low border border-outline-variant/70 hover:border-primary/50 rounded-md px-3 py-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          @click="emit('select', item)"
        >
          <span class="break-words">{{ item }}</span>
          <ArrowRight
            class="w-3.5 h-3.5 text-primary/80 group-hover:text-primary shrink-0 transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </button>
      </div>
    </div>
  </div>
</template>
