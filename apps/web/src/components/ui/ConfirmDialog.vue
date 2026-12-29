<script setup lang="ts">
import BaseButton from './BaseButton.vue';
import BaseModal from './BaseModal.vue';

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
    loading?: boolean;
  }>(),
  {
    confirmLabel: 'Konfirmasi',
    cancelLabel: 'Batal',
    danger: false,
    loading: false,
  },
);

const emit = defineEmits<{
  confirm: [];
  close: [];
}>();
</script>

<template>
  <BaseModal
    :open="props.open"
    :title="props.title"
    max-width-class="max-w-md"
    @close="emit('close')"
  >
    <p class="text-body-md text-on-surface-variant leading-relaxed">
      {{ props.message }}
    </p>
    <slot />
    <template #footer>
      <BaseButton variant="secondary" :disabled="props.loading" @click="emit('close')">
        {{ props.cancelLabel }}
      </BaseButton>
      <BaseButton
        :variant="props.danger ? 'danger' : 'primary'"
        :loading="props.loading"
        @click="emit('confirm')"
      >
        {{ props.confirmLabel }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
