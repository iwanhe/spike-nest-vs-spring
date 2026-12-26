import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import type { DynamicModule } from '@nestjs/common';
import { APP_GUARD, APP_PIPE } from '@nestjs/core';
import type { CryptoKey } from 'jose';

import { LayananDokumen } from '../src/dokumen.mjs';
import { DataModule, ORM } from './data.module.js';
import type { NamaOrm } from './data.module.js';
import { DokumenController } from './dokumen.controller.js';
import { KUNCI_TOKEN, PenjagaToken } from './keamanan.js';

const KUNCI_INDUK = Symbol('KUNCI_INDUK');

@Module({})
export class AppModule {
  static buat(opsi: { orm: NamaOrm; url: string; kunciInduk: unknown; kunciToken: CryptoKey }): DynamicModule {
    return {
      module: AppModule,
      imports: [DataModule.untuk(opsi.orm, opsi.url)],
      controllers: [DokumenController],
      providers: [
        { provide: KUNCI_TOKEN, useValue: opsi.kunciToken },
        { provide: KUNCI_INDUK, useValue: opsi.kunciInduk },
        {
          provide: LayananDokumen,
          inject: [ORM, KUNCI_INDUK],
          useFactory: (orm: unknown, kunci: unknown) => new LayananDokumen(orm, kunci),
        },
        { provide: APP_GUARD, useClass: PenjagaToken },
        { provide: APP_PIPE, useValue: new StandardSchemaValidationPipe() },
      ],
    };
  }
}
