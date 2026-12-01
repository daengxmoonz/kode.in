// Windows Hello / Touch ID / fingerprint unlock via a platform passkey with the WebAuthn PRF extension.
// The PRF output (32 secret bytes only the authenticator can produce) derives a key that wraps the vault key.
import { randomBytes, toB64, fromB64 } from './crypto.js';
import * as vault from './vault.js';

export async function helloAvailable() {
  try {
    return !!(window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()));
  } catch {
    return false;
  }
}

async function evaluatePrf(credId, salt) {
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge: randomBytes(32),
      allowCredentials: [{ type: 'public-key', id: credId }],
      userVerification: 'required',
      timeout: 60_000,
      extensions: { prf: { eval: { first: salt } } },
    },
  });
  const first = assertion?.getClientExtensionResults()?.prf?.results?.first;
  if (!first) throw Object.assign(new Error('prf-unsupported'), { code: 'prf-unsupported' });
  return new Uint8Array(first);
}

/** Register a platform passkey and store a PRF wrap of the vault key. Vault must be unlocked. */
export async function enableHello() {
  const salt = randomBytes(32);
  const cred = await navigator.credentials.create({
    publicKey: {
      challenge: randomBytes(32),
      rp: { name: 'kode.in' },
      user: { id: randomBytes(16), name: 'kode.in', displayName: 'kode.in vault' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60_000,
      extensions: { prf: { eval: { first: salt } } },
    },
  });
  const ext = cred.getClientExtensionResults()?.prf;
  if (!ext?.enabled) throw Object.assign(new Error('prf-unsupported'), { code: 'prf-unsupported' });
  const credId = new Uint8Array(cred.rawId);
  const prfOutput = ext.results?.first ? new Uint8Array(ext.results.first) : await evaluatePrf(credId, salt);
  await vault.enablePrf({ credId: toB64(credId), salt: toB64(salt), prfOutput });
}

export async function unlockWithHello() {
  const info = await vault.prfInfo();
  if (!info) throw Object.assign(new Error('no-prf'), { code: 'no-prf' });
  const out = await evaluatePrf(fromB64(info.credId), fromB64(info.salt));
  await vault.unlockWithPrf(out);
}
