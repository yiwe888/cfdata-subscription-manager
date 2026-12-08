import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {createScheduler} from '../cfdata-scheduler.mjs';
test('all speed-qualified candidates verified before final ranking, partial success published, zero preserves',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'etm-ranking-'));let current='old',mode=0,checked=0;
 const s=await createScheduler({dir,bin:'unused',readPublished:async()=>current,publish:async x=>current=x,runEngine:async(args,cwd)=>{
 for(const k of ['-nsbresultlimit','-nsbspeedlimit'])assert.equal(args[args.indexOf(k)+1],'2147483647');
 await fs.writeFile(path.join(cwd,'results.csv'),'IP地址,端口号,网络延迟,下载速度\n192.0.2.1,443,10ms,99MB/s\n192.0.2.2,2083,30ms,20MB/s\n192.0.2.3,443,20ms,20MB/s\n192.0.2.4,8443,50ms,30MB/s\n');},verifyCandidates:async rows=>{checked=rows.length;const passed=mode===2?[]:mode===1?rows.slice(-1):rows.filter(x=>x.address!=='192.0.2.1').reverse();return {rows:passed,verification:{checked:rows.length,passed:passed.length,results:[]}}}});
 const wait=async()=>{while(s.busy())await new Promise(r=>setTimeout(r,5))};
 try{await s.upload({name:'test.txt',content:'192.0.2.1:443'});await s.configure({sourceType:'file',keep:2,minPublish:20,enabled:false});
 await s.start();await wait();assert.equal(checked,4);assert.deepEqual(s.status().history[0].rows.map(x=>x.address),['192.0.2.4','192.0.2.3']);assert.equal(s.status().history[0].speedQualified,4);
 mode=1;await s.start();await wait();assert.equal(s.status().history[0].status,'已发布');assert.equal(s.status().history[0].count,1);
 const previous=current;mode=2;await s.start();await wait();assert.equal(current,previous);assert.equal(s.status().history[0].status,'失败');
 }finally{s.close();await fs.rm(dir,{recursive:true,force:true})}
});

import {checkCandidates} from '../candidate-proxy-check.mjs';
test('proxy verification batches over 1000 without dropping candidates',async()=>{
 const rows=Array.from({length:1001},(_,i)=>({address:'2001:db8::'+(i+1).toString(16),port:443,delay:10,speed:20}));let sizes=[];
 const source={node:'vmess://'+Buffer.from(JSON.stringify({v:'2',add:'example.invalid',port:443,id:'00000000-0000-4000-8000-000000000099',net:'ws',host:'example.invalid',sni:'example.invalid',tls:'tls',path:'/test'})).toString('base64')};
 const testerFactory=()=>{let n=0;return async req=>{if(req.method==='POST'){n=(await req.json()).links.length;sizes.push(n)}return new Response(JSON.stringify(req.method==='GET'?{done:true,results:Array.from({length:n},(_,index)=>({index,status:'可用',delay:10}))}:{}),{status:req.method==='POST'?202:200})}};
 const result=await checkCandidates({source,rows,testerFactory});assert.deepEqual(sizes,[1000,1]);assert.equal(result.rows.length,1001);assert.equal(result.verification.checked,1001);
});
