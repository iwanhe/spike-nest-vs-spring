import { Body, ConflictException, Controller, Get, Inject, NotFoundException, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { z } from 'zod';

import { LayananDokumen } from '../src/dokumen.mjs';
import { ORM } from './data.module.js';
import { KonteksPengguna } from './keamanan.js';
import type { Konteks } from './keamanan.js';

const desimal = (pecahan: number) => z.string().regex(new RegExp(`^\\d{1,14}(\\.\\d{1,${String(pecahan)}})?$`));

// strictObject: field `unit` dari klien ditolak, bukan diabaikan.
const skemaBaru = z.strictObject({
  kode: z.string().min(3).max(60),
  nilai: desimal(6),
  isi: z.string().min(1).max(10_000),
  baris: z.array(z.strictObject({
    nama: z.string().min(1).max(100), jumlah: desimal(6), harga: desimal(2),
  })).max(100).default([]),
});

@Controller('dokumen')
export class DokumenController {
  constructor(
    private readonly layanan: LayananDokumen,
    @Inject(ORM) private readonly orm: { duplikat(galat: unknown): boolean },
  ) {}

  @Get()
  daftar(@KonteksPengguna() konteks: Konteks): Promise<unknown> {
    return this.layanan.daftar(konteks);
  }

  @Get(':id')
  async baca(@KonteksPengguna() konteks: Konteks, @Param('id', ParseUUIDPipe) id: string): Promise<unknown> {
    const hasil = await this.layanan.baca(konteks, id);
    if (!hasil) throw new NotFoundException('Dokumen tidak ditemukan');
    return hasil;
  }

  @Post()
  async simpan(
    @KonteksPengguna() konteks: Konteks,
    @Body({ schema: skemaBaru }) data: z.infer<typeof skemaBaru>,
  ): Promise<{ id: string }> {
    try {
      return { id: await this.layanan.simpan(konteks, data) };
    } catch (galat) {
      if (this.orm.duplikat(galat)) throw new ConflictException('Kode sudah dipakai');
      throw galat;
    }
  }
}
