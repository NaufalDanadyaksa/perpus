---
name: perpus-backend-db
description: >-
  Backend, Clean Architecture, security, and PostgreSQL/Prisma query standards
  for apps/api and packages/shared. Use this skill when creating or modifying
  API endpoints, Prisma queries, transactions, auth/RBAC, file uploads, or
  scheduled cron jobs in perpus.
---

# Perpus Backend & Database Implementation Guide

## 1. Clean Architecture Module Structure (`apps/api/src/modules/<domain>/`)

Keep responsibilities strictly separated:
- `*.routes.ts`: Attach `authenticate`, `requireRole(...)`, rate limiters, and `validate(zodSchema)` middleware; map to controller methods.
- `*.controller.ts`: Extract validated `req.body` / `req.query` / `req.params` and `req.user`, call service, return standard `{ success: true, message, data, meta }`.
- `*.service.ts`: Enforce business rules, ownership checks, operational-day logic, and `prisma.$transaction` boundaries.
- `*.repository.ts` (optional for complex queries): Encapsulate Prisma queries and raw SQL (e.g., hybrid recommendations).

## 2. Zero N+1 & Query Efficiency Checklist

- **Never** run `prisma.*` calls inside `for`, `for..of`, `map`, or `forEach`.
- Batch lookups with `where: { id: { in: ids } }` or fetch relations via `include` / `select`.
- For book catalog & copies: compute `totalCopies` and `availableCopies` via `groupBy` or filtered `_count` / SQL aggregation — never per-book queries.
- Always specify `select` on `User` queries so `passwordHash` is never loaded or serialized.
- Use server-side pagination (`page`, `limit`, `total`, `totalPages`) on all list endpoints.

## 3. Critical Domain & Transaction Patterns

1. **5-Char Case-Sensitive QR (`^[A-Za-z0-9]{5}$`)**:
   - Generate with `crypto.randomInt(0, 62)`.
   - Inside `prisma.$transaction`, check uniqueness against **both** `users.memberQrCode` and `book_copies.qrCode` (up to 10 retries).
   - Never apply `.toUpperCase()` or `.toLowerCase()` when storing, looking up (`GET /api/qr/:code`), or validating.
2. **Atomic Borrow (`POST /api/loans/borrow`)**:
   - Inside `prisma.$transaction`: verify member (`ACTIVE`, no `UNPAID` fines, no `OVERDUE` loans, `remainingQuota >= bookCopyIds.length`), verify each `BookCopy.status === 'AVAILABLE'` and member has no active loan on the same `bookId`, create `Loan` records, update `BookCopy.status = 'BORROWED'`, create `LOAN_CREATED` notification.
3. **Atomic Return (`POST /api/loans/:loanId/return`)**:
   - Inside `prisma.$transaction`: verify `Loan.status === 'BORROWED'`, calculate `overdueDays = countOverdueOperationalDays(loan.dueDate, now)`, compute `lateFineAmount + extraFineAmount`, update `Loan` (`RETURNED`), update `BookCopy.status` (`AVAILABLE` | `DAMAGED` | `LOST`), create `Fine` (`PAID` or `UNPAID`) if total > 0, create notifications.
4. **Idempotent Cron (`apps/api/src/jobs/`)**:
   - Use unique `referenceKey` (e.g., `DUE_REMINDER:<loanId>:<YYYY-MM-DD>`) with `upsert` or `createMany({ skipDuplicates: true })` so restarts never duplicate alerts.

## 4. Security Verification

- Validate all inputs with Zod schemas imported from `packages/shared`.
- Enforce RBAC (`MEMBER`, `STAFF`, `ADMIN`) plus ownership checks (`MEMBER` cannot access/renew another member's loan or review an unborrowed book).
- Refresh tokens stored hashed in `refresh_tokens` and sent via `HttpOnly`, `SameSite=Lax` cookie; revoke on logout and user suspend.
- Multer cover uploads: allow `.jpg`, `.jpeg`, `.png`, `.webp` only, max 2 MB, UUID filenames, stored under `apps/api/uploads/covers/`.
- CSV exports: sanitize cells starting with `=`, `+`, `-`, `@` to prevent formula injection.
