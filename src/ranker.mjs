import {createTester} from './local/app/tester.mjs';import {compileSubscription} from './local/app/src/importer.mjs';import {nativeResolve} from './native-resolve.mjs';import {randomBytes} from 'node:crypto';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
export function summarize(rows){
 const eligible=rows.filter(r=>!r.original&&r.successes>=2&&r.downloadSuccess);
 eligible.sort((a,b)=>b.successes-a.successes||b.mbps-a.mbps||a.nodeLatency-b.nodeLatency);
 eligible.forEach((r,i)=>{r.rank=i+1;});return eligible;
}
export function createRanker(root,dependencies={}){let active;const testerFactory=dependencies.testerFactory||createTester,resolveCandidate=dependencies.resolveCandidate||nativeResolve;
 async function stop(){if(active&&!active.done){active.cancelled=true;active.done=true;active.phase='stopped';if(active.tester)await active.tester(new Request('http://localhost/check',{method:'DELETE',headers:active.headers}),active.key);}}
 async function execute(job,links,kind,options,onProgress){
  if(job.cancelled)return [];job.tester=testerFactory(root,options);const r=await job.tester(new Request('http://localhost/check',{method:'POST',headers:job.headers,body:JSON.stringify({links,kind})}),job.key);if(r.status!==202)throw Error('无法启动排名检测');
  while(!job.cancelled){const state=await(await job.tester(new Request('http://localhost/check',{headers:job.headers}),job.key)).json();if(state.error)throw Error(state.error);onProgress(state.results);if(state.done)return state.results;await pause(200);}return [];
 }
 async function run(job,source){
 const links=[],linkIndices=[];for(const [index,address] of job.candidates.entries()){if(job.cancelled)return;try{const u=new URL('https://'+address);await resolveCandidate(u.hostname.replace(/^\[|\]$/g,''));if(job.cancelled)return;links.push(compileSubscription({node:source.node,name:source.name,mode:'cdn',cdnConfirmed:true,keepOriginal:false,ips:address}).nodes);linkIndices.push(index);}catch(e){Object.assign(job.rows[index],{status:'候选不可用',error:e.message,successes:0});}}
 if(job.cancelled)return;links.push(compileSubscription({node:source.node,name:'原节点对照',mode:'original'}).nodes);linkIndices.push(job.rows.length-1);
 job.phase='verification';
 await execute(job,links,'delay',{concurrency:4,delaySamples:3,timeoutMs:8000},results=>results.forEach((r,i)=>{Object.assign(job.rows[linkIndices[i]],{status:r.status,successes:r.successes||0,attempts:r.attempts||3,nodeLatency:r.delay??null,error:r.error||''});}));
 if(job.cancelled)return;
 for(const row of job.rows)if(row.successes<2)row.status='验通未达 2/3，不进入下载';
 const indices=job.rows.map((r,i)=>r.successes>=2?i:-1).filter(i=>i>=0);job.phase='download';job.downloadTotal=indices.length;
 if(indices.length)await execute(job,indices.map(i=>links[linkIndices.indexOf(i)]),'speed',{maxSpeedLinks:501,sampleBytes:4194304,downloadTimeout:25000},results=>results.forEach((r,i)=>Object.assign(job.rows[indices[i]],{status:r.status,downloadSuccess:r.status==='测速完成',mbps:r.mbps||0,bytes:r.bytes||0,downloadError:r.error||''})));
 if(job.cancelled)return;if(job.previousRows){const updated=new Set(job.rows.filter(r=>!r.original).map(r=>r.address));job.rows.push(...job.previousRows.filter(r=>!r.original&&!updated.has(r.address)));}for(const r of job.rows)delete r.rank;summarize(job.rows);job.phase='done';job.done=true;
 }
 return {stop,export:(addresses)=>{if(!active?.done||active.phase!=='done')throw Error('请等待排名完成');if(!Array.isArray(addresses)||!addresses.length||addresses.length>500)throw Error('请勾选要导出的已通过节点');const rows=[...new Set(addresses)].map(address=>{const row=active.rows.find(r=>r.address===address&&r.rank);if(!row)throw Error('选中节点尚未通过完整测速');return row;});if(!rows.length)throw Error('没有通过下载验证的节点');return compileSubscription({node:active.source.node,name:active.source.name,mode:'cdn',cdnConfirmed:true,keepOriginal:false,ips:rows.map(r=>r.address).join('\n')}).nodes;},status:()=>active?{id:active.id,done:active.done,phase:active.phase,error:active.error,rows:active.rows,sampleBytes:4194304,downloadTotal:active.downloadTotal||0}:{done:true,phase:'idle',rows:[]},async start(input,source){if(active&&!active.done)throw Error('真实测速排名正在进行');
 if(!Array.isArray(input.candidates)||!input.candidates.length||input.candidates.length>500)throw Error('请选择 1–500 个候选');
 const candidates=[...new Set(input.candidates.map(value=>{if(typeof value!=='string'||value.length>300||/[\s/#?@]/.test(value))throw Error('候选格式无效');const u=new URL('https://'+value);if(![443,2053,2083,2087,2096,8443].includes(Number(u.port||443)))throw Error('候选端口不支持');return u.host;}))];
 const previousRows=input.merge&&active?.done&&active.source.node===source.node?structuredClone(active.rows):null;const job=active={previousRows,id:randomBytes(12).toString('hex'),source:structuredClone(source),phase:'preparing',done:false,cancelled:false,key:randomBytes(24).toString('hex'),candidates,rows:[...candidates.map(address=>({address,original:false})),{address:'原始节点对照',original:true}]};job.headers={Authorization:'Bearer '+job.key,'Content-Type':'application/json'};
 run(job,source).catch(e=>{if(!job.cancelled){job.error=e.message;job.phase='failed';job.done=true;}});return {id:job.id,count:candidates.length};}};
}




