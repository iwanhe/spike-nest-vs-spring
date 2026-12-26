// S11 - Integrasi NestJS: token -> guard -> controller -> layanan -> ORM -> RLS, lewat HTTP sungguhan.
import 'reflect-metadata';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { NestFactory } from '@nestjs/core';
import { generateKeyPair, SignJWT } from 'jose';
import { AppModule } from './dist/nest/app.module.js';
import { URL_APLIKASI, admin, buatKunci, kodeBaru, kosongkan, siapkanSkema } from './src/uji-bersama.mjs';

const { publicKey, privateKey } = await generateKeyPair('RS256');
const asing = await generateKeyPair('RS256');
const buatToken = (klaim, sub = 'budi', kunci = privateKey) =>
  new SignJWT(klaim).setProtectedHeader({ alg: 'RS256' }).setSubject(sub)
    .setIssuer('uji-orm').setAudience('uji-orm').setExpirationTime('5m').sign(kunci);

const A = await buatToken({ unit: 'unit-a' });
const B = await buatToken({ unit: 'unit-b' }, 'sari');
const isian = (tambahan = {}) => ({
  kode: kodeBaru(), nilai: '12.5', isi: 'rahasia',
  baris: [{ nama: 'x', jumlah: '1.5', harga: '2.00' }], ...tambahan,
});

before(siapkanSkema);
after(() => admin.end());

for (const orm of ['typeorm', 'prisma']) {
  describe(orm, () => {
    let app, alamat;
    const panggil = async (jalur, token, body, header = {}) => {
      const res = await fetch(`${alamat}${jalur}`, {
        method: body ? 'POST' : 'GET',
        headers: { ...(token && { authorization: `Bearer ${token}` }), 'content-type': 'application/json', ...header },
        body: body && JSON.stringify(body),
      });
      return { status: res.status, isi: await res.json() };
    };

    before(async () => {
      await kosongkan();
      app = await NestFactory.create(
        AppModule.buat({ orm, url: `${URL_APLIKASI}?application_name=s11-${orm}`, kunciInduk: await buatKunci(), kunciToken: publicKey }),
        { logger: false });
      await app.listen(0, '127.0.0.1');
      alamat = await app.getUrl();
    });
    after(() => app.close());

    test('tanpa token, token palsu, dan token tanpa unit ditolak', async () => {
      assert.equal((await panggil('/dokumen')).status, 401);
      assert.equal((await panggil('/dokumen', await buatToken({ unit: 'unit-a' }, 'x', asing.privateKey))).status, 401);
      assert.equal((await panggil('/dokumen', await buatToken({}))).status, 403);
    });

    test('simpan, daftar, dan baca hanya untuk unit di token', async () => {
      const { status, isi: { id } } = await panggil('/dokumen', A, isian());
      assert.equal(status, 201);

      const daftarA = (await panggil('/dokumen', A)).isi;
      assert.deepEqual(daftarA.map((d) => d.id), [id]);
      assert.equal(daftarA[0].baris[0].jumlah, '1.500000');
      assert.deepEqual((await panggil('/dokumen', B)).isi, []);

      assert.equal((await panggil(`/dokumen/${id}`, A)).isi.isi, 'rahasia');
      assert.equal((await panggil(`/dokumen/${id}`, B)).status, 404);

      const { rows } = await admin.query('select unit, pelaku from uji_orm.audit_baca where dokumen_id = $1', [id]);
      assert.deepEqual(rows, [{ unit: 'unit-a', pelaku: 'budi' }]);
    });

    test('daftar tidak memuat isi rahasia maupun ciphertext', async () => {
      const [d] = (await panggil('/dokumen', A)).isi;
      assert.deepEqual(Object.keys(d).sort(), ['baris', 'id', 'kode', 'nilai', 'unit']);
    });

    test('klien tidak bisa memilih unit sendiri', async () => {
      assert.equal((await panggil('/dokumen', A, isian({ unit: 'unit-b' }))).status, 400);
      await panggil('/dokumen?unit=unit-b', A, isian(), { 'x-unit': 'unit-b' });
      assert.equal((await admin.query(`select from uji_orm.dokumen where unit = 'unit-b'`)).rowCount, 0);
    });

    test('kode ganda menjadi 409; galat database tidak bocor ke klien', async () => {
      const data = isian();
      await panggil('/dokumen', A, data);
      const ganda = await panggil('/dokumen', A, data);
      assert.equal(ganda.status, 409);
      const galat = await panggil('/dokumen', A, isian({ baris: [{ nama: 'x', jumlah: '0', harga: '1' }] })); // melanggar CHECK
      assert.equal(galat.status, 500);
      assert.doesNotMatch(JSON.stringify([ganda, galat]), /constraint|dokumen_baris|prisma|insert/i);
    });

    test('kode yang sama boleh dipakai unit lain', async () => {
      const data = isian();
      assert.equal((await panggil('/dokumen', A, data)).status, 201);
      assert.equal((await panggil('/dokumen', B, data)).status, 201);
    });

    test('100 permintaan HTTP bersamaan dari dua unit tidak tertukar', async () => {
      const hasil = await Promise.all(Array.from({ length: 100 }, (_, i) => panggil('/dokumen', i % 2 ? A : B)));
      hasil.forEach(({ status, isi }, i) => {
        assert.equal(status, 200);
        assert.ok(isi.length > 0);
        assert.deepEqual([...new Set(isi.map((d) => d.unit))], [i % 2 ? 'unit-a' : 'unit-b']);
      });
    });

    test('app.close() menutup semua koneksi database', async () => {
      const koneksi = async () => (await admin.query(
        `select from pg_stat_activity where usename = 'uji_aplikasi'`)).rowCount;
      assert.ok(await koneksi() > 0);
      await app.close();
      for (let i = 0; i < 20 && await koneksi() > 0; i++) await new Promise((r) => setTimeout(r, 100));
      assert.equal(await koneksi(), 0);
    });
  });
}
