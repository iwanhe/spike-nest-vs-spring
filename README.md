# Spike NestJS vs Spring Boot di PostgreSQL

Bahan uji untuk memilih backend umum aplikasi standalone: NestJS 12 atau Spring Boot 4.1, keduanya di PostgreSQL 18.
Dua aplikasi contoh memenuhi kontrak API yang sama dan diuji dengan uji penerimaan yang sama.

Kata sandi di repo ini (`spike_dev_only`, `admin_dev_only`, `budi_dev_only`, `sari_dev_only`) hanya untuk database dan
penyedia identitas uji yang dibuat lalu dibuang. Jangan dipakai di server.

<!-- HASIL-HARIAN:MULAI -->
## Hasil uji harian

Bagian ini diperbarui otomatis oleh alur GitHub Actions setelah setiap run terjadwal (06.17 WIB) atau manual di branch `main`.
Jangan diedit dengan tangan: perubahan akan tertimpa pada run berikutnya. Data mentahnya ada di [`hasil/riwayat.jsonl`](hasil/riwayat.jsonl).

**Run terakhir:** 27 Des 2026, 09.31 WIB, terjadwal, [run 52044833907](https://github.com/iwanhe/spike-nest-vs-spring/actions/runs/52044833907).

| Ukuran | NestJS | Spring Boot | Spring Boot (heap 256 MB) |
|---|---|---|---|
| Status run | ✅ lulus | ✅ lulus | ✅ lulus |
| Uji penerimaan S1, S2, S4, S5 | 15 dari 15 | 15 dari 15 | 15 dari 15 |
| Uji keamanan S6 | 5 dari 5 | 5 dari 5 | 5 dari 5 |
| Mati paksa: persetujuan / pengiriman ERP | lulus / lulus | lulus / lulus | lulus / lulus |
| Waktu sampai siap (detik) | 0,9 | 12 | 12,5 |
| Memori saat diam (MB) | 109 | 472 | 389 |
| Memori setelah beban (MB) | 317 | 580 | 497 |
| Permintaan per detik, 10 koneksi | 1.738 | 3.499 | 3.304 |
| Median waktu respons (ms) | 1,06 | 0,88 | 0,83 |
| Laporan 1 juta baris (detik) | 1,7 | 1,9 | 1,9 |
| Ekspor 1 juta baris (detik) | 13,1 | 14,9 | 15,3 |
| Gerbang kerentanan | lulus | lulus | – |
| Kerentanan paket saat berjalan (kritis / tinggi / sedang) | 0 / 0 / 1 | 0 / 0 / 1 | – |
| Ukuran image (MB) | 94 | 195 | – |
| Kerentanan OS di image (kritis / tinggi) | 1 / 29 dari 266 | 0 / 6 dari 233 | – |
| Gerbang OS image (mode peringatan) | peringatan (18 temuan sudah ada perbaikan) | peringatan (6 temuan sudah ada perbaikan) | – |
| Mesin CI | 4 inti, 16 GB, AMD EPYC 7763 64-Core Processor | 4 inti, 16 GB, AMD EPYC 7763 64-Core Processor | 4 inti, 16 GB, AMD EPYC 7763 64-Core Processor |

Varian heap 256 MB tidak dipindai kerentanannya dan tidak dibuatkan image; jarnya sama dengan varian Spring Boot.

### Tren 30 run terakhir

![Memori saat diam](hasil/grafik-memori-terang.svg#gh-light-mode-only)
![Memori saat diam](hasil/grafik-memori-gelap.svg#gh-dark-mode-only)

![Waktu sampai siap melayani](hasil/grafik-siap-terang.svg#gh-light-mode-only)
![Waktu sampai siap melayani](hasil/grafik-siap-gelap.svg#gh-dark-mode-only)

![Permintaan per detik, 10 koneksi](hasil/grafik-permintaan-terang.svg#gh-light-mode-only)
![Permintaan per detik, 10 koneksi](hasil/grafik-permintaan-gelap.svg#gh-dark-mode-only)

![Ekspor 1 juta baris ke CSV dan Excel](hasil/grafik-ekspor-terang.svg#gh-light-mode-only)
![Ekspor 1 juta baris ke CSV dan Excel](hasil/grafik-ekspor-gelap.svg#gh-dark-mode-only)

### Riwayat 10 run terakhir

| Waktu | Pemicu | NestJS | Spring Boot | Memori diam (MB), NestJS / Spring | Siap (detik), NestJS / Spring | Kerentanan NestJS (k / t / s) | Kerentanan Spring Boot (k / t / s) |
|---|---|---|---|---|---|---|---|
| [27 Des 2026, 09.31 WIB](https://github.com/iwanhe/spike-nest-vs-spring/actions/runs/52044833907) | terjadwal | ✅ lulus | ✅ lulus | 109 / 472 | 0,9 / 12 | 0 / 0 / 1 | 0 / 0 / 1 |
| [26 Des 2026, 09.56 WIB](https://github.com/iwanhe/spike-nest-vs-spring/actions/runs/51887042664) | terjadwal | ✅ lulus | ✅ lulus | 111 / 472 | 0,1 / 9,4 | 0 / 0 / 1 | 0 / 0 / 1 |
| [25 Des 2026, 10.02 WIB](https://github.com/iwanhe/spike-nest-vs-spring/actions/runs/51713852343) | terjadwal | ✅ lulus | ❌ gagal | 110 / 451 | 0,7 / 8,4 | 0 / 0 / 1 | 2 / 0 / 2 |
| [24 Des 2026, 10.13 WIB](https://github.com/iwanhe/spike-nest-vs-spring/actions/runs/51498396855) | terjadwal | ✅ lulus | ❌ gagal | 112 / 454 | 0,8 / 8,6 | 0 / 0 / 1 | 2 / 0 / 2 |
| [23 Des 2026, 10.17 WIB](https://github.com/iwanhe/spike-nest-vs-spring/actions/runs/51236263343) | terjadwal | ✅ lulus | ❌ gagal | 109 / 451 | 0,1 / 10,2 | 0 / 0 / 1 | 2 / 0 / 1 |
| [22 Des 2026, 10.52 WIB](https://github.com/iwanhe/spike-nest-vs-spring/actions/runs/50967008729) | terjadwal | ✅ lulus | ❌ gagal | 108 / 451 | 0,8 / 9,5 | 0 / 0 / 1 | 1 / 0 / 1 |
| [21 Des 2026, 08.59 WIB](https://github.com/iwanhe/spike-nest-vs-spring/actions/runs/50711148012) | terjadwal | ✅ lulus | ✅ lulus | 111 / 453 | 0,8 / 7,6 | 0 / 0 / 2 | 0 / 0 / 1 |
| [20 Des 2026, 08.52 WIB](https://github.com/iwanhe/spike-nest-vs-spring/actions/runs/50567253959) | terjadwal | ✅ lulus | ✅ lulus | 109 / 454 | 0,6 / 8,6 | 0 / 0 / 2 | 0 / 0 / 1 |
| [19 Des 2026, 09.05 WIB](https://github.com/iwanhe/spike-nest-vs-spring/actions/runs/50429340302) | terjadwal | ✅ lulus | ✅ lulus | 107 / 476 | 0,7 / 12,3 | 0 / 0 / 2 | 0 / 0 / 1 |
| [18 Des 2026, 09.15 WIB](https://github.com/iwanhe/spike-nest-vs-spring/actions/runs/50207837259) | terjadwal | ✅ lulus | ✅ lulus | 108 / 499 | 0,9 / 13,1 | 0 / 0 / 2 | 0 / 0 / 1 |

Angka kinerja berasal dari mesin CI yang dipakai bersama; satu kandidat bisa berbeda dua kali lipat antar-run. Baca trennya, bukan satu titik.
<!-- HASIL-HARIAN:SELESAI -->

## Isi

| Folder | Isi |
|---|---|
| `app-nest/` | Contoh NestJS 12, TypeORM, `@nestjs/workflows` |
| `app-spring/` | Contoh Spring Boot 4.1, JPA, Flowable 8 |
| `db/` | Skema (Flyway) dan data awal 1 juta baris |
| `erp-tiruan/` | ERP tiruan dengan mode gangguan, untuk S5 |
| `idp/` | Realm Keycloak untuk S6 |
| `uji-penerimaan/` | Uji kotak hitam S1, S2, S4, S5, S6 (`node --test`) |
| `uji-orm/` | Uji RLS, enkripsi kolom, NestJS, dan performa (S8-S12) untuk TypeORM dan Prisma, lihat [README-nya](uji-orm/README.md) |
| `skrip/` | Skrip ukur: waktu siap, beban, mati paksa, ekspor, health check, image, pemindaian |
| `.github/workflows/spike.yml` | Alur uji otomatis untuk semua varian |

## Skenario

| Kode | Yang diuji | Cara |
|---|---|---|
| S1 | Transaksi uang: presisi angka dan rollback | uji penerimaan |
| S2 | Alur persetujuan, termasuk mati paksa di tengah proses | uji penerimaan dan `skrip/mati-paksa.sh` |
| S3 | Laporan berat tidak mengganggu permintaan lain | `skrip/beban.sh` |
| S4 | Ekspor 100.000 dan 1.000.000 baris ke CSV dan Excel di latar | uji penerimaan dan `skrip/ekspor.sh` |
| S5 | Pengiriman ke ERP tepat satu kali lewat outbox | uji penerimaan dan `skrip/s5-mati-paksa.sh` |
| S6 | Token Keycloak, peran, log JSON ber-ID korelasi, health check, image bukan root | uji penerimaan, `skrip/s6-operasional.sh`, `skrip/wadah.sh` |
| S7 | Kerentanan dependency dan latihan menambal | `skrip/pindai.sh` |
| S8 | Row Level Security: data antar-unit tidak bocor | `uji-orm/` |
| S9 | Enkripsi kolom, ganti kunci, dan audit pembacaan | `uji-orm/` |
| S10 | RLS untuk relasi induk-anak | `uji-orm/` |
| S11 | Token, guard, dan RLS lewat aplikasi NestJS | `uji-orm/` |
| S12 | Biaya RLS, audit, dan enkripsi per permintaan | `uji-orm/ukur.mjs` |

## Varian yang dijalankan

`nest`, `spring`, dan `spring-heap256` (heap JVM dibatasi 256 MB).

## Gerbang kerentanan

Build gagal bila pemindaian menemukan kerentanan kritis atau tinggi pada paket yang ikut ke server
dan versi perbaikannya sudah ada. Temuan yang sengaja diterima dicatat di `.trivyignore`, dengan alasan
dan tanggal kedaluwarsa. Tambalan yang sedang berlaku:

- `tomcat.version` dan `jackson-bom.version` di `app-spring/pom.xml` (sejak 11 Oktober 2026).
- `overrides.multer` 2.5.0 di `app-nest/package.json` (sejak 25 Oktober 2026, CVE-2026-113872).
  `@nestjs/platform-express` 12.2.0 masih mengunci multer 2.4.0, jadi versi perbaikan hanya bisa
  dipaksa lewat `overrides`. Cabut setelah rilis NestJS memakai multer 2.5.0 atau lebih baru.

Tambalan lewat lockfile tanpa override: body-parser 2.3.0 ke 2.4.0 (CVE-2026-111181), karena
express 5.2.1 meminta `^2.3.0`.

### Image container

- **Base image dikunci ke digest** (`FROM image:tag@sha256:...`) di kedua Dockerfile, sejak 11 November 2026.
  Isi image tidak lagi berubah diam-diam antar-run. Dependabot (`.github/dependabot.yml`) memeriksa digest
  baru setiap Senin dan membuka PR; PR itu menjalankan seluruh uji sebelum boleh di-merge.
- **Gerbang OS, mode peringatan.** Paket sistem operasi di image dipindai dengan aturan yang sama seperti
  gerbang dependency (kritis atau tinggi yang sudah punya perbaikan, dikurangi `.trivyignore`). Bila ada,
  run memberi peringatan dan README menampilkan "peringatan", tetapi job tidak digagalkan. Rincian per CVE
  ada di anotasi `TRIVYOS <varian>` dan artifact `trivy-image-daftar.txt`. Gerbang ini dinaikkan menjadi
  pemblokir setelah beberapa run ditinjau.

### Mesin runner

Setiap varian mencatat model CPU, jumlah inti, RAM, image runner, versi Node, Java, PostgreSQL, dan
digest base image di kunci `lingkungan` pada `hasil/riwayat.jsonl`. Ketiga varian dalam satu run bisa
mendapat mesin yang berbeda; bandingkan kinerja dengan melihat kolom ini lebih dulu.

## Confluence

Hasil yang sama juga ditulis ke halaman Confluence KCSI "Spike NestJS vs Spring Boot - Hasil Uji Harian"
(space SD, di bawah "Pemilihan Backend: Spike NestJS vs Spring Boot"). Langkah ini butuh dua secret repo:
`ATLASSIAN_EMAIL` dan `ATLASSIAN_API_TOKEN`. Tanpa keduanya langkah itu dilewati dan run tetap lulus.

## Jadwal dan cara membaca hasil

Alur berjalan pada setiap push ke `main` atau `spike`, bisa dijalankan manual dari tab **Actions**, dan
berjalan sendiri setiap hari pukul 06.17 WIB setelah file alur ini ada di branch `main`.

Buka satu run di tab **Actions**, lalu lihat bagian **Summary**: tiap varian menulis satu blok JSON hasil.
Rincian per uji ada di anotasi berjudul `UJI`, `UJIS6`, `S4S6`, dan `TRIVY`.

Angka kinerja berasal dari mesin CI yang dipakai bersama. Pakai sebagai urutan besaran dan bandingkan
antar-hari, bukan sebagai angka kapasitas server.
