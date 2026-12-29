<script setup lang="ts">
import { ROLE_LABEL, type Role } from '@perpus/shared';
import {
  Archive,
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  FileBarChart2,
  FileClock,
  FolderTree,
  Globe,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  MessageSquareWarning,
  Receipt,
  Repeat,
  Settings,
  Users,
  X,
  type LucideIcon,
} from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import NotificationBell from '@/components/layout/NotificationBell.vue';
import UserAvatar from '@/components/ui/UserAvatar.vue';
import { useAuthStore } from '@/stores/auth';
import { useSettingsStore } from '@/stores/settings';
import { useToastStore } from '@/stores/toast';

interface SidebarItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles: ReadonlyArray<Role>;
}

interface SidebarGroup {
  title: string;
  items: ReadonlyArray<SidebarItem>;
}

const MENU_GROUPS: ReadonlyArray<SidebarGroup> = [
  {
    title: 'Sirkulasi',
    items: [
      {
        to: '/admin/dashboard',
        label: 'Dashboard',
        icon: LayoutDashboard,
        roles: ['STAFF', 'ADMIN'],
      },
      {
        to: '/admin/counter/borrow',
        label: 'Counter Pinjam',
        icon: ArrowUpRight,
        roles: ['STAFF', 'ADMIN'],
      },
      {
        to: '/admin/counter/return',
        label: 'Counter Kembali',
        icon: ArrowDownLeft,
        roles: ['STAFF', 'ADMIN'],
      },
      { to: '/admin/loans', label: 'Transaksi Pinjaman', icon: Repeat, roles: ['STAFF', 'ADMIN'] },
      { to: '/admin/fines', label: 'Manajemen Denda', icon: Receipt, roles: ['STAFF', 'ADMIN'] },
    ],
  },
  {
    title: 'Katalog',
    items: [
      { to: '/admin/books', label: 'Master Buku', icon: BookOpen, roles: ['STAFF', 'ADMIN'] },
      { to: '/admin/categories', label: 'Kategori', icon: FolderTree, roles: ['STAFF', 'ADMIN'] },
      { to: '/admin/racks', label: 'Lokasi Rak', icon: Archive, roles: ['STAFF', 'ADMIN'] },
    ],
  },
  {
    title: 'Pengguna',
    items: [
      { to: '/admin/users', label: 'Master Pengguna', icon: Users, roles: ['STAFF', 'ADMIN'] },
      {
        to: '/admin/reviews',
        label: 'Moderasi Ulasan',
        icon: MessageSquareWarning,
        roles: ['STAFF', 'ADMIN'],
      },
    ],
  },
  {
    title: 'Laporan',
    items: [
      {
        to: '/admin/reports',
        label: 'Laporan & CSV',
        icon: FileBarChart2,
        roles: ['STAFF', 'ADMIN'],
      },
      { to: '/admin/audit-logs', label: 'Audit Log', icon: FileClock, roles: ['ADMIN'] },
    ],
  },
  {
    title: 'Sistem',
    items: [
      {
        to: '/admin/operating-hours',
        label: 'Jam & Hari Libur',
        icon: CalendarClock,
        roles: ['ADMIN'],
      },
      {
        to: '/admin/settings',
        label: 'Pengaturan Sistem',
        icon: Settings,
        roles: ['STAFF', 'ADMIN'],
      },
    ],
  },
];

const auth = useAuthStore();
const settings = useSettingsStore();
const toast = useToastStore();
const route = useRoute();
const router = useRouter();

const drawerOpen = ref(false);

const visibleGroups = computed(() => {
  const currentRole = auth.role;
  if (!currentRole) {
    return [];
  }
  return MENU_GROUPS.map((group) => ({
    title: group.title,
    items: group.items.filter((item) => item.roles.includes(currentRole)),
  })).filter((group) => group.items.length > 0);
});

const pageTitle = computed(() => {
  const metaTitle = route.meta['title'];
  return typeof metaTitle === 'string' ? metaTitle : 'Workspace Petugas';
});

function isActive(to: string): boolean {
  return route.path === to || route.path.startsWith(`${to}/`);
}

async function handleLogout(): Promise<void> {
  drawerOpen.value = false;
  await auth.logout();
  toast.info('Sesi berakhir', 'Anda telah keluar dari workspace.');
  await router.push('/login');
}
</script>

<template>
  <div class="min-h-screen flex bg-background text-on-surface">
    <!-- Desktop Sidebar 240px (DESIGN.md §Layout) -->
    <aside
      class="hidden lg:flex lg:flex-col w-60 shrink-0 bg-surface-container-low border-r border-outline-variant/60 sticky top-0 h-screen"
    >
      <div class="h-16 px-5 flex items-center gap-2.5 border-b border-outline-variant/60">
        <span
          class="w-8 h-8 rounded bg-primary text-on-primary inline-flex items-center justify-center shrink-0"
        >
          <Library class="w-4 h-4" aria-hidden="true" />
        </span>
        <div class="min-w-0">
          <p class="font-serif text-xl text-on-surface truncate leading-tight">
            {{ settings.libraryName }}
          </p>
          <p class="text-label-sm text-on-surface-variant">
            {{ auth.role ? ROLE_LABEL[auth.role] : 'Petugas' }}
          </p>
        </div>
      </div>

      <nav aria-label="Menu workspace" class="flex-1 overflow-y-auto px-3 py-4 flex flex-col gap-5">
        <div v-for="group in visibleGroups" :key="group.title" class="flex flex-col gap-1">
          <p class="px-3 text-label-sm uppercase tracking-wider text-outline">
            {{ group.title }}
          </p>
          <RouterLink
            v-for="item in group.items"
            :key="item.to"
            :to="item.to"
            :class="[
              'flex items-center gap-2.5 px-3 py-2 rounded text-label-lg transition-colors',
              isActive(item.to)
                ? 'bg-primary text-on-primary font-medium'
                : 'text-on-surface hover:bg-surface-container',
            ]"
          >
            <component :is="item.icon" class="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{{ item.label }}</span>
          </RouterLink>
        </div>
      </nav>

      <div class="p-3 border-t border-outline-variant/60 flex flex-col gap-1">
        <RouterLink
          to="/"
          class="flex items-center gap-2.5 px-3 py-2 rounded text-label-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
        >
          <Globe class="w-4 h-4" aria-hidden="true" />
          <span>Lihat Katalog Publik</span>
        </RouterLink>
      </div>
    </aside>

    <!-- Mobile / Tablet Drawer -->
    <Teleport to="body">
      <div
        v-if="drawerOpen"
        class="lg:hidden fixed inset-0 z-50 flex bg-inverse-surface/45"
        @mousedown.self="drawerOpen = false"
      >
        <aside
          class="w-64 bg-surface-container-low h-full flex flex-col border-r border-outline-variant"
        >
          <div
            class="h-16 px-4 flex items-center justify-between border-b border-outline-variant/60"
          >
            <span class="font-serif text-xl text-on-surface truncate">{{
              settings.libraryName
            }}</span>
            <button
              type="button"
              aria-label="Tutup navigasi"
              class="w-8 h-8 rounded inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-container cursor-pointer"
              @click="drawerOpen = false"
            >
              <X class="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <nav class="flex-1 overflow-y-auto px-3 py-4 flex flex-col gap-5">
            <div v-for="group in visibleGroups" :key="group.title" class="flex flex-col gap-1">
              <p class="px-3 text-label-sm uppercase tracking-wider text-outline">
                {{ group.title }}
              </p>
              <RouterLink
                v-for="item in group.items"
                :key="item.to"
                :to="item.to"
                :class="[
                  'flex items-center gap-2.5 px-3 py-2 rounded text-label-lg transition-colors',
                  isActive(item.to)
                    ? 'bg-primary text-on-primary font-medium'
                    : 'text-on-surface hover:bg-surface-container',
                ]"
                @click="drawerOpen = false"
              >
                <component :is="item.icon" class="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{{ item.label }}</span>
              </RouterLink>
            </div>
          </nav>
        </aside>
      </div>
    </Teleport>

    <!-- Main Workspace Area -->
    <div class="flex-1 min-w-0 flex flex-col">
      <header
        class="sticky top-0 z-20 h-16 bg-surface-container-lowest/95 backdrop-blur border-b border-outline-variant/60 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4"
      >
        <div class="flex items-center gap-3 min-w-0">
          <button
            type="button"
            aria-label="Buka navigasi"
            class="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded border border-outline-variant bg-surface-container-lowest text-on-surface cursor-pointer"
            @click="drawerOpen = true"
          >
            <Menu class="w-5 h-5" aria-hidden="true" />
          </button>
          <h1 class="text-title-lg text-on-surface truncate">{{ pageTitle }}</h1>
        </div>

        <div class="flex items-center gap-2.5">
          <NotificationBell />
          <RouterLink
            v-if="auth.user"
            to="/profile"
            class="hidden sm:inline-flex items-center gap-2 pl-2 pr-3 py-1.5 rounded bg-surface-container-low hover:bg-surface-container text-label-md text-on-surface transition-colors"
          >
            <UserAvatar :src="auth.user.avatarUrl" :name="auth.user.name" size="xs" />
            <span class="max-w-36 truncate">{{ auth.user.name }}</span>
          </RouterLink>
          <button
            type="button"
            aria-label="Keluar"
            class="inline-flex items-center justify-center w-10 h-10 rounded border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:text-error hover:bg-error-container/30 transition-colors cursor-pointer"
            @click="handleLogout"
          >
            <LogOut class="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <main class="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
        <slot />
      </main>
    </div>
  </div>
</template>
