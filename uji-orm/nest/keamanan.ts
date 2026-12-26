// Unit dan pelaku hanya berasal dari token yang sudah diverifikasi, tidak pernah dari body, query, atau header lain.
import { createParamDecorator, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { jwtVerify } from 'jose';
import type { CryptoKey, JWTPayload } from 'jose';

export const KUNCI_TOKEN = Symbol('KUNCI_TOKEN');

export interface Konteks {
  readonly unit: string;
  readonly pelaku: string;
}

type Permintaan = Request & { konteks?: Konteks };

@Injectable()
export class PenjagaToken implements CanActivate {
  constructor(@Inject(KUNCI_TOKEN) private readonly kunci: CryptoKey) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Permintaan>();
    const [jenis, token] = (req.header('authorization') ?? '').split(' ');
    if (jenis !== 'Bearer' || !token) throw new UnauthorizedException('Token wajib disertakan');

    let klaim: JWTPayload;
    try {
      ({ payload: klaim } = await jwtVerify(token, this.kunci, {
        issuer: 'uji-orm', audience: 'uji-orm', algorithms: ['RS256'],
      }));
    } catch {
      throw new UnauthorizedException('Token tidak sah');
    }
    if (typeof klaim.unit !== 'string' || !klaim.unit || !klaim.sub) {
      throw new ForbiddenException('Token tidak memuat unit');
    }
    req.konteks = { unit: klaim.unit, pelaku: klaim.sub };
    return true;
  }
}

export const KonteksPengguna = createParamDecorator((_: unknown, ctx: ExecutionContext): Konteks => {
  const { konteks } = ctx.switchToHttp().getRequest<Permintaan>();
  if (!konteks) throw new UnauthorizedException();
  return konteks;
});
