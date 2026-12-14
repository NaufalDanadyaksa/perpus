---
name: perpus-frontend-ui
description: >-
  Frontend UI/UX, Vue 3, Tailwind CSS, and responsive design standards for
  apps/web. Use this skill when building or updating pages, components,
  layouts, QR scanners, digital library cards, or print views in perpus.
---

# Perpus Frontend UI/UX Guide (`apps/web`)

## 1. Visual Design & Anti-AI-Slop Standards

- **Intentional Aesthetic**: Build a clean, modern library interface (warm/crisp neutrals, clear typographic hierarchy, purposeful accent color, subtle borders/elevation). Avoid generic AI clichés (excessive purple-pink gradients, neon glows, oversized hero fluff, or fake placeholder metrics).
- **No Emoticons — Real Icons Only**:
  - Never render Unicode emojis/emoticons (`📚`, `🔍`, `✅`, `⚠️`, `🔔`, etc.) anywhere in templates, labels, toasts, or badges.
  - Always import vector icons from `lucide-vue-next` (or the project's configured SVG icon package) with consistent sizing (`w-4 h-4`, `w-5 h-5`).
- **Typography**:
  - Use a monospaced font (`JetBrains Mono` / `Fira Code`) for all 5-character QR codes (`memberQrCode`, `BookCopy.qrCode`) so `0`/`O` and `1`/`l`/`I` are visually distinct.

## 2. Architecture & State Flow

- Keep API calls inside `apps/web/src/services/` (using the shared Axios instance with automatic 401 refresh-token retry).
- Store cross-page state (auth user, unread notification count, library settings) in `apps/web/src/stores/` (Pinia).
- Use Zod schemas from `packages/shared` for client-side form validation before submitting.
- Always render explicit **loading** (skeleton/spinner), **empty**, and **error** states with actionable recovery.

## 3. Domain-Specific UX Requirements

1. **Member Portal & Digital Card (Mobile-First, 360px+)**:
   - `/member/card`: High-contrast scannable QR code, large monospaced 5-char code underneath, member name, `AKTIF`/`DITANGGUHKAN` status badge, join date, and optional PNG download.
   - Catalog & Book Detail: Clear stock badge (`Tersedia X` / `Stok Habis`), rack location, star rating, and review form enabled only when eligible.
2. **Staff Counter (`/admin/counter/borrow`, `/admin/counter/return`)**:
   - Desktop/tablet split-panel layout optimized for speed.
   - Support **3 simultaneous QR input methods**:
     1. **USB HID Scanner**: Auto-focused text input; submitting 5 chars + `Enter` triggers `GET /api/qr/:code` immediately.
     2. **Device Camera**: Modal/panel powered by `html5-qrcode` with front/back camera switch and visual/audio feedback.
     3. **Manual Fallback**: Direct 5-char input or member/book autocomplete search.
   - Never transform QR input with `.toUpperCase()` or `.toLowerCase()`.
3. **Print QR Labels (`@media print`)**:
   - Clean A4 grid (e.g., 3×8 labels) hiding navigation/chrome via `@media print`, showing QR image, large monospaced 5-char code, short book title (max 2 lines), and rack code.
