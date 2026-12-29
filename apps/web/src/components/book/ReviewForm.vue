<script setup lang="ts">
import { REVIEW_COMMENT_MAX, upsertReviewSchema, type ReviewDto } from '@perpus/shared';
import { ref, watch } from 'vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import FormField from '@/components/ui/FormField.vue';
import StarRating from '@/components/ui/StarRating.vue';
import { zodIssuesToFieldErrors } from '@/utils/api-error';

const props = defineProps<{
  existingReview: ReviewDto | null;
  submitting: boolean;
}>();

const emit = defineEmits<{
  submit: [payload: { rating: number; comment?: string }];
  delete: [];
}>();

const rating = ref<number>(props.existingReview?.rating ?? 5);
const comment = ref<string>(props.existingReview?.comment ?? '');
const errors = ref<Record<string, string>>({});

watch(
  () => props.existingReview,
  (next) => {
    rating.value = next?.rating ?? 5;
    comment.value = next?.comment ?? '';
    errors.value = {};
  },
);

function handleSubmit(): void {
  errors.value = {};
  const trimmed = comment.value.trim();
  const parsed = upsertReviewSchema.safeParse({
    rating: rating.value,
    ...(trimmed.length > 0 ? { comment: trimmed } : {}),
  });

  if (!parsed.success) {
    errors.value = zodIssuesToFieldErrors(parsed.error);
    return;
  }

  emit('submit', {
    rating: parsed.data.rating,
    ...(parsed.data.comment ? { comment: parsed.data.comment } : {}),
  });
}
</script>

<template>
  <form
    class="bg-surface-container-low p-5 rounded border border-outline-variant/60 flex flex-col gap-4"
    @submit.prevent="handleSubmit"
  >
    <div class="flex items-center justify-between gap-3">
      <h3 class="text-title-md text-on-surface">
        {{ props.existingReview ? 'Perbarui ulasan Anda' : 'Tulis ulasan Anda' }}
      </h3>
      <span class="text-label-sm text-on-surface-variant tabular">
        {{ comment.length }} / {{ REVIEW_COMMENT_MAX }}
      </span>
    </div>

    <FormField label="Penilaian Bintang" :error="errors['rating']" required>
      <StarRating v-model="rating" interactive size="lg" />
    </FormField>

    <FormField label="Komentar (opsional)" :error="errors['comment']">
      <template #default="{ id, invalid, describedBy }">
        <BaseTextarea
          :id="id"
          v-model="comment"
          :rows="3"
          :maxlength="REVIEW_COMMENT_MAX"
          :invalid="invalid"
          :described-by="describedBy"
          placeholder="Bagikan kesan membaca atau manfaat buku ini bagi pembaca lain..."
        />
      </template>
    </FormField>

    <div class="flex items-center justify-between gap-3">
      <BaseButton
        v-if="props.existingReview"
        type="button"
        variant="ghost"
        size="sm"
        :disabled="props.submitting"
        @click="emit('delete')"
      >
        Hapus ulasan saya
      </BaseButton>
      <div class="ml-auto">
        <BaseButton type="submit" variant="primary" :loading="props.submitting">
          {{ props.existingReview ? 'Simpan perubahan' : 'Kirim ulasan' }}
        </BaseButton>
      </div>
    </div>
  </form>
</template>
