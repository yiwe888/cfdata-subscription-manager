import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileJournal} from '../../deployment/update-transaction.mjs';

test('Linux lock releases after coordinator SIGKILL without removing lock files', {skip:process.platform!=='linux',timeout:10000}, async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'etm-lock-crash-'));
 const code=`import {fileJournal} from ${JSON.stringify(new URL('../../deployment/update-transaction.mjs',import.meta.url).href)};await fileJournal(process.argv[1]).exclusive(async()=>{process.stdout.write('ready\\n');await new Promise(()=>{});});`;
 const child=spawn(process.execPath,['--input-type=module','-e',code,dir],{stdio:['ignore','pipe','pipe']});
 t.after(async()=>{if(child.exitCode===null)child.kill('SIGKILL');await fs.rm(dir,{recursive:true,force:true});});
 await once(child.stdout,'data');
 const journal=fileJournal(dir);
 await assert.rejects(journal.exclusive(async()=>{}),{code:'EEXIST'});
 const stopped=once(child,'exit');child.kill('SIGKILL');await stopped;
 let recovered=false;
 for(let i=0;i<30;i++){try{await journal.exclusive(async()=>{recovered=true;});break;}catch{await new Promise(r=>setTimeout(r,50));}}
 assert.equal(recovered,true);await fs.access(path.join(dir,'transaction.lock'));
});
