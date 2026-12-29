import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { authHeader, loginAs } from '../helpers/auth.js';
import { freezeDate } from '../helpers/clock.js';

describe('Operating Hours & Holidays integration (/api/operating-hours, /api/holidays)', () => {
  const app = createApp();

  it('computes open/closed status accurately using mocked WIB clock (Monday open, Sunday closed, Holiday closed)', async () => {
    const admin = await loginAs('ADMIN');

    // Tambah hari libur Natal 2026-12-25 (Jumat)
    const addHoliday = await request(app)
      .post('/api/holidays')
      .set(authHeader(admin.accessToken))
      .send({
        date: '2026-12-25',
        name: 'Hari Raya Natal',
        description: 'Libur nasional',
      });
    expect(addHoliday.status).toBe(201);

    // Senin 2026-12-14 pukul 10:00 WIB → buka
    freezeDate('2026-12-14', '10:00:00');
    const monRes = await request(app).get('/api/operating-hours');
    expect(monRes.status).toBe(200);
    expect(monRes.body).toMatchObject({
      success: true,
      data: {
        status: {
          isOpenNow: true,
          today: { date: '2026-12-14', dayOfWeek: 1, isOpen: true },
        },
      },
    });

    // Pastikan urutan tampilan dimulai Senin (1) dan berakhir Minggu (0)
    const hours = (monRes.body as { data: { hours: Array<{ dayOfWeek: number }> } }).data.hours;
    expect(hours.map((h) => h.dayOfWeek)).toEqual([1, 2, 3, 4, 5, 6, 0]);

    // Minggu 2026-12-13 pukul 10:00 WIB → tutup
    freezeDate('2026-12-13', '10:00:00');
    const sunRes = await request(app).get('/api/operating-hours');
    expect(sunRes.body).toMatchObject({
      success: true,
      data: {
        status: {
          isOpenNow: false,
          today: { date: '2026-12-13', dayOfWeek: 0, isOpen: false },
          nextOpenDate: '2026-12-14',
        },
      },
    });

    // Jumat 2026-12-25 pukul 10:00 WIB (libur) → tutup + holidayName
    freezeDate('2026-12-25', '10:00:00');
    const holidayRes = await request(app).get('/api/operating-hours');
    expect(holidayRes.body).toMatchObject({
      success: true,
      data: {
        status: {
          isOpenNow: false,
          today: {
            date: '2026-12-25',
            isOpen: false,
            holidayName: 'Hari Raya Natal',
          },
          nextOpenDate: '2026-12-26',
        },
      },
    });
  });

  it('rejects PUT /operating-hours with all days closed (400) and allows ADMIN valid update', async () => {
    const admin = await loginAs('ADMIN');
    const staff = await loginAs('STAFF');

    const allClosed = Array.from({ length: 7 }, (_, dayOfWeek) => ({
      dayOfWeek,
      isOpen: false,
      openTime: '08:00',
      closeTime: '17:00',
    }));

    const badRes = await request(app)
      .put('/api/operating-hours')
      .set(authHeader(admin.accessToken))
      .send({ hours: allClosed });
    expect(badRes.status).toBe(400);
    expect(badRes.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });

    const validHours = Array.from({ length: 7 }, (_, dayOfWeek) => ({
      dayOfWeek,
      isOpen: dayOfWeek !== 0,
      openTime: '09:00',
      closeTime: dayOfWeek === 6 ? '14:00' : '18:00',
    }));

    const staffRes = await request(app)
      .put('/api/operating-hours')
      .set(authHeader(staff.accessToken))
      .send({ hours: validHours });
    expect(staffRes.status).toBe(403);

    const adminRes = await request(app)
      .put('/api/operating-hours')
      .set(authHeader(admin.accessToken))
      .send({ hours: validHours });
    expect(adminRes.status).toBe(200);
    const updatedHours = (
      adminRes.body as { data: { hours: Array<{ dayOfWeek: number; openTime: string }> } }
    ).data.hours;
    expect(updatedHours[0]).toMatchObject({ dayOfWeek: 1, openTime: '09:00' });
  });

  it('rejects duplicate holiday date with 409 HOLIDAY_EXISTS, lists sorted DateStrings, and deletes holiday', async () => {
    const admin = await loginAs('ADMIN');

    const create1 = await request(app)
      .post('/api/holidays')
      .set(authHeader(admin.accessToken))
      .send({ date: '2027-01-01', name: 'Tahun Baru 2027' });
    expect(create1.status).toBe(201);
    const createdId = (create1.body as { data: { id: string } }).data.id;

    const dup = await request(app)
      .post('/api/holidays')
      .set(authHeader(admin.accessToken))
      .send({ date: '2027-01-01', name: 'Duplikat Tahun Baru' });
    expect(dup.status).toBe(409);
    expect(dup.body).toMatchObject({
      success: false,
      error: { code: 'HOLIDAY_EXISTS' },
    });

    const listRes = await request(app).get('/api/holidays?year=2027');
    expect(listRes.status).toBe(200);
    expect(listRes.body).toMatchObject({
      success: true,
      data: [{ id: createdId, date: '2027-01-01', name: 'Tahun Baru 2027' }],
    });

    const delRes = await request(app)
      .delete(`/api/holidays/${createdId}`)
      .set(authHeader(admin.accessToken));
    expect(delRes.status).toBe(200);

    const afterDel = await request(app).get('/api/holidays?year=2027');
    expect((afterDel.body as { data: unknown[] }).data).toHaveLength(0);
  });
});
