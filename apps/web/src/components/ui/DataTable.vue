<script setup lang="ts" generic="TRow extends object">
import EmptyState from './EmptyState.vue';
import ErrorState from './ErrorState.vue';
import SkeletonBlock from './SkeletonBlock.vue';

export interface TableColumn {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  headerClass?: string;
  cellClass?: string;
}

const props = withDefaults(
  defineProps<{
    columns: ReadonlyArray<TableColumn>;
    rows: ReadonlyArray<TRow>;
    rowKey?: (row: TRow, index: number) => string | number;
    loading?: boolean;
    error?: string | null;
    emptyTitle?: string;
    emptyDescription?: string;
    skeletonRows?: number;
  }>(),
  {
    loading: false,
    error: null,
    emptyTitle: 'Belum ada data',
    emptyDescription: 'Data yang Anda cari belum tersedia.',
    skeletonRows: 5,
  },
);

const emit = defineEmits<{
  retry: [];
}>();

function resolveKey(row: TRow, index: number): string | number {
  if (props.rowKey) {
    return props.rowKey(row, index);
  }
  const candidate = (row as Record<string, unknown>)['id'];
  return typeof candidate === 'string' || typeof candidate === 'number' ? candidate : index;
}

function getFieldValue(row: TRow, key: string): string {
  const val = (row as Record<string, unknown>)[key];
  if (val === null || val === undefined) {
    return '—';
  }
  return typeof val === 'string' || typeof val === 'number' ? String(val) : '';
}

function alignClass(align: TableColumn['align']): string {
  if (align === 'right') {
    return 'text-right';
  }
  if (align === 'center') {
    return 'text-center';
  }
  return 'text-left';
}
</script>

<template>
  <ErrorState v-if="props.error && !props.loading" :message="props.error" @retry="emit('retry')" />

  <div
    v-else-if="props.loading"
    class="w-full overflow-x-auto bg-surface-container-lowest rounded border border-outline-variant/40"
  >
    <table class="w-full text-left border-collapse">
      <thead>
        <tr class="bg-surface-container-low border-b border-outline-variant">
          <th
            v-for="col in props.columns"
            :key="col.key"
            scope="col"
            :class="['py-3 px-4 text-label-md text-on-surface-variant', alignClass(col.align)]"
          >
            {{ col.label }}
          </th>
        </tr>
      </thead>
      <tbody class="divide-y divide-outline-variant/50">
        <tr v-for="n in props.skeletonRows" :key="n">
          <td v-for="col in props.columns" :key="col.key" class="py-3.5 px-4">
            <SkeletonBlock class-name="h-4 w-3/4" />
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  <EmptyState
    v-else-if="props.rows.length === 0"
    :title="props.emptyTitle"
    :description="props.emptyDescription"
  >
    <template v-if="$slots['empty-action']" #action>
      <slot name="empty-action" />
    </template>
  </EmptyState>

  <div
    v-else
    class="w-full overflow-x-auto bg-surface-container-lowest rounded border border-outline-variant/40"
  >
    <table class="w-full text-left border-collapse">
      <thead>
        <tr class="bg-surface-container-low border-b border-outline-variant">
          <th v-if="$slots['head-leading']" scope="col" class="py-3 px-4 w-10">
            <slot name="head-leading" />
          </th>
          <th
            v-for="col in props.columns"
            :key="col.key"
            scope="col"
            :class="[
              'py-3 px-4 text-label-md text-on-surface-variant',
              alignClass(col.align),
              col.headerClass ?? '',
            ]"
          >
            {{ col.label }}
          </th>
        </tr>
      </thead>
      <tbody class="divide-y divide-outline-variant/50">
        <tr
          v-for="(row, idx) in props.rows"
          :key="resolveKey(row, idx)"
          class="hover:bg-surface-container-low/60 transition-colors"
        >
          <td v-if="$slots['row-leading']" class="py-3.5 px-4 w-10">
            <slot name="row-leading" :row="row" :index="idx" />
          </td>
          <td
            v-for="col in props.columns"
            :key="col.key"
            :class="[
              'py-3.5 px-4 text-body-md text-on-surface',
              alignClass(col.align),
              col.cellClass ?? '',
            ]"
          >
            <slot :name="`cell-${col.key}`" :row="row" :index="idx">
              {{ getFieldValue(row, col.key) }}
            </slot>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
