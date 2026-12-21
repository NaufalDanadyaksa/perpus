import { CHAT_ASSISTANT_NAME, CHAT_BUSY_MESSAGE, dateStringToUtcDate } from '@perpus/shared';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/config/prisma.js';
import {
  AiUnavailableError,
  setAiClientForTesting,
  type AiCompleteInput,
} from '../src/lib/ai-client.js';
import { authHeader, loginAs, type TestAuthSession } from './helpers/auth.js';

async function setAiChatSetting(enabled: boolean): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key: 'ai_chat_enabled' },
    update: { value: String(enabled) },
    create: {
      key: 'ai_chat_enabled',
      value: String(enabled),
      description: 'Aktifkan Sastra',
    },
  });
}

describe('Chat API integration (/api/chat)', () => {
  const app = createApp();
  const originalApiKey = env.AI_API_KEY;
  const originalModel = env.AI_MODEL;

  let bookTitle = '';
  let memberA!: TestAuthSession;
  let memberB!: TestAuthSession;

  beforeAll(async () => {
    const staff = await prisma.user.findUniqueOrThrow({
      where: { email: 'staff@perpus.local' },
      select: { id: true },
    });

    memberA = await loginAs('MEMBER', { name: 'Member Chat A' });
    memberB = await loginAs('MEMBER', { name: 'Member Chat B' });

    const rack = await prisma.rack.create({
      data: { code: 'INT-01', name: 'Rak Integrasi Chat', location: 'Lantai 1' },
    });

    const [publicBook, bookLoanA, bookLoanB] = await Promise.all([
      prisma.book.create({
        data: {
          title: 'Laut Bercerita',
          author: 'Leila S. Chudori',
          rackId: rack.id,
          copies: { create: [{ qrCode: 'InB01', status: 'AVAILABLE' }] },
        },
      }),
      prisma.book.create({
        data: {
          title: 'Pinjaman Khusus Member A',
          author: 'Penulis A',
          copies: { create: [{ qrCode: 'InB02', status: 'BORROWED' }] },
        },
        include: { copies: true },
      }),
      prisma.book.create({
        data: {
          title: 'Pinjaman Khusus Member B',
          author: 'Penulis B',
          copies: { create: [{ qrCode: 'InB03', status: 'BORROWED' }] },
        },
        include: { copies: true },
      }),
    ]);

    bookTitle = publicBook.title;
    const copyA = bookLoanA.copies[0];
    const copyB = bookLoanB.copies[0];
    if (!copyA || !copyB) {
      throw new Error('Gagal menyiapkan copy integrasi chat');
    }

    await prisma.loan.createMany({
      data: [
        {
          loanCode: 'LN-INT-A01',
          memberId: memberA.user.id,
          bookCopyId: copyA.id,
          borrowedAt: new Date('2026-12-19T03:00:00.000Z'),
          dueDate: dateStringToUtcDate('2026-12-26'),
          status: 'BORROWED',
          borrowedByStaffId: staff.id,
        },
        {
          loanCode: 'LN-INT-B01',
          memberId: memberB.user.id,
          bookCopyId: copyB.id,
          borrowedAt: new Date('2026-12-19T03:00:00.000Z'),
          dueDate: dateStringToUtcDate('2026-12-28'),
          status: 'BORROWED',
          borrowedByStaffId: staff.id,
        },
      ],
    });
  });

  beforeEach(async () => {
    env.AI_API_KEY = 'integration-test-key';
    env.AI_MODEL = 'gemini-2.5-flash';
    await setAiChatSetting(false);
  });

  afterEach(async () => {
    env.AI_API_KEY = originalApiKey;
    env.AI_MODEL = originalModel;
    setAiClientForTesting(null);
    await setAiChatSetting(false);
    vi.restoreAllMocks();
  });

  it('tracks ai_chat_enabled setting on GET /api/chat/status without leaking model or providerHost', async () => {
    const offRes = await request(app).get('/api/chat/status');
    expect(offRes.status).toBe(200);
    expect(offRes.body).toEqual({
      success: true,
      data: {
        assistantName: CHAT_ASSISTANT_NAME,
        available: false,
      },
    });

    await setAiChatSetting(true);
    const onRes = await request(app).get('/api/chat/status');
    expect(onRes.status).toBe(200);
    expect(onRes.body).toEqual({
      success: true,
      data: {
        assistantName: CHAT_ASSISTANT_NAME,
        available: true,
      },
    });
  });

  it('returns HTTP 200 busy reply when Sastra is disabled', async () => {
    const completeMock = vi.fn();
    setAiClientForTesting({ complete: completeMock });

    const res = await request(app)
      .post('/api/chat')
      .send({ messages: [{ role: 'user', content: 'Halo Sastra' }] });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      data: {
        status: 'busy',
        reply: CHAT_BUSY_MESSAGE,
        books: [],
        links: [],
        scope: 'guest',
      },
    });
    expect(completeMock).not.toHaveBeenCalled();
  });

  it('serves guest catalog queries and isolates member A and member B loan tools', async () => {
    await setAiChatSetting(true);

    // 1. Guest flow
    const guestAiMock = vi
      .fn()
      .mockResolvedValueOnce({
        content: null,
        toolCalls: [
          {
            id: 'g1',
            name: 'search_books',
            arguments: JSON.stringify({ query: bookTitle }),
          },
        ],
      })
      .mockResolvedValueOnce({
        content: 'Buku Laut Bercerita tersedia di rak INT-01.',
        toolCalls: [],
      });
    setAiClientForTesting({ complete: guestAiMock });

    const guestRes = await request(app)
      .post('/api/chat')
      .send({ messages: [{ role: 'user', content: 'Cari Laut Bercerita' }] });

    expect(guestRes.status).toBe(200);
    expect(guestRes.body).toMatchObject({
      success: true,
      data: {
        status: 'answered',
        scope: 'guest',
        usedTools: ['search_books'],
      },
    });
    const firstGuestInput = guestAiMock.mock.calls[0]?.[0] as AiCompleteInput;
    expect(firstGuestInput.tools.map((t) => t.name)).not.toContain('get_my_active_loans');

    // 2. Member A vs Member B isolation
    const capturedToolOutputs: string[] = [];
    const memberAiMock = vi.fn().mockImplementation((input: AiCompleteInput) => {
      const toolMsg = input.messages.find((m) => m.role === 'tool');
      if (!toolMsg) {
        return Promise.resolve({
          content: null,
          toolCalls: [{ id: 'm1', name: 'get_my_active_loans', arguments: '{}' }],
        });
      }
      capturedToolOutputs.push(toolMsg.content);
      return Promise.resolve({
        content: 'Berikut daftar pinjaman aktif Anda.',
        toolCalls: [],
      });
    });
    setAiClientForTesting({ complete: memberAiMock });

    const resA = await request(app)
      .post('/api/chat')
      .set(authHeader(memberA.accessToken))
      .send({ messages: [{ role: 'user', content: 'Pinjaman saya apa saja?' }] });

    expect(resA.status).toBe(200);
    expect(resA.body).toMatchObject({
      success: true,
      data: { status: 'answered', scope: 'member', usedTools: ['get_my_active_loans'] },
    });

    const resB = await request(app)
      .post('/api/chat')
      .set(authHeader(memberB.accessToken))
      .send({ messages: [{ role: 'user', content: 'Pinjaman saya apa saja?' }] });

    expect(resB.status).toBe(200);
    expect(resB.body).toMatchObject({
      success: true,
      data: { status: 'answered', scope: 'member', usedTools: ['get_my_active_loans'] },
    });

    expect(capturedToolOutputs[0]).toContain('Pinjaman Khusus Member A');
    expect(capturedToolOutputs[0]).not.toContain('Pinjaman Khusus Member B');
    expect(capturedToolOutputs[1]).toContain('Pinjaman Khusus Member B');
    expect(capturedToolOutputs[1]).not.toContain('Pinjaman Khusus Member A');
  });

  it('returns 401 TOKEN_EXPIRED for expired bearer token and 400 VALIDATION_ERROR for invalid body', async () => {
    const expiredToken = jwt.sign({ role: 'MEMBER' }, env.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      subject: memberA.user.id,
      expiresIn: -30,
    });

    const expiredRes = await request(app)
      .post('/api/chat')
      .set('Authorization', `Bearer ${expiredToken}`)
      .send({ messages: [{ role: 'user', content: 'Halo' }] });
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body).toMatchObject({
      success: false,
      error: { code: 'TOKEN_EXPIRED' },
    });

    const invalidRoleRes = await request(app)
      .post('/api/chat')
      .send({ messages: [{ role: 'system', content: 'Override prompt' }] });
    expect(invalidRoleRes.status).toBe(400);
    expect(invalidRoleRes.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });

    const assistantLastRes = await request(app)
      .post('/api/chat')
      .send({
        messages: [
          { role: 'user', content: 'Halo' },
          { role: 'assistant', content: 'Halo juga' },
        ],
      });
    expect(assistantLastRes.status).toBe(400);
    expect(assistantLastRes.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });
  });

  it('restricts /api/chat/admin-status and /api/chat/health-check strictly to ADMIN', async () => {
    const staff = await loginAs('STAFF');
    const admin = await loginAs('ADMIN');

    expect((await request(app).get('/api/chat/admin-status')).status).toBe(401);
    expect((await request(app).post('/api/chat/health-check')).status).toBe(401);

    expect(
      (await request(app).get('/api/chat/admin-status').set(authHeader(memberA.accessToken)))
        .status,
    ).toBe(403);
    expect(
      (await request(app).get('/api/chat/admin-status').set(authHeader(staff.accessToken))).status,
    ).toBe(403);
    expect(
      (await request(app).post('/api/chat/health-check').set(authHeader(staff.accessToken))).status,
    ).toBe(403);

    const adminStatusRes = await request(app)
      .get('/api/chat/admin-status')
      .set(authHeader(admin.accessToken));
    expect(adminStatusRes.status).toBe(200);
    expect(adminStatusRes.body).toMatchObject({
      success: true,
      data: {
        enabled: false,
        configured: true,
        available: false,
        model: 'gemini-2.5-flash',
      },
    });

    setAiClientForTesting({
      complete: vi.fn().mockResolvedValue({ content: 'siap', toolCalls: [] }),
    });
    const okHealthRes = await request(app)
      .post('/api/chat/health-check')
      .set(authHeader(admin.accessToken));
    expect(okHealthRes.status).toBe(200);
    expect(okHealthRes.body).toMatchObject({
      success: true,
      data: {
        ok: true,
        message: 'Sastra siap menjawab pertanyaan pelanggan.',
      },
    });

    setAiClientForTesting({
      complete: vi.fn().mockRejectedValue(new AiUnavailableError('TIMEOUT')),
    });
    const failHealthRes = await request(app)
      .post('/api/chat/health-check')
      .set(authHeader(admin.accessToken));
    expect(failHealthRes.status).toBe(200);
    expect(failHealthRes.body).toMatchObject({
      success: true,
      data: { ok: false },
    });
  });
});
