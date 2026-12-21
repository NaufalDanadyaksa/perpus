<script setup lang="ts">
import { loginSchema } from '@perpus/shared';
import { CircleAlert, Eye, EyeOff, LogIn } from 'lucide-vue-next';
import { ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import FormField from '@/components/ui/FormField.vue';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { extractApiError, zodIssuesToFieldErrors } from '@/utils/api-error';

const auth = useAuthStore();
const toast = useToastStore();
const route = useRoute();
const router = useRouter();

const email = ref('');
const password = ref('');
const showPassword = ref(false);
const submitting = ref(false);
const serverError = ref<string | null>(null);
const fieldErrors = ref<Record<string, string>>({});

function resolveSafeRedirect(fallback: string): string {
  const raw = route.query['redirect'];
  if (typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//')) {
    return raw;
  }
  return fallback;
}

async function handleSubmit(): Promise<void> {
  serverError.value = null;
  fieldErrors.value = {};

  const parsed = loginSchema.safeParse({
    email: email.value,
    password: password.value,
  });

  if (!parsed.success) {
    fieldErrors.value = zodIssuesToFieldErrors(parsed.error);
    return;
  }

  submitting.value = true;
  try {
    const user = await auth.login(parsed.data);
    toast.success('Berhasil masuk', `Selamat datang kembali, ${user.name}.`);
    const defaultTarget =
      user.role === 'STAFF' || user.role === 'ADMIN' ? '/admin/dashboard' : '/member/card';
    await router.push(resolveSafeRedirect(defaultTarget));
  } catch (err) {
    const apiErr = extractApiError(err);
    serverError.value = apiErr.message;
    fieldErrors.value = { ...apiErr.fieldErrors };
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <section
    class="bg-surface-container-lowest p-6 sm:p-8 rounded-md border border-outline-variant/60 flex flex-col gap-6"
  >
    <header class="flex flex-col gap-1.5">
      <p class="text-label-md uppercase tracking-wider text-primary">Akses Akun</p>
      <h1 class="text-headline-lg text-on-surface">Masuk ke perpustakaan</h1>
      <p class="text-body-md text-on-surface-variant">
        Gunakan email terdaftar untuk mengakses kartu digital, pinjaman, atau meja sirkulasi.
      </p>
    </header>

    <div
      v-if="serverError"
      role="alert"
      class="bg-error-container text-on-error-container px-4 py-3 rounded flex items-start gap-2.5 text-body-sm"
    >
      <CircleAlert class="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
      <span>{{ serverError }}</span>
    </div>

    <form class="flex flex-col gap-4" novalidate @submit.prevent="handleSubmit">
      <FormField label="Alamat Email" :error="fieldErrors['email']" required>
        <template #default="{ id, invalid, describedBy }">
          <BaseInput
            :id="id"
            v-model="email"
            type="email"
            autocomplete="email"
            placeholder="nama@email.com"
            :invalid="invalid"
            :described-by="describedBy"
          />
        </template>
      </FormField>

      <FormField label="Password" :error="fieldErrors['password']" required>
        <template #default="{ id, invalid, describedBy }">
          <BaseInput
            :id="id"
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            autocomplete="current-password"
            placeholder="Masukkan password"
            :invalid="invalid"
            :described-by="describedBy"
            has-trailing-slot
          >
            <template #trailing>
              <button
                type="button"
                :aria-label="showPassword ? 'Sembunyikan password' : 'Tampilkan password'"
                class="p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" class="w-4 h-4" aria-hidden="true" />
                <Eye v-else class="w-4 h-4" aria-hidden="true" />
              </button>
            </template>
          </BaseInput>
        </template>
      </FormField>

      <div class="pt-2">
        <BaseButton type="submit" variant="primary" full-width :loading="submitting">
          <template #icon>
            <LogIn class="w-4 h-4" aria-hidden="true" />
          </template>
          Masuk sekarang
        </BaseButton>
      </div>
    </form>

    <footer
      class="pt-4 border-t border-outline-variant/50 text-center text-body-md text-on-surface-variant"
    >
      Belum menjadi anggota?
      <RouterLink to="/register" class="text-primary font-medium hover:underline ml-1">
        Daftar member baru
      </RouterLink>
    </footer>
  </section>
</template>
