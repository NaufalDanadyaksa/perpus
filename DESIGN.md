---
name: "Pustaka Aksara — Perpus Design System"
description: "Sistem desain editorial arsip berwarna krem hangat dan terakota untuk Sistem Manajemen Perpustakaan Digital (Perpus), menggabungkan keterbacaan katalog publik dengan ketepatan operasional meja petugas."
---

## Overview

**Pustaka Aksara** adalah bahasa visual untuk Sistem Manajemen Perpustakaan Digital (`perpus`). Sistem ini memadukan ketenangan ruang baca arsip dengan kejelasan alat kerja operasional modern.

- **Kepribadian Merek**: Hangat, terstruktur, dan berwibawa secara editorial—terinspirasi dari kertas arsip, cap perpustakaan klasik, dan indeks katalog yang rapi.
- **Target Pengguna**: Pengunjung dan anggota perpustakaan yang mencari buku secara cepat, serta petugas dan admin yang memantau sirkulasi, denda, dan stok eksemplar.
- **Gaya Desain**: *Crisp Editorial & Soft Tactile* dengan lapisan tonal hangat (*tonal layering*) tanpa bayangan berlebih, sudut ramah terukur (`6px`–`16px`), dan hierarki tipografi serif-sans yang kontras.
- **Referensi Stitch MCP**: Sinkron dengan Stitch project **"Perpus"** (`projects/17771122183570387992`, Design System `assets/canvas_node_node_16368209039723465107`, serta screen *Beranda & Katalog Buku Publik*, *Dashboard Statistik Admin*, dan *Halaman Login*).

### Do's and Don'ts

- **Jangan gunakan emoji** di seluruh antarmuka (judul, badge status, tombol, tabel, atau notifikasi). Gunakan ikon vektor bersih dari `lucide-vue-next` (`stroke-width: 1.75`, ukuran konsisten `16px`/`20px`; selaras dengan aturan wajib `GEMINI.md` menggantikan `Material Symbols Outlined` pada prototipe HTML Stitch).
- **Gunakan `tabular-nums`** untuk nominal Rupiah, tanggal jatuh tempo, dan angka KPI, serta font monospaced **`JetBrains Mono`** untuk seluruh kode QR 5 karakter (`aB12c`) agar karakter `0`/`O` dan `1`/`l`/`I` tidak pernah tertukar.
- **Hindari dekorasi generik** seperti gradien ungu-biru, teks bergradien, kartu dengan garis aksen kiri tebal (`border-l-4`), atau bayangan berat. Pisahkan hierarki dengan ruang kosong dan perbedaan permukaan tonal.

---

## Colors

Palet menggunakan warna dasar kertas krem hangat (`#FDF9F4`) dengan warna utama **Terakota Arsip** (`#882C15` / `#A8432A`) dan aksen sekunder **Teal Pustaka** (`#346573`). Warna status (`success`, `warning`, `error`) hanya dipakai untuk kondisi nyata seperti status buka/tutup, ketersediaan eksemplar, atau keterlambatan pinjaman.

```yaml
colors:
  success: "#1E6F4E"
  on-success: "#FFFFFF"
  success-container: "#D9F0E5"
  on-success-container: "#0E3D2A"
  warning: "#9A5B13"
  on-warning: "#FFFFFF"
  warning-container: "#FDEBD3"
  on-warning-container: "#5C3304"
  light:
    primary: "#882C15"
    on-primary: "#FFFFFF"
    primary-container: "#A8432A"
    on-primary-container: "#FFD8CE"
    secondary: "#346573"
    on-secondary: "#FFFFFF"
    secondary-container: "#B6E8F8"
    on-secondary-container: "#386977"
    tertiary: "#005361"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#006D7F"
    on-tertiary-container: "#A1EBFF"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FDF9F4"
    on-background: "#1C1C19"
    surface: "#FDF9F4"
    surface-dim: "#DDD9D5"
    surface-bright: "#FDF9F4"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F7F3EE"
    surface-container: "#F1EDE8"
    surface-container-high: "#EBE8E3"
    surface-container-highest: "#E6E2DD"
    on-surface: "#1C1C19"
    surface-variant: "#FBDCD5"
    on-surface-variant: "#57423D"
    outline: "#8A726C"
    outline-variant: "#DDC0B9"
    inverse-surface: "#31302D"
    inverse-on-surface: "#F4F0EB"
    inverse-primary: "#FFB4A2"
    shadow: "#000000"
    scrim: "#000000"
  dark:
    primary: "#FFB4A2"
    on-primary: "#621100"
    primary-container: "#A8432A"
    on-primary-container: "#FFD8CE"
    secondary: "#9DCEDE"
    on-secondary: "#003641"
    secondary-container: "#184D5B"
    on-secondary-container: "#8CBDCD"
    tertiary: "#83D2E6"
    on-tertiary: "#003640"
    tertiary-container: "#006D7F"
    on-tertiary-container: "#A1EBFF"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#141311"
    on-background: "#E6E2DD"
    surface: "#141311"
    surface-dim: "#141311"
    surface-bright: "#3A3936"
    surface-container-lowest: "#0F0E0C"
    surface-container-low: "#1C1C19"
    surface-container: "#20201D"
    surface-container-high: "#2B2A27"
    surface-container-highest: "#363532"
    on-surface: "#E6E2DD"
    surface-variant: "#57423D"
    on-surface-variant: "#DDC0B9"
    outline: "#A58B85"
    outline-variant: "#57423D"
    inverse-surface: "#E6E2DD"
    inverse-on-surface: "#31302D"
    inverse-primary: "#A23E26"
    shadow: "#000000"
    scrim: "#000000"
```

---

## Typography

Sistem tipografi memadukan **Instrument Serif** untuk judul editorial dan penekanan naratif, **Instrument Sans** untuk antarmuka fungsional dan tabel, serta **JetBrains Mono** (mengikuti standar `GEMINI.md`, menggantikan `Spline Sans Mono` pada kanvas Stitch) untuk kode QR 5 karakter yang peka huruf besar-kecil (`aB12c`).

```yaml
typography:
  display-lg:
    fontFamily: "Instrument Serif"
    fontSize: 52px
    fontWeight: 400
    lineHeight: 56px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Instrument Serif"
    fontSize: 32px
    fontWeight: 400
    lineHeight: 36px
    letterSpacing: -0.25px
  display-md:
    fontFamily: "Instrument Serif"
    fontSize: 40px
    fontWeight: 400
    lineHeight: 44px
    letterSpacing: -0.25px
  display-md-mobile:
    fontFamily: "Instrument Serif"
    fontSize: 28px
    fontWeight: 400
    lineHeight: 34px
    letterSpacing: -0.2px
  headline-lg:
    fontFamily: "Instrument Serif"
    fontSize: 34px
    fontWeight: 400
    lineHeight: 40px
    letterSpacing: -0.2px
  headline-lg-mobile:
    fontFamily: "Instrument Serif"
    fontSize: 24px
    fontWeight: 400
    lineHeight: 30px
    letterSpacing: 0px
  headline-md:
    fontFamily: "Instrument Sans"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.2px
  headline-sm:
    fontFamily: "Instrument Sans"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.1px
  title-lg:
    fontFamily: "Instrument Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "JetBrains Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0.4px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.4px
```

---

## Layout & Spacing

Tata letak desktop menggunakan grid 12 kolom dengan lebar maksimal `1280px` pada portal publik dan struktur sidebar tetap `240px` + area kerja fleksibel pada workspace admin. Ritme spasi memakai kelipatan `4px` dan `8px`.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 32px
```

---

## Elevation & Depth

Hierarki kedalaman dibangun melalui **Lapisan Tonal (*Tonal Layering*)** tanpa bayangan berat: permukaan dasar `surface` (`#FDF9F4`) menjadi latar halaman, `surface-container-low` (`#F7F3EE`) untuk panel sekunder atau sidebar, `surface-container-lowest` (`#FFFFFF`) untuk kartu konten utama dan tabel, serta garis tipis `outline-variant` hanya bila pemisahan antar baris data diperlukan.

---

## Shapes

Bahasa bentuk *Soft Tactile* menggunakan sudut membulat yang ramah dan konsisten agar tombol, input, sampul buku, dan kartu terasa modern tanpa sudut tajam.

```yaml
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 12px
  lg: 16px
  full: 9999px
```

---

## Motion & Micro-interaction

Transisi berlangsung cepat dan tenang tanpa animasi berulang. Hanya properti `transform`, `opacity`, dan warna yang dianimasikan.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

---

## Voice & Content Strategy

- **Nada Bahasa**: Bahasa Indonesia yang ringkas, jelas, dan informatif—ramah untuk pembaca umum, tegas dan presisi untuk petugas counter.
- **Kapitalisasi**: Gunakan *sentence case* untuk judul halaman, label tombol, dan pesan status; gunakan *title case* hanya untuk nama judul buku dan nama kategori resmi.
- **Label Aksi**: Gunakan kata kerja yang jelas (`Cari Katalog`, `Pinjam di Counter`, `Lihat Detail`, `Ekspor CSV`, `Tandai Lunas`).
- **Angka & Tanggal**: Format mata uang selalu `Rp 10.000` dengan pemisah titik; tanggal menggunakan format `14 Des 2026`; kode QR 5 karakter ditampilkan persis apa adanya (*case-sensitive*, misal `aB12c`) dengan font monospaced.

## Components (Stitch Canonical Specs → Vue 3 `apps/web`)

Spesifikasi komponen kanonik diambil dari sticker sheet Stitch project **"Perpus"** (`assets/canvas_node_node_16368209039723465107`) dan diwujudkan sebagai komponen Vue 3 bertipe ketat di `apps/web/src/components/`:

- **Badge (`StatusBadge`, `OperatingStatusBadge`, `StockBadge`)**:
  - *Numeric*: `min-w-5 h-5 px-1.5 rounded-full bg-primary text-on-primary text-label-sm tabular-nums`
  - *Status Semantic*: `inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-label-md` dengan varian `bg-success-container text-on-success-container` (+ dot `w-1.5 h-1.5 rounded-full bg-success` untuk status aktif/buka), `bg-warning-container text-on-warning-container`, `bg-error-container text-on-error-container tabular-nums`, dan *Rack/Code Pill* `bg-surface-container-high text-on-surface-variant font-mono text-mono-sm`.
- **Button (`BaseButton`)**:
  - *Primary*: `px-5 py-2.5 rounded bg-primary text-on-primary hover:bg-primary-container text-label-lg`
  - *Secondary*: `px-5 py-2.5 rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low text-label-lg`
  - *Tertiary / Ghost*: `px-3 py-2 rounded text-primary hover:bg-surface-variant/40 text-label-lg`
  - *Danger*: `px-5 py-2.5 rounded bg-error text-on-error hover:opacity-90 text-label-lg`
  - *Icon*: `w-10 h-10 rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low`
  - *Disabled*: `bg-surface-container-highest text-on-surface-variant opacity-60 cursor-not-allowed`
- **Card (`KpiCard`, `BookCard`, surface containers)**:
  - *Elevated KPI Metric Card*: `bg-surface-container-lowest p-6 rounded flex flex-col justify-between gap-4` — header `text-label-lg text-on-surface-variant` + ikon `text-primary`; nilai utama `font-serif text-display-md text-on-surface tabular-nums` + sub-indikator kanan `text-body-sm tabular-nums`.
  - *Action Summary Card*: `bg-surface-container-lowest p-6 rounded flex flex-col gap-4` dengan footer `pt-2 border-t border-outline-variant/50`.
  - *Interactive Book Catalog Card*: `group bg-surface-container-lowest p-4 rounded flex flex-col gap-3 hover:bg-surface-container-low transition-colors` — cover `aspect-[2/3] bg-surface-container rounded-sm overflow-hidden`, judul `text-title-md text-on-surface group-hover:text-primary`, penulis `text-body-sm text-on-surface-variant`, footer `StockBadge` + bintang `text-warning` & skor `text-label-md tabular-nums`.
- **Input Field (`BaseInput`, `BaseSelect`, `BaseTextarea`, `QrScanInput`)**:
  - *Text / Select*: label `text-label-md text-on-surface`, kontrol `w-full px-3.5 py-2.5 rounded bg-surface-container-lowest text-on-surface placeholder:text-on-surface-variant/70 border border-outline-variant focus:border-primary focus:ring-1 focus:ring-primary`, teks petunjuk `text-body-sm text-on-surface-variant`.
  - *Search Input with Icon*: ikon kiri `left-3.5 text-on-surface-variant`, input `pl-11 pr-4 py-3`.
- **Table (`DataTable`)**:
  - Kontainer `w-full overflow-x-auto bg-surface-container-lowest rounded`, header `bg-surface-container-low border-b border-outline-variant` dengan `py-3 px-4 text-label-md text-on-surface-variant`, body `divide-y divide-outline-variant/50` dengan baris `hover:bg-surface-container-low/60 transition-colors` dan sel `py-3.5 px-4` (teks utama + sub-baris kode QR `font-mono text-mono-sm text-on-surface-variant`).
