# SIP! — Sistem Informasi Praktikum

SIP! adalah aplikasi Android untuk mengelola kegiatan praktikum, sesi, presensi, izin, dan pembayaran denda. Aplikasi menyediakan tiga peran: **Aslab**, **Asprak**, dan **Praktikan**.

Panduan ini ditujukan bagi pengajar yang ingin membuka repo dan mencoba aplikasi.

## Gambaran singkat

- **Aslab** menyiapkan praktikum, kelas, peserta, penugasan Asprak, jadwal, dan lokasi laboratorium.
- **Asprak** mengelola sesi kelas yang diampu, memeriksa presensi dan pengajuan izin.
- **Praktikan** melihat jadwal, melakukan presensi, mengajukan izin, dan melihat riwayat serta tagihan.
- Aplikasi dibuat dengan React Native dan Expo, dan menggunakan modul native. **Expo Go tidak dapat menjalankan aplikasi ini.**
- Autentikasi dan data utama aplikasi saat ini menggunakan Firebase Authentication dan Cloud Firestore. URL layanan backend tambahan diarahkan ke Supabase Edge Functions melalui `EXPO_PUBLIC_BACKEND_URL`.

Notifikasi, AI, dan pembayaran Midtrans bergantung pada layanan backend dan konfigurasi proyek yang sudah disiapkan. Source Edge Functions tersedia di `backend/supabase/functions`. Beberapa fungsi di repo saat ini masih memakai adapter Firebase; konfigurasi URL Supabase saja tidak menyiapkan atau men-deploy fungsi tersebut.

## Persiapan

Siapkan:

- Node.js versi LTS dan npm.
- Git.
- Android Studio, Android SDK, dan emulator Android; atau perangkat Android dengan USB debugging.
- Konfigurasi proyek Firebase untuk aplikasi dan akses ke akun uji. Minta konfigurasi dan akun uji kepada pengelola proyek; jangan menaruh kredensial rahasia di repo.

## 1. Ambil kode dan pasang dependensi

Jalankan dari PowerShell atau terminal:

```powershell
git clone https://github.com/ruthhhs/ppk-praktikum-mobile
cd ppk-praktikum-mobile
npm ci
```

Repo menyediakan `package-lock.json`; gunakan `npm ci` untuk memasang versi dependensi yang tercatat di lockfile.

## 2. Siapkan konfigurasi lokal

Salin template konfigurasi:

```powershell
Copy-Item .env.example .env
```

Isi `.env` menggunakan nilai dari pengelola proyek:

| Variabel                                                                                                                                                                                                                | Kegunaan                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_FIREBASE_API_KEY`, `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`, `EXPO_PUBLIC_FIREBASE_PROJECT_ID`, `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET`, `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `EXPO_PUBLIC_FIREBASE_APP_ID` | Konfigurasi aplikasi Firebase. Nilai `EXPO_PUBLIC_*` masuk ke bundle aplikasi; jangan menaruh secret di sini.                                 |
| `GOOGLE_MAPS_API_KEY`                                                                                                                                                                                                   | Menampilkan peta Google di build lokal, jika fitur peta digunakan. Gunakan key yang dibatasi untuk aplikasi ini.                              |
| `EXPO_PUBLIC_BACKEND_URL`                                                                                                                                                                                               | URL dasar Supabase Edge Functions, berformat `https://<project-ref>.supabase.co/functions/v1`. Jangan tambahkan nama fungsi di akhir URL ini. |

Unduh `google-services.json` untuk aplikasi Android `com.ppk6d1.sip` dari Firebase Console, lalu letakkan di root repo. File tersebut diperlukan untuk konfigurasi native Firebase dan tidak boleh di-commit atau dibagikan secara publik.

Jangan masukkan Firebase service-account, Server Key/Signature Secret Key Midtrans, token AI, atau secret backend ke `.env` aplikasi. Secret backend dikelola pengelola layanan di lingkungan server/Supabase. Untuk mencoba fitur yang memanggil backend, pastikan pengelola proyek telah men-deploy fungsi dan mengatur secret yang dibutuhkannya.

## 3. Jalankan di Android

Pastikan emulator sudah menyala atau perangkat tersambung. Dari root repo:

```powershell
npx expo run:android
```

Perintah ini membangun dan memasang development app Android di perangkat/emulator. Untuk menjalankan Metro lagi setelah development app terpasang:

```powershell
npx expo start --dev-client
```

Buka aplikasi SIP! di perangkat. Saat menggunakan perangkat fisik, pastikan laptop dan ponsel dapat saling terhubung melalui jaringan yang sama. Jika jaringan membatasi koneksi lokal, coba:

```powershell
npx expo start --dev-client --tunnel
```

Setiap kali `.env` berubah, hentikan lalu jalankan ulang Metro agar konfigurasi baru terbaca.

## 4. Masuk dan mencoba alur aplikasi

Pendaftaran dari aplikasi membuat akun **Praktikan**. Untuk mencoba peran Aslab atau Asprak, gunakan akun demo yang disiapkan pengelola proyek; aplikasi tidak menyediakan cara untuk menaikkan role akun.

### 4.1. Alur demo utama

1. **Aslab:** siapkan praktikum, kelas, peserta, Asprak, dan jadwal.
2. **Asprak:** buka sesi dari jadwal kelas yang ditugaskan.
3. **Praktikan:** pilih sesi aktif, lakukan presensi, atau ajukan izin.
4. **Asprak:** periksa rekap presensi dan pengajuan izin, lalu tutup sesi.
5. **Aslab/Praktikan:** tinjau dashboard, riwayat, dan tagihan sesuai akun demo yang digunakan.

### 4.2. Akun demo

Semua akun demo menggunakan password `Password`.

| Peran     | Email                     |
| --------- | ------------------------- |
| Aslab     | `yasminasyaa@gmail.com`   |
| Asprak    | `septrianaruth@gmail.com` |
| Asprak    | `peruere@gmail.com`       |
| Praktikan | `silvani@gmail.com`       |
| Praktikan | `revalin@gmail.com`       |
| Praktikan | `putishas@gmail.com`      |

Gunakan data uji dan akun sandbox saja. Pembayaran Midtrans pada proyek ini ditujukan untuk Sandbox, bukan transaksi uang sungguhan.

## 5. Kendala umum

| Kendala                                                | Yang perlu diperiksa                                                                                                                                               |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npx expo run:android` gagal saat konfigurasi Firebase | Pastikan `google-services.json` tersedia di root dan sesuai dengan aplikasi Android `com.ppk6d1.sip`.                                                              |
| Login atau data tidak dapat dimuat                     | Pastikan konfigurasi Firebase pada `.env` benar, perangkat terhubung ke internet, dan akun uji memiliki akses.                                                     |
| Notifikasi, AI, atau pembayaran tidak berjalan         | Fitur tersebut memerlukan Edge Functions yang sudah di-deploy dan secret backend yang dikonfigurasi oleh pengelola proyek. Periksa juga `EXPO_PUBLIC_BACKEND_URL`. |
| Peta tidak tampil                                      | Periksa koneksi internet dan apakah `GOOGLE_MAPS_API_KEY` tersedia serta dibatasi untuk aplikasi ini.                                                              |
| Perubahan `.env` belum terlihat                        | Hentikan Metro dan jalankan kembali `npx expo start --dev-client`.                                                                                                 |

## 6. Pemeriksaan proyek

```powershell
npx tsc --noEmit
npx expo lint
npx expo-doctor
```
