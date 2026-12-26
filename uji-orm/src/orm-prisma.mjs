import { PrismaPg } from '@prisma/adapter-pg';
import prismaPkg from '@prisma/client';

const { PrismaClient } = prismaPkg;

export async function buatPrisma(url, { koneksi = 5 } = {}) {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url, max: koneksi }, { schema: 'uji_orm' }),
  });

  // Decimal Prisma diubah ke string di batas repository, sama seperti hasil TypeORM.
  const baris = (b) => b && { ...b, nilai: b.nilai.toFixed(6) };

  const repo = (tx) => ({
    tambah: (b) => tx.dokumen.create({ data: b }),
    semua: async () => (await tx.dokumen.findMany()).map(baris),
    cari: async (id) => baris(await tx.dokumen.findUnique({ where: { id } })),
    ubahKode: async (id, kode) => (await tx.dokumen.updateMany({ where: { id }, data: { kode } })).count,
    gantiKunci: (id, kunciTersandi) => tx.dokumen.update({ where: { id }, data: { kunciTersandi } }),
    hapus: async (id) => (await tx.dokumen.deleteMany({ where: { id } })).count,
    catatBaca: (dokumenId, pelaku) => tx.auditBaca.create({ data: { dokumenId, pelaku } }),
    jumlahNilai: async () => (await tx.dokumen.aggregate({ _sum: { nilai: true } }))._sum.nilai.toFixed(6),
    // Hanya untuk uji: SQL di sini konstanta. Di aplikasi pakai $queryRaw (tagged template).
    mentah: (sql, nilai = []) => tx.$queryRawUnsafe(sql, ...nilai),
  });

  return {
    nama: 'prisma',
    dalamKonteks: ({ unit }, kerja) =>
      prisma.$transaction(async (tx) => {
        await tx.$queryRaw`select set_config('app.unit', ${unit}, true)`;
        return kerja(repo(tx));
      }, { maxWait: 10_000 }),
    tanpaKonteks: (kerja) => kerja(repo(prisma)),
    tutup: () => prisma.$disconnect(),
  };
}
