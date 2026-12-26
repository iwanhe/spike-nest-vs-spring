import { PrismaPg } from '@prisma/adapter-pg';
import prismaPkg from '@prisma/client';

export const { PrismaClient } = prismaPkg;

export const opsiPrisma = (url, koneksi = 5) => ({
  adapter: new PrismaPg({ connectionString: url, max: koneksi }, { schema: 'uji_orm' }),
});

// Decimal dan BigInt Prisma diubah ke string di batas repository, sama seperti hasil TypeORM.
// BigInt yang lolos ke controller membuat JSON.stringify gagal, sehingga respons menjadi 500 (ditemukan di S11).
const baris = (b) => b && { ...b, id: String(b.id), jumlah: b.jumlah.toFixed(6), harga: b.harga.toFixed(2) };
const dokumen = (d) => d && { ...d, nilai: d.nilai.toFixed(6), ...(d.baris && { baris: d.baris.map(baris) }) };

const repo = (tx) => ({
  tambah: (d, rincian = []) => tx.dokumen.create({ data: { ...d, baris: { create: rincian } } }),
  tambahBaris: (b) => tx.dokumenBaris.create({ data: b }),
  semua: async () => (await tx.dokumen.findMany()).map(dokumen),
  semuaBaris: async () => (await tx.dokumenBaris.findMany()).map(baris),
  daftarLengkap: async (batas) => (await tx.dokumen.findMany({
    select: {
      id: true, unit: true, kode: true, nilai: true,
      baris: { select: { id: true, nama: true, jumlah: true, harga: true }, orderBy: { id: 'asc' } },
    },
    orderBy: { kode: 'asc' }, take: batas,
  })).map(dokumen),
  cari: async (id) => dokumen(await tx.dokumen.findUnique({ where: { id } })),
  ubahKode: async (id, kode) => (await tx.dokumen.updateMany({ where: { id }, data: { kode } })).count,
  gantiKunci: (id, kunciTersandi) => tx.dokumen.update({ where: { id }, data: { kunciTersandi } }),
  hapus: async (id) => (await tx.dokumen.deleteMany({ where: { id } })).count,
  catatBaca: (dokumenId, unit, pelaku) => tx.auditBaca.create({ data: { dokumenId, unit, pelaku } }),
  jumlahAudit: () => tx.auditBaca.count(),
  jumlahNilai: async () => (await tx.dokumen.aggregate({ _sum: { nilai: true } }))._sum.nilai.toFixed(6),
  // Hanya untuk uji: SQL di sini konstanta. Di aplikasi pakai $queryRaw (tagged template).
  mentah: (sql, nilai = []) => tx.$queryRawUnsafe(sql, ...nilai),
});

/** Bungkus PrismaClient, baik yang dibuat sendiri maupun PrismaService di NestJS. */
export const dariPrisma = (prisma) => ({
  nama: 'prisma',
  duplikat: (e) => e?.code === 'P2002',
  dalamKonteks: ({ unit }, kerja) =>
    prisma.$transaction(async (tx) => {
      await tx.$queryRaw`select set_config('app.unit', ${unit}, true)`;
      return kerja(repo(tx));
    }, { maxWait: 10_000 }),
  tanpaKonteks: (kerja) => kerja(repo(prisma)),
  tutup: () => prisma.$disconnect(),
});

export const buatPrisma = async (url, { koneksi } = {}) => dariPrisma(new PrismaClient(opsiPrisma(url, koneksi)));
