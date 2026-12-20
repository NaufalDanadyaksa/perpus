import {
  buildPaginationMeta,
  slugify,
  toSkipTake,
  type CategoryDto,
  type CreateCategoryInput,
  type ListCategoriesQuery,
  type PaginatedMeta,
  type UpdateCategoryInput,
} from '@perpus/shared';
import { prisma } from '../../config/prisma.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import type { Db } from '../../lib/db-types.js';
import { recordAudit } from '../audit-logs/audit.service.js';

async function generateUniqueCategorySlug(
  db: Db,
  name: string,
  excludeId?: string,
): Promise<string> {
  const base = slugify(name) || 'kategori';

  const existing = await db.category.findMany({
    where: {
      slug: { startsWith: base },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { slug: true },
  });

  const usedSlugs = new Set(existing.map((row) => row.slug));
  if (!usedSlugs.has(base)) {
    return base;
  }

  let suffix = 2;
  while (usedSlugs.has(`${base}-${String(suffix)}`)) {
    suffix += 1;
  }
  return `${base}-${String(suffix)}`;
}

export async function listCategories(
  query: ListCategoriesQuery,
): Promise<{ items: CategoryDto[]; meta?: PaginatedMeta }> {
  const search = query.search?.trim();
  const where: Prisma.CategoryWhereInput = search
    ? {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { slug: { contains: search, mode: 'insensitive' } },
        ],
      }
    : {};

  if (!query.all && (query.page !== undefined || query.limit !== undefined)) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const { skip, take } = toSkipTake(page, limit);

    const [total, rows] = await Promise.all([
      prisma.category.count({ where }),
      prisma.category.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip,
        take,
        include: {
          _count: { select: { books: true } },
        },
      }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        description: row.description,
        bookCount: row._count.books,
      })),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  const rows = await prisma.category.findMany({
    where,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    include: {
      _count: { select: { books: true } },
    },
  });

  return {
    items: rows.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      description: row.description,
      bookCount: row._count.books,
    })),
  };
}

export async function createCategory(
  actorId: string,
  input: CreateCategoryInput,
  ip: string | null,
): Promise<CategoryDto> {
  const existing = await prisma.category.findUnique({
    where: { name: input.name },
    select: { id: true },
  });
  if (existing) {
    throw new AppError('CATEGORY_EXISTS');
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const slug = await generateUniqueCategorySlug(tx, input.name);
      const category = await tx.category.create({
        data: {
          name: input.name,
          slug,
          description: input.description ?? null,
        },
      });

      await recordAudit(tx, {
        actorId,
        action: 'CATEGORY_CREATE',
        entityType: 'Category',
        entityId: category.id,
        metadata: { name: category.name, slug: category.slug },
        ip,
      });

      return category;
    });

    return {
      id: created.id,
      name: created.name,
      slug: created.slug,
      description: created.description,
      bookCount: 0,
    };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError('CATEGORY_EXISTS');
    }
    throw err;
  }
}

export async function updateCategory(
  actorId: string,
  id: string,
  input: UpdateCategoryInput,
  ip: string | null,
): Promise<CategoryDto> {
  const existing = await prisma.category.findUnique({
    where: { id },
  });
  if (!existing) {
    throw new AppError('NOT_FOUND', 'Kategori tidak ditemukan');
  }

  if (input.name !== undefined && input.name !== existing.name) {
    const duplicate = await prisma.category.findUnique({
      where: { name: input.name },
      select: { id: true },
    });
    if (duplicate) {
      throw new AppError('CATEGORY_EXISTS');
    }
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const nextSlug =
        input.name !== undefined && input.name !== existing.name
          ? await generateUniqueCategorySlug(tx, input.name, id)
          : undefined;

      const category = await tx.category.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
        },
        include: {
          _count: { select: { books: true } },
        },
      });

      await recordAudit(tx, {
        actorId,
        action: 'CATEGORY_UPDATE',
        entityType: 'Category',
        entityId: id,
        metadata: { changedFields: Object.keys(input) },
        ip,
      });

      return category;
    });

    return {
      id: updated.id,
      name: updated.name,
      slug: updated.slug,
      description: updated.description,
      bookCount: updated._count.books,
    };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError('CATEGORY_EXISTS');
    }
    throw err;
  }
}

export async function deleteCategory(
  actorId: string,
  id: string,
  ip: string | null,
): Promise<void> {
  const existing = await prisma.category.findUnique({
    where: { id },
    select: { id: true, name: true },
  });
  if (!existing) {
    throw new AppError('NOT_FOUND', 'Kategori tidak ditemukan');
  }

  await prisma.$transaction(async (tx) => {
    // Relasi book_categories di-cascade oleh FK; data buku tetap utuh
    await tx.category.delete({ where: { id } });

    await recordAudit(tx, {
      actorId,
      action: 'CATEGORY_DELETE',
      entityType: 'Category',
      entityId: id,
      metadata: { name: existing.name },
      ip,
    });
  });
}
