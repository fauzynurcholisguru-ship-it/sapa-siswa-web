# SAHABAT BUNDA — PWA Kesehatan Ibu & Anak (KIA)

Aplikasi PWA pemantauan Kesehatan Ibu & Anak (KIA) terpadu (Kehamilan, ANC 12 T, Persalinan, Nifas KF1–KF4, Balita & Imunisasi, Rekap Posyandu Bulanan, Export SPM & ANC Bulanan, serta Tab Link Form Dinamis).

## Deploy Cepat ke GitHub & Cloudflare Pages (`sahabat-bunda.pages.dev`)
1. Ekstrak ZIP lalu unggah seluruh **isi folder `sahabat-bunda`** ke root repositori GitHub (`db/`, `functions/`, `public/`, `package.json`, `wrangler.toml`, `README.md`).
2. Di Cloudflare Pages, buat proyek **`sahabat-bunda`** dan hubungkan ke repo GitHub tersebut dengan **Build command** kosong dan **Build output directory** = `public`.
3. Pasang binding D1 `DB` (bisa memakai database D1 yang sudah ada agar data lama tetap utuh, atau buat database baru lalu jalankan `db/schema.sql` dan `db/seed.sql`) serta environment variable `JWT_SECRET`, lalu deploy.
