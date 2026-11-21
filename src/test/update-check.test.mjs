import test from 'node:test';import assert from 'node:assert/strict';import {generateKeyPairSync,sign} from 'node:crypto';
import {validateManifest,createUpdateChecker} from '../update-check.mjs';
const {privateKey,publicKey}=generateKeyPairSync('ed25519'),pem=publicKey.export({format:'pem',type:'spki'});
const now=Date.parse('2026-11-20T00:00:00Z');
const manifest={schema:1,product:'edgetunnel-manager',channel:'stable',sequence:1,version:'0.1.0',issuedAt:'2026-11-19T00:00:00Z',expiresAt:'2026-11-25T00:00:00Z',commit:'a'.repeat(40),dataSchema:1,changes:['Fictional isolated release'],images:{'linux/amd64':'ghcr.io/yiwe888/edgetunnel-manager@sha256:'+'b'.repeat(64),'linux/arm64':'ghcr.io/yiwe888/edgetunnel-manager@sha256:'+'c'.repeat(64)}};
const signed=(m=manifest)=>{const b=Buffer.from(JSON.stringify(m));return {payload:b.toString('base64'),signature:sign(null,b,privateKey).toString('base64')};};
test('signed release: architecture, expiry, tamper, image allowlist and schema',()=>{
 for(const arch of ['x64','arm64']){const r=validateManifest(signed(),pem,{now,arch});assert.equal(r.available,true);assert.equal(r.compatible,true);}
 const altered=signed();altered.payload=Buffer.from('{}').toString('base64');assert.throws(()=>validateManifest(altered,pem,{now,arch:'x64'}));
 for(const changes of [{expiresAt:'2026-11-19T00:00:00Z'},{product:'other'},{channel:'dev'},{version:'0.2.0-dev.1'},{images:{'linux/amd64':'example.invalid/other:latest'}},{commit:'bad'}])assert.throws(()=>validateManifest(signed({...manifest,...changes}),pem,{now,arch:'x64'}));
 assert.equal(validateManifest(signed({...manifest,dataSchema:2}),pem,{now,arch:'x64'}).available,false);
 assert.equal(validateManifest(signed(),pem,{now,arch:'x64',current:'0.2.0'}).available,false);
});
test('checker is disabled without configuration; signed checks are bounded and never enable install',async()=>{
 assert.equal((await createUpdateChecker({url:'',keyFile:''}).check()).configured,false);
 let calls=0,clock=now;
 const checker=createUpdateChecker({url:'https://raw.githubusercontent.com/yiwe888/cfdata-subscription-manager/release/manifest.json',keyFile:'isolated-public-key',arch:'x64',clock:()=>clock,readFile:async()=>pem,fetchImpl:async()=>{calls++;return new Response(JSON.stringify(signed()));}});
 const r=await checker.check();assert.equal(r.release.available,true);assert.equal(r.canInstall,false);await checker.check();assert.equal(calls,1);
 clock+=31000;await checker.check();assert.equal(calls,2);
 const invalid=createUpdateChecker({url:'https://example.invalid/manifest',keyFile:'test',readFile:async()=>pem,fetchImpl:async()=>{throw Error('must not request');}});assert.equal((await invalid.check()).failed,true);
 const oversized=createUpdateChecker({url:'https://raw.githubusercontent.com/yiwe888/cfdata-subscription-manager/release/manifest.json',keyFile:'test',readFile:async()=>pem,fetchImpl:async()=>new Response('x'.repeat(65537))});assert.equal((await oversized.check()).failed,true);
});
