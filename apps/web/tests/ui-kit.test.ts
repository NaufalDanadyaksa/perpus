import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import PaginationBar from '@/components/ui/PaginationBar.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';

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
