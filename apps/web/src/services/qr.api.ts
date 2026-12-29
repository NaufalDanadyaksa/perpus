import type { ApiSuccess, QrLookupResult } from '@perpus/shared';
import { http } from './http';

export const qrApi = {
  async lookup(code: string): Promise<QrLookupResult> {
    // PENTING: Kode QR 5 karakter peka huruf besar-kecil (case-sensitive). Jangan normalisasi huruf.
    const { data } = await http.get<ApiSuccess<QrLookupResult>>(`/qr/${encodeURIComponent(code)}`);
    return data.data;
  },
};
