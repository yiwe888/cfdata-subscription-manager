import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {generateKeyPairSync} from 'node:crypto';
import {signRelease, writeSignedRelease} from '../../deployment/sign-release.mjs';
import {validateManifest} from '../update-check.mjs';

test('offline release signing round-trip and fail-closed validation', async t => {
  const keys = generateKeyPairSync('ed25519');
  const privateKey = keys.privateKey.export({format: 'pem', type: 'pkcs8'});
  const publicKey = keys.publicKey.export({format: 'pem', type: 'spki'});
  const now = Date.now();
  const manifest = {schema: 1, product: 'edgetunnel-manager', channel: 'stable', sequence: 1,
    version: '0.2.0', issuedAt: new Date(now - 1000).toISOString(), expiresAt: new Date(now + 86400000).toISOString(),
    commit: 'a'.repeat(40), dataSchema: 1, changes: ['Fictional test release'],
    images: {'linux/amd64': 'ghcr.io/yiwe888/edgetunnel-manager@sha256:' + 'b'.repeat(64)}};
  const envelope = signRelease(manifest, privateKey, {now});
  assert.equal(validateManifest(envelope, publicKey, {now, arch: 'x64'}).version, '0.2.0');
  assert.throws(() => validateManifest(envelope, publicKey, {now, arch: 'arm64'}));
  for (const changes of [{images: {}}, {images: {'linux/arm/v7': 'bad'}}, {dataSchema: 2},
    {expiresAt: new Date(now - 1).toISOString()}, {images: {'linux/amd64': 'example.invalid/image:latest'}}]) {
    assert.throws(() => signRelease({...manifest, ...changes}, privateKey, {now}));
  }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'etm-release-test-'));
  t.after(() => fs.rm(dir, {recursive: true, force: true}));
  const input = path.join(dir, 'input.json'), keyFile = path.join(dir, 'test.key'), output = path.join(dir, 'signed.json');
  await fs.writeFile(input, JSON.stringify(manifest));
  await fs.writeFile(keyFile, privateKey, {mode: 0o600});
  await writeSignedRelease(input, keyFile, output);
  const before = await fs.readFile(output, 'utf8');
  assert.equal(before.includes('PRIVATE KEY'), false);
  await assert.rejects(writeSignedRelease(input, keyFile, output), {code: 'EEXIST'});
  assert.equal(await fs.readFile(output, 'utf8'), before);
});
