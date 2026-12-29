# Perpus — Project Rules & Engineering Standards

These rules govern all development in **Sistem Manajemen Perpustakaan Digital (`perpus`)** (`apps/web`, `apps/api`, `packages/shared`). Follow them strictly on every task, feature, revision, and bug fix.

---

## 1. Mandatory Development Lifecycle (Plan → Task → **STOP/Approval** → Code → Audit → Walkthrough)

For **every** new feature, revision, update, or bug fix — without exception:
1. **Exhaustive Implementation Plan (`implementation_plan.md`)**: Before touching any code, write a thorough, highly detailed plan in `implementation_plan.md` (root) covering root-cause analysis (for bugs/revisions), exact affected modules/files across `packages/shared`, `apps/api`, and `apps/web`, schema/DTO/API/DB/UI specifications, security & concurrency considerations, edge cases, and verification strategy.
2. **Multi-Phase Granular Task Breakdown (`task.md`)**: Decompose the plan into **multiple small, sequential phases** (`Fase N`, `N.1`, `N.2`, ...) in `task.md` (root) with concrete sub-tasks, exact file paths, verification checks, and a phase gate per phase. Keep all new items at `[ ]` during planning.
3. **Execution Gate — STOP & Wait for User Instruction**: **NEVER** write or modify application/test code in the same turn as planning unless the user explicitly instructed to execute immediately. Present `implementation_plan.md` and `task.md` first, then **stop and wait** for the user's explicit go-ahead (e.g., "eksekusi", "lanjutkan", "kerjakan").
4. **No Build Without Explicit User Instruction**: **NEVER** run any build command (`pnpm build`, `pnpm --filter <pkg> build`, `vite build`, `tsc -b`, etc.) unless the user explicitly instructs you to run a build. Use `typecheck`, `lint`, `format:check`, and `test` for automated verification instead.
5. **Implementation**: Once approved to execute, update `task.md` item statuses (`[ ]` → `[/]` → `[x]`) phase by phase while following the architecture, TypeScript, DB, backend, and frontend standards below.
6. **Post-Coding Bug Audit**: After coding, perform an explicit review for potential bugs (race conditions, N+1 queries, edge cases, auth/RBAC gaps, date/timezone drift, null/undefined handling, UI state bugs). **Fix every potential bug found** before concluding.
7. **Testing Walkthrough**: After completing the task and fixes, write clear, step-by-step verification and testing instructions (automated checks + manual/API/UI test scenarios) in `walkthrough.md` (root).

---

## 2. TypeScript, Clean Code & Clean Architecture

- **Strict TypeScript**: `strict: true`, no `any`, no `@ts-ignore` / `@ts-expect-error` without justification, no non-null assertions (`!`) on unvalidated data. Share DTOs and Zod schemas via `packages/shared`.
- **Clean Code**:
  - Small, single-purpose functions with early returns and shallow nesting.
  - Meaningful domain names; no magic numbers or duplicated logic (extract shared helpers, e.g., operational-day & fine calculators in `packages/shared`).
  - Handle variants via mappings/tables instead of sprawling `if/else` chains.
- **Clean Architecture (Monorepo)**:
  - `packages/shared`: Pure domain types, Zod validation schemas, and deterministic utilities (`isOperationalDay`, `addOperationalDays`, `countOverdueOperationalDays`, QR regex). Zero framework/DB dependencies.
  - `apps/api/src/modules/<domain>/`: Strict layering per module:
    - `*.routes.ts`: Route definitions + auth/RBAC/Zod validation middleware only.
    - `*.controller.ts`: HTTP request/response mapping only (no business logic or Prisma calls).
    - `*.service.ts`: Business rules, domain validation, orchestration, and `prisma.$transaction` boundaries.
    - `*.repository.ts` (when queries are complex): Isolated Prisma/SQL data access.
  - `apps/web/src/`: `services/` (Axios + API clients) → `stores/` (Pinia state) → `components/` (reusable UI) → `views/` (page orchestration). Never embed raw API calls directly inside presentational components.

---

## 3. Database & Query Best Practices (PostgreSQL + Prisma)

- **Zero N+1 Queries**:
  - Never execute Prisma queries inside `for`, `map`, or `forEach` loops.
  - Use `include`, `select`, `in: [...]` batching, `groupBy`, or single SQL/CTE queries instead.
- **Efficient Queries & Indexing**:
  - Always use `select` to fetch only needed fields (never return `passwordHash` or unused blobs).
  - Enforce server-side pagination (`take`/`skip` or cursor) on all list endpoints.
  - Align `WHERE` and `ORDER BY` clauses with `schema.prisma` indexes (`memberQrCode`, `qrCode`, `(bookId, status)`, `(memberId, status)`, `(userId, isRead, createdAt)`).
- **Atomicity & Concurrency**:
  - Wrap multi-step state mutations (borrow, return, renew, fine payment, QR generation with collision retry) in `prisma.$transaction`.
  - Re-verify `BookCopy.status === 'AVAILABLE'` inside the borrow transaction to prevent double-borrowing.
- **Domain Invariants**:
  - **5-Char QR Code (`^[A-Za-z0-9]{5}$`)**: Strictly **case-sensitive**. Never call `.toUpperCase()` or `.toLowerCase()` on `memberQrCode` or `BookCopy.qrCode`. Ensure global uniqueness across both `users.memberQrCode` and `book_copies.qrCode`.
  - **Operational Days**: Due dates and overdue fine days must exclude closed weekdays (`OperatingHour.isOpen === false`) and `Holiday` dates.
  - **Idempotent Cron**: Scheduled notifications must use a unique `referenceKey` (e.g., `DUE_REMINDER:<loanId>:<YYYY-MM-DD>`) to prevent duplicate notifications on re-runs.

---

## 4. Backend Best Practices & Security (`apps/api`)

- **Input Validation**: Validate `body`, `query`, and `params` on every route using Zod schemas from `packages/shared`. Reject unknown/unvalidated fields.
- **Authentication & RBAC**:
  - Short-lived JWT Access Token + 7-day Refresh Token in `HttpOnly`, `SameSite=Lax` cookie, backed by `refresh_tokens` table for revocation on logout/suspend.
  - Enforce role guards (`MEMBER`, `STAFF`, `ADMIN`) and resource ownership checks (`MEMBER` can only access/renew own loans, own fines, own notifications, and review books they have borrowed).
  - Hash passwords with `bcryptjs` (10–12 rounds). Never expose `passwordHash` in any response or log.
- **HTTP & File Security**:
  - Enable `helmet`, strict `CORS` (frontend origin + credentials), and rate limiting on `/api/auth/login` and `/api/auth/register`.
  - Validate file uploads (`multer`): whitelist `.jpg`, `.jpeg`, `.png`, `.webp`, max 2 MB, rename with UUID to prevent path traversal.
  - Prevent CSV formula injection when exporting reports (`=`, `+`, `-`, `@` prefix sanitization).
- **Error Handling**: Use a centralized error handler returning the standard `{ success: false, error: { code, message, details } }` shape without leaking stack traces in production.

---

## 5. Frontend Best Practices (`apps/web` — Vue 3 + Tailwind CSS)

- **No AI Slop**: Avoid generic boilerplate aesthetics (gratuitous purple/neon gradients, cluttered cards, placeholder copy, or inconsistent spacing). Design with a clean, intentional editorial/library aesthetic, clear visual hierarchy, high contrast, and crisp whitespace.
- **No Emoticons — Real Icons Only**: Never use Unicode emojis/emoticons (`📚`, `✅`, `🔔`, `⚠️`, etc.) in UI components, buttons, badges, or navigation. Always use a dedicated icon library (e.g., `lucide-vue-next`) with consistent sizing and stroke weight.
- **UI/UX & Responsiveness**:
  - **Mobile-first** for Member Portal & Digital Library Card (`360px+` readable, scannable high-contrast QR).
  - **Desktop/Tablet-optimized** for Staff Counter (fast keyboard flow, auto-focused USB HID QR input + `Enter`, simultaneous `html5-qrcode` camera modal, and manual autocomplete fallback).
  - **Typography**: Use a monospaced font (`JetBrains Mono` or `Fira Code`) for 5-character QR codes so `0`/`O` and `1`/`l`/`I` are unmistakable.
  - Always handle loading, empty, and error states cleanly, and provide clear Indonesian/consistent user-facing feedback.
