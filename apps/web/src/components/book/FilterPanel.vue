<script setup lang="ts">
import type { CategoryDto, RackDto } from '@perpus/shared';
import { RotateCcw } from 'lucide-vue-next';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseCheckbox from '@/components/ui/BaseCheckbox.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';
import FormField from '@/components/ui/FormField.vue';

const props = defineProps<{
  categories: ReadonlyArray<CategoryDto>;
  racks: ReadonlyArray<RackDto>;
  selectedCategoryIds: ReadonlyArray<string>;
  rackId: string;
  availableOnly: boolean;
  yearFrom: string;
  yearTo: string;
}>();

const emit = defineEmits<{
  'update:selectedCategoryIds': [ids: string[]];
  'update:rackId': [id: string];
  'update:availableOnly': [val: boolean];
  'update:yearFrom': [val: string];
  'update:yearTo': [val: string];
  reset: [];
}>();

function toggleCategory(categoryId: string, checked: boolean): void {
  const next = new Set(props.selectedCategoryIds);
  if (checked) {
    next.add(categoryId);
  } else {
    next.delete(categoryId);
  }
  emit('update:selectedCategoryIds', [...next]);
}
</script>

<template>
  <aside
    aria-label="Filter katalog buku"
    class="bg-surface-container-lowest p-5 rounded border border-outline-variant/50 flex flex-col gap-5"
  >
    <div class="flex items-center justify-between">
      <h2 class="text-title-md text-on-surface">Filter Katalog</h2>
      <BaseButton variant="ghost" size="sm" @click="emit('reset')">
        <template #icon>
          <RotateCcw class="w-3.5 h-3.5" aria-hidden="true" />
        </template>
        Reset Filter
      </BaseButton>
    </div>

    <div class="pb-4 border-b border-outline-variant/40">
      <BaseCheckbox
        :model-value="props.availableOnly"
        label="Tersedia sekarang saja"
        @update:model-value="emit('update:availableOnly', $event)"
      />
    </div>

    <div class="flex flex-col gap-2.5 pb-4 border-b border-outline-variant/40">
      <p class="text-label-md text-on-surface">Kategori</p>
      <div class="flex flex-col gap-2 max-h-56 overflow-y-auto pr-1">
        <div
          v-for="cat in props.categories"
          :key="cat.id"
          class="flex items-center justify-between gap-2"
        >
          <BaseCheckbox
            :model-value="props.selectedCategoryIds.includes(cat.id)"
            :label="cat.name"
            @update:model-value="toggleCategory(cat.id, $event)"
          />
          <span
            v-if="cat.bookCount !== undefined"
            class="text-label-sm text-on-surface-variant tabular"
          >
            {{ cat.bookCount }}
          </span>
        </div>
      </div>
    </div>

    <FormField label="Lokasi Rak">
      <template #default="{ id }">
        <BaseSelect
          :id="id"
          :model-value="props.rackId"
          placeholder="Semua rak"
          :options="props.racks.map((r) => ({ value: r.id, label: `${r.code} — ${r.name}` }))"
          @update:model-value="emit('update:rackId', $event)"
        />
      </template>
    </FormField>

    <div class="flex flex-col gap-2">
      <p class="text-label-md text-on-surface">Tahun Terbit</p>
      <div class="grid grid-cols-2 gap-2">
        <BaseInput
          :model-value="props.yearFrom"
          type="number"
          placeholder="Dari"
          aria-label="Tahun terbit dari"
          @update:model-value="emit('update:yearFrom', $event)"
        />
        <BaseInput
          :model-value="props.yearTo"
          type="number"
          placeholder="Sampai"
          aria-label="Tahun terbit sampai"
          @update:model-value="emit('update:yearTo', $event)"
        />
      </div>
    </div>
  </aside>
</template>
