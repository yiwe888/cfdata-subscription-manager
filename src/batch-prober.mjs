import {randomBytes} from 'node:crypto';
import net from 'node:net';
import {createTester} from './local/app/tester.mjs';
import {compileSubscription} from './local/app/src/importer.mjs';
import {nativeResolve} from './native-resolve.mjs';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const settled=new Set(['可用','超时或连接失败','暂不支持检测']);
const dnsCache=new Map();
export function measureEntrance(host,port,timeout,signal){
 return new Promise((resolve,reject)=>{
  const start=performance.now();let settled=false;
  const socket=net.connect({host,port});
  const finish=error=>{if(settled)return;settled=true;socket.destroy();signal?.removeEventListener('abort',abort);error?reject(error):resolve(Math.max(1,Math.round(performance.now()-start)));};
  const abort=()=>finish(Error('测试已停止'));
  socket.setTimeout(timeout,()=>finish(Error('入口 TCP 连接超过 '+timeout+'ms')));
  socket.once('connect',()=>finish());socket.once('error',finish);
  if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
 });
}
async function resolve(host){
 const prior=dnsCache.get(host);if(prior&&prior.until>Date.now())return prior.promise;
 const promise=Promise.race([nativeResolve(host),pause(2500).then(()=>{throw Error('域名解析超时');})]);
 dnsCache.set(host,{until:Date.now()+60000,promise});promise.catch(()=>dnsCache.delete(host));return promise;
}
function parse(value){
 const text=String(value).split('#')[0].trim();
 const url=new URL('https://'+text);return {host:url.hostname.replace(/^\[|\]$/g,''),port:Number(url.port||443)};
}
export function createBatchProber(root,cfRanges){
 let active;
 async function stop(){if(active){active.cancelled=true;active.controller.abort();active.done=true;active.phase='stopped';if(active.tester)await active.tester(new Request('http://localhost/check',{method:'DELETE',headers:active.headers}),active.key);for(const entry of active.entries.values())finish(entry,{success:false,error:'测试已停止',latency:-1});}}
 function finish(entry,value){if(entry.done)return;entry.done=true;entry.value=value;entry.resolve(value);}
 async function start(input,source){
  if(!Array.isArray(input.candidates)||!input.candidates.length||input.candidates.length>1000)throw Error('请选择 1–1000 个候选地址');
  await stop();
  const job=active={id:randomBytes(12).toString('hex'),entries:new Map(),cancelled:false,done:false,phase:'resolving',prepared:0,source,domain:input.domain===true,threads:Math.max(1,Math.min(32,Number(input.threads)||16)),key:randomBytes(32).toString('hex')};
  job.headers={Authorization:'Bearer '+job.key,'Content-Type':'application/json'};
  job.controller=new AbortController();
  job.entranceOnly=input.entranceOnly===true;
  job.entranceLimit=Math.max(100,Math.min(5000,Number(input.timeout)||500));
  job.timeout=Math.max(1000,Math.min(30000,Number(input.nodeTimeout)||8000));
  for(const text of [...new Set(input.candidates)]){if(typeof text!=='string'||text.length>1024)throw Error('候选地址无效');const parsed=parse(text);const canonical=(parsed.host.includes(':')?'['+parsed.host+']':parsed.host)+':'+parsed.port;if(job.entries.has(canonical))continue;let resolve;const promise=new Promise(r=>{resolve=r;});job.entries.set(canonical,{text:canonical,promise,resolve,done:false});}
  run(job).catch(error=>{for(const entry of job.entries.values())finish(entry,{success:false,latency:-1,error:error.message});job.done=true;job.phase='done';});
  return {id:job.id,count:job.entries.size,threads:job.threads,core:'one-per-run'};
 }
 async function run(job){
  const entries=[...job.entries.values()];let cursor=0;
  async function prepare(){while(cursor<entries.length&&!job.cancelled){const entry=entries[cursor++];try{
   const {host,port}=parse(entry.text);const addresses=(await resolve(host)).map(a=>a.address);
   const matched=addresses.filter(a=>cfRanges.check(a,a.includes(':')?'ipv6':'ipv4'));
   entry.metadata=job.domain?{addresses:matched,cloudflare:matched.length>0}:{};
   if(job.domain&&!matched.length)throw Error('域名没有解析到 Cloudflare 公网地址');
   const pool=job.domain?matched:addresses;
   const address=pool.find(a=>!a.includes(':'))||pool[0];
   if(!address)throw Error('没有可检测的公网地址');
   entry.metadata={...entry.metadata,entranceLimit:job.entranceLimit,entranceAddress:address};
   entry.metadata.entranceLatency=await measureEntrance(address,port,job.entranceLimit,job.controller.signal);
   if(job.entranceOnly){finish(entry,{success:true,latency:entry.metadata.entranceLatency,stage:'entrance',nodeVerified:false,...entry.metadata});continue;}
   entry.link=compileSubscription({node:job.source.node,name:job.source.name,mode:'cdn',cdnConfirmed:true,keepOriginal:false,ips:(host.includes(':')?'['+host+']':host)+':'+port}).nodes;
  }catch(error){finish(entry,{success:false,latency:-1,error:error.message,...entry.metadata});}finally{job.prepared++;}}}
  await Promise.all(Array.from({length:job.threads},prepare));if(job.cancelled)return;
  const ready=entries.filter(e=>e.link);if(!ready.length){job.done=true;job.phase='done';return;}job.phase='testing';
  job.tester=createTester(root,{concurrency:job.threads,timeoutMs:job.timeout});
  const started=await job.tester(new Request('http://localhost/check',{method:'POST',headers:job.headers,body:JSON.stringify({kind:'delay',links:ready.map(e=>e.link)})}),job.key);
  if(started.status!==202)throw Error('无法启动本轮检测内核');
  while(!job.cancelled){
   const state=await(await job.tester(new Request('http://localhost/check',{headers:job.headers}),job.key)).json();
   if(state.error)throw Error(state.error);
   state.results.forEach((row,i)=>{if(settled.has(row.status))finish(ready[i],{success:row.status==='可用',latency:row.delay??-1,nodeLatency:row.delay??-1,error:row.status==='可用'?'':row.status+(row.error?'：'+row.error:''),vantage:'local-node-direct',...ready[i].metadata});});
   if(state.done){job.done=true;job.phase='done';break;}await pause(100);
  }
 }
 async function result(id,address,port){
  if(!active||active.id!==id)throw Error('检测任务已变化，请重新开始');
  const host=String(address).replace(/^\[|\]$/g,'');
  const key=(host.includes(':')?'['+host+']':host)+':'+Number(port||443);
  const entry=active.entries.get(key);if(!entry)throw Error('候选地址不在本轮任务中');return entry.promise;
 }
 function status(){return active?{id:active.id,count:active.entries.size,prepared:active.prepared,phase:active.phase,entranceOnly:active.entranceOnly,entranceLimit:active.entranceLimit,nodeTimeout:active.timeout,entrancePassed:[...active.entries.values()].filter(e=>e.link||e.value?.success).length,completed:[...active.entries.values()].filter(e=>e.done).length,done:active.done,threads:active.threads,core:active.entranceOnly?'none':'one-per-run'}:{done:true};}
 return {start,stop,result,status};
}
