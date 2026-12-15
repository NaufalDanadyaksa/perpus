<script setup lang="ts">
import {
  BookOpenCheck,
  CheckCircle2,
  CircleAlert,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-vue-next';
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import BookCover from '@/components/book/BookCover.vue';
import BookCopyPicker from '@/components/qr/BookCopyPicker.vue';
import MemberAutocomplete from '@/components/qr/MemberAutocomplete.vue';
import QrCodeText from '@/components/qr/QrCodeText.vue';
import QrScanInput from '@/components/qr/QrScanInput.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import DateText from '@/components/ui/DateText.vue';
import MoneyText from '@/components/ui/MoneyText.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import { useCounterBorrowStore } from '@/stores/counterBorrow';
import { todayJakarta } from '@/utils/date-display';

const store = useCounterBorrowStore();

const memberScanRef = ref<InstanceType<typeof QrScanInput> | null>(null);
const bookScanRef = ref<InstanceType<typeof QrScanInput> | null>(null);

const showManualMember = ref(false);
const showManualBook = ref(false);
const resetConfirmOpen = ref(false);

const pendingReplaceName = ref<string | null>(null);
let replaceResolver: ((confirmed: boolean) => void) | null = null;

const todayStr = todayJakarta();

const canScanBooks = computed(
  () => Boolean(store.memberLookup && store.memberLookup.eligibility.canBorrow),
);

function askReplaceMember(newName: string): Promise<boolean> {
  pendingReplaceName.value = newName;
  return new Promise((resolve) => {
    replaceResolver = resolve;
  });
}

function resolveReplaceMember(confirmed: boolean): void {
  pendingReplaceName.value = null;
  if (replaceResolver) {
    replaceResolver(confirmed);
    replaceResolver = null;
  }
}

async function onScanCode(code: string): Promise<void> {
  const outcome = await store.handleScan(code, askReplaceMember);
  await nextTick();
  if (outcome === 'MEMBER_SET' && canScanBooks.value) {
    bookScanRef.value?.focus();
  } else if (outcome === 'COPY_ADDED') {
    bookScanRef.value?.focus();
  } else if (!store.memberLookup) {
    memberScanRef.value?.focus();
  }
}

async function handleConfirmBorrow(): Promise<void> {
  const ok = await store.confirmBorrow();
  if (ok) {
    showManualMember.value = false;
    showManualBook.value = false;
    await nextTick();
    memberScanRef.value?.focus();
  }
}

function requestReset(): void {
  if (store.cart.length > 0) {
    resetConfirmOpen.value = true;
    return;
  }
  performReset();
}

function performReset(): void {
  resetConfirmOpen.value = false;
  store.reset();
  showManualMember.value = false;
  showManualBook.value = false;
  void nextTick(() => {
    memberScanRef.value?.focus();
  });
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function handleGlobalKeydown(event: KeyboardEvent): void {
  // Jangan tangkap shortcut bila ada dialog/modal kamera yang sedang terbuka
  if (typeof document !== 'undefined' && document.querySelector('[role="dialog"]')) {
    return;
  }

  if (event.key === 'F2') {
    event.preventDefault();
    memberScanRef.value?.focus();
    return;
  }
  if (event.key === 'F4') {
    event.preventDefault();
    if (canScanBooks.value) {
      bookScanRef.value?.focus();
    }
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    if (store.memberLookup && store.cart.length > 0 && !store.submitting) {
      event.preventDefault();
      void handleConfirmBorrow();
    }
    return;
  }
  if (event.key === 'Escape' && !resetConfirmOpen.value && !pendingReplaceName.value) {
    if (store.memberLookup || store.cart.length > 0) {
      event.preventDefault();
      requestReset();
    }
    return;
  }

  // Arahkan ketikan/scan USB otomatis ke input QR aktif bila tidak ada elemen input yang fokus
  if (
    event.key.length === 1 &&
    /^[A-Za-z0-9]$/.test(event.key) &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    !isEditableElement(event.target)
  ) {
    if (canScanBooks.value) {
      bookScanRef.value?.focus();
    } else {
      memberScanRef.value?.focus();
    }
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeydown);
});
</script>

<template>
  <div class="flex flex-col gap-6">
    <header class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h2 class="text-headline-lg text-on-surface">Counter peminjaman buku</h2>
        <p class="text-body-md text-on-surface-variant">
          Pindai kartu QR member terlebih dahulu, lalu pindai eksemplar buku yang akan dipinjam.
        </p>
      </div>
      <BaseButton
        v-if="store.memberLookup || store.cart.length > 0 || store.lastResult"
        variant="secondary"
        size="sm"
        @click="requestReset"
      >
        <template #icon>
          <RotateCcw class="w-4 h-4" aria-hidden="true" />
        </template>
        Transaksi baru (Esc)
      </BaseButton>
    </header>

    <!-- Ringkasan Sukses Transaksi Terakhir -->
    <section
      v-if="store.lastResult && store.lastResult.length > 0"
      class="bg-success-container/55 border border-success/40 rounded-md p-5 flex flex-col gap-4"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 text-on-success-container">
          <CheckCircle2 class="w-5 h-5 text-success shrink-0" aria-hidden="true" />
          <h3 class="text-title-lg">
            Peminjaman berhasil dicatat ({{ store.lastResult.length }} buku)
          </h3>
        </div>
        <BaseButton variant="secondary" size="sm" @click="performReset">
          Tutup &amp; transaksi baru
        </BaseButton>
      </div>

      <div class="bg-surface-container-lowest rounded border border-outline-variant/40 overflow-x-auto">
        <table class="w-full text-left border-collapse text-body-sm">
          <thead>
            <tr class="bg-surface-container-low border-b border-outline-variant">
              <th class="py-2.5 px-4 text-label-md text-on-surface-variant">Kode Pinjam</th>
              <th class="py-2.5 px-4 text-label-md text-on-surface-variant">Judul &amp; QR</th>
              <th class="py-2.5 px-4 text-label-md text-on-surface-variant">Jatuh Tempo</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-outline-variant/50">
            <tr v-for="loan in store.lastResult" :key="loan.id">
              <td class="py-2.5 px-4 font-mono text-mono-sm text-primary tabular">
                {{ loan.loanCode }}
              </td>
              <td class="py-2.5 px-4">
                <span class="font-medium text-on-surface block">{{ loan.bookTitle }}</span>
                <QrCodeText :code="loan.copyQrCode" size="sm" />
              </td>
              <td class="py-2.5 px-4 font-medium">
                <DateText :value="loan.dueDate" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Split 2-Panel Counter -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <!-- PANEL KIRI: MEMBER -->
      <section
        class="lg:col-span-5 bg-surface-container-lowest p-5 sm:p-6 rounded border border-outline-variant/60 flex flex-col gap-5"
      >
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-title-lg text-on-surface flex items-center gap-2">
            <UserCheck class="w-5 h-5 text-primary" aria-hidden="true" />
            <span>1. Identifikasi Member</span>
          </h3>
          <button
            type="button"
            class="inline-flex items-center gap-1 text-label-md text-primary hover:underline cursor-pointer"
            @click="showManualMember = !showManualMember"
          >
            <Search class="w-3.5 h-3.5" aria-hidden="true" />
            <span>{{ showManualMember ? 'Tutup cari manual' : 'Cari manual' }}</span>
          </button>
        </div>

        <QrScanInput
          ref="memberScanRef"
          label="Pindai kartu member (F2)"
          placeholder="mK92p"
          :disabled="store.lookupPending || store.submitting"
          :autofocus="true"
          @submit="onScanCode"
        />

        <MemberAutocomplete
          v-if="showManualMember"
          @select="
            showManualMember = false;
            onScanCode($event);
          "
        />

        <!-- Kartu Profil & Eligibilitas Member -->
        <div
          v-if="store.memberLookup"
          class="bg-surface-container-low p-4 rounded border border-outline-variant/60 flex flex-col gap-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="text-title-lg text-on-surface truncate">
                {{ store.memberLookup.member.name }}
              </p>
              <p class="text-body-sm text-on-surface-variant truncate">
                {{ store.memberLookup.member.email }}
              </p>
              <QrCodeText :code="store.memberLookup.member.memberQrCode" size="md" class="mt-1" />
            </div>
            <StatusBadge kind="user" :value="store.memberLookup.member.status" />
          </div>

          <dl class="grid grid-cols-2 gap-3 text-body-sm pt-2 border-t border-outline-variant/50">
            <div>
              <dt class="text-on-surface-variant">Pinjaman aktif</dt>
              <dd class="text-title-md text-on-surface tabular">
                {{ store.memberLookup.eligibility.activeLoansCount }} /
                {{ store.memberLookup.eligibility.maxBooksPerMember }}
              </dd>
            </div>
            <div>
              <dt class="text-on-surface-variant">Sisa kuota</dt>
              <dd class="text-title-md text-primary tabular">
                {{ store.memberLookup.eligibility.remainingQuota }} buku
              </dd>
            </div>
            <div>
              <dt class="text-on-surface-variant">Estimasi jatuh tempo</dt>
              <dd class="text-body-md font-medium text-on-surface">
                <DateText :value="store.memberLookup.estimatedDueDate" />
              </dd>
            </div>
            <div>
              <dt class="text-on-surface-variant">Denda belum lunas</dt>
              <dd
                :class="[
                  'text-body-md font-medium',
                  store.memberLookup.eligibility.unpaidFinesTotal > 0
                    ? 'text-error'
                    : 'text-on-surface',
                ]"
              >
                <MoneyText :amount="store.memberLookup.eligibility.unpaidFinesTotal" />
              </dd>
            </div>
          </dl>

          <!-- Alert Pemblokiran -->
          <div
            v-if="!store.memberLookup.eligibility.canBorrow"
            role="alert"
            class="bg-error-container text-on-error-container p-3.5 rounded border border-error/40 flex flex-col gap-1.5"
          >
            <div class="flex items-center gap-2 font-semibold text-label-lg">
              <CircleAlert class="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Member tidak dapat meminjam saat ini</span>
            </div>
            <ul class="list-disc list-inside text-body-sm space-y-0.5">
              <li
                v-for="reason in store.memberLookup.eligibility.blockReasons"
                :key="reason.code"
              >
                {{ reason.message }}
              </li>
            </ul>
          </div>
        </div>

        <p v-else class="text-body-sm text-on-surface-variant bg-surface-container-low p-4 rounded">
          Belum ada member terpilih. Pindai kode QR pada Kartu Perpus Digital member atau gunakan
          pencarian manual.
        </p>
      </section>

      <!-- PANEL KANAN: KERANJANG BUKU -->
      <section
        class="lg:col-span-7 bg-surface-container-lowest p-5 sm:p-6 rounded border border-outline-variant/60 flex flex-col gap-5"
      >
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-title-lg text-on-surface flex items-center gap-2">
            <BookOpenCheck class="w-5 h-5 text-primary" aria-hidden="true" />
            <span>2. Daftar Eksemplar Dipinjam</span>
          </h3>
          <button
            v-if="canScanBooks"
            type="button"
            class="inline-flex items-center gap-1 text-label-md text-primary hover:underline cursor-pointer"
            @click="showManualBook = !showManualBook"
          >
            <Search class="w-3.5 h-3.5" aria-hidden="true" />
            <span>{{ showManualBook ? 'Tutup cari manual' : 'Pilih buku manual' }}</span>
          </button>
        </div>

        <QrScanInput
          ref="bookScanRef"
          label="Pindai eksemplar buku (F4)"
          placeholder="xR41q"
          :disabled="!canScanBooks || store.lookupPending || store.submitting"
          :autofocus="false"
          :continuous-camera="true"
          @submit="onScanCode"
        />

        <BookCopyPicker
          v-if="showManualBook && canScanBooks"
          :disabled="!store.canAddMore"
          @select="onScanCode"
        />

        <!-- Tabel Keranjang -->
        <div
          v-if="store.cart.length > 0"
          class="border border-outline-variant/50 rounded overflow-x-auto"
        >
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-surface-container-low border-b border-outline-variant">
                <th class="py-2.5 px-3 text-label-md text-on-surface-variant">Buku &amp; QR</th>
                <th class="py-2.5 px-3 text-label-md text-on-surface-variant">Tgl Pinjam</th>
                <th class="py-2.5 px-3 text-label-md text-on-surface-variant">Est. Jatuh Tempo</th>
                <th class="py-2.5 px-3 text-right text-label-md text-on-surface-variant">Hapus</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline-variant/50">
              <tr v-for="item in store.cart" :key="item.copyId">
                <td class="py-3 px-3">
                  <div class="flex items-center gap-3">
                    <div class="w-9 shrink-0">
                      <BookCover :src="item.coverUrl" :alt="item.title" />
                    </div>
                    <div class="min-w-0">
                      <p class="text-title-md text-on-surface truncate">{{ item.title }}</p>
                      <QrCodeText :code="item.qrCode" size="sm" />
                    </div>
                  </div>
                </td>
                <td class="py-3 px-3 text-body-sm">
                  <DateText :value="todayStr" />
                </td>
                <td class="py-3 px-3 text-body-sm font-medium">
                  <DateText :value="store.memberLookup?.estimatedDueDate" />
                </td>
                <td class="py-3 px-3 text-right">
                  <button
                    type="button"
                    aria-label="Hapus dari keranjang"
                    class="p-1.5 rounded text-on-surface-variant hover:text-error hover:bg-error-container/30 cursor-pointer"
                    @click="store.removeFromCart(item.copyId)"
                  >
                    <Trash2 class="w-4 h-4" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <p
          v-else
          class="text-body-sm text-on-surface-variant bg-surface-container-low p-6 rounded text-center"
        >
          {{
            canScanBooks
              ? 'Keranjang masih kosong. Pindai label QR pada buku yang akan dipinjam.'
              : 'Pindai kartu member yang memenuhi syarat terlebih dahulu untuk menambahkan buku.'
          }}
        </p>

        <footer
          class="pt-4 border-t border-outline-variant/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p v-if="store.memberLookup" class="text-label-lg text-on-surface-variant tabular">
            Keranjang:
            <strong class="text-on-surface">{{ store.cart.length }}</strong> dari
            <strong class="text-on-surface">{{ store.memberLookup.eligibility.remainingQuota }}</strong>
            sisa kuota
          </p>
          <span v-else class="text-body-sm text-outline">Siap memindai</span>

          <BaseButton
            variant="primary"
            :disabled="!canScanBooks || store.cart.length === 0"
            :loading="store.submitting"
            @click="handleConfirmBorrow"
          >
            Konfirmasi Peminjaman (Ctrl+Enter)
          </BaseButton>
        </footer>
      </section>
    </div>

    <!-- Legenda Shortcut Keyboard -->
    <footer
      class="bg-surface-container-low px-4 py-2.5 rounded border border-outline-variant/40 flex flex-wrap items-center gap-x-5 gap-y-1 text-label-sm text-on-surface-variant"
    >
      <span><kbd class="font-mono text-on-surface">F2</kbd> Fokus QR Member</span>
      <span><kbd class="font-mono text-on-surface">F4</kbd> Fokus QR Buku</span>
      <span><kbd class="font-mono text-on-surface">Ctrl+Enter</kbd> Konfirmasi Peminjaman</span>
      <span><kbd class="font-mono text-on-surface">Esc</kbd> Reset Transaksi</span>
    </footer>

    <ConfirmDialog
      :open="resetConfirmOpen"
      title="Batalkan keranjang saat ini?"
      message="Daftar eksemplar buku di keranjang akan dikosongkan dan transaksi dimulai dari awal."
      confirm-label="Reset transaksi"
      danger
      @close="resetConfirmOpen = false"
      @confirm="performReset"
    />

    <ConfirmDialog
      :open="Boolean(pendingReplaceName)"
      title="Ganti member aktif?"
      :message="`Keranjang saat ini masih berisi buku. Mengganti ke ${pendingReplaceName ?? ''} akan mengosongkan keranjang.`"
      confirm-label="Ganti member"
      @close="resolveReplaceMember(false)"
      @confirm="resolveReplaceMember(true)"
    />
  </div>
</template>
