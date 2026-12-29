# Panduan Deploy Dev — Perpus (Neon PostgreSQL + VPS Gratis Altare)

Panduan langkah demi langkah untuk men-deploy aplikasi **Perpus** (`apps/web`, `apps/api`, `packages/shared`) dari branch **`deploy/dev`** menggunakan **Neon** sebagai database PostgreSQL dan **VPS gratis Altare** (tanpa domain).

---

## Prasyarat
- Akun [Neon](https://neon.tech) untuk database PostgreSQL.
- Akses SSH ke VPS gratis Altare (Ubuntu/Debian).
- Branch `deploy/dev` sudah di-push ke remote Git repository.
- Node.js `>= 22` dan `pnpm@12.4.2` (di-install pada Tahap 2).

---

## Tahap 1 — Siapkan Database PostgreSQL di Neon

1. Login ke [neon.tech](https://neon.tech) lalu klik **New Project**.
2. Pilih region terdekat (disarankan **AWS Asia Pacific — Singapore / `ap-southeast-1`**) dan beri nama project, misalnya `perpus-dev`.
3. Di dashboard project, klik tombol **Connect**:
   - **Matikan** toggle **Connection pooling** agar mendapatkan **Direct connection string**.
     > Direct connection string lebih aman untuk `prisma migrate deploy` (menghindari kendala advisory lock PgBouncer).
   - Salin connection string dengan format seperti berikut:
     ```text
     postgresql://<user>:<password>@ep-xxxx-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
     ```

---

## Tahap 2 — Siapkan VPS Altare

Login ke VPS via SSH (`ssh root@<IP_VPS>` atau user yang disediakan Altare).

### 1. Install Git, Nginx, Node.js 22, pnpm 12.4.2, dan PM2
```bash
sudo apt update && sudo apt install -y curl git nginx

# Install Node.js 22
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# Aktifkan pnpm sesuai package.json & install PM2
corepack enable
corepack prepare pnpm@12.4.2 --activate
sudo npm install -g pm2
```

Verifikasi instalasi:
```bash
node -v   # >= v22.x
pnpm -v   # 12.4.2
pm2 -v
```

### 2. Tambahkan Swap 2 GB (Penting untuk VPS RAM Kecil)
Cek kapasitas RAM dengan `free -h`. Jika RAM <= 2 GB, buat swap agar proses `pnpm build` (`vue-tsc` + `vite build`) tidak gagal karena *Out of Memory (OOM)*:
```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```
> Jika VPS Altare berbasis container LXC yang tidak mengizinkan `swapon`, lewati langkah ini dan jalankan build dengan:
> `NODE_OPTIONS="--max-old-space-size=1024" pnpm build`

---

## Tahap 3 — Clone Branch `deploy/dev` & Install Dependencies

```bash
sudo mkdir -p /var/www/perpus
sudo chown -R $USER:$USER /var/www/perpus

git clone -b deploy/dev --single-branch <URL_REPO_ANDA> /var/www/perpus
cd /var/www/perpus

pnpm install --frozen-lockfile
```
> Jika repository bersifat private, gunakan HTTPS dengan Personal Access Token (PAT) GitHub atau tambahkan SSH deploy key VPS ke GitHub terlebih dahulu.

---

## Tahap 4 — Konfigurasi Environment Variables

### 1. Generate Secret JWT
```bash
openssl rand -base64 48
```
Salin hasilnya untuk `JWT_ACCESS_SECRET`.

### 2. Konfigurasi Backend (`apps/api/.env`)
```bash
cp /var/www/perpus/apps/api/.env.example /var/www/perpus/apps/api/.env
nano /var/www/perpus/apps/api/.env
```

Isi dengan konfigurasi berikut (ganti `<IP_VPS>`, `<CONNECTION_STRING_NEON>`, dan `<HASIL_OPENSSL>`):
```env
# WAJIB "development" selama masih pakai http://<IP_VPS> tanpa HTTPS
# agar cookie refresh_token tetap diterima oleh browser.
NODE_ENV=development

PORT=3000
APP_TIMEZONE=Asia/Jakarta

# Paste Direct Connection String dari Neon (pastikan ada ?sslmode=require)
DATABASE_URL="postgresql://<user>:<password>@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"

# Ganti dengan IP publik VPS (tambahkan :PORT jika tidak memakai port 80)
CORS_ORIGIN=http://<IP_VPS>
TRUST_PROXY=true

JWT_ACCESS_SECRET=<HASIL_OPENSSL>
JWT_ACCESS_EXPIRES_IN=15m
REFRESH_TOKEN_TTL_DAYS=7
BCRYPT_ROUNDS=12

UPLOAD_DIR=uploads/covers
UPLOAD_MAX_BYTES=2097152

CRON_ENABLED=true
CRON_SCHEDULE="0 8 * * *"
```

> **Catatan tentang `NODE_ENV`:**
> Cookie `refresh_token` pada backend otomatis memakai flag `secure: true` jika `NODE_ENV=production`. Browser tidak akan mengirim cookie `secure: true` lewat `http://` biasa, sehingga login/refresh sesi akan gagal jika belum menggunakan HTTPS.

### 3. Konfigurasi Frontend (`apps/web/.env`)
```bash
cp /var/www/perpus/apps/web/.env.example /var/www/perpus/apps/web/.env
```
Pastikan isinya tetap:
```env
VITE_API_BASE_URL=/api
```

---

## Tahap 5 — Migrasi Database ke Neon, Seed, & Build

```bash
cd /var/www/perpus

# 1. Generate Prisma Client
pnpm --filter @perpus/api db:generate

# 2. Build packages/shared, apps/api, dan apps/web
pnpm build

# 3. Jalankan migrasi tabel ke Neon
pnpm db:deploy

# 4. (Opsional) Isi data awal dev (akun admin/staff/member & buku contoh)
pnpm db:seed
```

---

## Tahap 6 — Jalankan Backend dengan PM2

Pastikan `--cwd` mengarah ke `/var/www/perpus/apps/api` agar `apps/api/.env` dan folder `uploads/covers` terbaca dengan benar:

```bash
pm2 start node \
  --name perpus-api \
  --cwd /var/www/perpus/apps/api \
  -- --env-file=.env dist/server.js

pm2 save
pm2 startup
```
> Jalankan perintah `sudo env PATH=...` yang dicetak oleh `pm2 startup` agar proses API otomatis berjalan kembali saat VPS reboot.

Verifikasi API dan koneksi ke Neon:
```bash
curl http://127.0.0.1:3000/api/health
```
Respons sukses akan menampilkan `"status": "ok"` dan `"database": "up"`.

---

## Tahap 7 — Setup Nginx (Akses via IP VPS Tanpa Domain)

Hapus konfigurasi default Nginx (opsional, agar tidak bentrok di port 80) lalu buat konfigurasi baru:

```bash
sudo rm -f /etc/nginx/sites-enabled/default
sudo nano /etc/nginx/sites-available/perpus-dev
```

Tempel konfigurasi berikut:
```nginx
server {
    listen 80 default_server;
    server_name _;

    root /var/www/perpus/apps/web/dist;
    index index.html;

    client_max_body_size 5M;

    # Proxy REST API ke Express
    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Proxy file upload cover buku ke Express
    location /uploads/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Vue Router history mode (SPA fallback)
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

Aktifkan konfigurasi & reload Nginx:
```bash
sudo ln -sf /etc/nginx/sites-available/perpus-dev /etc/nginx/sites-enabled/perpus-dev
sudo nginx -t && sudo systemctl reload nginx
```

Jika firewall `ufw` aktif, izinkan traffic Nginx:
```bash
sudo ufw allow 'Nginx Full'
```

Buka browser ke **`http://<IP_VPS>`** untuk mengakses aplikasi.

> **Catatan khusus VPS Altare dengan NAT Port (Port 80 tidak publik):**
> Jika Altare hanya menyediakan port khusus (misalnya `25123`):
> 1. Ubah `listen 80 default_server;` di Nginx menjadi `listen 25123 default_server;`.
> 2. Ubah `CORS_ORIGIN=http://<IP_VPS>:25123` di `apps/api/.env`.
> 3. Jalankan `pm2 restart perpus-api` dan `sudo systemctl reload nginx`.
> 4. Akses aplikasi di `http://<IP_VPS>:25123`.

---

## Tahap 8 (Opsional) — HTTPS Gratis Tanpa Beli Domain

Fitur **QR Camera Scanner (`html5-qrcode`)** di browser mewajibkan **HTTPS**. Anda bisa memakai salah satu dari dua opsi gratis berikut:

### Opsi A — `nip.io` + Certbot (Jika Port 80 & 443 VPS Terbuka)
1. Ubah `server_name _;` di `/etc/nginx/sites-available/perpus-dev` menjadi:
   ```nginx
   server_name <IP_VPS>.nip.io;
   ```
   *(Contoh: `123.45.67.89.nip.io`)*
2. Reload Nginx lalu install sertifikat SSL Let's Encrypt:
   ```bash
   sudo nginx -t && sudo systemctl reload nginx
   sudo apt install -y certbot python3-certbot-nginx
   sudo certbot --nginx -d <IP_VPS>.nip.io
   ```
3. Perbarui `apps/api/.env`:
   ```env
   NODE_ENV=production
   CORS_ORIGIN=https://<IP_VPS>.nip.io
   ```
4. Restart backend:
   ```bash
   pm2 restart perpus-api
   ```

### Opsi B — Cloudflare Quick Tunnel (Jika Port 80/443 Tertutup / Di Balik NAT)
```bash
curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb -o cloudflared.deb
sudo dpkg -i cloudflared.deb

# Jalankan tunnel ke Nginx lokal
cloudflared tunnel --url http://127.0.0.1:80
```
Cloudflare akan memberikan URL HTTPS publik seperti `https://xxxx.trycloudflare.com`:
1. Perbarui `apps/api/.env`:
   ```env
   NODE_ENV=production
   CORS_ORIGIN=https://xxxx.trycloudflare.com
   ```
2. Jalankan `pm2 restart perpus-api`.
*(Catatan: URL Quick Tunnel berubah setiap kali proses `cloudflared` di-restart.)*

---

## Tahap 9 — Cara Update / Redeploy

Setiap kali ada commit baru di branch `deploy/dev`, jalankan di VPS:

```bash
cd /var/www/perpus
git fetch origin deploy/dev
git reset --hard origin/deploy/dev
pnpm install --frozen-lockfile
pnpm --filter @perpus/api db:generate
pnpm db:deploy
pnpm build
pm2 restart perpus-api
```
*(File `.env` dan folder `apps/api/uploads/` tidak akan terhapus karena masuk `.gitignore`.)*

---

## Tahap 10 — Auto-Deploy dengan GitHub Actions

Workflow CI/CD sudah tersedia di `.github/workflows/deploy-dev.yml`. Setiap kali Anda melakukan **push** atau **merge PR** ke branch **`deploy/dev`**, GitHub Actions akan otomatis:
1. Menjalankan `typecheck` & `lint` di runner GitHub (agar kode yang error tidak ikut ter-deploy).
2. Login ke VPS via SSH, pull `deploy/dev`, install dependencies, generate Prisma, `db:deploy`, `pnpm build`, restart `perpus-api` di PM2, lalu cek `/api/health`.
*(Proses `perpus-tunnel` dan `nginx` tidak di-restart sehingga URL Cloudflare Tunnel tidak berubah.)*

### 1. Buat SSH Key khusus untuk GitHub Actions (di VPS)
Jalankan di VPS:
```bash
ssh-keygen -t ed25519 -C "github-actions-perpus-dev" -f ~/.ssh/github_actions_perpus -N ""
cat ~/.ssh/github_actions_perpus.pub >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys

# Tampilkan PRIVATE KEY untuk disalin ke GitHub Secrets
cat ~/.ssh/github_actions_perpus
```
> Salin seluruh isi private key (mulai dari `-----BEGIN OPENSSH PRIVATE KEY-----` sampai `-----END OPENSSH PRIVATE KEY-----`).

### 2. Tambahkan Secrets di Repository GitHub
Buka repository GitHub Anda → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**, lalu tambahkan:

| Nama Secret | Wajib? | Contoh Nilai |
|---|---|---|
| `VPS_HOST` | Wajib | IP publik VPS (atau hostname SSH Altare) |
| `VPS_USER` | Wajib | `root` (atau `ubuntu`) |
| `VPS_SSH_KEY` | Wajib | Isi lengkap private key dari `~/.ssh/github_actions_perpus` |
| `VPS_PORT` | Opsional | Port SSH VPS (kosongkan jika standar `22`, isi jika Altare memakai port khusus) |
| `VPS_APP_DIR` | Opsional | `/var/www/perpus` (default `/var/www/perpus`) |

### 3. Uji Coba
- Merge atau push commit ke branch `deploy/dev`, atau buka tab **Actions** → **Deploy Dev to VPS** → klik **Run workflow** untuk trigger manual.

---

## Troubleshooting Cepat

| Gejala | Penyebab Umum & Solusi |
|---|---|
| `pm2 logs perpus-api` error `Konfigurasi environment tidak valid` | Pastikan `JWT_ACCESS_SECRET` minimal 32 karakter dan `DATABASE_URL` sudah diisi di `apps/api/.env`. |
| Login berhasil tapi langsung logout saat refresh halaman | Pastikan `NODE_ENV=development` jika masih memakai `http://` (bukan `https://`), dan `CORS_ORIGIN` cocok persis dengan URL di browser (tanpa trailing slash). |
| Gambar cover buku 404 | Pastikan PM2 dijalankan dengan `--cwd /var/www/perpus/apps/api` dan blok `location /uploads/` ada di Nginx. |
| Upload cover buku gagal `413 Request Entity Too Large` | Pastikan `client_max_body_size 5M;` ada di konfigurasi Nginx lalu reload Nginx. |
| `pnpm build` tiba-tiba terhenti (`Killed`) | RAM VPS penuh. Aktifkan swap (Tahap 2) atau jalankan `NODE_OPTIONS="--max-old-space-size=1024" pnpm build`. |
| Cek log realtime backend | Jalankan `pm2 logs perpus-api --lines 100`. |
