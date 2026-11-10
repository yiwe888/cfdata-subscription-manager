import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyArtifact,install} from '../../deployment/install-dependencies.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
test('dependency checksum and architecture fail closed',async()=>{
 const binary=Buffer.alloc(32);binary.writeUInt32BE(0x7f454c46);binary.writeUInt16LE(62,18);
 const entry={name:'fictional',sha256:hash(binary),unpackedSha256:hash(binary),compression:'none'};
 assert.deepEqual(verifyArtifact(binary,entry),binary);
 assert.throws(()=>verifyArtifact(Buffer.from('corrupt'),entry),/SHA256/);
 assert.throws(()=>verifyArtifact(binary,{...entry,unpackedSha256:'0'.repeat(64)}),/SHA256/);
 assert.throws(()=>verifyArtifact(binary,{...entry,compression:'unknown'}),/compression/);
 await assert.rejects(install('unused',{platform:'linux',arch:'arm64'}),/AMD64/);
});
