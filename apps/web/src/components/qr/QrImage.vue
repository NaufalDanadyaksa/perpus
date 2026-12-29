<script setup lang="ts">
import QRCode from 'qrcode';
import { ref, watch } from 'vue';

const props = withDefaults(
  defineProps<{
    code: string;
    size?: number;
    compact?: boolean;
  }>(),
  {
    size: 240,
    compact: false,
  },
);

const emit = defineEmits<{
  ready: [];
  error: [];
}>();

const dataUrl = ref<string>('');
const failed = ref(false);

async function renderQr(rawCode: string): Promise<void> {
  if (!rawCode) {
    dataUrl.value = '';
    return;
  }
  failed.value = false;
  try {
    // PENTING: Render string kode QR persis tanpa transformasi huruf besar/kecil
    dataUrl.value = await QRCode.toDataURL(rawCode, {
      errorCorrectionLevel: 'M',
      margin: props.compact ? 1 : 2,
      width: props.size,
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    });
    emit('ready');
  } catch {
    failed.value = true;
    emit('error');
  }
}

watch(
  () => [props.code, props.size, props.compact],
  () => {
    void renderQr(props.code);
  },
  { immediate: true },
);
</script>

<template>
  <div
    :class="[
      'inline-flex items-center justify-center bg-[#FFFFFF]',
      props.compact ? 'p-0.5' : 'p-2 rounded-sm border border-outline-variant/40',
    ]"
  >
    <img
      v-if="dataUrl && !failed"
      :src="dataUrl"
      :width="props.size"
      :height="props.size"
      :alt="`Kode QR ${props.code}`"
      class="block select-none"
    />
    <span v-else-if="failed" class="text-body-sm text-error px-3 py-6"> Gagal memuat QR </span>
    <div
      v-else
      :style="{ width: `${String(props.size)}px`, height: `${String(props.size)}px` }"
      class="bg-surface-container animate-pulse"
    />
  </div>
</template>
