// Explicitly opt-in; run only against an independent Docker daemon. No production targets.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import fs from 'node:fs/promises';
import net from 'node:net';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {createDockerAdapter} from '../docker-update-adapter.mjs';
if(process.env.ETM_ISOLATED_DOCKER_TEST!=='1')throw Error('Explicit isolated Docker test opt-in required');
const exec=promisify(execFile),created=[];
const run=async args=>(await exec('docker',args,{maxBuffer:4*1024*1024})).stdout.trim();
const inspect=async id=>JSON.parse(await run(['inspect',id]))[0];
const image=await inspect('etm-maintenance-test:20261122');
async function wait(url){for(let i=0;i<60;i++){try{const r=await fetch(url);if(r.ok)return;}catch{}await new Promise(r=>setTimeout(r,500));}throw Error('Startup timeout');}
try {
 for(const fail of [false,true]) {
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
  const adapter=createDockerAdapter({name,expectedId:id,dataSource:old.Mounts[0].Source,stateDir:'/ota-state/evidence-'+suffix,
    architecture:'amd64',localTestImage:image.Id,verifyCandidate:async({containerId,run})=>{
     const copied=await run(['exec',containerId,'node','-e',"process.stdout.write(require('fs').readFileSync('/data/native.json','utf8'))"]);
     assert.equal(copied.trim(),nativeBefore.trim());
     if(fail)await run(['exec',containerId,'node','-e',"require('fs').writeFileSync('/data/rollback-proof','changed-by-new-version')"]);
     return !fail;
    }});
  for(const step of ['preflight','pull','quiesce','prepare','stop','backup','switch'])await adapter[step](context);
  const candidate=await inspect(name);created.push(candidate.Id);assert.notEqual(candidate.Id,id);
  if(fail){await assert.rejects(adapter.verify(context));await adapter.restore(context);await adapter.restore(context);assert.equal((await inspect(name)).Id,id);}
  else {await adapter.verify(context);await adapter.resume(context);assert.notEqual((await inspect(name)).Mounts[0].Source,old.Mounts[0].Source);}
  assert.equal(await(await fetch(sub)).text(),before);
  const restored=await run(['exec',name,'node','-e',"process.stdout.write(require('fs').readFileSync('/data/rollback-proof','utf8'))"]);assert.equal(restored,'original');
  console.log(fail?'PASS: failed validation, repeated rollback, original data and subscription restored':'PASS: snapshot clone, container switch, subscription preserved');
 }
} finally {
 for(const id of created){try{await run(['update','--restart=no',id]);await run(['stop','--time=10',id]);}catch{}}
 // Keep test containers and volumes for inspection; never prune or delete volumes.
}
