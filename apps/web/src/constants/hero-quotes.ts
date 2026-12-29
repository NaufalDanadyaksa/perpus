export interface HeroBookQuote {
  id: string;
  chapter: string;
  text: string;
  author: string;
}

export interface FloatingWordItem {
  id: string;
  label: string;
  leftClass: string;
  delayMs: number;
  durationMs: number;
  desktopOnly?: boolean;
}

export interface AmbientMoteItem {
  id: string;
  leftClass: string;
  sizeClass: string;
  delayMs: number;
  durationMs: number;
}

export const HERO_BOOK_QUOTES: ReadonlyArray<HeroBookQuote> = [
  {
    id: 'q1',
    chapter: 'Hlm. 14',
    text: 'Orang boleh pandai setinggi langit, tetapi selama ia tidak menulis dan membaca, ia akan hilang di dalam masyarakat dan dari sejarah.',
    author: 'Pramoedya Ananta Toer',
  },
  {
    id: 'q2',
    chapter: 'Hlm. 42',
    text: 'Aku rela di penjara asalkan bersama buku, karena dengan buku aku bebas.',
    author: 'Mohammad Hatta',
  },
  {
    id: 'q3',
    chapter: 'Hlm. 78',
    text: 'Aku selalu membayangkan bahwa surga adalah semacam perpustakaan.',
    author: 'Jorge Luis Borges',
  },
  {
    id: 'q4',
    chapter: 'Hlm. 109',
    text: 'Sebuah buku adalah taman yang dapat dibawa di dalam saku.',
    author: 'Pepatah Klasik',
  },
  {
    id: 'q5',
    chapter: 'Hlm. 156',
    text: 'Membaca memberi kita tempat untuk pergi ketika kita harus tetap tinggal di tempat kita berada.',
    author: 'Mason Cooley',
  },
  {
    id: 'q6',
    chapter: 'Hlm. 203',
    text: 'Ruangan tanpa buku bagaikan tubuh tanpa jiwa.',
    author: 'Marcus Tullius Cicero',
  },
];

export const FLOATING_WORDS: ReadonlyArray<FloatingWordItem> = [
  {
    id: 'w1',
    label: 'Aksara',
    leftClass: 'left-[10%]',
    delayMs: 200,
    durationMs: 7400,
    desktopOnly: true,
  },
  { id: 'w2', label: 'Halaman', leftClass: 'left-[22%]', delayMs: 1600, durationMs: 8200 },
  { id: 'w3', label: 'Bab I', leftClass: 'left-[37%]', delayMs: 900, durationMs: 7000 },
  { id: 'w4', label: 'Ilmu', leftClass: 'left-[53%]', delayMs: 2400, durationMs: 7800 },
  { id: 'w5', label: 'Imajinasi', leftClass: 'left-[67%]', delayMs: 500, durationMs: 8600 },
  {
    id: 'w6',
    label: 'Kisah',
    leftClass: 'left-[79%]',
    delayMs: 3100,
    durationMs: 7600,
    desktopOnly: true,
  },
  {
    id: 'w7',
    label: 'Arsip',
    leftClass: 'left-[45%]',
    delayMs: 4200,
    durationMs: 8000,
    desktopOnly: true,
  },
];

export const AMBIENT_MOTES: ReadonlyArray<AmbientMoteItem> = [
  { id: 'm1', leftClass: 'left-[18%]', sizeClass: 'w-1.5 h-1.5', delayMs: 300, durationMs: 6200 },
  { id: 'm2', leftClass: 'left-[29%]', sizeClass: 'w-1 h-1', delayMs: 1400, durationMs: 5400 },
  { id: 'm3', leftClass: 'left-[40%]', sizeClass: 'w-2 h-2', delayMs: 700, durationMs: 7100 },
  { id: 'm4', leftClass: 'left-[48%]', sizeClass: 'w-1 h-1', delayMs: 2200, durationMs: 5800 },
  { id: 'm5', leftClass: 'left-[55%]', sizeClass: 'w-1.5 h-1.5', delayMs: 1100, durationMs: 6600 },
  { id: 'm6', leftClass: 'left-[63%]', sizeClass: 'w-1 h-1', delayMs: 2800, durationMs: 5900 },
  { id: 'm7', leftClass: 'left-[72%]', sizeClass: 'w-2 h-2', delayMs: 1900, durationMs: 7400 },
  { id: 'm8', leftClass: 'left-[82%]', sizeClass: 'w-1.5 h-1.5', delayMs: 3400, durationMs: 6400 },
];
