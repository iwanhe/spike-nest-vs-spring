// S10 - RLS untuk relasi induk-anak: policy di tabel induk tidak melindungi tabel anak.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { LayananDokumen } from './src/dokumen.mjs';
import { PABRIK, URL_APLIKASI, admin, buatKunci, kodeBaru, kosongkan, siapkanSkema } from './src/uji-bersama.mjs';

const A = { unit: 'unit-a', pelaku: 'budi' };
const B = { unit: 'unit-b', pelaku: 'sari' };
const nama = (daftar) => daftar.map((b) => b.nama).sort();

before(siapkanSkema);
after(() => admin.end());

// Penjaga: tabel baru yang lupa diberi RLS langsung ketahuan.
test('setiap tabel di skema memakai RLS, FORCE, dan minimal satu policy', async () => {
  const { rows } = await admin.query(`
    select c.relname from pg_class c
    where c.relnamespace = 'uji_orm'::regnamespace and c.relkind in ('r', 'p')
      and not (c.relrowsecurity and c.relforcerowsecurity
               and exists (select from pg_policy p where p.polrelid = c.oid))`);
  assert.deepEqual(rows.map((r) => r.relname), []);
});

for (const pabrik of PABRIK) {
  describe(pabrik.name, () => {
    let orm, layanan, idA, idB;

    before(async () => {
      await kosongkan();
      orm = await pabrik(URL_APLIKASI);
      layanan = new LayananDokumen(orm, await buatKunci());
      idA = await layanan.simpan(A, {
        kode: kodeBaru(), nilai: '1', isi: 'A',
        baris: [{ nama: 'A1', jumlah: '0.1', harga: '3.00' }, { nama: 'A2', jumlah: '2', harga: '10.50' }],
      });
      idB = await layanan.simpan(B, {
        kode: kodeBaru(), nilai: '1', isi: 'B', baris: [{ nama: 'B1', jumlah: '1', harga: '1.00' }],
      });
      await layanan.baca(B, idB);
    });
    after(() => orm.tutup());

    test('induk dan anak dimuat bersama, angka tetap string desimal', async () => {
      const [d, ...lain] = await layanan.daftar(A);
      assert.equal(lain.length, 0);
      assert.equal(d.id, idA);
      assert.deepEqual(d.baris.map(({ nama: n, jumlah, harga }) => [n, jumlah, harga]),
        [['A1', '0.100000', '3.00'], ['A2', '2.000000', '10.50']]);
    });

    test('membaca tabel anak langsung hanya memberi baris unit sendiri', async () => {
      assert.deepEqual(nama(await orm.dalamKonteks(A, (r) => r.semuaBaris())), ['A1', 'A2']);
      assert.deepEqual(nama(await orm.dalamKonteks(B, (r) => r.semuaBaris())), ['B1']);
      assert.deepEqual(await orm.tanpaKonteks((r) => r.semuaBaris()), []);
    });

    test('audit pembacaan unit lain juga tidak terlihat', async () => {
      assert.equal(await orm.dalamKonteks(A, (r) => r.jumlahAudit()), 0);
      assert.equal(await orm.dalamKonteks(B, (r) => r.jumlahAudit()), 1);
    });

    test('baris tidak bisa ditempelkan ke dokumen unit lain', async () => {
      const palsu = { dokumenId: idB, nama: 'SUSUPAN', jumlah: '1', harga: '1' };
      // Mengaku unit sendiri: ditolak foreign key gabungan.
      await assert.rejects(orm.dalamKonteks(A, (r) => r.tambahBaris({ ...palsu, unit: 'unit-a' })), /foreign key/i);
      // Mengaku unit lain: ditolak RLS.
      await assert.rejects(orm.dalamKonteks(A, (r) => r.tambahBaris({ ...palsu, unit: 'unit-b' })), /row-level security/i);
      const { rowCount } = await admin.query(`select from uji_orm.dokumen_baris where nama = 'SUSUPAN'`);
      assert.equal(rowCount, 0);
    });

    test('anak gagal disimpan: induk ikut batal', async () => {
      const kode = kodeBaru();
      await assert.rejects(layanan.simpan(A, {
        kode, nilai: '1', isi: 'x',
        baris: [{ nama: 'ok', jumlah: '1', harga: '1' }, { nama: 'salah', jumlah: '-1', harga: '1' }],
      }));
      assert.equal((await admin.query('select from uji_orm.dokumen where kode = $1', [kode])).rowCount, 0);
    });

    // Uji pembanding: kesalahan yang umum, RLS hanya dipasang di tabel induk.
    test('pembanding: tanpa RLS di tabel anak, baris unit lain bocor', async () => {
      try {
        await admin.query('alter table uji_orm.dokumen_baris disable row level security');
        assert.equal((await orm.dalamKonteks(A, (r) => r.semua())).length, 1);              // induk aman
        assert.deepEqual(nama(await orm.dalamKonteks(A, (r) => r.semuaBaris())), ['A1', 'A2', 'B1']); // anak bocor
      } finally {
        await admin.query('alter table uji_orm.dokumen_baris enable row level security');
      }
    });
  });
}
