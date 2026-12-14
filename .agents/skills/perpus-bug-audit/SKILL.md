---
name: perpus-bug-audit
description: >-
  Post-coding bug hunting, security audit, and edge-case verification checklist
  for perpus. Use this skill after finishing any code change and before writing
  walkthrough.md to find and fix potential bugs.
---

# Perpus Post-Coding Bug Audit

Run through every applicable check below after completing implementation. **Fix every potential bug found** and re-verify before writing `walkthrough.md`.

## 1. Concurrency & Data Integrity

- [ ] **Double-borrow prevention**: Does `POST /api/loans/borrow` re-check `BookCopy.status === 'AVAILABLE'` inside `prisma.$transaction`?
- [ ] **QR collision**: Does QR generation check both `users.memberQrCode` and `book_copies.qrCode` inside a transaction with retry?
- [ ] **Duplicate active loan**: Does borrow reject if the member already has an active loan for another copy of the same `bookId`?
- [ ] **Stock consistency**: Are `DAMAGED` and `LOST` returns excluded from `availableCopies`?
- [ ] **Cron idempotency**: Does scheduled notification creation use a unique `referenceKey` (`DUE_REMINDER:<loanId>:<YYYY-MM-DD>`)?

## 2. Query & Performance Audit

- [ ] **No N+1 queries**: Search changed files for Prisma calls inside loops (`for`, `map`, `forEach`, `Promise.all(items.map(async ...))` issuing individual queries).
- [ ] **Field projection**: Are `passwordHash` and `refreshTokens` excluded from all `User` responses?
- [ ] **Pagination**: Do list endpoints enforce bounded `page` and `limit` (e.g., max 100)?

## 3. Domain & Edge-Case Audit (`PRD.md` Section 11)

- [ ] **QR Case-Sensitivity**: Confirm zero `.toUpperCase()` / `.toLowerCase()` calls on QR codes in both `apps/api` and `apps/web`.
- [ ] **Operational Days & Timezone**: Verify `dueDate` shifts forward if it lands on a closed weekday or `Holiday`, and `overdueDays` counts only operational open days after `dueDate` (no off-by-one or UTC-vs-local date-shift bugs).
- [ ] **Borrow/Renew Blocking**: Confirm `SUSPENDED` member, `UNPAID` fine, or any `OVERDUE` active loan blocks both new borrows and renewals with specific error messages.
- [ ] **Review Eligibility**: Confirm only `MEMBER` with at least one `Loan` (status `BORROWED` or `RETURNED`) for a copy of `bookId` can post/edit a review.

## 4. Security & TypeScript Audit

- [ ] **RBAC & Ownership**: Every route has `authenticate` + `requireRole(...)` (unless intentionally public) and `MEMBER` routes scope queries to `req.user.id`.
- [ ] **Validation**: Every route validates `body`/`query`/`params` with Zod.
- [ ] **Type Safety**: Run `tsc --noEmit` and linter across workspace; resolve all errors and unsafe `any` casts.
- [ ] **Frontend States**: Check loading, empty, error, 401 token-refresh race conditions, and ensure zero emoticons are used in UI.
