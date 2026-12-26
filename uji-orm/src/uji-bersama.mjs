import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { KunciMemori, KunciOpenBao } from './kunci.mjs';
import { buatPrisma } from './orm-prisma.mjs';
import { buatTypeOrm } from './orm-typeorm.mjs';

const ADMIN = process.env.DATABASE_URL ?? 'postgres://spike:spike_dev_only@localhost:5432/spike';

const sebagai = (pengguna, sandi) => {
  const u = new URL(ADMIN);
  u.username = pengguna;
  u.password = sandi;
  return u.href;
};

export const URL_APLIKASI = sebagai('uji_aplikasi', 'aplikasi_dev_only');
export const URL_PEMILIK = sebagai('uji_pemilik', 'pemilik_dev_only');
export const PABRIK = [buatTypeOrm, buatPrisma];

export const admin = new pg.Pool({ connectionString: ADMIN, max: 2 });

// node:test menjalankan tiap berkas di proses sendiri; package.json memakai --test-concurrency=1
// karena semua berkas memakai skema yang sama.
export async function siapkanSkema() {
  await admin.query(await readFile(new URL('../db/01_skema.sql', import.meta.url), 'utf8'));
}

export const kosongkan = () => admin.query('truncate uji_orm.dokumen cascade');

export async function buatKunci() {
  if (!process.env.BAO_ADDR) return new KunciMemori();
  const k = new KunciOpenBao(process.env.BAO_ADDR, process.env.BAO_TOKEN);
  await k.siapkan();
  return k;
}

export const kodeBaru = () => `DOK-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
