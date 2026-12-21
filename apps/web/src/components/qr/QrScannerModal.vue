<script setup lang="ts">
import { isValidQrCode } from '@perpus/shared';
import { Html5Qrcode, type CameraDevice } from 'html5-qrcode';
import { CameraOff } from 'lucide-vue-next';
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseModal from '@/components/ui/BaseModal.vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';

const props = withDefaults(
  defineProps<{
    open: boolean;
    title?: string;
    continuous?: boolean;
  }>(),
  {
    title: 'Pindai Kode QR dengan Kamera',
    continuous: false,
  },
);

const emit = defineEmits<{
  detected: [code: string];
  close: [];
}>();

const readerElementId = `qr-reader-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
const cameras = ref<CameraDevice[]>([]);
const selectedCameraId = ref('');
const cameraError = ref<string | null>(null);
const starting = ref(false);
const flashSuccess = ref(false);

let scanner: Html5Qrcode | null = null;
let lastCode = '';
let lastScanAt = 0;

function playBeep(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return;
    }
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    window.setTimeout(() => {
      osc.stop();
      void ctx.close();
    }, 120);
  } catch {
    // Abaikan bila browser memblokir AudioContext
  }
}

async function stopAndClearScanner(): Promise<void> {
  if (!scanner) {
    return;
  }
  const active = scanner;
  scanner = null;
  try {
    if (active.isScanning) {
      await active.stop();
    }
  } catch {
    // Abaikan bila stream sudah berhenti
  }
  try {
    active.clear();
  } catch {
    // Abaikan bila node DOM sudah dilepas
  }
}

function handleDecoded(decodedText: string): void {
  // PENTING: Hanya trim spasi, JANGAN ubah huruf besar/kecil kode QR
  const code = decodedText.trim();
  if (!isValidQrCode(code)) {
    return;
  }

  const nowMs = Date.now();
  if (code === lastCode && nowMs - lastScanAt < 1500) {
    return;
  }

  lastCode = code;
  lastScanAt = nowMs;
  playBeep();
  flashSuccess.value = true;
  window.setTimeout(() => {
    flashSuccess.value = false;
  }, 300);

  emit('detected', code);
  if (!props.continuous) {
    emit('close');
  }
}

async function startCamera(cameraId: string): Promise<void> {
  if (!cameraId) {
    return;
  }
  starting.value = true;
  cameraError.value = null;
  await stopAndClearScanner();
  await nextTick();

  try {
    scanner = new Html5Qrcode(readerElementId);
    await scanner.start(
      cameraId,
      {
        fps: 10,
        qrbox: { width: 240, height: 240 },
      },
      (decoded) => {
        handleDecoded(decoded);
      },
      () => {
        // Frame tanpa QR diabaikan
      },
    );
  } catch {
    cameraError.value =
      'Kamera tidak dapat diakses. Izinkan akses kamera pada browser atau gunakan input manual.';
  } finally {
    starting.value = false;
  }
}

async function initializeCameras(): Promise<void> {
  starting.value = true;
  cameraError.value = null;
  lastCode = '';
  lastScanAt = 0;

  try {
    const devices = await Html5Qrcode.getCameras();
    if (!devices || devices.length === 0) {
      cameraError.value =
        'Tidak ditemukan perangkat kamera. Gunakan pemindai USB HID atau input manual.';
      starting.value = false;
      return;
    }
    cameras.value = devices;
    const preferred =
      devices.find((d) => /back|belakang|environment|rear/i.test(d.label)) ?? devices[0];
    if (preferred) {
      selectedCameraId.value = preferred.id;
      await startCamera(preferred.id);
    }
  } catch {
    cameraError.value =
      'Kamera tidak dapat diakses. Izinkan akses kamera atau gunakan input manual.';
    starting.value = false;
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      await nextTick();
      await initializeCameras();
    } else {
      await stopAndClearScanner();
    }
  },
);

async function onChangeCamera(nextId: string): Promise<void> {
  selectedCameraId.value = nextId;
  await startCamera(nextId);
}

onBeforeUnmount(() => {
  void stopAndClearScanner();
});
</script>

<template>
  <BaseModal
    :open="props.open"
    :title="props.title"
    max-width-class="max-w-md"
    @close="emit('close')"
  >
    <div class="flex flex-col gap-4">
      <div v-if="cameras.length > 1">
        <label class="text-label-md text-on-surface block mb-1">Pilih Kamera</label>
        <BaseSelect
          :model-value="selectedCameraId"
          :options="
            cameras.map((cam, idx) => ({
              value: cam.id,
              label: cam.label || `Kamera ${String(idx + 1)}`,
            }))
          "
          @update:model-value="onChangeCamera"
        />
      </div>

      <div
        v-if="cameraError"
        role="alert"
        class="bg-error-container/50 border border-error/40 rounded p-6 text-center flex flex-col items-center gap-3"
      >
        <CameraOff class="w-8 h-8 text-error" aria-hidden="true" />
        <p class="text-body-md text-on-surface">{{ cameraError }}</p>
      </div>

      <div
        v-else
        :class="[
          'rounded overflow-hidden border-2 transition-colors bg-inverse-surface min-h-[280px] relative flex items-center justify-center',
          flashSuccess ? 'border-success ring-4 ring-success/30' : 'border-outline-variant',
        ]"
      >
        <div :id="readerElementId" class="w-full" />
        <p
          v-if="starting"
          class="absolute inset-0 flex items-center justify-center text-body-sm text-inverse-on-surface bg-inverse-surface/80"
        >
          Menyiapkan kamera...
        </p>
      </div>

      <p class="text-body-sm text-on-surface-variant text-center">
        {{
          props.continuous
            ? 'Mode beruntun aktif: arahkan beberapa label QR buku satu per satu.'
            : 'Arahkan kode QR 5 karakter ke dalam kotak pemindai.'
        }}
      </p>
    </div>

    <template #footer>
      <BaseButton variant="secondary" @click="emit('close')">Tutup kamera</BaseButton>
    </template>
  </BaseModal>
</template>
