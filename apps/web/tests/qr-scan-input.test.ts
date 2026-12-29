import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import QrScanInput from '@/components/qr/QrScanInput.vue';

describe('QrScanInput case-sensitivity & validation', () => {
  it('emits exact case-sensitive 5-char QR codes and clears the input', async () => {
    const wrapper = mount(QrScanInput, {
      props: {
        label: 'Pindai QR',
        enableCamera: false,
      },
    });

    const input = wrapper.find('input');

    await input.setValue('aB12c');
    await input.trigger('keydown.enter');

    expect(wrapper.emitted('submit')?.[0]).toEqual(['aB12c']);
    expect((input.element as HTMLInputElement).value).toBe('');

    await input.setValue('ab12C');
    await input.trigger('keydown.enter');

    expect(wrapper.emitted('submit')?.[1]).toEqual(['ab12C']);
    expect((input.element as HTMLInputElement).value).toBe('');
  });

  it('rejects invalid length QR codes and renders inline error without emitting', async () => {
    const wrapper = mount(QrScanInput, {
      props: {
        label: 'Pindai QR',
        enableCamera: false,
      },
    });

    const input = wrapper.find('input');
    await input.setValue('aB12');
    await input.trigger('keydown.enter');

    expect(wrapper.emitted('submit')).toBeUndefined();
    expect(wrapper.text()).toContain('Kode QR harus 5 karakter (A–Z, a–z, 0–9)');
  });
});
