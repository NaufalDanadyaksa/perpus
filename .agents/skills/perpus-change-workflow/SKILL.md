---
name: perpus-change-workflow
description: >-
  Mandatory end-to-end development workflow for every feature, revision, or bug
  fix in the perpus project. Use this skill at the start of any coding task,
  revision, or bug fix to manage implementation_plan.md, task.md, bug audit,
  and walkthrough.md.
---

# Perpus Change & Delivery Workflow

Follow these five phases in order whenever implementing a feature, revision, or bug fix in `perpus`.

## Phase 1: Write Implementation Plan (`implementation_plan.md`)

1. Read the relevant section of `PRD.md` and inspect existing affected files.
2. Write or update `/Users/md101/dev/js/perpus/implementation_plan.md` with:
   - **Goal & Scope**: What is being built, revised, or fixed.
   - **Architecture & Files Affected**: Changes across `packages/shared`, `apps/api`, and `apps/web`.
   - **Database & API Impact**: Schema/index changes, transaction boundaries, RBAC, and Zod contracts.
   - **Security & Edge Cases**: Concurrency, QR case-sensitivity, operational-day rules, or UI states.
   - **Verification Plan**: Commands and scenarios to verify the change.

## Phase 2: Break Down into Detailed Phases (`task.md`)

1. Decompose the plan into small, sequential phases in `/Users/md101/dev/js/perpus/task.md`.
2. Each phase must list concrete, verifiable sub-tasks (e.g., schema/shared types → backend service/routes → frontend store/UI → bug audit → tests & walkthrough).
3. Update checkboxes (`[ ]` → `[/]` → `[x]`) as each sub-task progresses.

## Phase 3: Implement

1. Activate `perpus-backend-db` when working on `packages/shared` or `apps/api`.
2. Activate `perpus-frontend-ui` when working on `apps/web`.
3. Keep `packages/shared` as the single source of truth for Zod schemas, DTOs, and operational-day/QR utilities.

## Phase 4: Post-Coding Bug Audit & Fix

1. Before marking implementation complete, activate `perpus-bug-audit`.
2. Inspect the diff for potential bugs (N+1 queries, race conditions, RBAC leaks, date/timezone drift, UI edge cases).
3. Fix all discovered issues and re-run typecheck/lint/tests.

## Phase 5: Document Testing Steps (`walkthrough.md`)

1. Write clear, reproducible testing steps in `/Users/md101/dev/js/perpus/walkthrough.md`:
   - **Automated Checks**: Exact commands run (`pnpm typecheck`, `pnpm lint`, `pnpm test`, etc.) and their observed results.
   - **API / Backend Verification**: Endpoints, payloads, expected HTTP statuses, and DB state checks.
   - **UI / End-to-End Verification**: Step-by-step user flows (Member, Staff Counter, Admin) and edge cases from `PRD.md` Section 11.
2. Mark all items in `task.md` complete only after verification passes.
