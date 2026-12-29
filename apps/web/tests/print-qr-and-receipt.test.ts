import type { FineReceiptDto, PrintLabelDto } from '@perpus/shared';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, ref } from 'vue';
import FineReceiptModal from '@/components/loan/FineReceiptModal.vue';
import PrintLabelGrid from '@/components/qr/PrintLabelGrid.vue';
import { usePrintPageStyle } from '@/composables/usePrintPageStyle';
import { copiesApi } from '@/services/copies.api';
import { http } from '@/services/http';

vi.mock('qrcode', () => ({
  default: {
    toDataURL: vi.fn((code: string) => Promise.resolve(`data:image/png;base64,qr-${code}`)),
  },
}));

const SAMPLE_LABELS: PrintLabelDto[] = [
  {
    copyId: '11111111-1111-4111-8111-111111111111',
    qrCode: 'aB3dE',
    bookTitle: 'Laskar Pelangi',
    bookAuthor: 'Andrea Hirata',
    rackCode: 'A-01',
    libraryName: 'Perpustakaan Digital',
  },
  {
    copyId: '22222222-2222-4222-8222-222222222222',
    qrCode: 'xY9zQ',
    bookTitle: 'Bumi Manusia',
    bookAuthor: 'Pramoedya Ananta Toer',
    rackCode: 'B-02',
    libraryName: 'Perpustakaan Digital',
  },
];

describe('copiesApi.getPrintLabels payload extraction', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('extracts labels array from { libraryName, labels } API response shape', async () => {
    const postSpy = vi.spyOn(http, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          libraryName: 'Perpustakaan Digital',
          labels: SAMPLE_LABELS,
        },
      },
    });

    const ids = SAMPLE_LABELS.map((l) => l.copyId);
    const result = await copiesApi.getPrintLabels(ids);

    expect(postSpy).toHaveBeenCalledWith('/copies/print-labels', { copyIds: ids });
    expect(result).toHaveLength(2);
    expect(result[0]?.qrCode).toBe('aB3dE');
    expect(result[1]?.qrCode).toBe('xY9zQ');
  });
});

describe('PrintLabelGrid rendering and readiness', () => {
  it('renders case-sensitive QR labels and emits all-ready in both A4 and thermal-58 modes', async () => {
    const wrapper = mount(PrintLabelGrid, {
      props: {
        labels: SAMPLE_LABELS,
        mode: 'a4',
      },
    });

    await flushPromises();

    expect(wrapper.text()).toContain('aB3dE');
    expect(wrapper.text()).toContain('xY9zQ');
    expect(wrapper.text()).toContain('Laskar Pelangi');
    expect(wrapper.text()).toContain('Rak A-01');

    const readyEvents = wrapper.emitted('all-ready');
    expect(readyEvents).toBeDefined();
    expect(readyEvents?.[readyEvents.length - 1]).toEqual([true]);

    // Beralih ke mode termal 55/58 mm harus me-reset lalu kembali all-ready = true
    await wrapper.setProps({ mode: 'thermal-58' });
    await flushPromises();

    expect(wrapper.text()).toContain('aB3dE');
    expect(wrapper.text()).toContain('Bumi Manusia');
    const updatedEvents = wrapper.emitted('all-ready');
    expect(updatedEvents?.[updatedEvents.length - 1]).toEqual([true]);

    wrapper.unmount();
  });
});

describe('usePrintPageStyle dynamic @page lifecycle', () => {
  it('injects style only while active, updates reactively, and cleans up on unmount', async () => {
    const active = ref(false);
    const css = ref('@page { size: 58mm auto; margin: 0mm; }');

    const Host = defineComponent({
      setup() {
        usePrintPageStyle('test-page-rule', css, active);
        return () => null;
      },
    });

    const wrapper = mount(Host);
    expect(
      document.head.querySelector('style[data-perpus-print-page="test-page-rule"]'),
    ).toBeNull();

    active.value = true;
    await flushPromises();
    const styleEl = document.head.querySelector('style[data-perpus-print-page="test-page-rule"]');
    expect(styleEl).not.toBeNull();
    expect(styleEl?.textContent).toContain('58mm auto');

    css.value = '@page { size: A4; margin: 8mm; }';
    await flushPromises();
    expect(styleEl?.textContent).toContain('size: A4');

    wrapper.unmount();
    expect(
      document.head.querySelector('style[data-perpus-print-page="test-page-rule"]'),
    ).toBeNull();
  });
});

const SAMPLE_RECEIPT: FineReceiptDto = {
  receiptNumber: 'RC-20261224-0001',
  paidAt: '2026-12-24T04:30:00.000Z',
  memberName: 'Nadia Kusuma',
  memberQrCode: 'mB7kQ',
  staffName: 'Raka Petugas',
  libraryName: 'Perpustakaan Digital',
  libraryAddress: 'Jl. Aksara No. 12, Jakarta Pusat',
  fine: {
    id: '33333333-3333-4333-8333-333333333333',
    loanId: '44444444-4444-4444-8444-444444444444',
    loanCode: 'LN-20261210-0004',
    memberId: '55555555-5555-4555-8555-555555555555',
    memberName: 'Nadia Kusuma',
    bookTitle: 'Bumi Manusia',
    type: 'LATE',
    amount: 6000,
    overdueDays: 3,
    status: 'PAID',
    receiptNumber: 'RC-20261224-0001',
    paidAt: '2026-12-24T04:30:00.000Z',
    waivedReason: null,
    createdAt: '2026-12-24T04:00:00.000Z',
  },
};

describe('FineReceiptModal thermal 55/58mm receipt & @page isolation', () => {
  it('injects 58mm @page style only while open, preserves case-sensitive member QR, and cleans up on close/unmount', async () => {
    const wrapper = mount(FineReceiptModal, {
      props: {
        open: false,
        receipt: SAMPLE_RECEIPT,
      },
      attachTo: document.body,
    });

    expect(
      document.head.querySelector('style[data-perpus-print-page="thermal-receipt"]'),
    ).toBeNull();
    expect(document.body.classList.contains('has-print-only-modal')).toBe(false);

    await wrapper.setProps({ open: true });
    await flushPromises();

    const styleEl = document.head.querySelector('style[data-perpus-print-page="thermal-receipt"]');
    expect(styleEl).not.toBeNull();
    expect(styleEl?.textContent).toContain('size: 58mm auto');
    expect(document.body.classList.contains('has-print-only-modal')).toBe(true);

    const receiptEl = document.body.querySelector('[data-thermal-receipt="58mm"]');
    expect(receiptEl).not.toBeNull();
    const receiptText = receiptEl?.textContent ?? '';
    expect(receiptText).toContain('Perpustakaan Digital');
    expect(receiptText).toContain('BUKTI PEMBAYARAN DENDA');
    expect(receiptText).toContain('RC-20261224-0001');
    expect(receiptText).toContain('LN-20261210-0004');
    expect(receiptText).toContain('[mB7kQ]');
    expect(receiptText).toContain('Bumi Manusia');
    expect(receiptText).toContain('LUNAS (TUNAI)');
    expect(document.body.textContent).toContain('Format Termal 55/58 mm');

    await wrapper.setProps({ open: false });
    await flushPromises();
    expect(
      document.head.querySelector('style[data-perpus-print-page="thermal-receipt"]'),
    ).toBeNull();
    expect(document.body.classList.contains('has-print-only-modal')).toBe(false);

    await wrapper.setProps({ open: true });
    await flushPromises();
    expect(
      document.head.querySelector('style[data-perpus-print-page="thermal-receipt"]'),
    ).not.toBeNull();

    wrapper.unmount();
    expect(
      document.head.querySelector('style[data-perpus-print-page="thermal-receipt"]'),
    ).toBeNull();
    expect(document.body.classList.contains('has-print-only-modal')).toBe(false);
  });
});
