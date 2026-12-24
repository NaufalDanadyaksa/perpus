import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { authHeader, loginAs } from '../helpers/auth.js';
import { freezeDate } from '../helpers/clock.js';
import {
  createBookWithCopies,
  createFine,
  createLoan,
  createMember,
} from '../helpers/factories.js';

describe('Dashboard, Reports & CSV Export integration (/api/reports)', () => {
  const app = createApp();

  it('computes accurate dashboard KPIs, 7d/12m trends, and hides monthlyFineRevenue from STAFF (D14)', async () => {
    freezeDate('2026-12-15', '10:00:00');
    const admin = await loginAs('ADMIN');
    const staff = await loginAs('STAFF');
    const member = await loginAs('MEMBER');

    // MEMBER ditolak 403
    const memberDenied = await request(app)
      .get('/api/reports/dashboard')
      .set(authHeader(member.accessToken));
    expect(memberDenied.status).toBe(403);

    const { user: m2 } = await createMember({ name: 'Peminjam Dashboard' });
    const { copies: c1 } = await createBookWithCopies(2, { title: 'Buku Populer' });
    const { copies: c2 } = await createBookWithCopies(1, { title: 'Buku Terlambat' });
    if (!c1[0] || !c1[1] || !c2[0]) throw new Error('Copies tidak tersedia');

    // 1 pinjaman returned + denda PAID bulan ini (12.000)
    const returnedLoan = await createLoan({
      memberId: m2.id,
      bookCopyId: c1[0].id,
      status: 'RETURNED',
      borrowedAt: new Date('2026-12-10T03:00:00.000Z'),
      returnedAt: new Date('2026-12-14T03:00:00.000Z'),
      dueDate: '2026-12-12',
    });
    await createFine({
      loanId: returnedLoan.id,
      memberId: m2.id,
      amount: 12000,
      status: 'PAID',
      receiptNumber: 'RC-20261214-0001',
      paidAt: new Date('2026-12-14T03:00:00.000Z'),
      paidByStaffId: staff.user.id,
    });

    // 1 pinjaman aktif overdue (due 2026-12-12) + 1 denda UNPAID (5.000)
    const overdueLoan = await createLoan({
      memberId: m2.id,
      bookCopyId: c2[0].id,
      status: 'BORROWED',
      borrowedAt: new Date('2026-12-05T03:00:00.000Z'),
      dueDate: '2026-12-12',
    });
    await createFine({
      loanId: returnedLoan.id,
      memberId: m2.id,
      type: 'DAMAGED',
      amount: 5000,
      overdueDays: 0,
      status: 'UNPAID',
    });

    // ADMIN menerima KPI lengkap termasuk monthlyFineRevenue
    const adminRes = await request(app)
      .get('/api/reports/dashboard?range=7d')
      .set(authHeader(admin.accessToken));
    expect(adminRes.status).toBe(200);
    expect(adminRes.body).toMatchObject({
      success: true,
      data: {
        kpi: {
          totalBooks: 2,
          totalCopies: 3,
          availableCopies: 2,
          borrowedCopies: 1,
          activeLoans: 1,
          overdueLoans: 1,
          activeMembers: 2,
          unpaidFinesTotal: 5000,
          monthlyFineRevenue: 12000,
        },
      },
    });

    const adminData = (
      adminRes.body as {
        data: {
          trend: Array<{ label: string; borrowed: number; returned: number }>;
          topBooks: Array<{ title: string; borrowCount: number }>;
          overdueLoans: Array<{ loanId: string; overdueDays: number; estimatedFine: number }>;
        };
      }
    ).data;
    expect(adminData.trend).toHaveLength(7);
    expect(adminData.topBooks.length).toBeGreaterThanOrEqual(1);
    expect(adminData.overdueLoans).toHaveLength(1);
    expect(adminData.overdueLoans[0]?.loanId).toBe(overdueLoan.id);
    // Due 2026-12-12 (Sabtu) → Minggu 13 tutup, Senin 14 buka, Selasa 15 buka = 2 hari × 2000 = 4000
    expect(adminData.overdueLoans[0]?.overdueDays).toBe(2);
    expect(adminData.overdueLoans[0]?.estimatedFine).toBe(4000);

    // STAFF TIDAK menerima monthlyFineRevenue, dan tren 12m mengembalikan tepat 12 bucket
    const staffRes = await request(app)
      .get('/api/reports/dashboard?range=12m')
      .set(authHeader(staff.accessToken));
    expect(staffRes.status).toBe(200);
    const staffData = (
      staffRes.body as {
        data: { kpi: Record<string, unknown>; trend: Array<{ label: string }> };
      }
    ).data;
    expect(staffData.kpi['monthlyFineRevenue']).toBeUndefined();
    expect(staffData.trend).toHaveLength(12);
  });

  it('exports loans and fines reports as sanitized UTF-8 BOM CSV and validates max 366-day range', async () => {
    freezeDate('2026-12-15', '10:00:00');
    const staff = await loginAs('STAFF');
    const { user: formulaMember } = await createMember({ name: '=CMD|calc' });
    const { copies } = await createBookWithCopies(1, { title: 'Buku "Uji", CSV' });
    if (!copies[0]) throw new Error('Copy tidak tersedia');

    const loan = await createLoan({
      memberId: formulaMember.id,
      bookCopyId: copies[0].id,
      status: 'RETURNED',
      borrowedAt: new Date('2026-12-14T03:00:00.000Z'),
      returnedAt: new Date('2026-12-15T03:00:00.000Z'),
      dueDate: '2026-12-20',
    });
    await createFine({
      loanId: loan.id,
      memberId: formulaMember.id,
      amount: 4000,
      status: 'UNPAID',
    });

    // Rentang > 366 hari → 400
    const tooWide = await request(app)
      .get('/api/reports/loans?from=2025-01-01&to=2027-01-01')
      .set(authHeader(staff.accessToken));
    expect(tooWide.status).toBe(400);

    // Export CSV transaksi
    const loansCsvRes = await request(app)
      .get('/api/reports/loans?from=2026-12-01&to=2026-12-31&export=csv')
      .set(authHeader(staff.accessToken));
    expect(loansCsvRes.status).toBe(200);
    expect(loansCsvRes.headers['content-type']).toContain('text/csv');
    expect(loansCsvRes.headers['content-disposition']).toContain(
      'laporan-peminjaman-2026-12-01_2026-12-31.csv',
    );
    expect(loansCsvRes.text.startsWith('\uFEFF')).toBe(true);
    expect(loansCsvRes.text).toContain('"LAPORAN TRANSAKSI PEMINJAMAN & PENGEMBALIAN BUKU"');
    expect(loansCsvRes.text).toContain('"[A] INFORMASI LAPORAN"');
    expect(loansCsvRes.text).toContain('"Parameter Laporan","Keterangan"');
    expect(loansCsvRes.text).toContain('"Periode Laporan","1 Des 2026 s/d 31 Des 2026"');
    expect(loansCsvRes.text).toContain('"[B] RINGKASAN REKAPITULASI PEMINJAMAN"');
    expect(loansCsvRes.text).toContain(
      '"Kategori Status Pinjaman","Jumlah Transaksi","Persentase","Keterangan"',
    );
    expect(loansCsvRes.text).toContain('"[C] DAFTAR RINCIAN TRANSAKSI PEMINJAMAN"');
    expect(loansCsvRes.text).toContain('"No.","Kode Pinjam","Tgl. Pinjam","Tgl. Jatuh Tempo"');
    expect(loansCsvRes.text).toContain('"\'=CMD|calc"');
    expect(loansCsvRes.text).toContain('"Buku ""Uji"", CSV"');
    expect(loansCsvRes.text).toContain('"TOTAL"');

    // JSON laporan denda menyertakan totals per status (termasuk denda dari test sebelumnya di file ini)
    const finesJsonRes = await request(app)
      .get('/api/reports/fines?from=2026-12-01&to=2026-12-31')
      .set(authHeader(staff.accessToken));
    expect(finesJsonRes.status).toBe(200);
    expect(finesJsonRes.body).toMatchObject({
      success: true,
      data: {
        totals: {
          paid: { count: 1, amount: 12000 },
          unpaid: { count: 2, amount: 9000 },
          waived: { count: 0, amount: 0 },
          overall: { count: 3, amount: 21000 },
        },
      },
    });

    // Export CSV denda
    const finesCsvRes = await request(app)
      .get('/api/reports/fines?from=2026-12-01&to=2026-12-31&export=csv')
      .set(authHeader(staff.accessToken));
    expect(finesCsvRes.status).toBe(200);
    expect(finesCsvRes.headers['content-disposition']).toContain(
      'laporan-denda-2026-12-01_2026-12-31.csv',
    );
    expect(finesCsvRes.text.startsWith('\uFEFF')).toBe(true);
    expect(finesCsvRes.text).toContain('"LAPORAN DENDA & PENDAPATAN PERPUSTAKAAN"');
    expect(finesCsvRes.text).toContain('"[A] INFORMASI LAPORAN"');
    expect(finesCsvRes.text).toContain('"[B] RINGKASAN DENDA & PENDAPATAN"');
    expect(finesCsvRes.text).toContain(
      '"Kategori Status Denda","Jumlah Transaksi","Total Nominal (Rp)","Nominal Terformat"',
    );
    expect(finesCsvRes.text).toContain('"TOTAL KESELURUHAN",3,21000,"Rp 21.000"');
    expect(finesCsvRes.text).toContain('"[C] DAFTAR RINCIAN TRANSAKSI DENDA"');
    expect(finesCsvRes.text).toContain(
      '"No.","No. Struk","Kode Pinjam","Tgl. Denda","Nama Anggota","Kode QR Anggota"',
    );
    expect(finesCsvRes.text).toContain(`"${loan.loanCode}"`);
    expect(finesCsvRes.text).toContain('"TOTAL","3 denda"');
  });
});
