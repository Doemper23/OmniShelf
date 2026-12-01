/// <reference types="node" />
import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { appleClientSecret } from '../scripts/apple-client-secret.mjs';

describe('Apple client secret', () => {
  it('builds an ES256 JWT with the claims Apple expects, signed with the given key', () => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
    const jwt: string = appleClientSecret({ team: 'TEAM123456', key: 'KEY1234567', client: 'com.example.web', privateKey: pem, now: 1_800_000_000 });
    const [h, p, s] = jwt.split('.');
    expect(JSON.parse(Buffer.from(h, 'base64url').toString())).toEqual({ alg: 'ES256', kid: 'KEY1234567' });
    expect(JSON.parse(Buffer.from(p, 'base64url').toString())).toEqual({
      iss: 'TEAM123456', iat: 1_800_000_000, exp: 1_800_000_000 + 15_552_000, aud: 'https://appleid.apple.com', sub: 'com.example.web',
    });
    expect(crypto.verify('sha256', Buffer.from(`${h}.${p}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'))).toBe(true);
  });
});
