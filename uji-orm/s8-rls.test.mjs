// S8 - Row Level Security: unit A tidak pernah melihat atau mengubah data unit B,
// walaupun kode aplikasi lupa menulis filter.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { LayananDokumen } from './src/dokumen.mjs';
import { PABRIK, URL_APLIKASI, URL_PEMILIK, admin, buatKunci, kodeBaru, siapkanSkema } from './src/uji-bersama.mjs';

const A = { unit: 'unit-a', pelaku: 'budi' };
const B = { unit: 'unit-b', pelaku: 'sari' };

before(siapkanSkema);
after(() => admin.end());

test('akun aplikasi bukan superuser, bukan pemilik tabel, dan tidak punya BYPASSRLS', async () => {
  const { rows: [r] } = await admin.query(`
    select a.rolsuper, a.rolbypassrls, pg_get_userbyid(c.relowner) as pemilik,
           c.relrowsecurity, c.relforcerowsecurity,
           has_schema_privilege('uji_aplikasi', 'uji_orm', 'CREATE') as boleh_ddl
    from pg_roles a, pg_class c
    where a.rolname = 'uji_aplikasi' and c.oid = 'uji_orm.dokumen'::regclass`);
  assert.deepEqual(r, {
    rolsuper: false, rolbypassrls: false, pemilik: 'uji_pemilik',
    relrowsecurity: true, relforcerowsecurity: true, boleh_ddl: false,
  });
});

for (const pabrik of PABRIK) {
  describe(pabrik.name, () => {
    let orm, satuKoneksi, idA, idB;

    before(async () => {
      orm = await pabrik(URL_APLIKASI);
      satuKoneksi = await pabrik(URL_APLIKASI, { koneksi: 1 });
      const layanan = new LayananDokumen(orm, await buatKunci());
      await admin.query('truncate uji_orm.dokumen, uji_orm.audit_baca');
      idA = await layanan.simpan(A, { kode: kodeBaru(), nilai: '1', isi: 'milik A' });
      idB = await layanan.simpan(B, { kode: kodeBaru(), nilai: '2', isi: 'milik B' });
    });
    after(() => Promise.all([orm.tutup(), satuKoneksi.tutup()]));

    test('kontrol: kedua baris memang ada di tabel', async () => {
      assert.equal((await admin.query('select 1 from uji_orm.dokumen')).rowCount, 2);
    });

    test('query tanpa filter hanya mengembalikan baris unit sendiri', async () => {
      const semua = await orm.dalamKonteks(A, (r) => r.semua());
      assert.deepEqual(semua.map((b) => b.id), [idA]);
    });

    test('SQL mentah ikut tersaring', async () => {
      const semua = await orm.dalamKonteks(B, (r) => r.mentah('select id::text from uji_orm.dokumen'));
      assert.deepEqual(semua.map((b) => b.id), [idB]);
    });

    test('ID milik unit lain: tidak ditemukan, tidak terubah, tidak terhapus', async () => {
      await orm.dalamKonteks(A, async (r) => {
        assert.equal(await r.cari(idB), null);
        assert.equal(await r.ubahKode(idB, 'DIBAJAK'), 0);
        assert.equal(await r.hapus(idB), 0);
      });
      const { rows } = await admin.query('select kode from uji_orm.dokumen where id = $1', [idB]);
      assert.notEqual(rows[0].kode, 'DIBAJAK');
    });

    test('menyimpan baris atas nama unit lain ditolak database', async () => {
      const palsu = {
        id: crypto.randomUUID(), unit: 'unit-b', kode: kodeBaru(), nilai: '1',
        isiTersandi: Buffer.from('x'), kunciTersandi: 'v1:x',
      };
      await assert.rejects(orm.dalamKonteks(A, (r) => r.tambah(palsu)), /row-level security/i);
    });

    test('lupa memasang konteks: nol baris, bukan semua baris', async () => {
      assert.deepEqual(await orm.tanpaKonteks((r) => r.semua()), []);
    });

    test('konteks tidak tertinggal di koneksi yang dipakai ulang, termasuk setelah galat', async () => {
      const pid = (r) => r.mentah('select pg_backend_pid() as pid').then(([b]) => b.pid);
      const pertama = await satuKoneksi.dalamKonteks(A, pid);
      assert.equal(await satuKoneksi.tanpaKonteks(pid), pertama); // memang koneksi yang sama
      assert.deepEqual(await satuKoneksi.tanpaKonteks((r) => r.semua()), []);

      await assert.rejects(satuKoneksi.dalamKonteks(A, async () => { throw new Error('sengaja'); }), /sengaja/);
      assert.deepEqual(await satuKoneksi.tanpaKonteks((r) => r.semua()), []);
    });

    test('200 permintaan bersamaan dari dua unit tidak pernah tertukar', async () => {
      await Promise.all(Array.from({ length: 200 }, async (_, i) => {
        const [k, id] = i % 2 ? [A, idA] : [B, idB];
        const hasil = await orm.dalamKonteks(k, (r) => r.semua());
        assert.deepEqual(hasil.map((b) => b.id), [id]);
      }));
    });

    test('nama unit berisi SQL diperlakukan sebagai teks', async () => {
      const jahat = { unit: "unit-a' or '1'='1", pelaku: 'x' };
      assert.deepEqual(await orm.dalamKonteks(jahat, (r) => r.semua()), []);
    });

    test('akun aplikasi tidak bisa mematikan RLS', async () => {
      await assert.rejects(
        orm.tanpaKonteks((r) => r.mentah('alter table uji_orm.dokumen disable row level security')),
        /must be owner/i);
    });

    // Uji pembanding: menunjukkan mengapa aplikasi tidak boleh login sebagai pemilik tabel.
    test('pembanding: tanpa FORCE, pemilik tabel melihat semua unit', async () => {
      const pemilik = await pabrik(URL_PEMILIK);
      try {
        assert.equal((await pemilik.tanpaKonteks((r) => r.semua())).length, 0); // FORCE aktif
        await admin.query('alter table uji_orm.dokumen no force row level security');
        assert.equal((await pemilik.tanpaKonteks((r) => r.semua())).length, 2); // bocor
      } finally {
        await admin.query('alter table uji_orm.dokumen force row level security');
        await pemilik.tutup();
      }
    });
  });
}
