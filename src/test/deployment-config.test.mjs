import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {runtimeSettings} from '../../deployment/entrypoint.mjs';
import {install} from '../../deployment/install-dependencies.mjs';
import {fileURLToPath} from 'node:url';
test('deployment defaults, privilege boundary and pinned image',async()=>{
 assert.deepEqual(runtimeSettings({}),{uid:1000,gid:1000,lan:false,dir:'/data'});
 assert.throws(()=>runtimeSettings({PUID:'0'}),/non-root/);
 assert.throws(()=>runtimeSettings({PUBLIC_BIND_ADDRESS:'0.0.0.0'}),/ALLOW_LAN/);
 assert.throws(()=>runtimeSettings({PUBLIC_BIND_ADDRESS:'0.0.0.0',ALLOW_LAN:'1'}),/PUBLIC_ORIGIN/);
 assert.equal(runtimeSettings({PUBLIC_BIND_ADDRESS:'0.0.0.0',ALLOW_LAN:'1',PUBLIC_ORIGIN:'http://example.invalid:3101'}).lan,true);
 const root=new URL('../../',import.meta.url),lock=JSON.parse(await fs.readFile(new URL('deployment/dependencies.lock.json',root)));
 const dockerfile=await fs.readFile(new URL('Dockerfile',root),'utf8');assert.equal(dockerfile.split(lock.image.reference).length-1,2);
 const compose=await fs.readFile(new URL('docker-compose.yml',root),'utf8');assert.match(compose,/BIND_ADDRESS:-127\.0\.0\.1/);assert.match(compose,/manager-data:\/data/);
 let calls=0;await assert.rejects(install(fileURLToPath(root),{platform:'linux',arch:'x64',fetcher:async()=>{calls++;return new Response('failed',{status:503});}}),/HTTP 503/);assert.equal(calls,1);
 await assert.rejects(install(fileURLToPath(root),{platform:'linux',arch:'x64',fetcher:async()=>new Response('corrupt')}),/SHA256 mismatch/);
});
