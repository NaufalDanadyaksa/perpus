import {
  CHAT_LIMITS,
  FINE_STATUSES,
  formatRupiah,
  uuidSchema,
  type ChatBookCardDto,
  type ChatLinkDto,
  type ChatToolName,
} from '@perpus/shared';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import type { AiToolCall, AiToolDefinition } from '../../lib/ai-client.js';
import { todayLocal } from '../../lib/clock.js';
import { logger } from '../../lib/logger.js';
import type { AuthRequestUser } from '../../types/express.d.ts';
import { evaluateMemberEligibility } from '../loans/member-eligibility.service.js';
import { getOperatingCalendar } from '../operating-hours/calendar.service.js';
import { getPublicSettings, getSettings } from '../settings/settings.service.js';
import { buildLibraryRulesKnowledge } from './chat.knowledge.js';
import {
  getActiveLoansForMember,
  getBookDetailForChat,
  getFinesForMember,
  getScheduleForChat,
  listCategoriesForChat,
  searchBooksForChat,
} from './chat.repository.js';

export type ChatActor = AuthRequestUser | null;
export type ChatToolAccess = 'public' | 'member';

export interface ChatToolContext {
  actor: ChatActor;
}

export interface ChatToolHandlerOutput {
  data: Record<string, unknown>;
  books?: ChatBookCardDto[];
  links?: ChatLinkDto[];
}

export interface ChatToolExecutionResult {
  toolName: string;
  ok: boolean;
  data: Record<string, unknown>;
  books?: ChatBookCardDto[];
  links?: ChatLinkDto[];
}

export interface ChatToolDefinition<TSchema extends z.ZodType> {
  name: ChatToolName;
  description: string;
  access: ChatToolAccess;
  parameters: Record<string, unknown>;
  argsSchema: TSchema;
  handler: (ctx: ChatToolContext, args: z.infer<TSchema>) => Promise<ChatToolHandlerOutput>;
}

export interface RegisteredChatTool {
  readonly name: ChatToolName;
  readonly description: string;
  readonly access: ChatToolAccess;
  readonly parameters: Record<string, unknown>;
  execute: (ctx: ChatToolContext, rawArgs: unknown) => Promise<ChatToolExecutionResult>;
}

export function defineChatTool<TSchema extends z.ZodType>(
  definition: ChatToolDefinition<TSchema>,
): RegisteredChatTool {
  return {
    name: definition.name,
    description: definition.description,
    access: definition.access,
    parameters: definition.parameters,
    async execute(ctx: ChatToolContext, rawArgs: unknown): Promise<ChatToolExecutionResult> {
      const parsed = definition.argsSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return {
          toolName: definition.name,
          ok: false,
          data: {
            error: 'INVALID_ARGUMENTS',
            message: parsed.error.issues[0]?.message ?? 'Argumen tool tidak valid.',
          },
        };
      }

      try {
        const result = await definition.handler(ctx, parsed.data);
        return {
          toolName: definition.name,
          ok: true,
          data: result.data,
          ...(result.books ? { books: result.books } : {}),
          ...(result.links ? { links: result.links } : {}),
        };
      } catch (err: unknown) {
        logger.warn({ toolName: definition.name, err }, 'Eksekusi tool chat gagal');
        return {
          toolName: definition.name,
          ok: false,
          data: {
            error: 'TOOL_FAILED',
            message: 'Data sementara tidak dapat diambil dari sistem perpustakaan.',
          },
        };
      }
    },
  };
}

const searchBooksArgsSchema = z
  .object({
    query: z.string().trim().min(1).max(100).optional(),
    category: z.string().trim().min(1).max(80).optional(),
    author: z.string().trim().min(1).max(100).optional(),
    availableOnly: z.boolean().optional(),
    limit: z.number().int().min(1).max(CHAT_LIMITS.MAX_BOOK_RESULTS).optional(),
  })
  .strict()
  .refine((val) => Boolean(val.query || val.category || val.author), {
    error: 'Minimal satu filter (query, category, atau author) wajib diisi.',
  });

const searchBooksTool = defineChatTool({
  name: 'search_books',
  description:
    'Mencari buku di katalog perpustakaan berdasarkan kata kunci judul/sinopsis/penerbit, nama kategori, atau nama penulis, beserta jumlah stok tersedia dan lokasi rak.',
  access: 'public',
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'Kata kunci judul, topik, sinopsis, atau penerbit (maks 100 karakter)',
      },
      category: {
        type: 'string',
        description: 'Nama kategori buku (mis. Fiksi, Sejarah, Teknologi)',
      },
      author: {
        type: 'string',
        description: 'Nama penulis buku',
      },
      availableOnly: {
        type: 'boolean',
        description: 'Jika true, hanya menampilkan buku yang memiliki eksemplar tersedia saat ini',
      },
      limit: {
        type: 'integer',
        minimum: 1,
        maximum: CHAT_LIMITS.MAX_BOOK_RESULTS,
        description: 'Jumlah maksimal hasil (1 sampai 5)',
      },
    },
    additionalProperties: false,
  },
  argsSchema: searchBooksArgsSchema,
  async handler(_ctx, args) {
    const items = await searchBooksForChat(args);
    const books: ChatBookCardDto[] = items.slice(0, CHAT_LIMITS.MAX_BOOK_CARDS).map((item) => ({
      id: item.id,
      title: item.title,
      author: item.author,
      coverUrl: item.coverUrl,
      availableCopies: item.availableCopies,
      rackCode: item.rack?.code ?? null,
    }));

    return {
      data: {
        totalFound: items.length,
        books: items.map((item) => ({
          id: item.id,
          title: item.title,
          author: item.author,
          publishYear: item.publishYear,
          categories: item.categories,
          rack: item.rack,
          totalCopies: item.totalCopies,
          availableCopies: item.availableCopies,
          averageRating: item.averageRating,
          reviewCount: item.reviewCount,
        })),
      },
      books,
    };
  },
});

const getBookDetailArgsSchema = z
  .object({
    bookId: uuidSchema,
  })
  .strict();

const getBookDetailTool = defineChatTool({
  name: 'get_book_detail',
  description:
    'Mengambil detail lengkap satu buku berdasarkan bookId (UUID), termasuk sinopsis, penerbit, tahun terbit, kategori, lokasi rak, rating, dan ringkasan ketersediaan eksemplar.',
  access: 'public',
  parameters: {
    type: 'object',
    properties: {
      bookId: {
        type: 'string',
        description: 'UUID buku yang diperoleh dari hasil search_books',
      },
    },
    required: ['bookId'],
    additionalProperties: false,
  },
  argsSchema: getBookDetailArgsSchema,
  async handler(_ctx, args) {
    const detail = await getBookDetailForChat(args.bookId);
    if (!detail) {
      return {
        data: {
          found: false,
          message: 'Buku tidak ditemukan di katalog perpustakaan.',
        },
      };
    }

    const card: ChatBookCardDto = {
      id: detail.id,
      title: detail.title,
      author: detail.author,
      coverUrl: detail.coverUrl,
      availableCopies: detail.copies.available,
      rackCode: detail.rack?.code ?? null,
    };

    return {
      data: {
        found: true,
        book: {
          id: detail.id,
          title: detail.title,
          author: detail.author,
          publisher: detail.publisher,
          publishYear: detail.publishYear,
          isbn: detail.isbn,
          synopsis: detail.synopsis,
          pages: detail.pages,
          language: detail.language,
          categories: detail.categories,
          rack: detail.rack,
          copies: detail.copies,
          averageRating: detail.averageRating,
          reviewCount: detail.reviewCount,
        },
      },
      books: [card],
      links: [{ label: detail.title, to: `/books/${detail.id}` }],
    };
  },
});

const emptyArgsSchema = z.object({}).strict();

const listCategoriesTool = defineChatTool({
  name: 'list_categories',
  description:
    'Menampilkan daftar kategori buku yang tersedia di perpustakaan beserta jumlah bukunya.',
  access: 'public',
  parameters: {
    type: 'object',
    properties: {},
    additionalProperties: false,
  },
  argsSchema: emptyArgsSchema,
  async handler() {
    const categories = await listCategoriesForChat();
    return {
      data: {
        totalCategories: categories.length,
        categories,
      },
    };
  },
});

const getLibraryScheduleArgsSchema = z
  .object({
    days: z.number().int().min(1).max(CHAT_LIMITS.MAX_SCHEDULE_DAYS).optional(),
  })
  .strict();

const getLibraryScheduleTool = defineChatTool({
  name: 'get_library_schedule',
  description:
    'Mengecek status buka/tutup perpustakaan saat ini, jadwal operasional mingguan, serta jadwal buka/tutup termasuk hari libur untuk beberapa hari ke depan.',
  access: 'public',
  parameters: {
    type: 'object',
    properties: {
      days: {
        type: 'integer',
        minimum: 1,
        maximum: CHAT_LIMITS.MAX_SCHEDULE_DAYS,
        description:
          'Jumlah hari ke depan mulai hari ini yang ingin dicek (1 sampai 14, default 7)',
      },
    },
    additionalProperties: false,
  },
  argsSchema: getLibraryScheduleArgsSchema,
  async handler(_ctx, args) {
    const schedule = await getScheduleForChat(args.days ?? 7);
    return {
      data: { ...schedule },
      links: [{ label: 'Jam Operasional & Hari Libur', to: '/operating-hours' }],
    };
  },
});

const getLibraryRulesTool = defineChatTool({
  name: 'get_library_rules',
  description:
    'Mengambil aturan peminjaman, batas buku, durasi pinjam, perpanjangan, tarif denda keterlambatan, serta prosedur pendaftaran dan pengembalian perpustakaan.',
  access: 'public',
  parameters: {
    type: 'object',
    properties: {},
    additionalProperties: false,
  },
  argsSchema: emptyArgsSchema,
  async handler() {
    const settings = await getPublicSettings();
    const knowledge = buildLibraryRulesKnowledge(settings);
    return {
      data: { ...knowledge },
    };
  },
});

function requireMemberActor(actor: ChatActor): AuthRequestUser {
  if (!actor || actor.role !== 'MEMBER') {
    throw new Error('MEMBER_ACTOR_REQUIRED');
  }
  return actor;
}

const getMyActiveLoansTool = defineChatTool({
  name: 'get_my_active_loans',
  description:
    'Melihat daftar buku yang sedang dipinjam oleh anggota saat ini, tanggal jatuh tempo, sisa/keterlambatan hari operasional, estimasi denda, dan status kelayakan perpanjangan.',
  access: 'member',
  parameters: {
    type: 'object',
    properties: {},
    additionalProperties: false,
  },
  argsSchema: emptyArgsSchema,
  async handler(ctx) {
    const member = requireMemberActor(ctx.actor);
    const activeLoans = await getActiveLoansForMember(member.id);
    return {
      data: { ...activeLoans },
      links: [{ label: 'Pinjaman Saya', to: '/member/loans' }],
    };
  },
});

const getMyFinesArgsSchema = z
  .object({
    status: z.enum(FINE_STATUSES).optional(),
  })
  .strict();

const getMyFinesTool = defineChatTool({
  name: 'get_my_fines',
  description:
    'Melihat daftar denda milik anggota saat ini (default UNPAID / belum lunas, atau PAID / WAIVED) beserta total tagihan denda yang belum lunas.',
  access: 'member',
  parameters: {
    type: 'object',
    properties: {
      status: {
        type: 'string',
        enum: [...FINE_STATUSES],
        description: 'Filter status denda: UNPAID (default), PAID, atau WAIVED',
      },
    },
    additionalProperties: false,
  },
  argsSchema: getMyFinesArgsSchema,
  async handler(ctx, args) {
    const member = requireMemberActor(ctx.actor);
    const fines = await getFinesForMember(member.id, args.status ?? 'UNPAID');
    return {
      data: { ...fines },
      links: [{ label: 'Pinjaman Saya', to: '/member/loans' }],
    };
  },
});

const getMyBorrowEligibilityTool = defineChatTool({
  name: 'get_my_borrow_eligibility',
  description:
    'Memeriksa apakah anggota saat ini memenuhi syarat untuk meminjam buku baru, sisa kuota peminjaman, jumlah denda belum lunas, dan estimasi tanggal jatuh tempo jika meminjam hari ini.',
  access: 'member',
  parameters: {
    type: 'object',
    properties: {},
    additionalProperties: false,
  },
  argsSchema: emptyArgsSchema,
  async handler(ctx) {
    const member = requireMemberActor(ctx.actor);
    const [settings, calendar] = await Promise.all([
      getSettings(prisma),
      getOperatingCalendar(prisma),
    ]);

    const evaluation = await evaluateMemberEligibility(prisma, member.id, {
      today: todayLocal(),
      settings,
      calendar,
    });

    return {
      data: {
        eligible: evaluation.eligibility.canBorrow,
        accountStatus: evaluation.user.status,
        activeLoansCount: evaluation.eligibility.activeLoansCount,
        maxBooksPerMember: evaluation.eligibility.maxBooksPerMember,
        remainingQuota: evaluation.eligibility.remainingQuota,
        unpaidFinesCount: evaluation.eligibility.unpaidFinesCount,
        unpaidFinesTotal: evaluation.eligibility.unpaidFinesTotal,
        unpaidFinesTotalFormatted: formatRupiah(evaluation.eligibility.unpaidFinesTotal),
        overdueLoansCount: evaluation.eligibility.overdueLoansCount,
        estimatedDueDateIfBorrowedToday: evaluation.estimatedDueDate,
        reasons: evaluation.eligibility.reasons,
      },
      links: [{ label: 'Pinjaman Saya', to: '/member/loans' }],
    };
  },
});

const REGISTERED_TOOLS: readonly RegisteredChatTool[] = [
  searchBooksTool,
  getBookDetailTool,
  listCategoriesTool,
  getLibraryScheduleTool,
  getLibraryRulesTool,
  getMyActiveLoansTool,
  getMyFinesTool,
  getMyBorrowEligibilityTool,
];

const TOOL_BY_NAME: ReadonlyMap<string, RegisteredChatTool> = new Map(
  REGISTERED_TOOLS.map((tool) => [tool.name, tool]),
);

export function getRegisteredChatTools(): readonly RegisteredChatTool[] {
  return REGISTERED_TOOLS;
}

export function getToolsForActor(actor: ChatActor): AiToolDefinition[] {
  const isMember = actor?.role === 'MEMBER';

  return REGISTERED_TOOLS.filter((tool) => tool.access === 'public' || isMember).map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
  }));
}

export async function executeToolCall(
  ctx: ChatToolContext,
  call: AiToolCall,
): Promise<ChatToolExecutionResult> {
  const tool = TOOL_BY_NAME.get(call.name);
  if (!tool) {
    return {
      toolName: call.name,
      ok: false,
      data: {
        error: 'UNKNOWN_TOOL',
        message: 'Tool tidak dikenali oleh sistem.',
      },
    };
  }

  if (tool.access === 'member' && ctx.actor?.role !== 'MEMBER') {
    return {
      toolName: tool.name,
      ok: false,
      data: {
        error: 'LOGIN_REQUIRED',
        message:
          'Silakan masuk sebagai member perpustakaan untuk mengakses informasi pribadi Anda.',
      },
      links: [{ label: 'Masuk Akun Member', to: '/login' }],
    };
  }

  let parsedJson: unknown = {};
  const trimmedArgs = call.arguments.trim();
  if (trimmedArgs.length > 0) {
    try {
      parsedJson = JSON.parse(trimmedArgs);
    } catch {
      return {
        toolName: tool.name,
        ok: false,
        data: {
          error: 'INVALID_ARGUMENTS',
          message: 'Format argumen JSON tidak valid.',
        },
      };
    }
  }

  return tool.execute(ctx, parsedJson);
}
