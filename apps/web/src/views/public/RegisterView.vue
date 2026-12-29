<script setup lang="ts">
import { registerSchema } from '@perpus/shared';
import { CircleAlert, Eye, EyeOff, UserPlus } from 'lucide-vue-next';
import { ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import FormField from '@/components/ui/FormField.vue';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { extractApiError, zodIssuesToFieldErrors } from '@/utils/api-error';

const auth = useAuthStore();
const toast = useToastStore();
const router = useRouter();

const name = ref('');
const email = ref('');
const password = ref('');
const confirmPassword = ref('');
const phone = ref('');
const address = ref('');
const showPassword = ref(false);
const submitting = ref(false);
const serverError = ref<string | null>(null);
const fieldErrors = ref<Record<string, string>>({});

async function handleSubmit(): Promise<void> {
  serverError.value = null;
  fieldErrors.value = {};

  if (password.value !== confirmPassword.value) {
    fieldErrors.value = { confirmPassword: 'Konfirmasi password tidak cocok.' };
    return;
  }

  const parsed = registerSchema.safeParse({
    name: name.value,
    email: email.value,
    password: password.value,
    phone: phone.value.trim() ? phone.value.trim() : null,
    address: address.value.trim() ? address.value.trim() : null,
  });

  if (!parsed.success) {
    fieldErrors.value = zodIssuesToFieldErrors(parsed.error);
    return;
  }

  submitting.value = true;
  try {
    await auth.register(parsed.data);
    toast.success('Pendaftaran berhasil', 'Kartu perpustakaan digital Anda sudah aktif.');
    await router.push('/member/card');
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
    class="bg-surface-container-lowest p-6 sm:p-8 rounded-md border border-outline-variant/60 flex flex-col gap-5"
  >
    <header class="flex flex-col gap-1.5">
      <p class="text-label-md uppercase tracking-wider text-primary">Keanggotaan Digital</p>
      <h1 class="text-headline-lg text-on-surface">Daftar member perpustakaan</h1>
      <p class="text-body-md text-on-surface-variant">
        Akun dan Kartu Perpus Digital berkode QR langsung aktif setelah pendaftaran.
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
      <FormField label="Nama Lengkap" :error="fieldErrors['name']" required>
        <template #default="{ id, invalid, describedBy }">
          <BaseInput
            :id="id"
            v-model="name"
            autocomplete="name"
            placeholder="Contoh: Nadia Kusuma"
            :invalid="invalid"
            :described-by="describedBy"
          />
        </template>
      </FormField>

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

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <FormField
          label="Password"
          hint="Minimal 8 karakter"
          :error="fieldErrors['password']"
          required
        >
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="new-password"
              placeholder="Min. 8 karakter"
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

        <FormField label="Konfirmasi Password" :error="fieldErrors['confirmPassword']" required>
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="confirmPassword"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="new-password"
              placeholder="Ulangi password"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>
      </div>

      <FormField label="Nomor Telepon (opsional)" :error="fieldErrors['phone']">
        <template #default="{ id, invalid, describedBy }">
          <BaseInput
            :id="id"
            v-model="phone"
            type="tel"
            autocomplete="tel"
            placeholder="0812xxxxxxxx"
            :invalid="invalid"
            :described-by="describedBy"
          />
        </template>
      </FormField>

      <FormField label="Alamat Domisili (opsional)" :error="fieldErrors['address']">
        <template #default="{ id, invalid, describedBy }">
          <BaseTextarea
            :id="id"
            v-model="address"
            :rows="2"
            placeholder="Alamat lengkap"
            :invalid="invalid"
            :described-by="describedBy"
          />
        </template>
      </FormField>

      <div class="pt-1">
        <BaseButton type="submit" variant="primary" full-width :loading="submitting">
          <template #icon>
            <UserPlus class="w-4 h-4" aria-hidden="true" />
          </template>
          Daftar &amp; aktifkan kartu
        </BaseButton>
      </div>
    </form>

    <footer
      class="pt-4 border-t border-outline-variant/50 text-center text-body-md text-on-surface-variant"
    >
      Sudah memiliki akun?
      <RouterLink to="/login" class="text-primary font-medium hover:underline ml-1">
        Masuk di sini
      </RouterLink>
    </footer>
  </section>
</template>
