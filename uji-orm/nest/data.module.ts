// Satu token ORM untuk kedua kandidat, supaya controller dan layanan tidak tahu ORM mana yang dipakai.
import { Injectable, Module } from '@nestjs/common';
import type { DynamicModule, OnModuleDestroy } from '@nestjs/common';
import { getDataSourceToken, TypeOrmModule } from '@nestjs/typeorm';
import type { DataSourceOptions } from 'typeorm';

import { dariPrisma, opsiPrisma, PrismaClient } from '../src/orm-prisma.mjs';
import { dariDataSource, opsiTypeOrm } from '../src/orm-typeorm.mjs';

export const ORM = Symbol('ORM');
export type NamaOrm = 'typeorm' | 'prisma';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(url: string) {
    super(opsiPrisma(url));
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}

@Module({})
export class DataModule {
  static untuk(orm: NamaOrm, url: string): DynamicModule {
    if (orm === 'typeorm') {
      return {
        module: DataModule,
        imports: [TypeOrmModule.forRoot(opsiTypeOrm(url) as DataSourceOptions)],
        providers: [{ provide: ORM, inject: [getDataSourceToken()], useFactory: dariDataSource }],
        exports: [ORM],
      };
    }
    // PrismaService tidak diekspor: satu-satunya jalan ke database adalah ORM.dalamKonteks.
    return {
      module: DataModule,
      providers: [
        { provide: PrismaService, useFactory: () => new PrismaService(url) },
        { provide: ORM, inject: [PrismaService], useFactory: dariPrisma },
      ],
      exports: [ORM],
    };
  }
}
