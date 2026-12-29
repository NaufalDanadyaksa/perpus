import { COPY_STATUS_LABEL, type LoanDto, type QrMemberLookupDto } from '@perpus/shared';
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { loansApi } from '@/services/loans.api';
import { qrApi } from '@/services/qr.api';
import { extractApiError } from '@/utils/api-error';
import { useToastStore } from './toast';

export interface BorrowCartItem {
  copyId: string;
  qrCode: string;
  bookId: string;
  title: string;
  author: string;
  coverUrl: string | null;
  rackCode: string | null;
}

export const useCounterBorrowStore = defineStore('counterBorrow', () => {
  const memberLookup = ref<QrMemberLookupDto | null>(null);
  const cart = ref<BorrowCartItem[]>([]);
  const lookupPending = ref(false);
  const submitting = ref(false);
  const lastResult = ref<LoanDto[] | null>(null);

  const toast = useToastStore();

  const canAddMore = computed(() => {
    const elig = memberLookup.value?.eligibility;
    if (!elig || !elig.canBorrow) {
      return false;
    }
    return cart.value.length < elig.remainingQuota;
  });

  async function handleScan(
    code: string,
    confirmReplaceMember?: (newMemberName: string) => Promise<boolean>,
  ): Promise<'MEMBER_SET' | 'COPY_ADDED' | 'IGNORED'> {
    lookupPending.value = true;
    try {
      const result = await qrApi.lookup(code);

      if (result.type === 'MEMBER') {
        if (
          memberLookup.value &&
          memberLookup.value.member.id !== result.member.id &&
          cart.value.length > 0 &&
          confirmReplaceMember
        ) {
          const confirmed = await confirmReplaceMember(result.member.name);
          if (!confirmed) {
            return 'IGNORED';
          }
        }
        memberLookup.value = result;
        cart.value = [];
        lastResult.value = null;
        return 'MEMBER_SET';
      }

      // BOOK_COPY
      if (!memberLookup.value) {
        toast.warning(
          'Pindai member terlebih dahulu',
          'Pindai kartu member sebelum memindai eksemplar buku.',
        );
        return 'IGNORED';
      }

      if (!memberLookup.value.eligibility.canBorrow) {
        toast.error(
          'Member tidak dapat meminjam',
          memberLookup.value.eligibility.reasons[0] ?? 'Penuhi syarat peminjaman terlebih dahulu.',
        );
        return 'IGNORED';
      }

      if (result.copy.status !== 'AVAILABLE') {
        toast.error(
          'Eksemplar tidak tersedia',
          `Eksemplar ${result.copy.qrCode} berstatus ${COPY_STATUS_LABEL[result.copy.status]}.`,
        );
        return 'IGNORED';
      }

      if (cart.value.some((item) => item.copyId === result.copy.id)) {
        toast.warning('Sudah di keranjang', `Eksemplar ${result.copy.qrCode} sudah ditambahkan.`);
        return 'IGNORED';
      }

      if (cart.value.some((item) => item.bookId === result.book.id)) {
        toast.error(
          'Judul duplikat di keranjang',
          `Judul "${result.book.title}" sudah ada di daftar pinjam.`,
        );
        return 'IGNORED';
      }

      if (memberLookup.value.activeLoans.some((loan) => loan.bookId === result.book.id)) {
        toast.error('Judul sedang dipinjam', `Member sudah meminjam judul "${result.book.title}".`);
        return 'IGNORED';
      }

      if (cart.value.length >= memberLookup.value.eligibility.remainingQuota) {
        toast.error(
          'Kuota peminjaman penuh',
          `Sisa kuota member hanya ${String(memberLookup.value.eligibility.remainingQuota)} buku.`,
        );
        return 'IGNORED';
      }

      cart.value = [
        ...cart.value,
        {
          copyId: result.copy.id,
          qrCode: result.copy.qrCode,
          bookId: result.book.id,
          title: result.book.title,
          author: result.book.author,
          coverUrl: result.book.coverUrl,
          rackCode: result.book.rackCode,
        },
      ];
      return 'COPY_ADDED';
    } catch (err) {
      const apiErr = extractApiError(err);
      toast.error('Pemindaian gagal', apiErr.message);
      return 'IGNORED';
    } finally {
      lookupPending.value = false;
    }
  }

  function removeFromCart(copyId: string): void {
    cart.value = cart.value.filter((item) => item.copyId !== copyId);
  }

  function reset(): void {
    memberLookup.value = null;
    cart.value = [];
    lastResult.value = null;
  }

  async function confirmBorrow(): Promise<boolean> {
    if (!memberLookup.value || cart.value.length === 0) {
      return false;
    }
    submitting.value = true;
    try {
      const created = await loansApi.borrow({
        memberId: memberLookup.value.member.id,
        bookCopyIds: cart.value.map((item) => item.copyId),
      });
      lastResult.value = created;
      memberLookup.value = null;
      cart.value = [];
      toast.success(
        'Peminjaman berhasil dicatat',
        `${String(created.length)} eksemplar berhasil dipinjam.`,
      );
      return true;
    } catch (err) {
      toast.error('Gagal memproses peminjaman', extractApiError(err).message);
      return false;
    } finally {
      submitting.value = false;
    }
  }

  return {
    memberLookup,
    cart,
    lookupPending,
    submitting,
    lastResult,
    canAddMore,
    handleScan,
    removeFromCart,
    reset,
    confirmBorrow,
  };
});
