import 'reflect-metadata';
import { DataSource, EntitySchema } from 'typeorm';

const Dokumen = new EntitySchema({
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
});

const AuditBaca = new EntitySchema({
  name: 'AuditBaca',
  tableName: 'audit_baca',
  columns: {
    id: { type: 'bigint', primary: true, generated: 'identity', generatedIdentity: 'ALWAYS' },
    dokumenId: { name: 'dokumen_id', type: 'uuid' },
    pelaku: { type: 'text' },
  },
});

export async function buatTypeOrm(url, { koneksi = 5 } = {}) {
  const ds = await new DataSource({
    type: 'postgres', url, poolSize: koneksi, schema: 'uji_orm',
    entities: [Dokumen, AuditBaca], synchronize: false,
  }).initialize();

  const repo = (m) => ({
    tambah: (b) => m.insert(Dokumen, b),
    semua: () => m.find(Dokumen),
    cari: (id) => m.findOneBy(Dokumen, { id }),
    ubahKode: async (id, kode) => (await m.update(Dokumen, { id }, { kode })).affected,
    gantiKunci: (id, kunciTersandi) => m.update(Dokumen, { id }, { kunciTersandi }),
    hapus: async (id) => (await m.delete(Dokumen, { id })).affected,
    catatBaca: (dokumenId, pelaku) => m.insert(AuditBaca, { dokumenId, pelaku }),
    jumlahNilai: async () => (await m.createQueryBuilder(Dokumen, 'd').select('sum(d.nilai)', 'n').getRawOne()).n,
    mentah: (sql, nilai = []) => m.query(sql, nilai),
  });

  return {
    nama: 'typeorm',
    // set_config(..., true) hanya berlaku sampai transaksi selesai, jadi aman untuk koneksi yang dipakai bergantian.
    dalamKonteks: ({ unit }, kerja) =>
      ds.transaction(async (m) => {
        await m.query(`select set_config('app.unit', $1, true)`, [unit]);
        return kerja(repo(m));
      }),
    tanpaKonteks: (kerja) => kerja(repo(ds.manager)),
    tutup: () => ds.destroy(),
  };
}
