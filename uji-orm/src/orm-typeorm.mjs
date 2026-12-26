import 'reflect-metadata';
import { DataSource, EntitySchema } from 'typeorm';

export const Dokumen = new EntitySchema({
  name: 'Dokumen',
  tableName: 'dokumen',
  columns: {
    id: { type: 'uuid', primary: true },
    unit: { type: 'text' },
    kode: { type: 'text' },
    nilai: { type: 'numeric', precision: 20, scale: 6 }, // dibaca sebagai string
    isiTersandi: { name: 'isi_tersandi', type: 'bytea' },
    kunciTersandi: { name: 'kunci_tersandi', type: 'text' },
  },
  relations: { baris: { type: 'one-to-many', target: 'DokumenBaris', inverseSide: 'dokumen' } },
});

export const DokumenBaris = new EntitySchema({
  name: 'DokumenBaris',
  tableName: 'dokumen_baris',
  columns: {
    id: { type: 'bigint', primary: true, generated: 'identity', generatedIdentity: 'ALWAYS' },
    dokumenId: { name: 'dokumen_id', type: 'uuid' },
    unit: { type: 'text' },
    nama: { type: 'text' },
    jumlah: { type: 'numeric', precision: 20, scale: 6 },
    harga: { type: 'numeric', precision: 20, scale: 2 },
  },
  relations: {
    dokumen: {
      type: 'many-to-one', target: 'Dokumen', inverseSide: 'baris',
      joinColumn: [
        { name: 'dokumen_id', referencedColumnName: 'id' },
        { name: 'unit', referencedColumnName: 'unit' },
      ],
    },
  },
});

export const AuditBaca = new EntitySchema({
  name: 'AuditBaca',
  tableName: 'audit_baca',
  columns: {
    id: { type: 'bigint', primary: true, generated: 'identity', generatedIdentity: 'ALWAYS' },
    dokumenId: { name: 'dokumen_id', type: 'uuid' },
    unit: { type: 'text' },
    pelaku: { type: 'text' },
  },
});

export const opsiTypeOrm = (url, koneksi = 5) => ({
  type: 'postgres', url, poolSize: koneksi, schema: 'uji_orm',
  entities: [Dokumen, DokumenBaris, AuditBaca], synchronize: false,
});

const RINGKAS = { id: true, unit: true, kode: true, nilai: true };

const repo = (m) => ({
  tambah: async (d, baris = []) => {
    await m.insert(Dokumen, d);
    if (baris.length) await m.insert(DokumenBaris, baris.map((b) => ({ ...b, dokumenId: d.id, unit: d.unit })));
  },
  tambahBaris: (b) => m.insert(DokumenBaris, b),
  semua: () => m.find(Dokumen),
  semuaBaris: () => m.find(DokumenBaris),
  daftarLengkap: (batas) => m.find(Dokumen, {
    select: { ...RINGKAS, baris: { id: true, nama: true, jumlah: true, harga: true } },
    relations: { baris: true }, order: { kode: 'ASC', baris: { id: 'ASC' } }, take: batas,
  }),
  cari: (id) => m.findOneBy(Dokumen, { id }),
  ubahKode: async (id, kode) => (await m.update(Dokumen, { id }, { kode })).affected,
  gantiKunci: (id, kunciTersandi) => m.update(Dokumen, { id }, { kunciTersandi }),
  hapus: async (id) => (await m.delete(Dokumen, { id })).affected,
  catatBaca: (dokumenId, unit, pelaku) => m.insert(AuditBaca, { dokumenId, unit, pelaku }),
  jumlahAudit: () => m.count(AuditBaca),
  jumlahNilai: async () => (await m.createQueryBuilder(Dokumen, 'd').select('sum(d.nilai)', 'n').getRawOne()).n,
  mentah: (sql, nilai = []) => m.query(sql, nilai),
});

/** Bungkus DataSource, baik yang dibuat sendiri maupun dari @nestjs/typeorm. */
export const dariDataSource = (ds) => ({
  nama: 'typeorm',
  duplikat: (e) => e?.driverError?.code === '23505',
  // set_config(..., true) hanya berlaku sampai transaksi selesai, jadi aman untuk koneksi yang dipakai bergantian.
  dalamKonteks: ({ unit }, kerja) =>
    ds.transaction(async (m) => {
      await m.query(`select set_config('app.unit', $1, true)`, [unit]);
      return kerja(repo(m));
    }),
  tanpaKonteks: (kerja) => kerja(repo(ds.manager)),
  tutup: () => ds.destroy(),
});

export const buatTypeOrm = async (url, { koneksi } = {}) =>
  dariDataSource(await new DataSource(opsiTypeOrm(url, koneksi)).initialize());
