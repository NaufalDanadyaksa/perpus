<script setup lang="ts">
import { ImagePlus, Trash2 } from 'lucide-vue-next';
import { onBeforeUnmount, ref, watch } from 'vue';
import BaseButton from '@/components/ui/BaseButton.vue';

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXT = /\.(jpe?g|png|webp)$/i;

const props = defineProps<{
  existingCoverUrl: string | null;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  'update:file': [file: File | null];
  'remove-existing': [];
}>();

const fileInputRef = ref<HTMLInputElement | null>(null);
const previewUrl = ref<string | null>(null);
const localError = ref<string | null>(null);
const isDragging = ref(false);
const existingRemoved = ref(false);

function revokePreview(): void {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value);
    previewUrl.value = null;
  }
}

function handleFile(file: File | undefined): void {
  localError.value = null;
  if (!file) {
    return;
  }
  if (!ALLOWED_TYPES.has(file.type) && !ALLOWED_EXT.test(file.name)) {
    localError.value = 'Format file harus JPG, PNG, atau WebP.';
    return;
  }
  if (file.size > MAX_BYTES) {
    localError.value = 'Ukuran file melebihi batas maksimal 2 MB.';
    return;
  }

  revokePreview();
  previewUrl.value = URL.createObjectURL(file);
  existingRemoved.value = false;
  emit('update:file', file);
}

function onInputChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  handleFile(input.files?.[0]);
  input.value = '';
}

function onDrop(event: DragEvent): void {
  isDragging.value = false;
  if (props.disabled) {
    return;
  }
  handleFile(event.dataTransfer?.files?.[0]);
}

function clearCover(): void {
  localError.value = null;
  if (previewUrl.value) {
    revokePreview();
    emit('update:file', null);
    return;
  }
  if (props.existingCoverUrl && !existingRemoved.value) {
    existingRemoved.value = true;
    emit('remove-existing');
  }
}

watch(
  () => props.existingCoverUrl,
  () => {
    existingRemoved.value = false;
  },
);

onBeforeUnmount(() => {
  revokePreview();
});
</script>

<template>
  <div class="flex flex-col gap-2">
    <span class="text-label-md text-on-surface">Sampul Buku (JPG/PNG/WebP, maks. 2 MB)</span>

    <div
      :class="[
        'rounded border-2 border-dashed p-4 flex flex-col sm:flex-row items-center gap-4 transition-colors',
        isDragging
          ? 'border-primary bg-surface-variant/30'
          : 'border-outline-variant bg-surface-container-low',
      ]"
      @dragover.prevent="isDragging = true"
      @dragleave.prevent="isDragging = false"
      @drop.prevent="onDrop"
    >
      <div
        class="w-24 aspect-[2/3] rounded-sm bg-surface-container border border-outline-variant/40 overflow-hidden shrink-0 flex items-center justify-center"
      >
        <img
          v-if="previewUrl || (props.existingCoverUrl && !existingRemoved)"
          :src="previewUrl ?? props.existingCoverUrl ?? ''"
          alt="Pratinjau sampul buku"
          class="w-full h-full object-cover"
        />
        <ImagePlus v-else class="w-7 h-7 text-on-surface-variant/60" aria-hidden="true" />
      </div>

      <div class="flex-1 flex flex-col gap-2 text-center sm:text-left">
        <p class="text-body-sm text-on-surface-variant">
          Tarik gambar ke sini atau pilih file sampul dari perangkat Anda.
        </p>
        <div class="flex flex-wrap items-center justify-center sm:justify-start gap-2">
          <input
            ref="fileInputRef"
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            class="hidden"
            :disabled="props.disabled"
            @change="onInputChange"
          />
          <BaseButton
            variant="secondary"
            size="sm"
            :disabled="props.disabled"
            @click="fileInputRef?.click()"
          >
            <template #icon>
              <ImagePlus class="w-4 h-4" aria-hidden="true" />
            </template>
            Pilih gambar
          </BaseButton>
          <BaseButton
            v-if="previewUrl || (props.existingCoverUrl && !existingRemoved)"
            variant="ghost"
            size="sm"
            :disabled="props.disabled"
            @click="clearCover"
          >
            <template #icon>
              <Trash2 class="w-4 h-4" aria-hidden="true" />
            </template>
            Hapus sampul
          </BaseButton>
        </div>
      </div>
    </div>

    <p v-if="localError" role="alert" class="text-body-sm text-error">
      {{ localError }}
    </p>
  </div>
</template>
