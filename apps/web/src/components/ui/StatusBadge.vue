<script setup lang="ts">
import {
  COPY_STATUS_LABEL,
  FINE_STATUS_LABEL,
  FINE_TYPE_LABEL,
  LOAN_STATUS_LABEL,
  ROLE_LABEL,
  USER_STATUS_LABEL,
  type CopyStatus,
  type FineStatus,
  type FineType,
  type LoanStatus,
  type Role,
  type UserStatus,
} from '@perpus/shared';
import {
  Ban,
  BookCheck,
  BookUp,
  CircleCheck,
  CircleX,
  Clock,
  Receipt,
  ShieldCheck,
  TriangleAlert,
  UserCheck,
  type LucideIcon,
} from 'lucide-vue-next';
import { computed } from 'vue';

export type StatusBadgeKind = 'copy' | 'loan' | 'fine' | 'fineType' | 'user' | 'role';

interface BadgeStyle {
  label: string;
  classes: string;
  icon: LucideIcon;
  dotColor?: string;
}

const props = defineProps<{
  kind: StatusBadgeKind;
  value: string;
  overdue?: boolean;
  overdueDays?: number;
}>();

const COPY_BADGES: Record<CopyStatus, BadgeStyle> = {
  AVAILABLE: {
    label: COPY_STATUS_LABEL.AVAILABLE,
    classes: 'bg-success-container text-on-success-container',
    icon: CircleCheck,
    dotColor: 'bg-success',
  },
  BORROWED: {
    label: COPY_STATUS_LABEL.BORROWED,
    classes: 'bg-secondary-container text-on-secondary-container',
    icon: BookUp,
  },
  DAMAGED: {
    label: COPY_STATUS_LABEL.DAMAGED,
    classes: 'bg-warning-container text-on-warning-container',
    icon: TriangleAlert,
  },
  LOST: {
    label: COPY_STATUS_LABEL.LOST,
    classes: 'bg-error-container text-on-error-container',
    icon: CircleX,
  },
};

const LOAN_BADGES: Record<LoanStatus, BadgeStyle> = {
  BORROWED: {
    label: LOAN_STATUS_LABEL.BORROWED,
    classes: 'bg-secondary-container text-on-secondary-container',
    icon: BookUp,
  },
  RETURNED: {
    label: LOAN_STATUS_LABEL.RETURNED,
    classes: 'bg-success-container text-on-success-container',
    icon: BookCheck,
  },
};

const FINE_BADGES: Record<FineStatus, BadgeStyle> = {
  UNPAID: {
    label: FINE_STATUS_LABEL.UNPAID,
    classes: 'bg-error-container text-on-error-container',
    icon: Clock,
  },
  PAID: {
    label: FINE_STATUS_LABEL.PAID,
    classes: 'bg-success-container text-on-success-container',
    icon: CircleCheck,
  },
  WAIVED: {
    label: FINE_STATUS_LABEL.WAIVED,
    classes: 'bg-surface-container-high text-on-surface-variant',
    icon: Receipt,
  },
};

const FINE_TYPE_BADGES: Record<FineType, BadgeStyle> = {
  LATE: {
    label: FINE_TYPE_LABEL.LATE,
    classes: 'bg-warning-container text-on-warning-container',
    icon: Clock,
  },
  DAMAGED: {
    label: FINE_TYPE_LABEL.DAMAGED,
    classes: 'bg-warning-container text-on-warning-container',
    icon: TriangleAlert,
  },
  LOST: {
    label: FINE_TYPE_LABEL.LOST,
    classes: 'bg-error-container text-on-error-container',
    icon: CircleX,
  },
};

const USER_BADGES: Record<UserStatus, BadgeStyle> = {
  ACTIVE: {
    label: USER_STATUS_LABEL.ACTIVE,
    classes: 'bg-success-container text-on-success-container',
    icon: UserCheck,
    dotColor: 'bg-success',
  },
  SUSPENDED: {
    label: USER_STATUS_LABEL.SUSPENDED,
    classes: 'bg-error-container text-on-error-container',
    icon: Ban,
  },
};

const ROLE_BADGES: Record<Role, BadgeStyle> = {
  ADMIN: {
    label: ROLE_LABEL.ADMIN,
    classes: 'bg-primary-container text-on-primary-container',
    icon: ShieldCheck,
  },
  STAFF: {
    label: ROLE_LABEL.STAFF,
    classes: 'bg-secondary-container text-on-secondary-container',
    icon: UserCheck,
  },
  MEMBER: {
    label: ROLE_LABEL.MEMBER,
    classes: 'bg-surface-container-high text-on-surface-variant',
    icon: UserCheck,
  },
};

const badge = computed<BadgeStyle>(() => {
  if (props.kind === 'loan' && props.value === 'BORROWED' && props.overdue) {
    const suffix =
      props.overdueDays && props.overdueDays > 0
        ? `Terlambat ${String(props.overdueDays)} hari`
        : 'Terlambat';
    return {
      label: suffix,
      classes: 'bg-error-container text-on-error-container tabular',
      icon: Clock,
    };
  }

  const tables: Record<StatusBadgeKind, Record<string, BadgeStyle>> = {
    copy: COPY_BADGES,
    loan: LOAN_BADGES,
    fine: FINE_BADGES,
    fineType: FINE_TYPE_BADGES,
    user: USER_BADGES,
    role: ROLE_BADGES,
  };

  return (
    tables[props.kind][props.value] ?? {
      label: props.value,
      classes: 'bg-surface-container-high text-on-surface-variant',
      icon: Receipt,
    }
  );
});
</script>

<template>
  <span
    role="status"
    :class="[
      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-label-md whitespace-nowrap',
      badge.classes,
    ]"
  >
    <span
      v-if="badge.dotColor"
      :class="['w-1.5 h-1.5 rounded-full shrink-0', badge.dotColor]"
      aria-hidden="true"
    />
    <component :is="badge.icon" v-else class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
    <span>{{ badge.label }}</span>
  </span>
</template>
