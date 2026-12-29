<script setup lang="ts">
import { formatRupiah, type ReturnCondition } from '@perpus/shared';
import { CircleCheck, CircleX, TriangleAlert, type LucideIcon } from 'lucide-vue-next';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import FormField from '@/components/ui/FormField.vue';

const props = defineProps<{
  condition: ReturnCondition;
  extraFineAmount: string;
  notes: string;
  notesError?: string;
  fineError?: string;
}>();

const emit = defineEmits<{
  'update:condition': [value: ReturnCondition];
  'update:extraFineAmount': [value: string];
  'update:notes': [value: string];
}>();

interface ConditionOption {
  value: ReturnCondition;
  label: string;
  description: string;
  icon: LucideIcon;
  activeClass: string;
}

const OPTIONS: ReadonlyArray<ConditionOption> = [
  {
    value: 'GOOD',
    label: 'Baik',
    description: 'Buku utuh, kembali ke stok tersedia',
    icon: CircleCheck,
    activeClass: 'border-success bg-success-container/40 text-on-success-container',
  },
  {
    value: 'DAMAGED',
    label: 'Rusak',
    description: 'Eksemplar rusak, dikenakan denda kerusakan',
    icon: TriangleAlert,
    activeClass: 'border-warning bg-warning-container/45 text-on-warning-container',
  },
  {
    value: 'LOST',
    label: 'Hilang',
    description: 'Eksemplar hilang, dikenakan denda penggantian',
    icon: CircleX,
    activeClass: 'border-error bg-error-container/45 text-on-error-container',
  },
];

function parsedNominal(): number {
  const num = Number(props.extraFineAmount);
  return Number.isFinite(num) && num >= 0 ? Math.floor(num) : 0;
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div
      role="radiogroup"
      aria-label="Kondisi pengembalian buku"
      class="grid grid-cols-1 sm:grid-cols-3 gap-3"
    >
      <button
        v-for="opt in OPTIONS"
        :key="opt.value"
        type="button"
        role="radio"
        :aria-checked="props.condition === opt.value"
        :class="[
          'p-4 rounded border text-left transition-colors flex flex-col gap-1.5 cursor-pointer',
          props.condition === opt.value
            ? opt.activeClass
            : 'border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low text-on-surface',
        ]"
        @click="emit('update:condition', opt.value)"
      >
        <div class="flex items-center gap-2">
          <component :is="opt.icon" class="w-4 h-4 shrink-0" aria-hidden="true" />
          <span class="text-title-md">{{ opt.label }}</span>
        </div>
        <span class="text-body-sm opacity-85">{{ opt.description }}</span>
      </button>
    </div>

    <div
      v-if="props.condition === 'DAMAGED' || props.condition === 'LOST'"
      class="bg-surface-container-low p-4 rounded border border-outline-variant/60 grid grid-cols-1 sm:grid-cols-2 gap-4"
    >
      <FormField
        :label="
          props.condition === 'DAMAGED'
            ? 'Nominal Denda Kerusakan (Rp)'
            : 'Nominal Denda Kehilangan (Rp)'
        "
        :hint="`Pratinjau: ${formatRupiah(parsedNominal())}`"
        :error="props.fineError"
        required
      >
        <template #default="{ id, invalid, describedBy }">
          <BaseInput
            :id="id"
            :model-value="props.extraFineAmount"
            type="number"
            :min="0"
            :max="10000000"
            :step="1000"
            :invalid="invalid"
            :described-by="describedBy"
            @update:model-value="emit('update:extraFineAmount', $event)"
          />
        </template>
      </FormField>

      <FormField
        label="Catatan Kondisi"
        hint="Wajib diisi untuk kondisi Rusak atau Hilang"
        :error="props.notesError"
        required
      >
        <template #default="{ id, invalid, describedBy }">
          <BaseTextarea
            :id="id"
            :model-value="props.notes"
            :rows="2"
            :maxlength="500"
            :invalid="invalid"
            :described-by="describedBy"
            placeholder="Jelaskan kerusakan atau keterangan kehilangan..."
            @update:model-value="emit('update:notes', $event)"
          />
        </template>
      </FormField>
    </div>

    <FormField v-else label="Catatan Pengembalian (opsional)">
      <template #default="{ id }">
        <BaseTextarea
          :id="id"
          :model-value="props.notes"
          :rows="2"
          :maxlength="500"
          placeholder="Catatan tambahan petugas bila diperlukan..."
          @update:model-value="emit('update:notes', $event)"
        />
      </template>
    </FormField>
  </div>
</template>
