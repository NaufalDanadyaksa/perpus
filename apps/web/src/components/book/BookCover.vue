<script setup lang="ts">
import { BookOpen } from 'lucide-vue-next';
import { ref, watch } from 'vue';

const props = withDefaults(
  defineProps<{
    src: string | null | undefined;
    alt: string;
    sizeClass?: string;
  }>(),
  {
    sizeClass: 'aspect-[2/3] w-full',
  },
);

const imageFailed = ref(false);

watch(
  () => props.src,
  () => {
    imageFailed.value = false;
  },
);
</script>

<template>
  <div
    :class="[
      'bg-surface-container overflow-hidden rounded-sm relative flex items-center justify-center border border-outline-variant/30',
      props.sizeClass,
    ]"
  >
    <img
      v-if="props.src && !imageFailed"
      :src="props.src"
      :alt="props.alt"
      loading="lazy"
      class="w-full h-full object-cover"
      @error="imageFailed = true"
    />
    <div
      v-else
      class="w-full h-full flex flex-col items-center justify-center gap-2 p-3 text-on-surface-variant/75 text-center"
    >
      <BookOpen class="w-8 h-8" aria-hidden="true" />
      <span class="text-label-sm line-clamp-2 px-1">{{ props.alt }}</span>
    </div>
  </div>
</template>
