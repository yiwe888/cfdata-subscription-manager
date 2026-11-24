// Explicitly opt-in; run only against an independent Docker daemon. No production targets.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import fs from 'node:fs/promises';
import net from 'node:net';
import {once} from 'node:events';
import {randomUUID,generateKeyPairSync} from 'node:crypto';
import {createUpdateTransaction,fileJournal} from '../update-transaction.mjs';
import {signRelease} from '../sign-release.mjs';
import {readActive} from '../active-installation.mjs';
import {createDockerAdapter} from '../docker-update-adapter.mjs';
if(process.env.ETM_ISOLATED_DOCKER_TEST!=='1')throw Error('Explicit isolated Docker test opt-in required');
const exec=promisify(execFile),created=[];
const run=async args=>(await exec('docker',args,{maxBuffer:4*1024*1024})).stdout.trim();
const inspect=async id=>JSON.parse(await run(['inspect',id]))[0];
const image=await inspect('etm-maintenance-test:20261122');
async function wait(url){for(let i=0;i<60;i++){try{const r=await fetch(url);if(r.ok)return;}catch{}await new Promise(r=>setTimeout(r,500));}throw Error('Startup timeout');}
try {
 for(const mode of (process.env.ETM_UPDATE_TEST_CASE?[process.env.ETM_UPDATE_TEST_CASE]:['success','verify-failure','resume-failure'])) {
  const fail=mode!=='success';
  const suffix=randomUUID().slice(0,8),name='etm-isolated-update-'+suffix,volume=name+'-original';
  const s=net.createServer();s.listen(0,'127.0.0.1');await once(s,'listening');const port=s.address().port;await new Promise(r=>s.close(r));
  const origin='http://127.0.0.1:'+port;
  await run(['volume','create',volume]);
  const id=await run(['run','-d','--name',name,'--network','host','--label','etm.isolated-test=true','--restart=no',
   '-v',volume+':/data','-e','HOST=127.0.0.1','-e','PORT='+port,'-e','PUBLIC_ORIGIN='+origin,'-e','MANAGEMENT_NO_LOGIN=1',image.Id]);
  created.push(id);await wait(origin+'/health');
  const state=await(await fetch(origin+'/auth/session')).json();
  const response=await fetch(origin+'/native/source',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-CSRF-Token':state.csrf},body:JSON.stringify({node:'vless://00000000-0000-4000-8000-000000000099@example.invalid:443?security=tls&type=ws&host=example.invalid&sni=example.invalid&path=%2Ftest',name:'isolated'})});
  assert.equal(response.status,200);
  const info=await(await fetch(origin+'/local/subscription')).json();
  const sub=origin+'/sub?token='+info.token+'&target=raw';const before=await(await fetch(sub)).text();
  await run(['exec',id,'node','-e',"require('fs').writeFileSync('/data/rollback-proof','original')"]);
  const nativeBefore=await run(['exec',id,'node','-e',"process.stdout.write(require('fs').readFileSync('/data/native.json','utf8'))"]);
  const old=await inspect(id),context={id:randomUUID(),instance:name,image:image.Id};
  const stateDir='/ota-state/evidence-'+suffix;
  const adapter=createDockerAdapter({name,expectedId:id,dataSource:old.Mounts[0].Source,stateDir,
    architecture:'amd64',localTestImage:image.Id,verifyCandidate:async({containerId,run})=>{
     const copied=await run(['exec',containerId,'node','-e',"process.stdout.write(require('fs').readFileSync('/data/native.json','utf8'))"]);
     assert.equal(copied.trim(),nativeBefore.trim());
     if(fail)await run(['exec',containerId,'node','-e',"require('fs').writeFileSync('/data/rollback-proof','changed-by-new-version')"]);
     return mode!=='verify-failure';
    }});
  if(mode==='resume-failure'){const resume=adapter.resume;adapter.resume=async c=>{await resume(c);throw Error('isolated failure after activation');};}
  const keys=generateKeyPairSync('ed25519'),now=Date.now();
  const manifest=signRelease({schema:1,product:'edgetunnel-manager',channel:'stable',sequence:1,version:'0.2.0',
    issuedAt:new Date(now-1000).toISOString(),expiresAt:new Date(now+86400000).toISOString(),commit:'a'.repeat(40),dataSchema:1,changes:[],
    images:{'linux/amd64':'ghcr.io/yiwe888/edgetunnel-manager@'+image.Id}},keys.privateKey.export({type:'pkcs8',format:'pem'}));
  const journal=fileJournal(stateDir+'/journal');
  const transaction=createUpdateTransaction({instance:name,publicKey:keys.publicKey.export({type:'spki',format:'pem'}),
    journal,adapter,arch:'x64',current:'0.1.0'});
  if(fail){
    await assert.rejects(transaction.run(manifest),/previous instance restored/);
    const record=await journal.read();await adapter.restore({id:record.id,instance:name});
    assert.equal(record.status,'rolled-back');assert.equal((await inspect(name)).Id,id);
    await assert.rejects(fs.access(stateDir+'/active.json'),{code:'ENOENT'});
  } else {
    assert.equal((await transaction.run(manifest)).status,'complete');
    const candidate=await inspect(name);created.push(candidate.Id);assert.notEqual(candidate.Id,id);
    const active=await readActive(stateDir,name);assert.equal(active.containerId,candidate.Id);
    assert.ok(active.createArgs.includes('type=volume,source='+active.volume+',target=/data'));
    assert.notEqual(candidate.Mounts[0].Source,old.Mounts[0].Source);
    // Preserve the tested container, simulate its absence, and recreate from persisted desired state.
    await run(['stop','--time=10',candidate.Id]);await run(['rename',candidate.Id,name+'-before-recreate']);
    const launch=async command=>JSON.parse((await exec(process.execPath,['deployment/managed-launcher.mjs',command],{env:{...process.env,ETM_INSTANCE:name,ETM_UPDATE_STATE:stateDir}})).stdout);
    const recreated=await launch('start');created.push(recreated.containerId);
    await wait(origin+'/health');assert.notEqual(recreated.containerId,candidate.Id);
    assert.equal((await inspect(name)).Mounts[0].Source,candidate.Mounts[0].Source);
    await assert.rejects(transaction.run(manifest),/eligible/);
    assert.equal((await launch('status')).status,'running');
    assert.equal((await launch('stop')).status,'stopped');
    assert.equal((await launch('start')).containerId,recreated.containerId);
    await wait(origin+'/health');
  }
  assert.equal(await(await fetch(sub)).text(),before);
  const restored=await run(['exec',name,'node','-e',"process.stdout.write(require('fs').readFileSync('/data/rollback-proof','utf8'))"]);assert.equal(restored,'original');
  console.log(fail?'PASS: signed transaction failure, repeated rollback, original data and subscription restored':'PASS: signed transaction, persisted startup, container recreation, subscription preserved');
 }
} finally {
 for(const id of created){try{await run(['update','--restart=no',id]);await run(['stop','--time=10',id]);}catch{}}
 // Keep test containers and volumes for inspection; never prune or delete volumes.
}
