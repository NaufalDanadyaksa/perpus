import type { Role } from '@perpus/shared';
import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import type { LayoutKey } from '@/App.vue';
import { useAuthStore } from '@/stores/auth';
import { useSettingsStore } from '@/stores/settings';

declare module 'vue-router' {
  interface RouteMeta {
    layout: LayoutKey;
    title: string;
    fullBleed?: boolean;
    requiresAuth?: boolean;
    guestOnly?: boolean;
    roles?: ReadonlyArray<Role>;
  }
}

const routes: RouteRecordRaw[] = [
  // Publik
  {
    path: '/',
    name: 'home',
    component: () => import('@/views/public/HomeView.vue'),
    meta: { layout: 'public', title: 'Beranda', fullBleed: true },
  },
  {
    path: '/books',
    name: 'catalog',
    component: () => import('@/views/public/CatalogView.vue'),
    meta: { layout: 'public', title: 'Katalog Buku' },
  },
  {
    path: '/books/:id',
    name: 'book-detail',
    component: () => import('@/views/public/BookDetailView.vue'),
    meta: { layout: 'public', title: 'Detail Buku' },
  },
  {
    path: '/operating-hours',
    name: 'operating-hours',
    component: () => import('@/views/public/OperatingHoursView.vue'),
    meta: { layout: 'public', title: 'Jam Operasional' },
  },

  // Autentikasi (guest only)
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/public/LoginView.vue'),
    meta: { layout: 'auth', title: 'Masuk', guestOnly: true },
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('@/views/public/RegisterView.vue'),
    meta: { layout: 'auth', title: 'Daftar Member', guestOnly: true },
  },

  // Portal Member
  {
    path: '/member/card',
    name: 'member-card',
    component: () => import('@/views/member/MemberCardView.vue'),
    meta: { layout: 'member', title: 'Kartu Perpus Digital', requiresAuth: true, roles: ['MEMBER'] },
  },
  {
    path: '/member/loans',
    name: 'member-loans',
    component: () => import('@/views/member/MemberLoansView.vue'),
    meta: { layout: 'member', title: 'Pinjaman & Denda', requiresAuth: true, roles: ['MEMBER'] },
  },

  // Akun lintas role (Member, Staff, Admin)
  {
    path: '/notifications',
    name: 'notifications',
    component: () => import('@/views/member/NotificationsView.vue'),
    meta: {
      layout: 'roleAdaptive',
      title: 'Notifikasi',
      requiresAuth: true,
      roles: ['MEMBER', 'STAFF', 'ADMIN'],
    },
  },
  {
    path: '/profile',
    name: 'profile',
    component: () => import('@/views/member/ProfileView.vue'),
    meta: {
      layout: 'roleAdaptive',
      title: 'Profil Akun',
      requiresAuth: true,
      roles: ['MEMBER', 'STAFF', 'ADMIN'],
    },
  },

  // Counter & Transaksi Petugas (Fase 13)
  {
    path: '/admin/counter/borrow',
    name: 'admin-counter-borrow',
    component: () => import('@/views/admin/CounterBorrowView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Counter Peminjaman',
      requiresAuth: true,
      roles: ['STAFF', 'ADMIN'],
    },
  },
  {
    path: '/admin/counter/return',
    name: 'admin-counter-return',
    component: () => import('@/views/admin/CounterReturnView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Counter Pengembalian',
      requiresAuth: true,
      roles: ['STAFF', 'ADMIN'],
    },
  },
  {
    path: '/admin/loans',
    name: 'admin-loans',
    component: () => import('@/views/admin/LoansListView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Transaksi Pinjaman',
      requiresAuth: true,
      roles: ['STAFF', 'ADMIN'],
    },
  },
  {
    path: '/admin/loans/:id',
    name: 'admin-loan-detail',
    component: () => import('@/views/admin/LoanDetailView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Detail Transaksi',
      requiresAuth: true,
      roles: ['STAFF', 'ADMIN'],
    },
  },

  // Admin Master Data & Operasional (Fase 14)
  {
    path: '/admin/fines',
    name: 'admin-fines',
    component: () => import('@/views/admin/FinesView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Manajemen Denda',
      requiresAuth: true,
      roles: ['STAFF', 'ADMIN'],
    },
  },
  {
    path: '/admin/books',
    name: 'admin-books',
    component: () => import('@/views/admin/BooksListView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Master Buku',
      requiresAuth: true,
      roles: ['STAFF', 'ADMIN'],
    },
  },
  {
    path: '/admin/books/new',
    name: 'admin-books-new',
    component: () => import('@/views/admin/BookFormView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Tambah Buku',
      requiresAuth: true,
      roles: ['STAFF', 'ADMIN'],
    },
  },
  {
    path: '/admin/books/:id/edit',
    name: 'admin-books-edit',
    component: () => import('@/views/admin/BookFormView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Edit Buku',
      requiresAuth: true,
      roles: ['STAFF', 'ADMIN'],
    },
  },
  {
    path: '/admin/books/:id',
    name: 'admin-books-manage',
    component: () => import('@/views/admin/BookManageView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Kelola Buku & Eksemplar',
      requiresAuth: true,
      roles: ['STAFF', 'ADMIN'],
    },
  },
  {
    path: '/admin/print-labels',
    name: 'admin-print-labels',
    component: () => import('@/views/admin/PrintLabelsView.vue'),
    meta: {
      layout: 'print',
      title: 'Cetak Label QR',
      requiresAuth: true,
      roles: ['STAFF', 'ADMIN'],
    },
  },
  {
    path: '/admin/categories',
    name: 'admin-categories',
    component: () => import('@/views/admin/CategoriesView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Kategori Buku',
      requiresAuth: true,
      roles: ['STAFF', 'ADMIN'],
    },
  },
  {
    path: '/admin/racks',
    name: 'admin-racks',
    component: () => import('@/views/admin/RacksView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Lokasi Rak',
      requiresAuth: true,
      roles: ['STAFF', 'ADMIN'],
    },
  },
  {
    path: '/admin/users',
    name: 'admin-users',
    component: () => import('@/views/admin/UsersView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Master Pengguna',
      requiresAuth: true,
      roles: ['STAFF', 'ADMIN'],
    },
  },
  {
    path: '/admin/users/:id',
    name: 'admin-user-detail',
    component: () => import('@/views/admin/UserDetailView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Detail Pengguna',
      requiresAuth: true,
      roles: ['STAFF', 'ADMIN'],
    },
  },
  {
    path: '/admin/reviews',
    name: 'admin-reviews',
    component: () => import('@/views/admin/ReviewsModerationView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Moderasi Ulasan',
      requiresAuth: true,
      roles: ['STAFF', 'ADMIN'],
    },
  },
  {
    path: '/admin/operating-hours',
    name: 'admin-operating-hours',
    component: () => import('@/views/admin/OperatingAdminView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Jam Operasional & Hari Libur',
      requiresAuth: true,
      roles: ['ADMIN'],
    },
  },
  {
    path: '/admin/settings',
    name: 'admin-settings',
    component: () => import('@/views/admin/SettingsView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Pengaturan Sistem',
      requiresAuth: true,
      roles: ['STAFF', 'ADMIN'],
    },
  },

  // Rute Admin Fase 15 (placeholder sementara sampai Fase 15 dikerjakan)
  {
    path: '/admin/dashboard',
    name: 'admin-dashboard',
    component: () => import('@/views/admin/PhasePlaceholderView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Dashboard Statistik',
      requiresAuth: true,
      roles: ['STAFF', 'ADMIN'],
    },
  },
  {
    path: '/admin/reports',
    name: 'admin-reports',
    component: () => import('@/views/admin/PhasePlaceholderView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Laporan & Ekspor CSV',
      requiresAuth: true,
      roles: ['STAFF', 'ADMIN'],
    },
  },
  {
    path: '/admin/audit-logs',
    name: 'admin-audit-logs',
    component: () => import('@/views/admin/PhasePlaceholderView.vue'),
    meta: {
      layout: 'staffAdmin',
      title: 'Audit Log',
      requiresAuth: true,
      roles: ['ADMIN'],
    },
  },

  // Error pages
  {
    path: '/403',
    name: 'forbidden',
    component: () => import('@/views/public/ForbiddenView.vue'),
    meta: { layout: 'public', title: 'Akses Ditolak' },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/views/public/NotFoundView.vue'),
    meta: { layout: 'public', title: 'Halaman Tidak Ditemukan' },
  },
];

if (import.meta.env.DEV) {
  routes.splice(routes.length - 1, 0, {
    path: '/_styleguide',
    name: 'styleguide',
    component: () => import('@/views/public/StyleguideView.vue'),
    meta: { layout: 'public', title: 'Design System Styleguide' },
  });
}

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(_to, _from, savedPosition) {
    if (savedPosition) {
      return savedPosition;
    }
    return { top: 0 };
  },
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  await auth.bootstrap();

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return {
      name: 'login',
      query: { redirect: to.fullPath },
    };
  }

  if (to.meta.guestOnly && auth.isAuthenticated) {
    return auth.isStaffOrAdmin ? { name: 'admin-dashboard' } : { name: 'member-card' };
  }

  if (to.meta.roles && to.meta.roles.length > 0 && !auth.hasRole(...to.meta.roles)) {
    return { name: 'forbidden' };
  }

  return true;
});

router.afterEach((to) => {
  const settings = useSettingsStore();
  const pageTitle = to.meta.title || 'Perpustakaan Digital';
  document.title = `${pageTitle} · ${settings.libraryName}`;
});
