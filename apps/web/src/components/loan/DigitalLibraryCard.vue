<script setup lang="ts">
import type { MemberCardDto } from '@perpus/shared';
import { toPng } from 'html-to-image';
import { Download, Library } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import QrCodeText from '@/components/qr/QrCodeText.vue';
import QrImage from '@/components/qr/QrImage.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import DateText from '@/components/ui/DateText.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import { useToastStore } from '@/stores/toast';

const props = withDefaults(
  defineProps<{
    card: MemberCardDto;
    showDownload?: boolean;
  }>(),
  {
    showDownload: true,
  },
);

const toast = useToastStore();
const cardRef = ref<HTMLElement | null>(null);
const downloading = ref(false);

const initials = computed(() => {
  const parts = props.card.name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p.charAt(0).toUpperCase()).join('') || 'M';
});

async function handleDownloadPng(): Promise<void> {
  if (!cardRef.value) {
    return;
  }
  downloading.value = true;
  try {
    const dataUrl = await toPng(cardRef.value, {
      pixelRatio: 3,
      backgroundColor: '#FFFFFF',
    });
    const safeName = props.card.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const anchor = document.createElement('a');
    anchor.href = dataUrl;
    anchor.download = `kartu-perpus-${safeName || 'member'}.png`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } catch {
    toast.error('Gagal mengunduh kartu', 'Coba ulangi beberapa saat lagi.');
  } finally {
    downloading.value = false;
  }
}
</script>

<template>
  <div class="w-full max-w-[420px] mx-auto flex flex-col gap-4">
    <article
      ref="cardRef"
      class="bg-surface-container-lowest rounded-md border border-outline-variant overflow-hidden"
    >
      <!-- Top Stamp Header -->
      <header class="bg-primary text-on-primary px-6 py-4 flex items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 min-w-0">
          <Library class="w-5 h-5 shrink-0" aria-hidden="true" />
          <div class="min-w-0">
            <p class="font-serif text-xl leading-tight truncate">{{ props.card.libraryName }}</p>
            <p class="text-label-sm uppercase tracking-widest text-on-primary-container">
              Kartu Anggota Digital
            </p>
          </div>
        </div>
        <StatusBadge kind="user" :value="props.card.status" />
      </header>

      <!-- Member Identity -->
      <div class="px-6 pt-5 pb-4 flex items-center gap-3.5 border-b border-outline-variant/50">
        <div
          class="w-12 h-12 rounded-full bg-surface-variant text-primary font-serif text-2xl flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          {{ initials }}
        </div>
        <div class="min-w-0">
          <h2 class="text-title-lg text-on-surface truncate">{{ props.card.name }}</h2>
          <p class="text-body-sm text-on-surface-variant truncate">{{ props.card.email }}</p>
        </div>
      </div>

      <!-- High-contrast Scannable QR -->
      <div class="px-6 py-6 flex flex-col items-center gap-3 bg-surface-container-lowest">
        <QrImage :code="props.card.memberQrCode" :size="240" />
        <div class="text-center">
          <p class="text-label-sm uppercase tracking-wider text-on-surface-variant">
            Kode QR Anggota (Case-Sensitive)
          </p>
          <QrCodeText :code="props.card.memberQrCode" size="xl" class="mt-1" />
        </div>
      </div>

      <!-- Card Footer Metadata -->
      <footer
        class="px-6 py-3.5 bg-surface-container-low border-t border-outline-variant/60 flex items-center justify-between gap-3 text-body-sm"
      >
        <div>
          <span class="text-on-surface-variant block text-label-sm">Bergabung sejak</span>
          <DateText :value="props.card.joinedAt" class="text-on-surface font-medium" />
        </div>
        <div class="text-right tabular">
          <span class="text-on-surface-variant block text-label-sm">Kuota pinjaman</span>
          <span class="text-on-surface font-semibold">
            {{ props.card.activeLoansCount }} dari {{ props.card.maxBooksPerMember }} buku
          </span>
        </div>
      </footer>
    </article>

    <BaseButton
      v-if="props.showDownload"
      variant="secondary"
      full-width
      :loading="downloading"
      @click="handleDownloadPng"
    >
      <template #icon>
        <Download class="w-4 h-4" aria-hidden="true" />
      </template>
      Unduh kartu (PNG)
    </BaseButton>
  </div>
</template>
