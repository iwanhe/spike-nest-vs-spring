# Uji ORM: RLS dan enkripsi kolom

Membandingkan TypeORM 1.1.4 dan Prisma 7.10.1 pada dua kebutuhan yang belum diuji di skenario S1-S7.
Kedua ORM menjalankan uji yang sama terhadap tabel dan aturan database yang sama.

| Kode | Yang diuji |
|---|---|
| S8 | Row Level Security: data satu unit tidak terlihat atau berubah oleh unit lain, walaupun kode lupa memfilter |
| S9 | Enkripsi kolom AES-256-GCM dengan kunci per baris, ganti kunci induk, audit pembacaan, dan presisi desimal |

## Hasil (26 Des 2026)

Lulus di PostgreSQL 16 dengan Node 22 (lokal), serta PostgreSQL 17 dan 18 dengan Node 24 (GitHub Actions).

| | TypeORM | Prisma |
|---|---|---|
| S8 RLS | 11 dari 11 | 11 dari 11 |
| S9 enkripsi, kunci di memori | 9 dari 9 | 9 dari 9 |
| S9 enkripsi, OpenBao 2.7.4 Transit | 9 dari 9 | 9 dari 9 |
| `npm audit` tanpa tambalan | bersih | 4 temuan tinggi, ditutup dengan `overrides` |

Satu uji tambahan memeriksa hak akun aplikasi, jadi totalnya 41.

Uji juga dicoba terhadap kode yang sengaja dirusak (konteks berlaku se-sesi, RLS dimatikan, ciphertext tidak
diikat ke baris). Setiap kerusakan membuat uji yang sesuai gagal.

`overrides` di `package.json` (sejak 26 Desember 2026) menutup GHSA-f763-mv98-7rv9 (`mysql2`) dan
GHSA-7589-6fvf-x4pw (`effect`). Keduanya dibawa CLI Prisma 7. Cabut setelah Prisma 7 merilis perbaikannya.

## Pola yang harus ditiru aplikasi

1. **Dua akun database.** Migrasi memakai pemilik tabel; aplikasi memakai akun tanpa DDL dan tanpa `BYPASSRLS`.
   Pemilik tabel melewati RLS kecuali tabelnya `FORCE ROW LEVEL SECURITY`.
2. **Konteks per transaksi.** `set_config('app.unit', ..., true)`. Dengan `false`, konteks tertinggal di koneksi
   dan permintaan berikutnya melihat data unit lain.
3. **Konteks kosong berarti nol baris**, bukan semua baris.
4. **Ciphertext diikat ke baris** lewat AAD, sehingga tidak bisa dipindah ke baris lain.
5. **Audit dulu, baru buka isi**, dan akun aplikasi hanya boleh menambah audit.

## Belum diuji

- Beban dan waktu respons. Setiap baca memerlukan transaksi dan satu panggilan ke OpenBao.
- OpenBao mati atau lambat, serta login aplikasi ke OpenBao. Uji memakai token mode dev.
- Integrasi ke modul NestJS. Uji memanggil ORM langsung.
- Konteks unit dari token pengguna, pencarian di kolom terenkripsi, dan pemulihan dari backup.

## Menjalankan

Butuh PostgreSQL dengan akun admin di `DATABASE_URL`. Skema `uji_orm` dibuat ulang setiap kali uji.

```bash
npm ci && npm run siapkan && npm test
# dengan OpenBao
BAO_ADDR=http://localhost:8200 BAO_TOKEN=token_dev_only npm test
```
