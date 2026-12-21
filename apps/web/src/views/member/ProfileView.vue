<script setup lang="ts">
import { changePasswordSchema, updateProfileSchema } from '@perpus/shared';
import { Camera, KeyRound, Save, Trash2 } from 'lucide-vue-next';
import { onMounted, ref } from 'vue';
import QrCodeText from '@/components/qr/QrCodeText.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import FormField from '@/components/ui/FormField.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import UserAvatar from '@/components/ui/UserAvatar.vue';
import { authApi } from '@/services/auth.api';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { extractApiError, zodIssuesToFieldErrors } from '@/utils/api-error';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_AVATAR_EXT = /\.(jpe?g|png|webp)$/i;

const auth = useAuthStore();
const toast = useToastStore();

const avatarInputRef = ref<HTMLInputElement | null>(null);
const avatarUploading = ref(false);
const avatarDeleting = ref(false);
const avatarError = ref<string | null>(null);

const name = ref('');
const phone = ref('');
const address = ref('');
const profileSaving = ref(false);
const profileErrors = ref<Record<string, string>>({});

const currentPassword = ref('');
const newPassword = ref('');
const confirmNewPassword = ref('');
const passwordSaving = ref(false);
const passwordErrors = ref<Record<string, string>>({});

function hydrateProfile(): void {
  if (!auth.user) {
    return;
  }
  name.value = auth.user.name;
  phone.value = auth.user.phone ?? '';
  address.value = auth.user.address ?? '';
}

async function handleAvatarChange(event: Event): Promise<void> {
  avatarError.value = null;
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) {
    return;
  }
  if (!ALLOWED_AVATAR_TYPES.has(file.type) && !ALLOWED_AVATAR_EXT.test(file.name)) {
    avatarError.value = 'Format foto harus JPG, PNG, atau WebP.';
    return;
  }
  if (file.size > MAX_AVATAR_BYTES) {
    avatarError.value = 'Ukuran foto melebihi batas maksimal 2 MB.';
    return;
  }

  avatarUploading.value = true;
  try {
    const updated = await authApi.uploadAvatar(file);
    auth.applyUpdatedUser(updated);
    toast.success('Foto profil diperbarui', 'Foto profil baru Anda telah disimpan.');
  } catch (err) {
    const apiErr = extractApiError(err);
    avatarError.value = apiErr.message;
    toast.error('Gagal mengunggah foto profil', apiErr.message);
  } finally {
    avatarUploading.value = false;
  }
}

async function handleDeleteAvatar(): Promise<void> {
  if (!auth.user?.avatarUrl) {
    return;
  }
  avatarError.value = null;
  avatarDeleting.value = true;
  try {
    const updated = await authApi.deleteAvatar();
    auth.applyUpdatedUser(updated);
    toast.success('Foto profil dihapus', 'Foto profil Anda dikembalikan ke inisial nama.');
  } catch (err) {
    const apiErr = extractApiError(err);
    avatarError.value = apiErr.message;
    toast.error('Gagal menghapus foto profil', apiErr.message);
  } finally {
    avatarDeleting.value = false;
  }
}

async function handleSaveProfile(): Promise<void> {
  profileErrors.value = {};
  const parsed = updateProfileSchema.safeParse({
    name: name.value,
    phone: phone.value.trim() ? phone.value.trim() : null,
    address: address.value.trim() ? address.value.trim() : null,
  });

  if (!parsed.success) {
    profileErrors.value = zodIssuesToFieldErrors(parsed.error);
    return;
  }

  profileSaving.value = true;
  try {
    const updated = await authApi.updateMe(parsed.data);
    auth.applyUpdatedUser(updated);
    toast.success('Profil diperbarui', 'Perubahan data diri Anda telah disimpan.');
  } catch (err) {
    const apiErr = extractApiError(err);
    profileErrors.value = apiErr.fieldErrors;
    toast.error('Gagal memperbarui profil', apiErr.message);
  } finally {
    profileSaving.value = false;
  }
}

async function handleChangePassword(): Promise<void> {
  passwordErrors.value = {};
  if (newPassword.value !== confirmNewPassword.value) {
    passwordErrors.value = { confirmNewPassword: 'Konfirmasi password baru tidak cocok.' };
    return;
  }

  const parsed = changePasswordSchema.safeParse({
    currentPassword: currentPassword.value,
    newPassword: newPassword.value,
  });

  if (!parsed.success) {
    passwordErrors.value = zodIssuesToFieldErrors(parsed.error);
    return;
  }

  passwordSaving.value = true;
  try {
    const freshToken = await authApi.changePassword(parsed.data);
    if (auth.user) {
      auth.setSession({ user: auth.user, accessToken: freshToken });
    }
    currentPassword.value = '';
    newPassword.value = '';
    confirmNewPassword.value = '';
    toast.success('Password diperbarui', 'Password akun Anda telah diganti.');
  } catch (err) {
    const apiErr = extractApiError(err);
    passwordErrors.value = apiErr.fieldErrors;
    toast.error('Gagal mengganti password', apiErr.message);
  } finally {
    passwordSaving.value = false;
  }
}

onMounted(async () => {
  await auth.refreshMe().catch(() => undefined);
  hydrateProfile();
});
</script>

<template>
  <div v-if="auth.user" class="max-w-2xl mx-auto flex flex-col gap-8">
    <header class="flex flex-col gap-1.5">
      <h1 class="text-display-md text-on-surface">Profil akun</h1>
      <p class="text-body-md text-on-surface-variant">
        Kelola informasi kontak dan keamanan akun perpustakaan Anda.
      </p>
    </header>

    <!-- Kartu Foto Profil -->
    <section
      class="bg-surface-container-lowest p-6 rounded border border-outline-variant/50 flex flex-col sm:flex-row items-center gap-5"
    >
      <UserAvatar :src="auth.user.avatarUrl" :name="auth.user.name" size="xl" />

      <div class="flex-1 flex flex-col gap-2 text-center sm:text-left min-w-0">
        <div>
          <h2 class="text-title-lg text-on-surface">Foto profil</h2>
          <p class="text-body-sm text-on-surface-variant">
            Gunakan foto format JPG, PNG, atau WebP dengan ukuran maksimal 2 MB.
          </p>
        </div>

        <div class="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-1">
          <input
            ref="avatarInputRef"
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            class="hidden"
            :disabled="avatarUploading || avatarDeleting"
            @change="handleAvatarChange"
          />
          <BaseButton
            variant="secondary"
            size="sm"
            :loading="avatarUploading"
            :disabled="avatarDeleting"
            @click="avatarInputRef?.click()"
          >
            <template #icon>
              <Camera class="w-4 h-4" aria-hidden="true" />
            </template>
            {{ auth.user.avatarUrl ? 'Ganti foto' : 'Pilih foto' }}
          </BaseButton>
          <BaseButton
            v-if="auth.user.avatarUrl"
            variant="ghost"
            size="sm"
            :loading="avatarDeleting"
            :disabled="avatarUploading"
            @click="handleDeleteAvatar"
          >
            <template #icon>
              <Trash2 class="w-4 h-4" aria-hidden="true" />
            </template>
            Hapus foto
          </BaseButton>
        </div>

        <p v-if="avatarError" role="alert" class="text-body-sm text-error">
          {{ avatarError }}
        </p>
      </div>
    </section>

    <!-- Ringkasan Identitas Read-Only -->
    <section
      class="bg-surface-container-low p-5 rounded border border-outline-variant/60 grid grid-cols-1 sm:grid-cols-3 gap-4"
    >
      <div>
        <span class="text-label-sm uppercase text-on-surface-variant block">Email</span>
        <span class="text-body-md text-on-surface font-medium break-all">{{
          auth.user.email
        }}</span>
      </div>
      <div>
        <span class="text-label-sm uppercase text-on-surface-variant block"
          >Peran &amp; Status</span
        >
        <div class="flex items-center gap-2 mt-1">
          <StatusBadge kind="role" :value="auth.user.role" />
          <StatusBadge kind="user" :value="auth.user.status" />
        </div>
      </div>
      <div v-if="auth.user.memberQrCode">
        <span class="text-label-sm uppercase text-on-surface-variant block">Kode QR Anggota</span>
        <QrCodeText :code="auth.user.memberQrCode" size="lg" class="mt-0.5" />
      </div>
    </section>

    <!-- Form Data Profil -->
    <form
      class="bg-surface-container-lowest p-6 rounded border border-outline-variant/50 flex flex-col gap-4"
      @submit.prevent="handleSaveProfile"
    >
      <h2 class="text-headline-sm text-on-surface">Informasi pribadi</h2>

      <FormField label="Nama Lengkap" :error="profileErrors['name']" required>
        <template #default="{ id, invalid, describedBy }">
          <BaseInput :id="id" v-model="name" :invalid="invalid" :described-by="describedBy" />
        </template>
      </FormField>

      <FormField label="Nomor Telepon" :error="profileErrors['phone']">
        <template #default="{ id, invalid, describedBy }">
          <BaseInput
            :id="id"
            v-model="phone"
            type="tel"
            placeholder="0812xxxxxxxx"
            :invalid="invalid"
            :described-by="describedBy"
          />
        </template>
      </FormField>

      <FormField label="Alamat" :error="profileErrors['address']">
        <template #default="{ id, invalid, describedBy }">
          <BaseTextarea
            :id="id"
            v-model="address"
            :rows="2"
            :invalid="invalid"
            :described-by="describedBy"
          />
        </template>
      </FormField>

      <div class="flex justify-end pt-2">
        <BaseButton type="submit" variant="primary" :loading="profileSaving">
          <template #icon>
            <Save class="w-4 h-4" aria-hidden="true" />
          </template>
          Simpan profil
        </BaseButton>
      </div>
    </form>

    <!-- Form Ganti Password -->
    <form
      class="bg-surface-container-lowest p-6 rounded border border-outline-variant/50 flex flex-col gap-4"
      @submit.prevent="handleChangePassword"
    >
      <h2 class="text-headline-sm text-on-surface">Ganti password</h2>

      <FormField label="Password Saat Ini" :error="passwordErrors['currentPassword']" required>
        <template #default="{ id, invalid, describedBy }">
          <BaseInput
            :id="id"
            v-model="currentPassword"
            type="password"
            autocomplete="current-password"
            :invalid="invalid"
            :described-by="describedBy"
          />
        </template>
      </FormField>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          label="Password Baru"
          hint="Minimal 8 karakter, berbeda dari password lama"
          :error="passwordErrors['newPassword']"
          required
        >
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="newPassword"
              type="password"
              autocomplete="new-password"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>

        <FormField
          label="Konfirmasi Password Baru"
          :error="passwordErrors['confirmNewPassword']"
          required
        >
          <template #default="{ id, invalid, describedBy }">
            <BaseInput
              :id="id"
              v-model="confirmNewPassword"
              type="password"
              autocomplete="new-password"
              :invalid="invalid"
              :described-by="describedBy"
            />
          </template>
        </FormField>
      </div>

      <div class="flex justify-end pt-2">
        <BaseButton type="submit" variant="secondary" :loading="passwordSaving">
          <template #icon>
            <KeyRound class="w-4 h-4" aria-hidden="true" />
          </template>
          Perbarui password
        </BaseButton>
      </div>
    </form>
  </div>
</template>
