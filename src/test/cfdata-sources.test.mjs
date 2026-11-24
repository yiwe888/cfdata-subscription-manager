import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
import {createScheduler,defaults,validate} from '../cfdata-scheduler.mjs';
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'etm-sources-'));let published='original',calls=[];
const opts={dir,bin:'unused',verifyCandidates:async rows=>({rows,verification:{checked:rows.length,passed:rows.length,failed:0,results:[]}}),readPublished:async()=>published,publish:async t=>{published=t},runEngine:async(args,cwd)=>{calls.push(args);await fs.writeFile(path.join(cwd,'results.csv'),'IP地址,端口号,网络延迟,下载速度\n192.0.2.1,443,10ms,15MB/s\n');}};
let s=await createScheduler(opts);const wait=async()=>{while(s.busy())await new Promise(r=>setTimeout(r,10));};
try{
assert.equal(validate({}).sourceType,'url');
await assert.rejects(s.upload({name:'../bad.txt',content:'x'}));await assert.rejects(s.upload({name:'a.txt',content:'x'.repeat(262145)}));
await s.upload({name:'候选.txt',content:'192.0.2.1 443\n'});await s.configure({...defaults,sourceType:'file'});await s.start({preview:true});await wait();assert.equal(s.status().history[0].count,1);assert.equal(published,'original');assert(calls[0].includes('-nsbfile'));await s.publishResult(s.status().history[0].id);assert(published.includes('192.0.2.1'));await s.restore(s.status().history[0].id);assert.equal(published,'original');
s.close();s=await createScheduler(opts);assert.equal(s.status().config.sourceType,'file');assert(s.status().config.uploadedFile);await s.start({preview:true});await wait();assert.equal(s.status().history[0].count,1);
await s.configure({...s.status().config,sourceType:'official',sourceURL:''});await s.start({preview:true});await wait();const a=calls.at(-1);assert.equal(a[a.indexOf('-mode')+1],'official');assert(!a.includes('-nsbfile'));assert(!a.includes('-nsbthreads'));assert(a.includes('-offiptype'));assert.equal(s.status().history[0].count,1);
console.log('PASS: legacy URL validation, upload limits/path rejection, file persistence, preview/publish/restore, official argument routing');
}finally{s.close();await fs.rm(dir,{recursive:true,force:true});}
