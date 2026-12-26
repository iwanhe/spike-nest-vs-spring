// S12 - Biaya RLS, audit, dan enkripsi per ORM. Bukan uji lulus/gagal; angkanya untuk dibandingkan satu sama lain.
// Pemakaian: npm run ukur   (DETIK=3 PUTARAN=3 PARALEL=10 DOKUMEN=20000; tambah BAO_ADDR dan BAO_TOKEN untuk OpenBao)
import { randomBytes, randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { LayananDokumen } from './src/dokumen.mjs';
import { KunciMemori, KunciOpenBao, sandikan } from './src/kunci.mjs';
import { PABRIK, URL_APLIKASI, admin, siapkanSkema } from './src/uji-bersama.mjs';

const angka = (nama, bawaan) => Number(process.env[nama] ?? bawaan);
const DETIK = angka('DETIK', 3), PUTARAN = angka('PUTARAN', 3), PARALEL = angka('PARALEL', 10), DOKUMEN = angka('DOKUMEN', 20_000);
const UNIT = 20;
const unitKe = (i) => `unit-${i % UNIT}`;

const memori = new KunciMemori();
const bao = process.env.BAO_ADDR && new KunciOpenBao(process.env.BAO_ADDR, process.env.BAO_TOKEN);
await bao?.siapkan();

// Data uji: DOKUMEN dokumen dengan 3 baris. 200 dokumen pertama per penyedia kunci dipakai untuk uji baca isi.
async function isiData() {
  await siapkanSkema();
  const buat = async (n, kunci, awalan) => {
    const daftar = [];
    for (let i = 0; i < n; i++) {
      const id = randomUUID(), unit = unitKe(i), kunciData = randomBytes(32);
      daftar.push({
        id, unit, kode: `${awalan}-${String(i).padStart(7, '0')}`,
        isi: sandikan(kunciData, Buffer.from('x'.repeat(500)), `dokumen|${unit}|${id}|isi`),
        kunci: await kunci.bungkus(kunciData),
      });
    }
    const kolom = (k) => daftar.map((d) => d[k]);
    await admin.query(`insert into uji_orm.dokumen (id, unit, kode, nilai, isi_tersandi, kunci_tersandi)
      select a, b, c, 1.5, d, e from unnest($1::uuid[], $2::text[], $3::text[], $4::bytea[], $5::text[]) as t(a, b, c, d, e)`,
    [kolom('id'), kolom('unit'), kolom('kode'), kolom('isi'), kolom('kunci')]);
    return daftar;
  };
  const utama = await buat(DOKUMEN, memori, 'M');
  const denganBao = bao ? await buat(200, bao, 'B') : [];
  await admin.query(`insert into uji_orm.dokumen_baris (dokumen_id, unit, nama, jumlah, harga)
    select id, unit, 'baris ' || n, n, 10 from uji_orm.dokumen, generate_series(1, 3) n`);
  await admin.query('vacuum analyze uji_orm.dokumen');
  await admin.query('vacuum analyze uji_orm.dokumen_baris');
  return { utama, denganBao };
}

async function jalankan(kerja, detik) {
  const lama = [];
  const batas = performance.now() + detik * 1000;
  await Promise.all(Array.from({ length: PARALEL }, async () => {
    while (performance.now() < batas) {
      const t = performance.now();
      await kerja();
      lama.push(performance.now() - t);
    }
  }));
  return lama;
}

const { utama, denganBao } = await isiData();
const acak = (d) => d[Math.floor(Math.random() * d.length)];

const skenario = [];
for (const pabrik of PABRIK) {
  const app = await pabrik(URL_APLIKASI, { koneksi: PARALEL });
  // Pembanding tanpa RLS: akun admin melewati RLS, tanpa transaksi dan tanpa konteks.
  const tanpaRls = await pabrik(process.env.DATABASE_URL ?? 'postgres://spike:spike_dev_only@localhost:5432/spike', { koneksi: PARALEL });
  const layanan = new LayananDokumen(app, memori);
  const layananBao = bao && new LayananDokumen(app, bao);
  const k = (d) => ({ unit: d.unit, pelaku: 'uji' });
  const tambah = (nama, kerja) => skenario.push({ orm: app.nama, nama, kerja, lama: [], putaran: [] });

  tambah('1 dokumen, tanpa RLS', () => tanpaRls.tanpaKonteks((r) => r.cari(acak(utama).id)));
  tambah('1 dokumen, RLS', () => { const d = acak(utama); return app.dalamKonteks(k(d), (r) => r.cari(d.id)); });
  tambah('1 dokumen, RLS + audit + buka isi (memori)', () => { const d = acak(utama); return layanan.baca(k(d), d.id); });
  if (bao) tambah('1 dokumen, RLS + audit + buka isi (OpenBao)', () => { const d = acak(denganBao); return layananBao.baca(k(d), d.id); });
  tambah('50 dokumen + baris, RLS', () => layanan.daftar(k(acak(utama))));
  skenario.push({ tutup: () => Promise.all([app.tutup(), tanpaRls.tutup()]) });
}

const daftar = skenario.filter((s) => s.kerja);
for (const s of daftar) await jalankan(s.kerja, 1); // pemanasan
for (let p = 0; p < PUTARAN; p++) {
  // Urutan dibalik di putaran genap supaya tidak ada kandidat yang selalu jalan belakangan.
  for (const s of p % 2 ? [...daftar].reverse() : daftar) {
    const lama = await jalankan(s.kerja, DETIK);
    s.lama.push(...lama);
    s.putaran.push(lama.length / DETIK);
  }
}

const persen = (d, p) => d[Math.min(d.length - 1, Math.floor(d.length * p))];
const hasil = daftar.map(({ orm, nama, lama, putaran }) => {
  lama.sort((a, b) => a - b);
  return {
    orm, skenario: nama, median_ms: +persen(lama, 0.5).toFixed(2), p95_ms: +persen(lama, 0.95).toFixed(2),
    per_detik: Math.round(putaran.reduce((a, b) => a + b) / putaran.length),
    rentang: `${Math.round(Math.min(...putaran))}-${Math.round(Math.max(...putaran))}`,
  };
});
console.log(`PARALEL=${PARALEL} DETIK=${DETIK} PUTARAN=${PUTARAN} DOKUMEN=${DOKUMEN} node ${process.version}`);
console.log('\n| Skenario | ORM | Median (ms) | p95 (ms) | Per detik | Rentang antar-putaran |\n|---|---|---|---|---|---|');
for (const h of hasil.toSorted((a, b) => a.skenario.localeCompare(b.skenario)))
  console.log(`| ${h.skenario} | ${h.orm} | ${h.median_ms} | ${h.p95_ms} | ${h.per_detik} | ${h.rentang} |`);

const rencana = await admin.query(`explain (analyze, costs off) select * from uji_orm.dokumen where unit = 'unit-3' order by kode limit 50`);
console.log('\nRencana daftar per unit:', rencana.rows.map((r) => r['QUERY PLAN'].trim()).join(' / '));
if (process.env.KELUARAN) await writeFile(process.env.KELUARAN, JSON.stringify(hasil, null, 2));

for (const s of skenario) await s.tutup?.();
await admin.end();
