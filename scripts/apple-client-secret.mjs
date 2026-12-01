// Generates the "client secret" (a signed JWT) that Supabase needs for Sign in with Apple on the web.
// Apple limits its lifetime to 6 months, so re-run this and paste the result into Supabase before it expires.
//
// Usage:
//   node scripts/apple-client-secret.mjs --team ABCDE12345 --key KEYID12345 --client com.example.omnishelf.web --p8 ./AuthKey_KEYID12345.p8
//
//   --team    Apple Developer Team ID
//   --key     Key ID of the "Sign in with Apple" key (.p8)
//   --client  the Services ID (the web "client id"), not the app's bundle id
//   --p8      path to the downloaded private key file (keep it out of git)
import crypto from 'node:crypto';
import fs from 'node:fs';

export function appleClientSecret({ team, key, client, privateKey, now = Math.floor(Date.now() / 1000), lifetime = 60 * 60 * 24 * 180 }) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const data = `${b64({ alg: 'ES256', kid: key })}.${b64({ iss: team, iat: now, exp: now + lifetime, aud: 'https://appleid.apple.com', sub: client })}`;
  const signature = crypto.sign('sha256', Buffer.from(data), { key: privateKey, dsaEncoding: 'ieee-p1363' });
  return `${data}.${signature.toString('base64url')}`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (n) => {
    const i = process.argv.indexOf(`--${n}`);
    return i > -1 ? process.argv[i + 1] : undefined;
  };
  const [team, key, client, p8] = ['team', 'key', 'client', 'p8'].map(arg);
  if (!team || !key || !client || !p8) {
    console.error('Usage: node scripts/apple-client-secret.mjs --team <TEAM_ID> --key <KEY_ID> --client <SERVICES_ID> --p8 <AuthKey.p8>');
    process.exit(1);
  }
  const secret = appleClientSecret({ team, key, client, privateKey: fs.readFileSync(p8, 'utf8') });
  console.log(secret);
  console.error(`\nValid for 180 days (until ${new Date(Date.now() + 180 * 864e5).toISOString().slice(0, 10)}). Paste it into Supabase → Authentication → Providers → Apple → Secret Key.`);
}
