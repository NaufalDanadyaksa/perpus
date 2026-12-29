import { CHAT_TOOL_NAMES, dateStringToUtcDate } from '@perpus/shared';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { prisma } from '../../../config/prisma.js';
import { resetClock, setClockForTesting } from '../../../lib/clock.js';
import {
  defineChatTool,
  executeToolCall,
  getRegisteredChatTools,
  getToolsForActor,
} from '../chat.tools.js';

function assertCompatibleJsonSchema(schema: unknown, path = 'root'): void {
  if (typeof schema !== 'object' || schema === null) {
    return;
  }

  if (Array.isArray(schema)) {
    schema.forEach((item, index) => {
      assertCompatibleJsonSchema(item, `${path}[${String(index)}]`);
    });
    return;
  }

  const forbiddenKeys = ['$schema', '$ref', 'oneOf', 'anyOf'];
  for (const [key, value] of Object.entries(schema as Record<string, unknown>)) {
    expect(forbiddenKeys, `Forbidden JSON Schema key "${key}" at ${path}`).not.toContain(key);
    assertCompatibleJsonSchema(value, `${path}.${key}`);
  }
}

describe('chat.tools (public tools registry & execution)', () => {
  let seededBookId = '';

  beforeAll(async () => {
    const rack = await prisma.rack.create({
      data: {
        code: 'TLS-01',
        name: 'Rak Tool Uji',
        location: 'Lantai 2 · Sayap Selatan',
      },
    });

    const category = await prisma.category.create({
      data: { name: 'Sejarah Tool', slug: 'sejarah-tool' },
    });

    const book = await prisma.book.create({
      data: {
        title: 'Bumi Manusia',
        author: 'Pramoedya Ananta Toer',
        publisher: 'Lentera Dipantara',
        publishYear: 1980,
        synopsis: 'Kisah Minke pada masa kolonial Hindia Belanda.',
        rackId: rack.id,
        categories: { create: [{ categoryId: category.id }] },
        copies: {
          create: [{ qrCode: 'TlB01', status: 'AVAILABLE' }],
        },
      },
    });
    seededBookId = book.id;

    await prisma.holiday.upsert({
      where: { date: dateStringToUtcDate('2026-12-25') },
      update: { name: 'Hari Natal' },
      create: {
        date: dateStringToUtcDate('2026-12-25'),
        name: 'Hari Natal',
      },
    });
  });

  afterEach(() => {
    resetClock();
  });

  it('registers JSON Schemas without $schema, $ref, oneOf, or anyOf and exposes public tools to all actors', () => {
    const tools = getRegisteredChatTools();
    expect(tools.length).toBeGreaterThanOrEqual(5);

    for (const tool of tools) {
      assertCompatibleJsonSchema(tool.parameters, tool.name);
    }

    const guestTools = getToolsForActor(null).map((t) => t.name);
    expect(guestTools).toEqual(
      expect.arrayContaining([
        'search_books',
        'get_book_detail',
        'list_categories',
        'get_library_schedule',
        'get_library_rules',
      ]),
    );

    const staffTools = getToolsForActor({
      id: '11111111-1111-4111-8111-111111111111',
      role: 'STAFF',
    });
    expect(staffTools.map((t) => t.name)).toEqual(guestTools);
  });

  it('executes search_books and get_book_detail without exposing PII or qrCode', async () => {
    const searchRes = await executeToolCall(
      { actor: null },
      {
        id: 'call_1',
        name: 'search_books',
        arguments: JSON.stringify({ query: 'Bumi Manusia', availableOnly: true }),
      },
    );

    expect(searchRes.ok).toBe(true);
    expect(searchRes.books).toHaveLength(1);
    expect(searchRes.books?.[0]).toMatchObject({
      id: seededBookId,
      title: 'Bumi Manusia',
      availableCopies: 1,
      rackCode: 'TLS-01',
    });
    expect(JSON.stringify(searchRes)).not.toContain('TlB01');
    expect(JSON.stringify(searchRes)).not.toContain('passwordHash');

    const detailRes = await executeToolCall(
      { actor: null },
      {
        id: 'call_2',
        name: 'get_book_detail',
        arguments: JSON.stringify({ bookId: seededBookId }),
      },
    );

    expect(detailRes.ok).toBe(true);
    expect(detailRes.data['found']).toBe(true);
    expect(detailRes.links).toEqual([{ label: 'Bumi Manusia', to: `/books/${seededBookId}` }]);
    expect(JSON.stringify(detailRes)).not.toContain('TlB01');
  });

  it('executes list_categories, get_library_schedule, and get_library_rules accurately', async () => {
    const catRes = await executeToolCall(
      { actor: null },
      { id: 'call_3', name: 'list_categories', arguments: '{}' },
    );
    expect(catRes.ok).toBe(true);
    expect(catRes.data['totalCategories']).toBeGreaterThanOrEqual(1);

    setClockForTesting(() => new Date('2026-12-24T04:00:00.000Z'));
    const schedRes = await executeToolCall(
      { actor: null },
      { id: 'call_4', name: 'get_library_schedule', arguments: JSON.stringify({ days: 5 }) },
    );
    expect(schedRes.ok).toBe(true);
    expect(schedRes.links).toEqual([
      { label: 'Jam Operasional & Hari Libur', to: '/operating-hours' },
    ]);
    const days = schedRes.data['days'] as Array<{
      date: string;
      isOpen: boolean;
      holidayName: string | null;
    }>;
    const christmas = days.find((d) => d.date === '2026-12-25');
    expect(christmas).toMatchObject({ isOpen: false, holidayName: 'Hari Natal' });

    const rulesRes = await executeToolCall(
      { actor: null },
      { id: 'call_5', name: 'get_library_rules', arguments: '' },
    );
    expect(rulesRes.ok).toBe(true);
    expect(rulesRes.data['policies']).toMatchObject({
      maxBooksPerMember: 3,
      loanDurationDays: 7,
      lateFinePerDay: 2000,
    });
    expect(JSON.stringify(rulesRes.data)).not.toContain('aiChatEnabled');
    expect(JSON.stringify(rulesRes.data)).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('rejects unknown tools, malformed JSON, and invalid arguments cleanly', async () => {
    const unknown = await executeToolCall(
      { actor: null },
      { id: 'call_u', name: 'drop_database', arguments: '{}' },
    );
    expect(unknown).toMatchObject({
      ok: false,
      data: { error: 'UNKNOWN_TOOL' },
    });

    const badJson = await executeToolCall(
      { actor: null },
      { id: 'call_j', name: 'search_books', arguments: '{not-valid-json' },
    );
    expect(badJson).toMatchObject({
      ok: false,
      data: { error: 'INVALID_ARGUMENTS' },
    });

    const missingFilter = await executeToolCall(
      { actor: null },
      { id: 'call_m', name: 'search_books', arguments: '{}' },
    );
    expect(missingFilter).toMatchObject({
      ok: false,
      data: { error: 'INVALID_ARGUMENTS' },
    });

    const badUuid = await executeToolCall(
      { actor: null },
      {
        id: 'call_id',
        name: 'get_book_detail',
        arguments: JSON.stringify({ bookId: 'bukan-uuid' }),
      },
    );
    expect(badUuid).toMatchObject({
      ok: false,
      data: { error: 'INVALID_ARGUMENTS' },
    });

    const overDays = await executeToolCall(
      { actor: null },
      { id: 'call_d', name: 'get_library_schedule', arguments: JSON.stringify({ days: 30 }) },
    );
    expect(overDays).toMatchObject({
      ok: false,
      data: { error: 'INVALID_ARGUMENTS' },
    });
  });

  it('catches unexpected handler errors and returns TOOL_FAILED', async () => {
    const failingTool = defineChatTool({
      name: 'list_categories',
      description: 'Failing test tool',
      access: 'public',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
      argsSchema: z.object({}).strict(),
      handler() {
        return Promise.reject(new Error('Simulated DB failure'));
      },
    });

    const res = await failingTool.execute({ actor: null }, {});
    expect(res).toMatchObject({
      toolName: 'list_categories',
      ok: false,
      data: { error: 'TOOL_FAILED' },
    });
  });
});

describe('chat.tools (member tools & strict ownership isolation)', () => {
  let staffId = '';
  let memberAId = '';
  let memberBId = '';

  const memberAPii = {
    email: 'member.a.rahasia@perpus.local',
    phone: '081299990001',
    address: 'Jl. Rahasia Blok A No. 10',
    memberQrCode: 'MmA01',
    copyQrCodeA1: 'CpA01',
    copyQrCodeA2: 'CpA02',
  };

  const memberBPii = {
    email: 'member.b.rahasia@perpus.local',
    phone: '081299990002',
    address: 'Jl. Rahasia Blok B No. 20',
    memberQrCode: 'MmB02',
    copyQrCodeB1: 'CpB01',
  };

  beforeAll(async () => {
    const staff = await prisma.user.findUniqueOrThrow({
      where: { email: 'staff@perpus.local' },
      select: { id: true },
    });
    staffId = staff.id;

    const [memberA, memberB] = await Promise.all([
      prisma.user.create({
        data: {
          name: 'Anggota A Chat',
          email: memberAPii.email,
          passwordHash: '$2a$10$hashmemberachat000000000000000000000000000000000000000',
          phone: memberAPii.phone,
          address: memberAPii.address,
          role: 'MEMBER',
          status: 'ACTIVE',
          memberQrCode: memberAPii.memberQrCode,
        },
      }),
      prisma.user.create({
        data: {
          name: 'Anggota B Chat',
          email: memberBPii.email,
          passwordHash: '$2a$10$hashmemberbchat000000000000000000000000000000000000000',
          phone: memberBPii.phone,
          address: memberBPii.address,
          role: 'MEMBER',
          status: 'ACTIVE',
          memberQrCode: memberBPii.memberQrCode,
        },
      }),
    ]);
    memberAId = memberA.id;
    memberBId = memberB.id;

    const [bookA1, bookA2, bookB1] = await Promise.all([
      prisma.book.create({
        data: {
          title: 'Buku Milik A Terlambat',
          author: 'Penulis A1',
          copies: { create: [{ qrCode: memberAPii.copyQrCodeA1, status: 'BORROWED' }] },
        },
        include: { copies: true },
      }),
      prisma.book.create({
        data: {
          title: 'Buku Milik A Aktif',
          author: 'Penulis A2',
          copies: { create: [{ qrCode: memberAPii.copyQrCodeA2, status: 'BORROWED' }] },
        },
        include: { copies: true },
      }),
      prisma.book.create({
        data: {
          title: 'Buku Rahasia Milik B',
          author: 'Penulis B1',
          copies: { create: [{ qrCode: memberBPii.copyQrCodeB1, status: 'BORROWED' }] },
        },
        include: { copies: true },
      }),
    ]);

    const copyA1 = bookA1.copies[0];
    const copyA2 = bookA2.copies[0];
    const copyB1 = bookB1.copies[0];
    if (!copyA1 || !copyA2 || !copyB1) {
      throw new Error('Gagal membuat eksemplar uji member');
    }

    const [loanA1, , loanB1] = await Promise.all([
      prisma.loan.create({
        data: {
          loanCode: 'LN-CHAT-A01',
          memberId: memberAId,
          bookCopyId: copyA1.id,
          borrowedAt: new Date('2026-12-01T03:00:00.000Z'),
          dueDate: dateStringToUtcDate('2026-12-18'),
          status: 'BORROWED',
          renewalCount: 0,
          borrowedByStaffId: staffId,
        },
      }),
      prisma.loan.create({
        data: {
          loanCode: 'LN-CHAT-A02',
          memberId: memberAId,
          bookCopyId: copyA2.id,
          borrowedAt: new Date('2026-12-19T03:00:00.000Z'),
          dueDate: dateStringToUtcDate('2026-12-26'),
          status: 'BORROWED',
          renewalCount: 0,
          borrowedByStaffId: staffId,
        },
      }),
      prisma.loan.create({
        data: {
          loanCode: 'LN-CHAT-B01',
          memberId: memberBId,
          bookCopyId: copyB1.id,
          borrowedAt: new Date('2026-12-19T03:00:00.000Z'),
          dueDate: dateStringToUtcDate('2026-12-28'),
          status: 'BORROWED',
          renewalCount: 0,
          borrowedByStaffId: staffId,
        },
      }),
    ]);

    await prisma.fine.createMany({
      data: [
        {
          loanId: loanA1.id,
          memberId: memberAId,
          type: 'LATE',
          overdueDays: 2,
          amount: 4000,
          status: 'UNPAID',
          notes: 'Catatan internal petugas A',
        },
        {
          receiptNumber: 'FIN-CHAT-A01',
          loanId: loanA1.id,
          memberId: memberAId,
          type: 'DAMAGED',
          overdueDays: 0,
          amount: 25000,
          status: 'PAID',
          paidAt: new Date('2026-12-20T05:00:00.000Z'),
          paidByStaffId: staffId,
          notes: 'Catatan internal lunas A',
        },
        {
          loanId: loanB1.id,
          memberId: memberBId,
          type: 'LATE',
          overdueDays: 5,
          amount: 10000,
          status: 'UNPAID',
          notes: 'Catatan internal petugas B',
        },
      ],
    });
  });

  afterEach(() => {
    resetClock();
  });

  it('exposes member tools only to MEMBER and never accepts memberId/userId parameters', () => {
    const memberTools = getToolsForActor({ id: memberAId, role: 'MEMBER' });
    expect(memberTools.map((t) => t.name)).toEqual([...CHAT_TOOL_NAMES]);

    for (const tool of memberTools) {
      const props = (tool.parameters['properties'] ?? {}) as Record<string, unknown>;
      expect(props['memberId']).toBeUndefined();
      expect(props['userId']).toBeUndefined();
    }

    const guestToolNames = getToolsForActor(null).map((t) => t.name);
    const staffToolNames = getToolsForActor({ id: staffId, role: 'STAFF' }).map((t) => t.name);
    const adminToolNames = getToolsForActor({
      id: '11111111-1111-4111-8111-111111111111',
      role: 'ADMIN',
    }).map((t) => t.name);

    for (const names of [guestToolNames, staffToolNames, adminToolNames]) {
      expect(names).not.toContain('get_my_active_loans');
      expect(names).not.toContain('get_my_fines');
      expect(names).not.toContain('get_my_borrow_eligibility');
    }
  });

  it('blocks guest, STAFF, and ADMIN from executing member tools with LOGIN_REQUIRED', async () => {
    const actors = [
      null,
      { id: staffId, role: 'STAFF' as const },
      { id: '11111111-1111-4111-8111-111111111111', role: 'ADMIN' as const },
    ];

    for (const actor of actors) {
      for (const toolName of [
        'get_my_active_loans',
        'get_my_fines',
        'get_my_borrow_eligibility',
      ] as const) {
        const res = await executeToolCall(
          { actor },
          { id: `call_${toolName}`, name: toolName, arguments: '{}' },
        );
        expect(res).toMatchObject({
          toolName,
          ok: false,
          data: { error: 'LOGIN_REQUIRED' },
          links: [{ label: 'Masuk Akun Member', to: '/login' }],
        });
      }
    }
  });

  it('isolates member A and member B data and strips all PII/internal fields', async () => {
    // Monday 2026-12-21 10:00 WIB (03:00 UTC)
    setClockForTesting(() => new Date('2026-12-21T03:00:00.000Z'));

    const actorA = { id: memberAId, role: 'MEMBER' as const };
    const actorB = { id: memberBId, role: 'MEMBER' as const };

    // Injection attempt: passing memberId to strict tool schema must fail
    const injectionAttempt = await executeToolCall(
      { actor: actorA },
      {
        id: 'call_inj',
        name: 'get_my_active_loans',
        arguments: JSON.stringify({ memberId: memberBId }),
      },
    );
    expect(injectionAttempt).toMatchObject({
      ok: false,
      data: { error: 'INVALID_ARGUMENTS' },
    });

    const loansA = await executeToolCall(
      { actor: actorA },
      { id: 'call_la', name: 'get_my_active_loans', arguments: '{}' },
    );
    expect(loansA.ok).toBe(true);
    expect(loansA.data['totalActiveLoans']).toBe(2);
    expect(loansA.data['overdueCount']).toBe(1);
    const loansAList = loansA.data['loans'] as Array<{
      loanCode: string;
      bookTitle: string;
      isOverdue: boolean;
      overdueOperationalDays: number;
      estimatedLateFine: number;
      canRenew: boolean;
    }>;
    expect(loansAList.map((l) => l.loanCode)).toEqual(['LN-CHAT-A01', 'LN-CHAT-A02']);
    expect(loansAList[0]).toMatchObject({
      bookTitle: 'Buku Milik A Terlambat',
      isOverdue: true,
      overdueOperationalDays: 2, // Sat Dec 19 + Mon Dec 21 (Sun Dec 20 closed)
      estimatedLateFine: 4000,
      canRenew: false,
    });
    expect(loansAList[1]?.canRenew).toBe(false); // blocked by unpaid fines & other overdue loan

    const finesAUnpaid = await executeToolCall(
      { actor: actorA },
      { id: 'call_fa', name: 'get_my_fines', arguments: '{}' },
    );
    expect(finesAUnpaid.ok).toBe(true);
    expect(finesAUnpaid.data).toMatchObject({
      filterStatus: 'UNPAID',
      unpaidCount: 1,
      unpaidTotal: 4000,
    });

    const finesAPaid = await executeToolCall(
      { actor: actorA },
      { id: 'call_fap', name: 'get_my_fines', arguments: JSON.stringify({ status: 'PAID' }) },
    );
    expect(finesAPaid.ok).toBe(true);
    expect(finesAPaid.data['filterStatus']).toBe('PAID');
    expect((finesAPaid.data['fines'] as unknown[]).length).toBe(1);

    const eligA = await executeToolCall(
      { actor: actorA },
      { id: 'call_ea', name: 'get_my_borrow_eligibility', arguments: '{}' },
    );
    expect(eligA.ok).toBe(true);
    expect(eligA.data).toMatchObject({
      eligible: false,
      activeLoansCount: 2,
      remainingQuota: 1,
      unpaidFinesTotal: 4000,
      overdueLoansCount: 1,
    });

    const loansB = await executeToolCall(
      { actor: actorB },
      { id: 'call_lb', name: 'get_my_active_loans', arguments: '{}' },
    );
    expect(loansB.ok).toBe(true);
    expect(loansB.data['totalActiveLoans']).toBe(1);
    expect((loansB.data['loans'] as Array<{ loanCode: string }>)[0]?.loanCode).toBe('LN-CHAT-B01');

    // Cross-tenant isolation check
    const serializedA = JSON.stringify([loansA, finesAUnpaid, finesAPaid, eligA]);
    expect(serializedA).not.toContain('Buku Rahasia Milik B');
    expect(serializedA).not.toContain('LN-CHAT-B01');
    expect(serializedA).not.toContain('10000');

    const serializedB = JSON.stringify(loansB);
    expect(serializedB).not.toContain('Buku Milik A');
    expect(serializedB).not.toContain('LN-CHAT-A01');

    // PII & internal notes exclusion check across all outputs
    const allSerialized = `${serializedA}${serializedB}`;
    for (const secret of [
      memberAPii.email,
      memberAPii.phone,
      memberAPii.address,
      memberAPii.memberQrCode,
      memberAPii.copyQrCodeA1,
      memberAPii.copyQrCodeA2,
      memberBPii.email,
      memberBPii.phone,
      memberBPii.address,
      memberBPii.memberQrCode,
      memberBPii.copyQrCodeB1,
      staffId,
      'Catatan internal',
      'passwordHash',
    ]) {
      expect(allSerialized).not.toContain(secret);
    }
  });
});
