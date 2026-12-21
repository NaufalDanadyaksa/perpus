<script setup lang="ts">
import { BookMarked, BookOpen, CreditCard, Home, Library, LogOut, User } from 'lucide-vue-next';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import ChatAssistantWidget from '@/components/chat/ChatAssistantWidget.vue';
import NotificationBell from '@/components/layout/NotificationBell.vue';
import OperatingStatusBadge from '@/components/layout/OperatingStatusBadge.vue';
import UserAvatar from '@/components/ui/UserAvatar.vue';
import { useAuthStore } from '@/stores/auth';
import { useSettingsStore } from '@/stores/settings';
import { useToastStore } from '@/stores/toast';

const auth = useAuthStore();
const settings = useSettingsStore();
const toast = useToastStore();
const route = useRoute();
const router = useRouter();

const navItems = [
  { to: '/', label: 'Beranda', icon: Home, exact: true },
  { to: '/books', label: 'Katalog', icon: BookOpen, exact: false },
  { to: '/member/card', label: 'Kartu', icon: CreditCard, exact: false },
  { to: '/member/loans', label: 'Pinjaman', icon: BookMarked, exact: false },
  { to: '/profile', label: 'Profil', icon: User, exact: false },
] as const;

function isNavActive(to: string, exact: boolean): boolean {
  if (exact) {
    return route.path === to;
  }
  return route.path === to || route.path.startsWith(`${to}/`);
}

async function handleLogout(): Promise<void> {
  await auth.logout();
  toast.info('Sesi berakhir', 'Anda telah keluar dari akun member.');
  await router.push('/login');
}
</script>

<template>
  <div class="min-h-screen flex flex-col bg-background text-on-surface pb-20 md:pb-0">
    <header
      class="sticky top-0 z-30 bg-surface-container-lowest/95 backdrop-blur border-b border-outline-variant/60"
    >
      <div
        class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4"
      >
        <div class="flex items-center gap-6">
          <RouterLink to="/" class="inline-flex items-center gap-2.5">
            <span
              class="w-9 h-9 rounded bg-primary text-on-primary inline-flex items-center justify-center shrink-0"
            >
              <Library class="w-5 h-5" aria-hidden="true" />
            </span>
            <span class="font-serif text-2xl text-on-surface">
              {{ settings.libraryName }}
            </span>
          </RouterLink>

          <nav aria-label="Navigasi member" class="hidden md:flex items-center gap-1">
            <RouterLink
              v-for="item in navItems"
              :key="item.to"
              :to="item.to"
              :class="[
                'px-3 py-2 rounded text-label-lg transition-colors',
                isNavActive(item.to, item.exact)
                  ? 'text-primary bg-surface-container-low font-semibold'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low',
              ]"
            >
              {{ item.label }}
            </RouterLink>
          </nav>
        </div>

        <div class="flex items-center gap-2.5">
          <div class="hidden sm:block">
            <OperatingStatusBadge />
          </div>
          <NotificationBell />
          <RouterLink
            v-if="auth.user"
            to="/profile"
            aria-label="Buka profil akun"
            class="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full hover:bg-surface-container-low transition-colors"
          >
            <UserAvatar :src="auth.user.avatarUrl" :name="auth.user.name" size="sm" />
            <span class="hidden lg:inline text-label-md text-on-surface max-w-32 truncate">
              {{ auth.user.name }}
            </span>
          </RouterLink>
          <button
            type="button"
            aria-label="Keluar"
            class="inline-flex items-center justify-center w-9 h-9 rounded text-on-surface-variant hover:text-error hover:bg-error-container/40 transition-colors cursor-pointer"
            @click="handleLogout"
          >
            <LogOut class="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>

    <main class="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8">
      <slot />
    </main>

    <nav
      aria-label="Navigasi bawah member"
      class="md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface-container-lowest border-t border-outline-variant pb-[env(safe-area-inset-bottom)]"
    >
      <div class="grid grid-cols-5 h-16">
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          :class="[
            'flex flex-col items-center justify-center gap-1 text-label-sm transition-colors',
            isNavActive(item.to, item.exact)
              ? 'text-primary font-semibold'
              : 'text-on-surface-variant',
          ]"
        >
          <component :is="item.icon" class="w-5 h-5" aria-hidden="true" />
          <span>{{ item.label }}</span>
        </RouterLink>
      </div>
    </nav>

    <ChatAssistantWidget above-bottom-nav />
  </div>
</template>
