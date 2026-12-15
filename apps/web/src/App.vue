<script setup lang="ts">
import { computed, onMounted, type Component } from 'vue';
import { RouterView, useRoute } from 'vue-router';
import ToastContainer from '@/components/ui/ToastContainer.vue';
import AuthLayout from '@/layouts/AuthLayout.vue';
import MemberLayout from '@/layouts/MemberLayout.vue';
import PrintLayout from '@/layouts/PrintLayout.vue';
import PublicLayout from '@/layouts/PublicLayout.vue';
import StaffAdminLayout from '@/layouts/StaffAdminLayout.vue';
import { useAuthStore } from '@/stores/auth';
import { useSettingsStore } from '@/stores/settings';

export type LayoutKey = 'public' | 'member' | 'staffAdmin' | 'auth' | 'print' | 'roleAdaptive';

const route = useRoute();
const auth = useAuthStore();
const settings = useSettingsStore();

onMounted(() => {
  void settings.loadPublic();
});

const LAYOUT_COMPONENTS: Record<Exclude<LayoutKey, 'roleAdaptive'>, Component> = {
  public: PublicLayout,
  member: MemberLayout,
  staffAdmin: StaffAdminLayout,
  auth: AuthLayout,
  print: PrintLayout,
};

const activeLayout = computed<Component>(() => {
  const raw = (route.meta['layout'] as LayoutKey | undefined) ?? 'public';
  if (raw === 'roleAdaptive') {
    if (auth.isStaffOrAdmin) {
      return StaffAdminLayout;
    }
    if (auth.isMember) {
      return MemberLayout;
    }
    return PublicLayout;
  }
  return LAYOUT_COMPONENTS[raw] ?? PublicLayout;
});
</script>

<template>
  <component :is="activeLayout">
    <RouterView />
  </component>
  <ToastContainer />
</template>
