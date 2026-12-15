<script setup lang="ts">
import { Star } from 'lucide-vue-next';

const props = withDefaults(
  defineProps<{
    modelValue: number;
    interactive?: boolean;
    size?: 'sm' | 'md' | 'lg';
    showValue?: boolean;
    count?: number;
  }>(),
  {
    interactive: false,
    size: 'md',
    showValue: false,
  },
);

const emit = defineEmits<{
  'update:modelValue': [rating: number];
}>();

const SIZE_MAP = {
  sm: 'w-3.5 h-3.5',
  md: 'w-4 h-4',
  lg: 'w-6 h-6',
} as const;

function selectStar(n: number): void {
  if (!props.interactive) {
    return;
  }
  emit('update:modelValue', n);
}
</script>

<template>
  <div
    :role="props.interactive ? 'radiogroup' : undefined"
    :aria-label="props.interactive ? 'Pilih rating bintang' : undefined"
    class="inline-flex items-center gap-1"
  >
    <template v-if="props.interactive">
      <button
        v-for="n in 5"
        :key="n"
        type="button"
        role="radio"
        :aria-checked="props.modelValue === n"
        :aria-label="`${String(n)} bintang`"
        class="p-0.5 rounded-sm focus-visible:outline-2 focus-visible:outline-primary cursor-pointer"
        @click="selectStar(n)"
      >
        <Star
          :class="[
            SIZE_MAP[props.size],
            n <= Math.round(props.modelValue)
              ? 'fill-warning text-warning'
              : 'text-outline-variant',
          ]"
          aria-hidden="true"
        />
      </button>
    </template>

    <template v-else>
      <Star
        v-for="n in 5"
        :key="n"
        :class="[
          SIZE_MAP[props.size],
          n <= Math.round(props.modelValue)
            ? 'fill-warning text-warning'
            : 'text-outline-variant',
        ]"
        aria-hidden="true"
      />
      <span v-if="props.showValue" class="text-label-md text-on-surface tabular ml-0.5">
        {{ props.modelValue > 0 ? props.modelValue.toFixed(1) : '—' }}
      </span>
      <span v-if="props.count !== undefined" class="text-body-sm text-on-surface-variant tabular">
        ({{ props.count }})
      </span>
    </template>
  </div>
</template>
