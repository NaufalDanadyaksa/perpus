<script setup lang="ts">
import { computed, ref, watch } from 'vue';

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'w-6 h-6 text-[11px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-base',
  lg: 'w-12 h-12 text-xl',
  xl: 'w-20 h-20 text-3xl',
};

const props = withDefaults(
  defineProps<{
    src?: string | null;
    name: string;
    size?: AvatarSize;
  }>(),
  {
    src: null,
    size: 'md',
  },
);

const imageFailed = ref(false);

const initials = computed(() => {
  const parts = props.name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0)
    .slice(0, 2);
  const letters = parts.map((part) => part.charAt(0).toUpperCase()).join('');
  return letters || 'P';
});

const showImage = computed(() => Boolean(props.src && !imageFailed.value));

watch(
  () => props.src,
  () => {
    imageFailed.value = false;
  },
);
</script>

<template>
  <span
    :class="[
      'rounded-full overflow-hidden shrink-0 inline-flex items-center justify-center bg-surface-variant text-primary font-serif border border-outline-variant/50 select-none',
      SIZE_CLASSES[props.size],
    ]"
  >
    <img
      v-if="showImage"
      :src="props.src ?? ''"
      :alt="`Foto profil ${props.name}`"
      class="w-full h-full object-cover"
      @error="imageFailed = true"
    />
    <span v-else aria-hidden="true">{{ initials }}</span>
  </span>
</template>
