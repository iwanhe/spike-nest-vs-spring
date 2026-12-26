# Uji ORM: RLS dan enkripsi kolom

Membandingkan TypeORM 1.1.4 dan Prisma 7.10.1 pada kebutuhan yang belum diuji di skenario S1-S7.
Kedua ORM menjalankan uji yang sama terhadap tabel dan aturan database yang sama.

| Kode | Yang diuji |
|---|---|
| S8 | Row Level Security: data satu unit tidak terlihat atau berubah oleh unit lain, walaupun kode lupa memfilter |
| S9 | Enkripsi kolom AES-256-GCM dengan kunci per baris, ganti kunci induk, audit pembacaan, dan presisi desimal |
| S10 | RLS untuk relasi induk-anak, foreign key gabungan, dan penjaga "semua tabel wajib RLS" |
| S11 | Aplikasi NestJS 12: token, guard, controller, layanan, ORM, RLS, lewat HTTP sungguhan |
| S12 | Waktu respons RLS, audit, dan enkripsi (`npm run ukur`), tanpa batas lulus/gagal |

## Hasil (26 Des 2026)

Lulus di PostgreSQL 16 dengan Node 22 (lokal), serta PostgreSQL 17 dan 18 dengan Node 24 (GitHub Actions),
dengan kunci di memori maupun OpenBao 2.7.4 Transit.

| | TypeORM | Prisma |
|---|---|---|
| S8 RLS | 11 dari 11 | 11 dari 11 |
| S9 enkripsi | 9 dari 9 | 9 dari 9 |
| S10 induk-anak | 6 dari 6 | 6 dari 6 |
| S11 NestJS | 8 dari 8 | 8 dari 8 |
| `npm audit` tanpa tambalan | bersih | 4 temuan tinggi, ditutup dengan `overrides` |

Dua uji tambahan memeriksa hak akun aplikasi dan RLS di semua tabel, jadi totalnya 70.

### Performa (S12)

Permintaan per detik di GitHub Actions, 10 koneksi, 20.000 dokumen. Dua angka: dua mesin (PostgreSQL 17 dan 18).

| Skenario | TypeORM | Prisma |
|---|---|---|
| 1 dokumen, tanpa RLS | 6.039 / 8.784 | 12.714 / 16.993 |
| 1 dokumen, RLS | 2.793 / 4.267 | 1.426 / 2.039 |
| 1 dokumen, RLS + audit + buka isi (OpenBao) | 1.011 / 1.319 | 666 / 927 |
| 50 dokumen beserta barisnya, RLS | 848 / 1.321 | 544 / 761 |

- Prisma lebih cepat untuk query tunggal tanpa transaksi. Begitu RLS dipakai, setiap permintaan butuh transaksi,
  dan TypeORM melayani 1,4 sampai 2,1 kali lebih banyak permintaan. Urutannya sama di mesin lokal.
- `prisma.$transaction([...])` (bentuk larik) sudah dicoba dan tidak lebih cepat daripada bentuk callback.
- Database, OpenBao, dan aplikasi ada di satu mesin. Dengan jaringan sungguhan, waktu tiap bolak-balik bertambah
  untuk kedua ORM, jadi ukur ulang di infrastruktur tujuan.

### Kesalahan yang ditemukan uji ini

- **Tabel audit belum punya RLS** pada versi pertama uji ini, sehingga unit lain bisa melihat siapa membaca apa.
  Sekarang semua tabel diperiksa otomatis.
- **`BigInt` Prisma membuat respons 500** karena `JSON.stringify` tidak mendukungnya. Ubah ke string di repository.

Uji juga dicoba terhadap kode yang sengaja dirusak: konteks berlaku se-sesi, RLS dimatikan, ciphertext tidak diikat
ke baris, tabel anak tanpa RLS, foreign key tanpa unit, dan unit diambil dari header. Semuanya tertangkap.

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
6. **Setiap tabel punya policy sendiri.** Policy induk tidak melindungi tabel anak atau audit.
7. **Foreign key memuat kolom unit.** Pemeriksaan foreign key tidak tunduk pada RLS, jadi tanpa kolom unit
   baris bisa ditempelkan ke dokumen unit lain.
8. **Unit hanya dari token yang sudah diverifikasi**, tidak dari body, query, atau header lain.

## Belum diuji

- OpenBao mati atau lambat, serta login aplikasi ke OpenBao. Uji memakai token mode dev.
- Pencarian di kolom terenkripsi dan pemulihan dari backup.
- Penyedia identitas sungguhan. S11 memakai token yang ditandatangani uji itu sendiri (Keycloak sudah diuji di S6).

## Menjalankan

Butuh PostgreSQL dengan akun admin di `DATABASE_URL`. Skema `uji_orm` dibuat ulang setiap kali uji.

```bash
npm ci && npm run siapkan && npm test
# dengan OpenBao
BAO_ADDR=http://localhost:8200 BAO_TOKEN=token_dev_only npm test
# performa
npm run ukur
```
