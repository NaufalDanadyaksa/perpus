<script setup lang="ts">
import { Download, Search } from 'lucide-vue-next';
import { ref } from 'vue';
import QrCodeText from '@/components/qr/QrCodeText.vue';
import QrImage from '@/components/qr/QrImage.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import FormField from '@/components/ui/FormField.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';

const sampleSearch = ref('');
const sampleQr = ref('0O1lI');
</script>

<template>
  <div class="flex flex-col gap-10">
    <header class="flex flex-col gap-2">
      <p class="text-label-md uppercase tracking-wider text-primary">Stitch MCP · Pustaka Aksara</p>
      <h1 class="text-display-md text-on-surface">Design System Styleguide</h1>
      <p class="text-body-lg text-on-surface-variant max-w-2xl">
        Halaman verifikasi internal palet krem hangat, terakota arsip, tipografi Instrument Serif +
        Instrument Sans, dan keterbacaan QR monospaced JetBrains Mono.
      </p>
    </header>

    <section
      class="bg-surface-container-lowest p-6 rounded border border-outline-variant/40 flex flex-col gap-4"
    >
      <h2 class="text-headline-sm text-on-surface">
        Keterbacaan Kode QR 5 Karakter (Case-Sensitive)
      </h2>
      <div class="flex flex-wrap items-center gap-6">
        <QrImage code="0O1lI" :size="140" />
        <div class="flex flex-col gap-2">
          <p class="text-body-sm text-on-surface-variant">
            Uji disambiguasi karakter nol, huruf O besar, angka satu, huruf l kecil, dan I besar:
          </p>
          <QrCodeText code="0O1lI" size="xl" />
          <QrCodeText code="aB12c" size="lg" />
        </div>
      </div>
    </section>

    <section
      class="bg-surface-container-lowest p-6 rounded border border-outline-variant/40 flex flex-col gap-4"
    >
      <h2 class="text-headline-sm text-on-surface">Tombol &amp; Badge Kanonik</h2>
      <div class="flex flex-wrap items-center gap-3">
        <BaseButton variant="primary">Cari Katalog</BaseButton>
        <BaseButton variant="secondary">Lihat Detail</BaseButton>
        <BaseButton variant="ghost">Reset Filter</BaseButton>
        <BaseButton variant="danger">Hapus</BaseButton>
        <BaseButton variant="primary" disabled>Stok Habis</BaseButton>
        <BaseButton variant="primary">
          <template #icon>
            <Download class="w-4 h-4" aria-hidden="true" />
          </template>
          Ekspor CSV
        </BaseButton>
      </div>
      <div class="flex flex-wrap items-center gap-3 pt-2">
        <StatusBadge kind="copy" value="AVAILABLE" />
        <StatusBadge kind="copy" value="BORROWED" />
        <StatusBadge kind="copy" value="DAMAGED" />
        <StatusBadge kind="copy" value="LOST" />
        <StatusBadge kind="loan" value="BORROWED" :overdue="true" :overdue-days="3" />
        <StatusBadge kind="fine" value="UNPAID" />
        <StatusBadge kind="fine" value="PAID" />
        <StatusBadge kind="user" value="ACTIVE" />
        <StatusBadge kind="user" value="SUSPENDED" />
      </div>
    </section>

    <section
      class="bg-surface-container-lowest p-6 rounded border border-outline-variant/40 grid grid-cols-1 md:grid-cols-2 gap-6"
    >
      <FormField label="Cari Katalog Buku" hint="Masukkan judul, penulis, atau ISBN">
        <template #default="{ id, describedBy }">
          <BaseInput
            :id="id"
            v-model="sampleSearch"
            :described-by="describedBy"
            has-leading-icon
            placeholder="Cari judul buku, penulis, ISBN..."
          >
            <template #leading>
              <Search class="w-4 h-4" aria-hidden="true" />
            </template>
          </BaseInput>
        </template>
      </FormField>

      <FormField label="Kode QR Eksemplar" hint="5 karakter alfanumerik peka huruf besar-kecil">
        <template #default="{ id, describedBy }">
          <BaseInput
            :id="id"
            v-model="sampleQr"
            :described-by="describedBy"
            mono
            :maxlength="5"
            placeholder="Contoh: aB12c"
          />
        </template>
      </FormField>
    </section>
  </div>
</template>
