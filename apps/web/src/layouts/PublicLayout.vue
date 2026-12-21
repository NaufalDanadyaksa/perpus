<script setup lang="ts">
import {
  BookOpen,
  Clock,
  CreditCard,
  Home,
  LayoutDashboard,
  Library,
  LogOut,
  MapPin,
  Menu,
  X,
} from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import ChatAssistantWidget from '@/components/chat/ChatAssistantWidget.vue';
import NotificationBell from '@/components/layout/NotificationBell.vue';
import OperatingStatusBadge from '@/components/layout/OperatingStatusBadge.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import UserAvatar from '@/components/ui/UserAvatar.vue';
import { useAuthStore } from '@/stores/auth';
import { useSettingsStore } from '@/stores/settings';
import { useToastStore } from '@/stores/toast';

const auth = useAuthStore();
const settings = useSettingsStore();
const toast = useToastStore();
const route = useRoute();
const router = useRouter();
const mobileMenuOpen = ref(false);

const isFullBleed = computed(() => Boolean(route.meta.fullBleed));

function isNavActive(path: string, exact = false): boolean {
  if (exact) {
    return route.path === path;
  }
  return route.path === path || route.path.startsWith(`${path}/`);
}

async function handleLogout(): Promise<void> {
  mobileMenuOpen.value = false;
  await auth.logout();
  toast.info('Sesi berakhir', 'Anda telah keluar dari akun.');
  await router.push('/');
}
</script>

<template>
  <div class="min-h-screen flex flex-col bg-surface text-on-surface">
    <!-- Top Navigation Header (matching design/home.html) -->
    <header
      class="sticky top-0 z-30 bg-surface/95 backdrop-blur border-b border-outline-variant/60"
    >
      <div
        class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6"
      >
        <div class="flex items-center gap-8">
          <RouterLink
            to="/"
            class="flex items-center gap-2.5 text-on-surface focus-visible:outline-2 focus-visible:outline-primary rounded"
          >
            <span
              class="w-8 h-8 rounded bg-primary text-on-primary inline-flex items-center justify-center shrink-0"
            >
              <Library class="w-4 h-4" aria-hidden="true" />
            </span>
            <span class="text-title-lg tracking-tight text-on-surface">
              {{ settings.libraryName }}
            </span>
          </RouterLink>

          <nav aria-label="Navigasi Utama" class="hidden md:flex items-center gap-6">
            <RouterLink
              to="/"
              :class="[
                'text-label-lg py-5 border-b-2 transition-colors',
                isNavActive('/', true)
                  ? 'text-primary border-primary'
                  : 'text-on-surface-variant border-transparent hover:text-on-surface',
              ]"
            >
              Beranda
            </RouterLink>
            <RouterLink
              to="/books"
              :class="[
                'text-label-lg py-5 border-b-2 transition-colors',
                isNavActive('/books')
                  ? 'text-primary border-primary'
                  : 'text-on-surface-variant border-transparent hover:text-on-surface',
              ]"
            >
              Katalog Buku
            </RouterLink>
            <RouterLink
              to="/operating-hours"
              :class="[
                'text-label-lg py-5 border-b-2 transition-colors',
                isNavActive('/operating-hours')
                  ? 'text-primary border-primary'
                  : 'text-on-surface-variant border-transparent hover:text-on-surface',
              ]"
            >
              Jam Operasional
            </RouterLink>
          </nav>
        </div>

        <div class="hidden md:flex items-center gap-3">
          <OperatingStatusBadge />

          <template v-if="auth.isAuthenticated">
            <NotificationBell />
            <RouterLink
              v-if="auth.isStaffOrAdmin"
              to="/admin/dashboard"
              class="inline-flex items-center gap-2 px-3.5 py-2 rounded bg-surface-container-low text-on-surface hover:bg-surface-container text-label-lg transition-colors"
            >
              <LayoutDashboard class="w-4 h-4 text-primary" aria-hidden="true" />
              <span>Workspace Petugas</span>
            </RouterLink>
            <RouterLink
              v-else
              to="/member/card"
              class="inline-flex items-center gap-2 px-3.5 py-2 rounded bg-surface-container-low text-on-surface hover:bg-surface-container text-label-lg transition-colors"
            >
              <CreditCard class="w-4 h-4 text-primary" aria-hidden="true" />
              <span>Kartu &amp; Pinjaman</span>
            </RouterLink>

            <RouterLink
              v-if="auth.user"
              to="/profile"
              class="inline-flex items-center gap-2 pl-2 pr-3 py-1.5 rounded text-label-md text-on-surface-variant hover:bg-surface-container-low"
            >
              <UserAvatar :src="auth.user.avatarUrl" :name="auth.user.name" size="xs" />
              <span class="max-w-32 truncate">{{ auth.user.name }}</span>
            </RouterLink>

            <button
              type="button"
              aria-label="Keluar"
              class="inline-flex items-center justify-center w-9 h-9 rounded text-on-surface-variant hover:text-error hover:bg-error-container/40 transition-colors cursor-pointer"
              @click="handleLogout"
            >
              <LogOut class="w-4 h-4" aria-hidden="true" />
            </button>
          </template>

          <template v-else>
            <RouterLink to="/login">
              <BaseButton variant="secondary" size="sm">Masuk</BaseButton>
            </RouterLink>
            <RouterLink to="/register">
              <BaseButton variant="primary" size="sm">Daftar Member</BaseButton>
            </RouterLink>
          </template>
        </div>

        <div class="flex md:hidden items-center gap-2">
          <NotificationBell v-if="auth.isAuthenticated" />
          <button
            type="button"
            :aria-label="mobileMenuOpen ? 'Tutup menu' : 'Buka menu'"
            class="inline-flex items-center justify-center w-10 h-10 rounded border border-outline-variant bg-surface-container-lowest text-on-surface cursor-pointer"
            @click="mobileMenuOpen = !mobileMenuOpen"
          >
            <X v-if="mobileMenuOpen" class="w-5 h-5" aria-hidden="true" />
            <Menu v-else class="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        v-if="mobileMenuOpen"
        class="md:hidden bg-surface-container-lowest border-t border-outline-variant px-4 py-4 flex flex-col gap-3"
      >
        <div class="flex items-center justify-between">
          <OperatingStatusBadge />
        </div>
        <RouterLink
          to="/"
          class="flex items-center gap-2.5 px-3 py-2.5 rounded text-label-lg text-on-surface hover:bg-surface-container-low"
          @click="mobileMenuOpen = false"
        >
          <Home class="w-4 h-4 text-primary" aria-hidden="true" />
          <span>Beranda</span>
        </RouterLink>
        <RouterLink
          to="/books"
          class="flex items-center gap-2.5 px-3 py-2.5 rounded text-label-lg text-on-surface hover:bg-surface-container-low"
          @click="mobileMenuOpen = false"
        >
          <BookOpen class="w-4 h-4 text-primary" aria-hidden="true" />
          <span>Katalog Buku</span>
        </RouterLink>
        <RouterLink
          to="/operating-hours"
          class="flex items-center gap-2.5 px-3 py-2.5 rounded text-label-lg text-on-surface hover:bg-surface-container-low"
          @click="mobileMenuOpen = false"
        >
          <Clock class="w-4 h-4 text-primary" aria-hidden="true" />
          <span>Jam Operasional</span>
        </RouterLink>

        <template v-if="auth.isAuthenticated">
          <RouterLink
            v-if="auth.isStaffOrAdmin"
            to="/admin/dashboard"
            class="flex items-center gap-2.5 px-3 py-2.5 rounded text-label-lg text-on-surface hover:bg-surface-container-low"
            @click="mobileMenuOpen = false"
          >
            <LayoutDashboard class="w-4 h-4 text-primary" aria-hidden="true" />
            <span>Workspace Petugas</span>
          </RouterLink>
          <RouterLink
            v-else
            to="/member/card"
            class="flex items-center gap-2.5 px-3 py-2.5 rounded text-label-lg text-on-surface hover:bg-surface-container-low"
            @click="mobileMenuOpen = false"
          >
            <CreditCard class="w-4 h-4 text-primary" aria-hidden="true" />
            <span>Kartu Perpus Digital</span>
          </RouterLink>
          <RouterLink
            v-if="auth.user"
            to="/profile"
            class="flex items-center gap-2.5 px-3 py-2.5 rounded text-label-lg text-on-surface hover:bg-surface-container-low"
            @click="mobileMenuOpen = false"
          >
            <UserAvatar :src="auth.user.avatarUrl" :name="auth.user.name" size="xs" />
            <span>Profil ({{ auth.user.name }})</span>
          </RouterLink>
          <BaseButton variant="secondary" full-width @click="handleLogout">
            <template #icon>
              <LogOut class="w-4 h-4" aria-hidden="true" />
            </template>
            Keluar
          </BaseButton>
        </template>

        <div v-else class="grid grid-cols-2 gap-2 pt-2 border-t border-outline-variant/50">
          <RouterLink to="/login" @click="mobileMenuOpen = false">
            <BaseButton variant="secondary" full-width>Masuk</BaseButton>
          </RouterLink>
          <RouterLink to="/register" @click="mobileMenuOpen = false">
            <BaseButton variant="primary" full-width>Daftar</BaseButton>
          </RouterLink>
        </div>
      </div>
    </header>

    <main
      :class="
        isFullBleed ? 'flex-1 w-full' : 'flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8'
      "
    >
      <slot />
    </main>

    <!-- Footer (matching design/home.html) -->
    <footer class="bg-surface-container-low border-t border-outline-variant/60 mt-12">
      <div
        class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
      >
        <div class="flex flex-col gap-1">
          <span class="text-title-md text-on-surface">
            Perpustakaan Digital {{ settings.libraryName }}
          </span>
          <span class="text-body-sm text-on-surface-variant inline-flex items-center gap-1.5">
            <MapPin class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{{ settings.libraryAddress }}</span>
          </span>
        </div>
        <div class="flex items-center gap-6 text-label-md text-on-surface-variant">
          <RouterLink to="/" class="hover:text-primary transition-colors">Beranda</RouterLink>
          <RouterLink to="/books" class="hover:text-primary transition-colors">Katalog</RouterLink>
          <RouterLink to="/operating-hours" class="hover:text-primary transition-colors">
            Jam Operasional
          </RouterLink>
        </div>
      </div>
    </footer>

    <ChatAssistantWidget />
  </div>
</template>
