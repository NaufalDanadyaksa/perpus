import { randomUUID } from 'node:crypto';
import { slugify } from '@perpus/shared';
import type { CopyStatus, PrismaClient } from '../../src/generated/prisma/client.js';
import { generateUniqueQrCodes } from '../../src/modules/qr/qr-code.service.js';

interface CategorySeed {
  name: string;
  description: string;
}

interface RackSeed {
  code: string;
  name: string;
  location: string;
  description: string;
}

interface BookSeed {
  key: string;
  title: string;
  author: string;
  publisher: string;
  publishYear: number;
  isbn: string | null;
  synopsis: string;
  pages: number;
  language: string;
  rackCode: string;
  categories: readonly string[];
  initialCopies: number;
}

const CATEGORY_SEEDS: readonly CategorySeed[] = [
  { name: 'Fiksi', description: 'Novel, cerpen, dan karya sastra imajinatif' },
  {
    name: 'Teknologi',
    description: 'Pemrograman, arsitektur perangkat lunak, dan sistem komputer',
  },
  { name: 'Sejarah', description: 'Sejarah dunia, nusantara, peradaban, dan biografi historis' },
  { name: 'Sains', description: 'Fisika, astronomi, biologi, dan sains populer' },
  { name: 'Bisnis', description: 'Manajemen, keuangan, kewirausahaan, dan ekonomi' },
  {
    name: 'Pengembangan Diri',
    description: 'Produktivitas, kebiasaan, komunikasi, dan psikologi terapan',
  },
];

const RACK_SEEDS: readonly RackSeed[] = [
  {
    code: 'A-01',
    name: 'Sastra & Fiksi',
    location: 'Lantai 1 - Sayap Timur',
    description: 'Koleksi novel Indonesia dan sastra kontemporer',
  },
  {
    code: 'A-02',
    name: 'Sejarah & Humaniora',
    location: 'Lantai 1 - Sayap Barat',
    description: 'Koleksi sejarah peradaban, arsip sosial, dan pemikiran',
  },
  {
    code: 'B-01',
    name: 'Teknologi & Komputer',
    location: 'Lantai 2 - Zona Utara',
    description: 'Rekayasa perangkat lunak, basis data, dan sistem terdistribusi',
  },
  {
    code: 'B-02',
    name: 'Sains & Astronomi',
    location: 'Lantai 2 - Zona Selatan',
    description: 'Sains populer, kosmologi, dan pengetahuan alam',
  },
  {
    code: 'C-01',
    name: 'Bisnis & Pengembangan Diri',
    location: 'Lantai 3 - Ruang Baca Utama',
    description: 'Manajemen, investasi, kebiasaan baik, dan kepemimpinan',
  },
];

export const BOOK_SEEDS: readonly BookSeed[] = [
  {
    key: 'laskar-pelangi',
    title: 'Laskar Pelangi',
    author: 'Andrea Hirata',
    publisher: 'Bentang Pustaka',
    publishYear: 2005,
    isbn: '978-979-3062-79-2',
    synopsis:
      'Kisah persahabatan sepuluh anak di Belitung yang berjuang mempertahankan sekolah mereka.',
    pages: 529,
    language: 'Indonesia',
    rackCode: 'A-01',
    categories: ['Fiksi'],
    initialCopies: 4,
  },
  {
    key: 'sang-pemimpi',
    title: 'Sang Pemimpi',
    author: 'Andrea Hirata',
    publisher: 'Bentang Pustaka',
    publishYear: 2006,
    isbn: '978-979-3062-92-1',
    synopsis: 'Kelanjutan kisah Ikal, Arai, dan Jimbron mengejar mimpi kuliah hingga ke Eropa.',
    pages: 292,
    language: 'Indonesia',
    rackCode: 'A-01',
    categories: ['Fiksi', 'Pengembangan Diri'],
    initialCopies: 3,
  },
  {
    key: 'bumi-manusia',
    title: 'Bumi Manusia',
    author: 'Pramoedya Ananta Toer',
    publisher: 'Lentera Dipantara',
    publishYear: 1980,
    isbn: '978-979-9731-23-4',
    synopsis:
      'Roman sejarah Tetralogi Buru yang menyoroti perjuangan Minke dan Nyai Ontosoroh di masa kolonial.',
    pages: 535,
    language: 'Indonesia',
    rackCode: 'A-01',
    categories: ['Fiksi', 'Sejarah'],
    initialCopies: 3,
  },
  {
    key: 'anak-semua-bangsa',
    title: 'Anak Semua Bangsa',
    author: 'Pramoedya Ananta Toer',
    publisher: 'Lentera Dipantara',
    publishYear: 1981,
    isbn: '978-979-9731-24-1',
    synopsis:
      'Perjalanan batin Minke memahami penderitaan rakyat dan kebangkitan kesadaran kebangsaan.',
    pages: 539,
    language: 'Indonesia',
    rackCode: 'A-01',
    categories: ['Fiksi', 'Sejarah'],
    initialCopies: 2,
  },
  {
    key: 'laut-bercerita',
    title: 'Laut Bercerita',
    author: 'Leila S. Chudori',
    publisher: 'Kepustakaan Populer Gramedia',
    publishYear: 2017,
    isbn: '978-602-424-694-5',
    synopsis:
      'Novel sejarah yang mengisahkan persahabatan, kehilangan, dan pencarian keadilan di akhir 1990-an.',
    pages: 379,
    language: 'Indonesia',
    rackCode: 'A-01',
    categories: ['Fiksi', 'Sejarah'],
    initialCopies: 3,
  },
  {
    key: 'perahu-kertas',
    title: 'Perahu Kertas',
    author: 'Dee Lestari',
    publisher: 'Bentang Pustaka',
    publishYear: 2009,
    isbn: '978-979-1227-78-0',
    synopsis:
      'Kisah Kugy dan Keenan yang menavigasi impian kreatif, pilihan hidup, dan persahabatan.',
    pages: 444,
    language: 'Indonesia',
    rackCode: 'A-01',
    categories: ['Fiksi'],
    initialCopies: 2,
  },
  {
    key: 'supernova-ksatria',
    title: 'Supernova: Ksatria, Puteri, dan Bintang Jatuh',
    author: 'Dee Lestari',
    publisher: 'Bentang Pustaka',
    publishYear: 2001,
    isbn: null,
    synopsis: 'Perpaduan fiksi modern, sains populer, dan filsafat tentang keterhubungan semesta.',
    pages: 344,
    language: 'Indonesia',
    rackCode: 'A-01',
    categories: ['Fiksi', 'Sains'],
    initialCopies: 2,
  },
  {
    key: 'pulang-tere-liye',
    title: 'Pulang',
    author: 'Tere Liye',
    publisher: 'Republika Penerbit',
    publishYear: 2015,
    isbn: '978-602-0822-12-9',
    synopsis: 'Perjalanan Bujang menemukan arti keluarga, keberanian, dan rumah yang sejati.',
    pages: 400,
    language: 'Indonesia',
    rackCode: 'A-01',
    categories: ['Fiksi'],
    initialCopies: 3,
  },
  {
    key: 'hujan-tere-liye',
    title: 'Hujan',
    author: 'Tere Liye',
    publisher: 'Gramedia Pustaka Utama',
    publishYear: 2016,
    isbn: '978-602-03-2478-4',
    synopsis: 'Kisah tentang persahabatan, bencana masa depan, teknologi memori, dan keikhlasan.',
    pages: 320,
    language: 'Indonesia',
    rackCode: 'A-01',
    categories: ['Fiksi', 'Sains'],
    initialCopies: 2,
  },
  {
    key: 'negeri-5-menara',
    title: 'Negeri 5 Menara',
    author: 'Ahmad Fuadi',
    publisher: 'Gramedia Pustaka Utama',
    publishYear: 2009,
    isbn: '978-979-22-4861-6',
    synopsis:
      'Semangat Man Jadda Wajada enam santri yang bermimpi menaklukkan dunia dari Pondok Madani.',
    pages: 423,
    language: 'Indonesia',
    rackCode: 'A-01',
    categories: ['Fiksi', 'Pengembangan Diri'],
    initialCopies: 3,
  },
  {
    key: 'clean-code',
    title: 'Clean Code: A Handbook of Agile Software Craftsmanship',
    author: 'Robert C. Martin',
    publisher: 'Prentice Hall',
    publishYear: 2008,
    isbn: '978-0-13-235088-4',
    synopsis:
      'Panduan praktis menulis kode yang bersih, mudah dibaca, teruji, dan mudah dipelihara.',
    pages: 464,
    language: 'Inggris',
    rackCode: 'B-01',
    categories: ['Teknologi'],
    initialCopies: 4,
  },
  {
    key: 'clean-architecture',
    title: 'Clean Architecture: A Craftsman Guide to Software Structure',
    author: 'Robert C. Martin',
    publisher: 'Prentice Hall',
    publishYear: 2017,
    isbn: '978-0-13-449416-6',
    synopsis:
      'Prinsip pemisahan lapisan domain, kebijakan bisnis, dan detail infrastruktur dalam sistem perangkat lunak.',
    pages: 432,
    language: 'Inggris',
    rackCode: 'B-01',
    categories: ['Teknologi'],
    initialCopies: 3,
  },
  {
    key: 'ddia',
    title: 'Designing Data-Intensive Applications',
    author: 'Martin Kleppmann',
    publisher: "O'Reilly Media",
    publishYear: 2017,
    isbn: '978-1-4493-7332-0',
    synopsis:
      'Fondasi sistem basis data modern, replikasi, partisi, transaksi, dan pemrosesan aliran data.',
    pages: 616,
    language: 'Inggris',
    rackCode: 'B-01',
    categories: ['Teknologi'],
    initialCopies: 3,
  },
  {
    key: 'making-sense-stream',
    title: 'Making Sense of Stream Processing',
    author: 'Martin Kleppmann',
    publisher: "O'Reilly Media",
    publishYear: 2016,
    isbn: null,
    synopsis:
      'Pengantar arsitektur event-driven, log terdistribusi, dan integrasi data secara real-time.',
    pages: 112,
    language: 'Inggris',
    rackCode: 'B-01',
    categories: ['Teknologi'],
    initialCopies: 2,
  },
  {
    key: 'pragmatic-programmer',
    title: 'The Pragmatic Programmer: Your Journey to Mastery',
    author: 'David Thomas & Andrew Hunt',
    publisher: 'Addison-Wesley',
    publishYear: 2019,
    isbn: '978-0-13-595705-9',
    synopsis:
      'Kumpulan prinsip rekayasa perangkat lunak praktis dari otomasi hingga desain yang adaptif.',
    pages: 352,
    language: 'Inggris',
    rackCode: 'B-01',
    categories: ['Teknologi', 'Pengembangan Diri'],
    initialCopies: 2,
  },
  {
    key: 'sapiens',
    title: 'Sapiens: Riwayat Singkat Umat Manusia',
    author: 'Yuval Noah Harari',
    publisher: 'Kepustakaan Populer Gramedia',
    publishYear: 2017,
    isbn: '978-602-424-416-3',
    synopsis:
      'Penelusuran revolusi kognitif, pertanian, dan sains yang membentuk peradaban Homo sapiens.',
    pages: 525,
    language: 'Indonesia',
    rackCode: 'A-02',
    categories: ['Sejarah', 'Sains'],
    initialCopies: 4,
  },
  {
    key: 'homo-deus',
    title: 'Homo Deus: Masa Depan Umat Manusia',
    author: 'Yuval Noah Harari',
    publisher: 'Alvabet',
    publishYear: 2018,
    isbn: '978-602-6577-33-7',
    synopsis:
      'Eksplorasi proyek masa depan manusia di era kecerdasan buatan, bioteknologi, dan dataisme.',
    pages: 488,
    language: 'Indonesia',
    rackCode: 'A-02',
    categories: ['Sejarah', 'Teknologi'],
    initialCopies: 2,
  },
  {
    key: 'sejarah-nusantara',
    title: 'Nusantara: Sejarah Indonesia',
    author: 'Bernard H. M. Vlekke',
    publisher: 'Kepustakaan Populer Gramedia',
    publishYear: 2008,
    isbn: null,
    synopsis:
      'Tinjauan menyeluruh perkembangan kerajaan, jalur perdagangan maritim, dan dinamika kepulauan Nusantara.',
    pages: 506,
    language: 'Indonesia',
    rackCode: 'A-02',
    categories: ['Sejarah'],
    initialCopies: 1,
  },
  {
    key: 'cosmos',
    title: 'Kosmos',
    author: 'Carl Sagan',
    publisher: 'Kepustakaan Populer Gramedia',
    publishYear: 2016,
    isbn: '978-602-424-224-4',
    synopsis:
      'Eksplorasi keindahan alam semesta, evolusi galaksi, dan sejarah penemuan ilmiah manusia.',
    pages: 428,
    language: 'Indonesia',
    rackCode: 'B-02',
    categories: ['Sains', 'Sejarah'],
    initialCopies: 3,
  },
  {
    key: 'pale-blue-dot',
    title: 'Pale Blue Dot: Titik Biru Pucat',
    author: 'Carl Sagan',
    publisher: 'Kepustakaan Populer Gramedia',
    publishYear: 2017,
    isbn: '978-602-424-621-1',
    synopsis:
      'Refleksi ilmiah dan puitis mengenai posisi bumi di ruang angkasa serta masa depan eksplorasi antariksa.',
    pages: 416,
    language: 'Indonesia',
    rackCode: 'B-02',
    categories: ['Sains'],
    initialCopies: 2,
  },
  {
    key: 'atomic-habits',
    title: 'Atomic Habits: Perubahan Kecil yang Memberikan Hasil Luar Biasa',
    author: 'James Clear',
    publisher: 'Gramedia Pustaka Utama',
    publishYear: 2019,
    isbn: '978-602-06-3317-6',
    synopsis:
      'Kerangka praktis membangun kebiasaan baik dan menghentikan kebiasaan buruk lewat perbaikan 1% tiap hari.',
    pages: 352,
    language: 'Indonesia',
    rackCode: 'C-01',
    categories: ['Pengembangan Diri', 'Bisnis'],
    initialCopies: 4,
  },
  {
    key: 'psychology-of-money',
    title: 'The Psychology of Money',
    author: 'Morgan Housel',
    publisher: 'Baca',
    publishYear: 2021,
    isbn: '978-602-6486-57-8',
    synopsis:
      'Pelajaran abadi tentang perilaku manusia terhadap uang, kesabaran, risiko, dan kebahagiaan finansial.',
    pages: 268,
    language: 'Indonesia',
    rackCode: 'C-01',
    categories: ['Bisnis', 'Pengembangan Diri'],
    initialCopies: 3,
  },
  {
    key: 'same-as-ever',
    title: 'Same as Ever: Panduan Membaca Hal yang Tak Pernah Berubah',
    author: 'Morgan Housel',
    publisher: 'Baca',
    publishYear: 2024,
    isbn: '978-602-6486-99-8',
    synopsis:
      'Memahami pola perilaku manusia yang konstan sebagai kompas menghadapi masa depan yang tak pasti.',
    pages: 256,
    language: 'Indonesia',
    rackCode: 'C-01',
    categories: ['Bisnis', 'Pengembangan Diri'],
    initialCopies: 2,
  },
  {
    key: 'lean-startup',
    title: 'The Lean Startup',
    author: 'Eric Ries',
    publisher: 'Bentang Pustaka',
    publishYear: 2015,
    isbn: '978-602-291-094-7',
    synopsis:
      'Metodologi validasi cepat, iterasi produk minimum, dan pembelajaran terukur bagi perusahaan rintisan.',
    pages: 368,
    language: 'Indonesia',
    rackCode: 'C-01',
    categories: ['Bisnis', 'Teknologi'],
    initialCopies: 2,
  },
  {
    key: 'effective-executive',
    title: 'The Effective Executive',
    author: 'Peter F. Drucker',
    publisher: 'HarperBusiness',
    publishYear: 2006,
    isbn: '978-0-06-083345-9',
    synopsis:
      'Lima kebiasaan inti pemimpin efektif dalam mengelola waktu, prioritas, dan pengambilan keputusan.',
    pages: 208,
    language: 'Inggris',
    rackCode: 'C-01',
    categories: ['Bisnis', 'Pengembangan Diri'],
    initialCopies: 2,
  },
];

export interface SeededBookInfo {
  id: string;
  key: string;
  title: string;
  author: string;
  rackCode: string | null;
  copies: Array<{
    id: string;
    qrCode: string;
    status: CopyStatus;
  }>;
}

export interface SeededCatalogResult {
  categoriesCreated: number;
  racksCreated: number;
  booksCreated: number;
  copiesCreated: number;
  booksByKey: Map<string, SeededBookInfo>;
}

function makeBookNaturalKey(title: string, author: string): string {
  return `${title}::${author}`;
}

export async function seedCatalog(prisma: PrismaClient): Promise<SeededCatalogResult> {
  const categoryData = CATEGORY_SEEDS.map((cat) => ({
    name: cat.name,
    slug: slugify(cat.name),
    description: cat.description,
  }));

  const categoriesResult = await prisma.category.createMany({
    data: categoryData,
    skipDuplicates: true,
  });

  const racksResult = await prisma.rack.createMany({
    data: RACK_SEEDS.map((rack) => ({ ...rack })),
    skipDuplicates: true,
  });

  const [allCategories, allRacks] = await Promise.all([
    prisma.category.findMany({
      where: { name: { in: CATEGORY_SEEDS.map((cat) => cat.name) } },
      select: { id: true, name: true },
    }),
    prisma.rack.findMany({
      where: { code: { in: RACK_SEEDS.map((rack) => rack.code) } },
      select: { id: true, code: true },
    }),
  ]);

  const categoryIdByName = new Map(allCategories.map((cat) => [cat.name, cat.id]));
  const rackIdByCode = new Map(allRacks.map((rack) => [rack.code, rack.id]));

  const { booksCreated, copiesCreated, books } = await prisma.$transaction(async (tx) => {
    const existingBooks = await tx.book.findMany({
      select: { id: true, isbn: true, title: true, author: true },
    });

    const existingByIsbn = new Map<string, string>();
    const existingByTitleAuthor = new Map<string, string>();
    for (const book of existingBooks) {
      if (book.isbn !== null) {
        existingByIsbn.set(book.isbn, book.id);
      }
      existingByTitleAuthor.set(makeBookNaturalKey(book.title, book.author), book.id);
    }

    const missingBooks = BOOK_SEEDS.filter((seed) => {
      if (seed.isbn !== null && existingByIsbn.has(seed.isbn)) {
        return false;
      }
      return !existingByTitleAuthor.has(makeBookNaturalKey(seed.title, seed.author));
    });

    let insertedBooks = 0;
    let insertedCopies = 0;

    if (missingBooks.length > 0) {
      const preparedBooks = missingBooks.map((seed) => ({
        id: randomUUID(),
        seed,
      }));

      const bookRows = preparedBooks.map(({ id, seed }) => ({
        id,
        title: seed.title,
        author: seed.author,
        publisher: seed.publisher,
        publishYear: seed.publishYear,
        isbn: seed.isbn,
        synopsis: seed.synopsis,
        pages: seed.pages,
        language: seed.language,
        rackId: rackIdByCode.get(seed.rackCode) ?? null,
      }));

      const createdBooks = await tx.book.createMany({
        data: bookRows,
        skipDuplicates: true,
      });
      insertedBooks = createdBooks.count;

      const bookCategoryRows: Array<{ bookId: string; categoryId: string }> = [];
      for (const { id, seed } of preparedBooks) {
        for (const categoryName of seed.categories) {
          const categoryId = categoryIdByName.get(categoryName);
          if (categoryId) {
            bookCategoryRows.push({ bookId: id, categoryId });
          }
        }
      }

      if (bookCategoryRows.length > 0) {
        await tx.bookCategory.createMany({
          data: bookCategoryRows,
          skipDuplicates: true,
        });
      }

      const totalCopiesToCreate = preparedBooks.reduce(
        (sum, item) => sum + item.seed.initialCopies,
        0,
      );
      const qrCodes = await generateUniqueQrCodes(tx, totalCopiesToCreate);
      let qrCursor = 0;

      const copyRows: Array<{ bookId: string; qrCode: string; status: CopyStatus }> = [];
      for (const { id, seed } of preparedBooks) {
        for (let i = 0; i < seed.initialCopies; i += 1) {
          const qrCode = qrCodes[qrCursor];
          if (!qrCode) {
            throw new Error('Jumlah kode QR eksemplar tidak mencukupi');
          }
          qrCursor += 1;
          copyRows.push({
            bookId: id,
            qrCode,
            status: 'AVAILABLE',
          });
        }
      }

      if (copyRows.length > 0) {
        const createdCopies = await tx.bookCopy.createMany({
          data: copyRows,
        });
        insertedCopies = createdCopies.count;
      }
    }

    const hydratedBooks = await tx.book.findMany({
      select: {
        id: true,
        title: true,
        author: true,
        isbn: true,
        rack: { select: { code: true } },
        copies: {
          select: { id: true, qrCode: true, status: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    return {
      booksCreated: insertedBooks,
      copiesCreated: insertedCopies,
      books: hydratedBooks,
    };
  });

  const bookIdToHydrated = new Map(books.map((book) => [book.id, book]));
  const isbnToId = new Map<string, string>();
  const naturalToId = new Map<string, string>();
  for (const book of books) {
    if (book.isbn !== null) {
      isbnToId.set(book.isbn, book.id);
    }
    naturalToId.set(makeBookNaturalKey(book.title, book.author), book.id);
  }

  const booksByKey = new Map<string, SeededBookInfo>();
  for (const seed of BOOK_SEEDS) {
    const matchedId =
      (seed.isbn !== null ? isbnToId.get(seed.isbn) : undefined) ??
      naturalToId.get(makeBookNaturalKey(seed.title, seed.author));
    if (!matchedId) {
      continue;
    }
    const hydrated = bookIdToHydrated.get(matchedId);
    if (!hydrated) {
      continue;
    }
    booksByKey.set(seed.key, {
      id: hydrated.id,
      key: seed.key,
      title: hydrated.title,
      author: hydrated.author,
      rackCode: hydrated.rack?.code ?? null,
      copies: hydrated.copies,
    });
  }

  return {
    categoriesCreated: categoriesResult.count,
    racksCreated: racksResult.count,
    booksCreated,
    copiesCreated,
    booksByKey,
  };
}
