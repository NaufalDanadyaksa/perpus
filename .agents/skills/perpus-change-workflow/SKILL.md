---
name: perpus-change-workflow
description: >-
  Mandatory end-to-end development workflow for every feature, revision, or bug
  fix in the perpus project. Use this skill at the start of any coding task,
  revision, or bug fix to manage implementation_plan.md, task.md, bug audit,
  and walkthrough.md.
---

# Perpus Change & Delivery Workflow

Follow these six phases strictly in order for **every** feature, revision, update, or bug fix in `perpus`.

## Phase 1: Write Exhaustive Implementation Plan (`implementation_plan.md`)

1. Read the relevant section of `PRD.md` and inspect existing affected files (read-only research only — do NOT edit code).
2. Write or update `/Users/md101/dev/js/perpus/implementation_plan.md` in high technical detail:
   - **Goal, Scope & Root Cause**: What is being built, updated, or fixed, including exact root-cause analysis for bugs/revisions.
   - **Architecture & Exact Files Affected**: Concrete contracts, components, and file paths across `packages/shared`, `apps/api`, and `apps/web`.
   - **Database, API & UI Specifications**: Schema/migration SQL, endpoints, transaction boundaries, RBAC, Zod contracts, and UI states.
   - **Security & Edge Cases**: Concurrency, QR case-sensitivity, operational-day rules, file/CSV safety, or UI states.
   - **Phase Mapping & Verification Plan**: Phase gates, automated commands, and manual scenarios.

## Phase 2: Break Down into Multiple Small Phases (`task.md`)

1. Decompose the work into **several small, focused sequential phases** (`Fase N` with `N.1`, `N.2`, ...) in `/Users/md101/dev/js/perpus/task.md` — never lump an entire revision into a single coarse block.
2. Each step must list concrete, verifiable sub-bullets with exact file paths, a **Verifikasi:** check, and a **Gate** at the end of each phase.
3. Leave all newly planned checkboxes as `[ ]` until execution is explicitly approved.

## Phase 3: Approval Gate — STOP Before Writing Code

1. **STOP immediately** after writing `implementation_plan.md` and `task.md`.
2. Do **NOT** create, edit, or migrate any source/test/database files until the user explicitly instructs you to execute (e.g., "eksekusi", "lanjut", "implementasikan", "kerjakan fase N").
3. Summarize the phases and ask the user to review `implementation_plan.md` and `task.md`.

## Phase 4: Implement (Only After Explicit User Go-Ahead)

1. Update checkboxes (`[ ]` → `[/]` → `[x]`) in `task.md` sequentially as each sub-task progresses and passes its phase gate.
2. Activate `perpus-backend-db` when working on `packages/shared` or `apps/api`.
3. Activate `perpus-frontend-ui` when working on `apps/web`.
4. Keep `packages/shared` as the single source of truth for Zod schemas, DTOs, and operational-day/QR utilities.

## Phase 5: Post-Coding Bug Audit & Fix

1. Before marking implementation complete, activate `perpus-bug-audit`.
2. Inspect the diff for potential bugs (N+1 queries, race conditions, RBAC leaks, date/timezone drift, UI edge cases).
3. Fix all discovered issues and re-run `typecheck`, `lint`, `format:check`, and `test`.
4. **Dilarang menjalankan `build`** (`pnpm build`, `pnpm --filter ... build`, `vite build`, dll.) kecuali atas instruksi eksplisit dari user.

## Phase 6: Document Testing Steps (`walkthrough.md`)

1. Write clear, reproducible testing steps in `/Users/md101/dev/js/perpus/walkthrough.md`:
   - **Automated Checks**: Exact commands run (`pnpm typecheck`, `pnpm lint`, `pnpm test`, etc.) and their observed results.
   - **API / Backend Verification**: Endpoints, payloads, expected HTTP statuses, and DB state checks.
   - **UI / End-to-End Verification**: Step-by-step user flows (Member, Staff Counter, Admin) and edge cases from `PRD.md` Section 11.
2. Mark all items in `task.md` complete only after verification passes.
