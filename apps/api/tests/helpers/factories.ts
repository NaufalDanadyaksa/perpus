import crypto from 'node:crypto';
import {
  buildDocumentNumber,
  dateStringToUtcDate,
  type CopyStatus,
  type DateString,
  type FineStatus,
  type FineType,
  type LoanStatus,
  type ReturnCondition,
  type UserStatus,
} from '@perpus/shared';
import bcrypt from 'bcryptjs';
import { prisma } from '../../src/config/prisma.js';
import type { Book, BookCopy, Fine, Loan } from '../../src/generated/prisma/client.js';
import { todayLocal } from '../../src/lib/clock.js';
import { userPublicSelect, type PublicUserRecord } from '../../src/lib/selects.js';
import { generateUniqueQrCodes } from '../../src/modules/qr/qr-code.service.js';
import { TEST_STAFF_EMAIL } from '../setup.js';

let factorySequence = 1;

function nextSeq(): number {
  const current = factorySequence;
  factorySequence += 1;
  return current;
}

export interface CreateMemberOverrides {
  name?: string;
  email?: string;
  password?: string;
  phone?: string | null;
  address?: string | null;
  status?: UserStatus;
  suspendedReason?: string | null;
}

export async function createMember(
  overrides: CreateMemberOverrides = {},
): Promise<{ user: PublicUserRecord; plainPassword: string }> {
  const seq = nextSeq();
  const plainPassword = overrides.password ?? 'Member12345';
  const passwordHash = await bcrypt.hash(plainPassword, 10);
  const email = (
    overrides.email ?? `member-${String(seq)}-${crypto.randomBytes(3).toString('hex')}@perpus.local`
  )
    .trim()
    .toLowerCase();

  const user = await prisma.$transaction(async (tx) => {
    const [memberQrCode] = await generateUniqueQrCodes(tx, 1);
    if (!memberQrCode) {
      throw new Error('Gagal membuat QR member untuk test factory');
    }

    return tx.user.create({
      data: {
        name: overrides.name ?? `Member Test ${String(seq)}`,
        email,
        passwordHash,
        phone:
          overrides.phone !== undefined
            ? overrides.phone
            : `0812000${String(seq).padStart(5, '0')}`,
        address: overrides.address !== undefined ? overrides.address : 'Jl. Uji Coba No. 1',
        role: 'MEMBER',
        status: overrides.status ?? 'ACTIVE',
        memberQrCode,
        suspendedReason: overrides.suspendedReason ?? null,
      },
      select: userPublicSelect,
    });
  });

  return { user, plainPassword };
}

export interface CreateBookOverrides {
  title?: string;
  author?: string;
  publisher?: string | null;
  publishYear?: number | null;
  isbn?: string | null;
  synopsis?: string | null;
  pages?: number | null;
  language?: string;
  rackId?: string | null;
  categoryIds?: string[];
  copyStatus?: CopyStatus;
}

export async function createBookWithCopies(
  copyCount = 1,
  overrides: CreateBookOverrides = {},
): Promise<{ book: Book; copies: BookCopy[] }> {
  const seq = nextSeq();

  return prisma.$transaction(async (tx) => {
    const book = await tx.book.create({
      data: {
        title: overrides.title ?? `Buku Uji ${String(seq)}`,
        author: overrides.author ?? `Penulis Uji ${String(seq)}`,
        publisher: overrides.publisher !== undefined ? overrides.publisher : 'Penerbit Aksara',
        publishYear: overrides.publishYear !== undefined ? overrides.publishYear : 2025,
        isbn: overrides.isbn !== undefined ? overrides.isbn : null,
        synopsis: overrides.synopsis !== undefined ? overrides.synopsis : 'Sinopsis buku uji.',
        pages: overrides.pages !== undefined ? overrides.pages : 240,
        language: overrides.language ?? 'Indonesia',
        rackId: overrides.rackId ?? null,
      },
    });

    if (overrides.categoryIds && overrides.categoryIds.length > 0) {
      await tx.bookCategory.createMany({
        data: overrides.categoryIds.map((categoryId) => ({
          bookId: book.id,
          categoryId,
        })),
        skipDuplicates: true,
      });
    }

    let copies: BookCopy[] = [];
    if (copyCount > 0) {
      const qrCodes = await generateUniqueQrCodes(tx, copyCount);
      await tx.bookCopy.createMany({
        data: qrCodes.map((qrCode) => ({
          bookId: book.id,
          qrCode,
          status: overrides.copyStatus ?? 'AVAILABLE',
        })),
      });

      copies = await tx.bookCopy.findMany({
        where: { bookId: book.id },
        orderBy: { createdAt: 'asc' },
      });
    }

    return { book, copies };
  });
}

export interface CreateLoanInput {
  memberId: string;
  bookCopyId: string;
  borrowedByStaffId?: string;
  returnedByStaffId?: string | null;
  borrowedAt?: Date;
  dueDate?: DateString;
  returnedAt?: Date | null;
  status?: LoanStatus;
  renewalCount?: number;
  returnCondition?: ReturnCondition | null;
  returnNotes?: string | null;
  loanCode?: string;
}

export async function createLoan(input: CreateLoanInput): Promise<Loan> {
  const seq = nextSeq();
  const status: LoanStatus = input.status ?? 'BORROWED';
  const today = todayLocal();
  const dueDateStr = input.dueDate ?? today;

  let staffId = input.borrowedByStaffId;
  if (!staffId) {
    const staff = await prisma.user.findUnique({
      where: { email: TEST_STAFF_EMAIL },
      select: { id: true },
    });
    if (!staff) {
      throw new Error('User staff seed tidak ditemukan untuk createLoan');
    }
    staffId = staff.id;
  }

  return prisma.$transaction(async (tx) => {
    const loan = await tx.loan.create({
      data: {
        loanCode: input.loanCode ?? buildDocumentNumber('LN', today, 5000 + seq),
        memberId: input.memberId,
        bookCopyId: input.bookCopyId,
        borrowedAt: input.borrowedAt ?? new Date(),
        dueDate: dateStringToUtcDate(dueDateStr),
        returnedAt: input.returnedAt ?? (status === 'RETURNED' ? new Date() : null),
        status,
        renewalCount: input.renewalCount ?? 0,
        returnCondition: input.returnCondition ?? (status === 'RETURNED' ? 'GOOD' : null),
        returnNotes: input.returnNotes ?? null,
        borrowedByStaffId: staffId,
        returnedByStaffId: input.returnedByStaffId ?? (status === 'RETURNED' ? staffId : null),
      },
    });

    if (status === 'BORROWED') {
      await tx.bookCopy.update({
        where: { id: input.bookCopyId },
        data: { status: 'BORROWED' },
      });
    }

    return loan;
  });
}

export interface CreateFineInput {
  loanId: string;
  memberId: string;
  type?: FineType;
  overdueDays?: number;
  amount?: number;
  status?: FineStatus;
  notes?: string | null;
  receiptNumber?: string | null;
  paidAt?: Date | null;
  paidByStaffId?: string | null;
  waivedByAdminId?: string | null;
  waivedAt?: Date | null;
  waiveReason?: string | null;
}

export async function createFine(input: CreateFineInput): Promise<Fine> {
  return prisma.fine.create({
    data: {
      loanId: input.loanId,
      memberId: input.memberId,
      type: input.type ?? 'LATE',
      overdueDays: input.overdueDays ?? 2,
      amount: input.amount ?? 4000,
      status: input.status ?? 'UNPAID',
      notes: input.notes ?? null,
      receiptNumber: input.receiptNumber ?? null,
      paidAt: input.paidAt ?? null,
      paidByStaffId: input.paidByStaffId ?? null,
      waivedByAdminId: input.waivedByAdminId ?? null,
      waivedAt: input.waivedAt ?? null,
      waiveReason: input.waiveReason ?? null,
    },
  });
}
