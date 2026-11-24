import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
import {checkCandidates,buildCandidateLinks} from '../candidate-proxy-check.mjs';import {convert} from '../local/app/tester.mjs';import {createScheduler} from '../cfdata-scheduler.mjs';
const source={node:'vmess://'+Buffer.from(JSON.stringify({v:'2',add:'example.invalid',port:443,id:'00000000-0000-4000-8000-000000000099',net:'ws',host:'example.invalid',sni:'example.invalid',tls:'tls',path:'/test',scy:'auto'})).toString('base64')};
const rows=[{address:'192.0.2.1',port:2083,speed:15,delay:10},{address:'192.0.2.2',port:443,speed:15,delay:10}];
test('non443 is tested unchanged and can pass while 443 fails',async()=>{
 const links=buildCandidateLinks(source,rows);assert.equal(convert(links[0],0).port,2083);
 const factory=()=>async(req)=>new Response(JSON.stringify(req.method==='GET'?{done:true,results:[{index:0,status:'可用',delay:100},{index:1,status:'超时或连接失败'}]}:{}),{status:req.method==='POST'?202:200});
 const r=await checkCandidates({source,rows,testerFactory:factory});assert.deepEqual(r.rows,[rows[0]]);assert.equal(r.verification.failed,1);
 const controller=new AbortController();controller.abort();await assert.rejects(checkCandidates({source,rows,signal:controller.signal,testerFactory:factory}),/停止/);
});
test('preview, revalidation, automatic publish and zero-passing preserve prior subscription',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'etm-proxy-gate-'));let current='old',allow=true,calls=0;
 const s=await createScheduler({dir,bin:'unused',readPublished:async()=>current,publish:async v=>{current=v},runEngine:async(args,cwd)=>fs.writeFile(path.join(cwd,'results.csv'),'IP地址,端口号,网络延迟,下载速度\n192.0.2.1,2083,10ms,15MB/s\n192.0.2.2,443,10ms,15MB/s\n'),verifyCandidates:async all=>{calls++;return {rows:allow?all.slice(0,1):[],verification:{checked:all.length,passed:allow?1:0,failed:allow?all.length-1:all.length,results:[]}}}});
 const wait=async()=>{while(s.busy())await new Promise(r=>setTimeout(r,10));};
 try{
  await s.upload({name:'test.txt',content:'192.0.2.1:2083\n192.0.2.2:443'});await s.configure({sourceType:'file',enabled:false});
  await s.start({preview:true});await wait();assert.equal(s.status().history[0].count,1);assert.equal(s.status().history[0].speedQualified,2);assert.equal(current,'old');
  await s.publishResult(s.status().history[0].id);assert.equal(calls,2);assert.match(current,/192.0.2.1:2083/);assert.ok(!current.includes('192.0.2.2'));
  const before=current;allow=false;await s.start();await wait();assert.equal(current,before);assert.equal(s.status().history[0].verification.passed,0);
  allow=true;await s.start();await wait();assert.equal(s.status().history[0].status,'已发布');
 }finally{s.close();await fs.rm(dir,{recursive:true,force:true});}
});
