# Sistem Manajemen Perpustakaan Digital (`perpus`)

Aplikasi web perpustakaan digital berbasis monorepo TypeScript (`packages/shared`, `apps/api`, `apps/web`).

## Prasyarat

- Node.js >= 20 LTS
- pnpm >= 9
- PostgreSQL >= 15 (lokal, tanpa Docker)

## Struktur Workspace

- `packages/shared` (`@perpus/shared`) — Domain types, konstanta, skema Zod, dan utilitas murni (hari operasional, denda, QR).
- `apps/api` (`@perpus/api`) — REST API Express 5 + Prisma 6 + PostgreSQL.
- `apps/web` (`@perpus/web`) — Frontend Vue 3 + Tailwind CSS v4 + Pinia.

## Setup Awal

1. Pastikan PostgreSQL lokal berjalan dengan database `perpus_db` dan `perpus_test` (lihat `task.md` Fase 0).
2. Salin file lingkungan:
   ```bash
   cp apps/api/.env.example apps/api/.env
   cp apps/web/.env.example apps/web/.env
   ```
   Isi `JWT_ACCESS_SECRET` di `apps/api/.env` dengan nilai acak minimal 32 karakter (`openssl rand -base64 48`).
3. Instal dependensi:
   ```bash
   pnpm install
   ```
4. Verifikasi workspace:
   ```bash
   pnpm typecheck
   pnpm lint
   ```

> Dokumentasi lengkap alur operasional, migrasi, seeding, dan pengujian akan dilengkapi pada Fase 17.
