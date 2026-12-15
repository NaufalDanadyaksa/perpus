<script setup lang="ts">
import { isValidQrCode } from '@perpus/shared';
import { Camera, CornerDownLeft, QrCode } from 'lucide-vue-next';
import { nextTick, onMounted, ref, useId } from 'vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import QrScannerModal from './QrScannerModal.vue';

const props = withDefaults(
  defineProps<{
    label: string;
    placeholder?: string;
    hint?: string;
    disabled?: boolean;
    autofocus?: boolean;
    continuousCamera?: boolean;
    enableCamera?: boolean;
  }>(),
  {
    placeholder: 'aB12c',
    hint: 'Pindai USB scanner atau ketik 5 karakter (peka huruf besar-kecil) lalu tekan Enter',
    disabled: false,
    autofocus: true,
    continuousCamera: false,
    enableCamera: true,
  },
);

const emit = defineEmits<{
  submit: [code: string];
}>();

const inputId = `qr-scan-${useId()}`;
const rawValue = ref('');
const inlineError = ref<string | null>(null);
const cameraModalOpen = ref(false);
const inputEl = ref<HTMLInputElement | null>(null);

function focus(): void {
  if (!props.disabled) {
    inputEl.value?.focus();
  }
}

function submitValue(candidate: string): void {
  // PENTING: Hanya trim spasi tepi, DILARANG memanggil toUpperCase/toLowerCase
  const code = candidate.trim();
  if (!isValidQrCode(code)) {
    inlineError.value = 'Kode QR harus 5 karakter (A–Z, a–z, 0–9)';
    return;
  }
  inlineError.value = null;
  rawValue.value = '';
  emit('submit', code);
  void nextTick(() => {
    focus();
  });
}

function handleEnter(): void {
  if (props.disabled) {
    return;
  }
  submitValue(rawValue.value);
}

function handleCameraDetected(code: string): void {
  submitValue(code);
}

function handleCameraClose(): void {
  cameraModalOpen.value = false;
  void nextTick(() => {
    focus();
  });
}

onMounted(() => {
  if (props.autofocus && !props.disabled) {
    focus();
  }
});

defineExpose({ focus, inputEl });
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <label :for="inputId" class="text-label-md text-on-surface flex items-center gap-1.5">
      <QrCode class="w-4 h-4 text-primary" aria-hidden="true" />
      <span>{{ props.label }}</span>
    </label>

    <div class="flex items-stretch gap-2">
      <div class="relative flex-1 flex items-center">
        <input
          :id="inputId"
          ref="inputEl"
          v-model="rawValue"
          type="text"
          inputmode="text"
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          maxlength="5"
          :disabled="props.disabled"
          :placeholder="props.placeholder"
          :aria-invalid="Boolean(inlineError) || undefined"
          :class="[
            'w-full px-4 py-2.5 pr-12 rounded border font-mono text-2xl tracking-[0.28em] placeholder:tracking-[0.18em] placeholder:text-on-surface-variant/45 focus:outline-none transition-colors',
            inlineError
              ? 'border-error focus:border-error focus:ring-1 focus:ring-error'
              : 'border-outline-variant focus:border-primary focus:ring-1 focus:ring-primary',
            props.disabled
              ? 'bg-surface-container text-on-surface-variant cursor-not-allowed'
              : 'bg-surface-container-lowest text-on-surface',
          ]"
          @input="inlineError = null"
          @keydown.enter.prevent="handleEnter"
        />

        <button
          type="button"
          :disabled="props.disabled"
          aria-label="Kirim kode QR"
          class="absolute right-2.5 p-1.5 rounded-sm text-on-surface-variant hover:text-primary disabled:opacity-40 cursor-pointer"
          @click="handleEnter"
        >
          <CornerDownLeft class="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <BaseButton
        v-if="props.enableCamera"
        variant="secondary"
        :disabled="props.disabled"
        aria-label="Buka pemindai kamera"
        @click="cameraModalOpen = true"
      >
        <template #icon>
          <Camera class="w-4 h-4" aria-hidden="true" />
        </template>
        <span class="hidden sm:inline">Kamera</span>
      </BaseButton>
    </div>

    <p v-if="inlineError" role="alert" class="text-body-sm text-error">
      {{ inlineError }}
    </p>
    <p v-else class="text-body-sm text-on-surface-variant">
      {{ props.hint }}
    </p>

    <QrScannerModal
      v-if="props.enableCamera"
      :open="cameraModalOpen"
      :title="props.label"
      :continuous="props.continuousCamera"
      @detected="handleCameraDetected"
      @close="handleCameraClose"
    />
  </div>
</template>
