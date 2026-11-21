// Offline maintainer tool. Never generates or publishes a production key.
import fs from 'node:fs/promises';
import {createPrivateKey, createPublicKey, sign} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {validateManifest} from '../src/update-check.mjs';

export function signRelease(manifest, privateKey, {now = Date.now()} = {}) {
  const key = createPrivateKey(privateKey);
  if (key.asymmetricKeyType !== 'ed25519') throw Error('Expected Ed25519 signing key');
  const platforms = Object.keys(manifest.images || {});
  if (!platforms.length || platforms.some(p => !['linux/amd64', 'linux/arm64'].includes(p))) {
    throw Error('Expected explicit supported image platforms');
  }
  if (manifest.dataSchema !== 1) throw Error('Data migration releases are not supported');
  const payload = Buffer.from(JSON.stringify(manifest));
  const envelope = {payload: payload.toString('base64'), signature: sign(null, payload, key).toString('base64')};
  if (Buffer.byteLength(JSON.stringify(envelope)) > 65536) throw Error('Manifest exceeds client limit');
  const publicKey = createPublicKey(key).export({format: 'pem', type: 'spki'});
  for (const platform of platforms) {
    validateManifest(envelope, publicKey, {now, arch: platform === 'linux/amd64' ? 'x64' : 'arm64'});
  }
  return envelope;
}

export async function writeSignedRelease(input, keyFile, output) {
  // Read keys from files, never command-line values or environment dumps.
  const manifest = JSON.parse(await fs.readFile(input, 'utf8'));
  const envelope = signRelease(manifest, await fs.readFile(keyFile));
  // An existing release artifact is immutable; a typo cannot overwrite it.
  await fs.writeFile(output, JSON.stringify(envelope) + '\n', {flag: 'wx', mode: 0o644});
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.length !== 3) {
    process.stderr.write('Usage: node deployment/sign-release.mjs manifest.json private-key-file output.json\n');
    process.exitCode = 1;
  } else {
    try {
      await writeSignedRelease(...args);
      process.stdout.write('Signed manifest created locally. Nothing was published.\n');
    } catch {
      // Do not print private key material, input content or filesystem paths.
      process.stderr.write('Signing failed: check key, manifest, validity dates and non-existing output. Nothing was published.\n');
      process.exitCode = 1;
    }
  }
}
