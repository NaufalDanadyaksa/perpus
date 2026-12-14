# Walkthrough & Verification Log — Perpus

## Fase 0 — Persiapan Lingkungan Lokal (Tanpa Docker)

### 1. Verifikasi Toolchain
Perintah yang dijalankan (dengan `/usr/local/bin` dan `/Applications/Postgres.app/Contents/Versions/latest/bin` di `PATH`):

```bash
node -v        # v25.9.0 (>= 20)
pnpm -v        # 12.4.2 (>= 9)
psql --version # psql (PostgreSQL) 18.4 (Postgres.app)
git --version  # git version 2.39.5 (Apple Git-154)
```

### 2. Verifikasi PostgreSQL 18 Lokal (`Postgres.app`)
- Server PostgreSQL 18 (`Postgres.app`) dijalankan pada `localhost:5432`.
- Role `perpus` dibuat dengan `LOGIN`, `PASSWORD 'perpus'`, `CREATEDB`.
- Database `perpus_db` dan `perpus_test` dibuat dengan owner `perpus`, schema `public` dimiliki `perpus`, `server_encoding = UTF8`, dan ekstensi `pg_trgm` aktif di kedua database.
  - *Catatan:* `perpus_test` sebelumnya sudah ada berisi 9 tabel kosong sisa proyek Laravel (`users` = 0 baris), sehingga dibuat ulang agar bersih untuk migrasi Prisma.

Verifikasi koneksi:

```bash
psql "postgresql://perpus:perpus@localhost:5432/perpus_db" -c "SELECT 1"
psql "postgresql://perpus:perpus@localhost:5432/perpus_test" -c "SELECT 1"
```

Keduanya mengembalikan `1` tanpa error, dan `pg_extension` mengonfirmasi `pg_trgm` terpasang.

### 3. Verifikasi Repository Git
- Branch default: `main`.
- File konfigurasi dibuat: `.gitignore` (termasuk pengecualian `!apps/*/.env.example`) dan `.editorconfig`.
- Commit awal mencakup seluruh dokumen perencanaan (`PRD.md`, `DESIGN.md`, `GEMINI.md`, `implementation_plan.md`, `task.md`, `walkthrough.md`), `.agents/`, `.gitignore`, dan `.editorconfig`.
