import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
test('entrance-only route permits missing node but proxy mode refuses it',async()=>{
 const s=await fs.readFile(new URL('../edge-server.mjs',import.meta.url),'utf8');
 const line=s.split('\n').find(x=>x.includes("route==='/local/batch-start'"));
 for(const value of [true,false,undefined,'true']){
  let started=false;
  const result=await vm.runInNewContext('(async()=>{'+line+'})()',{
   route:'/local/batch-start',request:{method:'POST',url:'http://localhost/local/batch-start',json:async()=>({entranceOnly:value})},URL,Request,
   ranker:{status:()=>({done:true})},handleNative:async()=>({json:async()=>({})}),
   json:(body,status=200)=>({body,status}),batchProber:{start:async()=>{started=true;return {id:'test'};}}
  });
  assert.equal(started,value===true);assert.equal(result.status,value===true?200:400);
 }
});
