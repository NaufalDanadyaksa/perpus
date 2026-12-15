<script setup lang="ts">
import { formatDateId, type DashboardTrendPointDto } from '@perpus/shared';
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type ChartData,
  type ChartOptions,
} from 'chart.js';
import { computed } from 'vue';
import { Line } from 'vue-chartjs';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler);

const MONTH_NAMES_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

const props = defineProps<{
  points: ReadonlyArray<DashboardTrendPointDto>;
}>();

function formatBucketLabel(raw: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return formatDateId(raw);
  }
  const monthMatch = /^(\d{4})-(\d{2})$/.exec(raw);
  if (monthMatch?.[1] && monthMatch[2]) {
    const idx = Number(monthMatch[2]) - 1;
    const monthName = MONTH_NAMES_ID[idx] ?? monthMatch[2];
    return `${monthName} ${monthMatch[1]}`;
  }
  return raw;
}

const chartData = computed<ChartData<'line'>>(() => ({
  labels: props.points.map((p) => formatBucketLabel(p.label)),
  datasets: [
    {
      label: 'Peminjaman',
      data: props.points.map((p) => p.borrowed),
      borderColor: '#882C15',
      backgroundColor: 'rgba(136, 44, 21, 0.10)',
      borderWidth: 2,
      pointRadius: 3,
      pointHoverRadius: 5,
      tension: 0.25,
      fill: true,
    },
    {
      label: 'Pengembalian',
      data: props.points.map((p) => p.returned),
      borderColor: '#346573',
      backgroundColor: 'rgba(52, 101, 115, 0.08)',
      borderWidth: 2,
      pointRadius: 3,
      pointHoverRadius: 5,
      tension: 0.25,
      fill: false,
    },
  ],
}));

const chartOptions = computed<ChartOptions<'line'>>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  interaction: {
    mode: 'index',
    intersect: false,
  },
  plugins: {
    legend: {
      position: 'top',
      align: 'end',
      labels: {
        usePointStyle: true,
        boxWidth: 8,
        color: '#57423D',
        font: {
          family: 'Instrument Sans, sans-serif',
          size: 12,
        },
      },
    },
    tooltip: {
      backgroundColor: '#31302D',
      titleColor: '#F4F0EB',
      bodyColor: '#F4F0EB',
      padding: 10,
      cornerRadius: 6,
    },
  },
  scales: {
    x: {
      grid: {
        display: false,
      },
      ticks: {
        color: '#57423D',
        maxRotation: 0,
        autoSkip: true,
        maxTicksLimit: 8,
      },
    },
    y: {
      beginAtZero: true,
      grid: {
        color: 'rgba(221, 192, 185, 0.45)',
      },
      ticks: {
        precision: 0,
        color: '#57423D',
      },
    },
  },
}));
</script>

<template>
  <div class="w-full h-72">
    <Line :data="chartData" :options="chartOptions" />
  </div>
</template>
