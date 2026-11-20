import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyArtifact,install} from '../../deployment/install-dependencies.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
test('dependency checksum and architecture fail closed',async()=>{
 const binary=Buffer.alloc(32);binary.writeUInt32BE(0x7f454c46);binary.writeUInt16LE(62,18);
 const entry={name:'fictional',sha256:hash(binary),unpackedSha256:hash(binary),compression:'none'};
 assert.deepEqual(verifyArtifact(binary,entry),binary);
 const arm=Buffer.from(binary);arm.writeUInt16LE(183,18);const armEntry={...entry,platform:'linux/arm64',sha256:hash(arm),unpackedSha256:hash(arm)};assert.deepEqual(verifyArtifact(arm,armEntry),arm);assert.throws(()=>verifyArtifact(arm,{...armEntry,platform:'linux/amd64'}),/architecture/);
 assert.throws(()=>verifyArtifact(Buffer.from('corrupt'),entry),/SHA256/);
 assert.throws(()=>verifyArtifact(binary,{...entry,unpackedSha256:'0'.repeat(64)}),/SHA256/);
 assert.throws(()=>verifyArtifact(binary,{...entry,compression:'unknown'}),/compression/);
 await assert.rejects(install('unused',{platform:'linux',arch:'riscv64'}),/targets/);
});
