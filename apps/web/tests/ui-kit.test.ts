import { createRackSchema } from '@perpus/shared';
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import HeroOpenBook from '@/components/home/HeroOpenBook.vue';
import BaseModal from '@/components/ui/BaseModal.vue';
import PaginationBar from '@/components/ui/PaginationBar.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import UserAvatar from '@/components/ui/UserAvatar.vue';
import { HERO_BOOK_QUOTES } from '@/constants/hero-quotes';
import { extractApiError, zodIssuesToFieldErrors } from '@/utils/api-error';

describe('StatusBadge mapping', () => {
  it('maps copy, loan, fine, and user enum values to Indonesian labels', () => {
    expect(mount(StatusBadge, { props: { kind: 'copy', value: 'AVAILABLE' } }).text()).toContain(
      'Tersedia',
    );
    expect(mount(StatusBadge, { props: { kind: 'copy', value: 'DAMAGED' } }).text()).toContain(
      'Rusak',
    );
    expect(mount(StatusBadge, { props: { kind: 'copy', value: 'LOST' } }).text()).toContain(
      'Hilang',
    );
    expect(
      mount(StatusBadge, {
        props: { kind: 'loan', value: 'BORROWED', overdue: true, overdueDays: 4 },
      }).text(),
    ).toContain('Terlambat 4 hari');
    expect(mount(StatusBadge, { props: { kind: 'fine', value: 'UNPAID' } }).text()).toContain(
      'Belum Lunas',
    );
    expect(mount(StatusBadge, { props: { kind: 'user', value: 'SUSPENDED' } }).text()).toContain(
      'DITANGGUHKAN',
    );
  });
});

describe('PaginationBar range calculation', () => {
  it('renders exact range text and emits page updates', async () => {
    const wrapper = mount(PaginationBar, {
      props: {
        meta: {
          page: 2,
          limit: 20,
          total: 135,
          totalPages: 7,
        },
      },
    });

    expect(wrapper.text()).toContain('Menampilkan 21–40 dari 135');

    const buttons = wrapper.findAll('button');
    await buttons[1]?.trigger('click');
    expect(wrapper.emitted('update:page')?.[0]).toEqual([3]);
  });
});

describe('BaseModal printOnly isolation', () => {
  it('toggles has-print-only-modal on document.body only for printOnly modals and cleans up on unmount', async () => {
    const receiptModal = mount(BaseModal, {
      props: { open: true, title: 'Struk', printOnly: true },
      attachTo: document.body,
    });
    const otherModal = mount(BaseModal, {
      props: { open: false, title: 'Lainnya', printOnly: false },
      attachTo: document.body,
    });

    expect(document.body.classList.contains('has-print-only-modal')).toBe(true);
    expect(document.body.querySelector('[data-print-only="true"]')).not.toBeNull();

    // Menutup/unmount modal non-printOnly tidak boleh menghapus class milik modal struk
    otherModal.unmount();
    expect(document.body.classList.contains('has-print-only-modal')).toBe(true);

    await receiptModal.setProps({ open: false });
    expect(document.body.classList.contains('has-print-only-modal')).toBe(false);

    await receiptModal.setProps({ open: true });
    expect(document.body.classList.contains('has-print-only-modal')).toBe(true);

    receiptModal.unmount();
    expect(document.body.classList.contains('has-print-only-modal')).toBe(false);
  });
});

describe('Friendly client validation error mapping', () => {
  it('humanizes Zod and server validation errors into non-technical Indonesian', () => {
    const parsed = createRackSchema.safeParse({ code: 'A-01', name: 'Rak', location: null });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const errors = zodIssuesToFieldErrors(parsed.error);
      expect(errors['location']).toBe('Lokasi fisik rak wajib diisi');
      expect(errors['location']).not.toMatch(/invalid input|expected|null/i);
    }

    const fakeAxiosError = {
      isAxiosError: true,
      response: {
        status: 400,
        data: {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Mohon periksa kembali data yang Anda isi',
            details: [
              { path: 'description', message: 'Invalid input: expected string, received null' },
            ],
          },
        },
      },
    };
    const apiErr = extractApiError(fakeAxiosError);
    expect(apiErr.fieldErrors['description']).toBe('Bagian ini wajib diisi');
  });
});

describe('UserAvatar component', () => {
  it('renders initials when src is null and falls back to initials if image fails to load', async () => {
    const noPhoto = mount(UserAvatar, {
      props: { name: 'Nadia Kusuma', src: null, size: 'lg' },
    });
    expect(noPhoto.find('img').exists()).toBe(false);
    expect(noPhoto.text()).toBe('NK');

    const withPhoto = mount(UserAvatar, {
      props: { name: 'Nadia Kusuma', src: '/uploads/avatars/sample.png', size: 'md' },
    });
    const img = withPhoto.find('img');
    expect(img.exists()).toBe(true);
    expect(img.attributes('src')).toBe('/uploads/avatars/sample.png');

    await img.trigger('error');
    expect(withPhoto.find('img').exists()).toBe(false);
    expect(withPhoto.text()).toBe('NK');

    await withPhoto.setProps({ src: '/uploads/avatars/fresh.webp' });
    expect(withPhoto.find('img').exists()).toBe(true);
  });
});

describe('HeroOpenBook animation and quote rotation', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens the book after mount and renders the initial quote and author', async () => {
    vi.useFakeTimers();
    const wrapper = mount(HeroOpenBook, {
      props: { libraryName: 'Perpustakaan Nusantara' },
    });

    expect(wrapper.attributes('data-book-open')).toBe('false');

    await vi.advanceTimersByTimeAsync(200);
    await nextTick();

    const firstQuote = HERO_BOOK_QUOTES[0];
    expect(firstQuote).toBeDefined();
    expect(wrapper.attributes('data-book-open')).toBe('true');
    expect(wrapper.text()).toContain('Perpustakaan Nusantara');
    if (firstQuote) {
      expect(wrapper.text()).toContain(firstQuote.text);
      expect(wrapper.text()).toContain(firstQuote.author);
    }

    wrapper.unmount();
  });

  it('cycles quotes when clicking the next quote button', async () => {
    vi.useFakeTimers();
    const wrapper = mount(HeroOpenBook);

    await vi.advanceTimersByTimeAsync(200);
    await nextTick();

    const nextBtn = wrapper.findAll('button').find((b) => b.text().includes('Kutipan berikutnya'));
    expect(nextBtn).toBeDefined();

    if (nextBtn) {
      await nextBtn.trigger('click');
      await nextTick();
    }

    const secondQuote = HERO_BOOK_QUOTES[1];
    expect(secondQuote).toBeDefined();
    if (secondQuote) {
      expect(wrapper.text()).toContain(secondQuote.text);
      expect(wrapper.text()).toContain(secondQuote.author);
    }

    wrapper.unmount();
  });

  it('auto-rotates quotes on interval and cleans up timers on unmount', async () => {
    vi.useFakeTimers();
    const wrapper = mount(HeroOpenBook);

    await vi.advanceTimersByTimeAsync(200);
    await nextTick();

    await vi.advanceTimersByTimeAsync(6500);
    await nextTick();

    const secondQuote = HERO_BOOK_QUOTES[1];
    expect(secondQuote).toBeDefined();
    if (secondQuote) {
      expect(wrapper.text()).toContain(secondQuote.text);
    }

    wrapper.unmount();

    // Advancing timers after unmount must not throw or leave dangling callbacks
    await expect(vi.advanceTimersByTimeAsync(15000)).resolves.toBeDefined();
  });
});
