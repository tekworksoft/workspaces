import { Inject, Injectable } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose';
import { ENV, type Env } from '../config/env.js';
import type { AuthUser } from './auth-user.js';

/** Verifies Supabase access tokens (asymmetric JWKS keys, or the legacy shared secret). */
@Injectable()
export class TokenVerifier {
  private readonly issuer: string;
  private readonly key: Uint8Array | JWTVerifyGetKey;

  constructor(@Inject(ENV) env: Env) {
    const base = env.SUPABASE_URL.replace(/\/$/, '');
    this.issuer = `${base}/auth/v1`;
    this.key = env.SUPABASE_JWT_SECRET
      ? new TextEncoder().encode(env.SUPABASE_JWT_SECRET)
      : createRemoteJWKSet(new URL(`${this.issuer}/.well-known/jwks.json`), {
          cooldownDuration: 30_000,
        });
  }

  async verify(token: string): Promise<AuthUser> {
    const options = { issuer: this.issuer, audience: 'authenticated', clockTolerance: 5 };
    const { payload } =
      this.key instanceof Uint8Array
        ? await jwtVerify(token, this.key, { ...options, algorithms: ['HS256'] })
        : await jwtVerify(token, this.key, { ...options, algorithms: ['RS256', 'ES256'] });
    return toAuthUser(payload);
  }
}

export function toAuthUser(payload: JWTPayload): AuthUser {
  const sub = payload.sub;
  if (!sub || !/^[0-9a-f-]{36}$/i.test(sub) || payload.role !== 'authenticated') {
    throw new Error('Token is not a user access token');
  }
  return {
    id: sub,
    email: typeof payload.email === 'string' ? payload.email.toLowerCase() : '',
    aal: payload.aal === 'aal2' ? 'aal2' : 'aal1',
    sessionId: typeof payload.session_id === 'string' ? payload.session_id : null,
    claims: payload,
  };
}
