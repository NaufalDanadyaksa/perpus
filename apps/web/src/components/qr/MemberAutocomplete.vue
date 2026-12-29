<script setup lang="ts">
import type { UserListItemDto } from '@perpus/shared';
import { useDebounceFn } from '@vueuse/core';
import { Search } from 'lucide-vue-next';
import { ref } from 'vue';
import QrCodeText from '@/components/qr/QrCodeText.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import UserAvatar from '@/components/ui/UserAvatar.vue';
import { usersApi } from '@/services/users.api';

const emit = defineEmits<{
  select: [memberQrCode: string];
}>();

const query = ref('');
const results = ref<UserListItemDto[]>([]);
const loading = ref(false);
const activeIndex = ref(0);
const open = ref(false);

const performSearch = useDebounceFn(async () => {
  const term = query.value.trim();
  if (term.length < 2) {
    results.value = [];
    open.value = false;
    return;
  }
  loading.value = true;
  try {
    const res = await usersApi.list({ role: 'MEMBER', search: term, limit: 8 });
    results.value = res.items.filter((u): u is UserListItemDto & { memberQrCode: string } =>
      Boolean(u.memberQrCode),
    );
    activeIndex.value = 0;
    open.value = true;
  } catch {
    results.value = [];
  } finally {
    loading.value = false;
  }
}, 300);

function chooseMember(item: UserListItemDto): void {
  if (!item.memberQrCode) {
    return;
  }
  // Emit memberQrCode persis apa adanya
  emit('select', item.memberQrCode);
  query.value = '';
  results.value = [];
  open.value = false;
}

function onKeydown(event: KeyboardEvent): void {
  if (!open.value || results.value.length === 0) {
    return;
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    activeIndex.value = (activeIndex.value + 1) % results.value.length;
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    activeIndex.value = (activeIndex.value - 1 + results.value.length) % results.value.length;
  } else if (event.key === 'Enter') {
    event.preventDefault();
    const target = results.value[activeIndex.value];
    if (target) {
      chooseMember(target);
    }
  } else if (event.key === 'Escape') {
    open.value = false;
  }
}
</script>

<template>
  <div class="relative flex flex-col gap-1.5">
    <BaseInput
      v-model="query"
      has-leading-icon
      placeholder="Cari nama, email, atau kode QR member..."
      aria-label="Cari member manual"
      @update:model-value="performSearch"
      @keydown="onKeydown"
    >
      <template #leading>
        <Search class="w-4 h-4" aria-hidden="true" />
      </template>
    </BaseInput>

    <div
      v-if="open"
      class="bg-surface-container-lowest rounded border border-outline-variant divide-y divide-outline-variant/50 max-h-64 overflow-y-auto z-20"
    >
      <p v-if="loading" class="px-4 py-3 text-body-sm text-on-surface-variant">Mencari member...</p>
      <p v-else-if="results.length === 0" class="px-4 py-3 text-body-sm text-on-surface-variant">
        Tidak ditemukan member yang cocok.
      </p>
      <button
        v-for="(item, idx) in results"
        :key="item.id"
        type="button"
        :class="[
          'w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer',
          idx === activeIndex ? 'bg-surface-container-low' : 'hover:bg-surface-container-low/60',
        ]"
        @click="chooseMember(item)"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <UserAvatar :src="item.avatarUrl" :name="item.name" size="sm" />
          <div class="min-w-0">
            <p class="text-title-md text-on-surface truncate">{{ item.name }}</p>
            <p class="text-body-sm text-on-surface-variant truncate">{{ item.email }}</p>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <QrCodeText v-if="item.memberQrCode" :code="item.memberQrCode" size="sm" />
          <StatusBadge kind="user" :value="item.status" />
        </div>
      </button>
    </div>
  </div>
</template>
