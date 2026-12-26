// Aturan bersama untuk kedua ORM: enkripsi amplop dan audit pembacaan.
// `repo` disediakan adapter ORM; semua method-nya berjalan di transaksi yang sudah punya konteks unit.
import { randomBytes, randomUUID } from 'node:crypto';
import { bukaSandi, sandikan } from './kunci.mjs';

const terikat = (unit, id) => `dokumen|${unit}|${id}|isi`;

export class LayananDokumen {
  constructor(orm, kunci) {
    Object.assign(this, { orm, kunci });
  }

  /**
   * @param {{ unit: string, pelaku: string }} konteks
   * @param {{ kode: string, nilai: string, isi: string, baris?: { nama: string, jumlah: string, harga: string }[] }} data
   */
  async simpan({ unit, pelaku }, { kode, nilai, isi, baris = [] }) {
    const id = randomUUID();
    const kunciData = randomBytes(32); // satu kunci data per baris
    const dokumen = {
      id, unit, kode, nilai,
      isiTersandi: sandikan(kunciData, Buffer.from(isi, 'utf8'), terikat(unit, id)),
      kunciTersandi: await this.kunci.bungkus(kunciData),
    };
    await this.orm.dalamKonteks({ unit, pelaku }, (repo) => repo.tambah(dokumen, baris));
    return id;
  }

  /** Audit ditulis di transaksi yang sama. Bila audit gagal, isi tidak pernah dibuka. */
  async baca({ unit, pelaku }, id) {
    const baris = await this.orm.dalamKonteks({ unit, pelaku }, async (repo) => {
      const b = await repo.cari(id);
      if (b) await repo.catatBaca(id, unit, pelaku);
      return b;
    });
    if (!baris) return null;
    const kunciData = await this.kunci.buka(baris.kunciTersandi);
    const isi = bukaSandi(kunciData, baris.isiTersandi, terikat(baris.unit, baris.id)).toString('utf8');
    return { id: baris.id, unit: baris.unit, kode: baris.kode, nilai: baris.nilai, isi };
  }

  daftar(konteks, batas = 50) {
    return this.orm.dalamKonteks(konteks, (repo) => repo.daftarLengkap(batas));
  }

  /** Ganti kunci induk: hanya bungkus kunci data yang berubah, isi tidak dienkripsi ulang. */
  async bungkusUlang(konteks, id) {
    const lama = await this.orm.dalamKonteks(konteks, (repo) => repo.cari(id));
    const kunciTersandi = await this.kunci.bungkusUlang(lama.kunciTersandi);
    await this.orm.dalamKonteks(konteks, (repo) => repo.gantiKunci(id, kunciTersandi));
  }
}
