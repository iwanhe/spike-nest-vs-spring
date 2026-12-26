// S9 - Enkripsi kolom: isi rahasia tidak terbaca dari database, dan setiap pembacaan tercatat.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { LayananDokumen } from './src/dokumen.mjs';
import { PABRIK, URL_APLIKASI, admin, buatKunci, kodeBaru, siapkanSkema } from './src/uji-bersama.mjs';

const A = { unit: 'unit-a', pelaku: 'budi' };
const RAHASIA = 'Komposisi: bahan X 12,5% dan bahan Y 87,5%';

const mentah = async (id) =>
  (await admin.query('select * from uji_orm.dokumen where id = $1', [id])).rows[0];
const jumlahAudit = async (id) =>
  (await admin.query('select 1 from uji_orm.audit_baca where dokumen_id = $1', [id])).rowCount;

before(siapkanSkema);
after(() => admin.end());

for (const pabrik of PABRIK) {
  describe(pabrik.name, () => {
    let orm, kunci, layanan;
    const simpan = (tambahan = {}) =>
      layanan.simpan(A, { kode: kodeBaru(), nilai: '1', isi: RAHASIA, ...tambahan });

    before(async () => {
      await admin.query('truncate uji_orm.dokumen, uji_orm.audit_baca');
      orm = await pabrik(URL_APLIKASI);
      kunci = await buatKunci();
      layanan = new LayananDokumen(orm, kunci);
    });
    after(() => orm.tutup());

    test('isi kembali utuh, tetapi tidak terbaca di database', async () => {
      const id = await simpan();
      assert.equal((await layanan.baca(A, id)).isi, RAHASIA);
      const { rows: [r] } = await admin.query(
        `select position(convert_to('bahan X', 'UTF8') in isi_tersandi) as di_isi,
                d::text like '%bahan X%' as di_baris from uji_orm.dokumen d where id = $1`, [id]);
      assert.deepEqual(r, { di_isi: 0, di_baris: false });
    });

    test('isi yang sama menghasilkan ciphertext berbeda', async () => {
      const [x, y] = [await mentah(await simpan()), await mentah(await simpan())];
      assert.notDeepEqual(x.isi_tersandi, y.isi_tersandi);
      assert.notEqual(x.kunci_tersandi, y.kunci_tersandi);
    });

    test('ciphertext yang diubah satu bit ditolak', async () => {
      const id = await simpan();
      const { isi_tersandi: isi } = await mentah(id);
      isi[isi.length - 1] ^= 1;
      await admin.query('update uji_orm.dokumen set isi_tersandi = $2 where id = $1', [id, isi]);
      await assert.rejects(layanan.baca(A, id), /authenticate/i);
    });

    test('ciphertext dan kunci yang dipindah ke baris lain ditolak', async () => {
      const [asal, tujuan] = [await simpan(), await simpan({ isi: 'lain' })];
      await admin.query(
        `update uji_orm.dokumen t set isi_tersandi = a.isi_tersandi, kunci_tersandi = a.kunci_tersandi
         from uji_orm.dokumen a where a.id = $1 and t.id = $2`, [asal, tujuan]);
      await assert.rejects(layanan.baca(A, tujuan), /authenticate/i);
    });

    test('ganti kunci induk: data lama tetap terbaca dan isi tidak dienkripsi ulang', async () => {
      const id = await simpan();
      const lama = await mentah(id);
      await kunci.putar();
      assert.equal((await layanan.baca(A, id)).isi, RAHASIA);

      await layanan.bungkusUlang(A, id);
      const baru = await mentah(id);
      const versi = (b) => Number(/^v(\d+):/.exec(b.kunci_tersandi)[1]);
      assert.equal(versi(baru), versi(lama) + 1);
      assert.deepEqual(baru.isi_tersandi, lama.isi_tersandi);
      assert.equal((await layanan.baca(A, id)).isi, RAHASIA);
    });

    test('setiap pembacaan tercatat; dokumen unit lain tidak terbaca', async () => {
      const id = await simpan();
      await layanan.baca(A, id);
      await layanan.baca(A, id);
      assert.equal(await layanan.baca({ unit: 'unit-b', pelaku: 'sari' }, id), null);
      assert.equal(await jumlahAudit(id), 2);
    });

    test('bila audit gagal ditulis, isi tidak diberikan', async () => {
      const id = await simpan();
      await assert.rejects(layanan.baca({ ...A, pelaku: '' }, id)); // melanggar CHECK di audit_baca
      assert.equal(await jumlahAudit(id), 0);
    });

    test('akun aplikasi tidak bisa mengubah atau menghapus audit', async () => {
      for (const sql of ['delete from uji_orm.audit_baca', `update uji_orm.audit_baca set pelaku = 'x'`]) {
        await assert.rejects(orm.tanpaKonteks((r) => r.mentah(sql)), /permission denied/i);
      }
    });

    test('angka desimal tidak berubah: simpan, baca, dan jumlah', async () => {
      await admin.query('truncate uji_orm.dokumen, uji_orm.audit_baca');
      const besar = await simpan({ nilai: '12345678901234.123456' });
      await simpan({ nilai: '0.1' });
      await simpan({ nilai: '0.2' });
      assert.equal((await layanan.baca(A, besar)).nilai, '12345678901234.123456');
      assert.equal(await orm.dalamKonteks(A, (r) => r.jumlahNilai()), '12345678901234.423456');
    });
  });
}
