import fs from 'node:fs/promises';
import path from 'node:path';
import {randomBytes,timingSafeEqual,createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createSubscriptionEngine} from './engine.mjs';
import {nativeResolve,nativeFetchList} from './native-resolve.mjs';
import {compileSubscription,importNodes} from './local/app/src/importer.mjs';
import {createTester,convert} from './local/app/tester.mjs';

const dir=process.env.LOCAL_DATA_DIR||'/data';
const statefile=path.join(dir,'native.json');
await fs.mkdir(dir,{recursive:true,mode:0o700});
let state={config:{},node:'',name:'自建节点',keepOriginal:true,token:randomBytes(24).toString('hex')};
try{state=JSON.parse(await fs.readFile(statefile,'utf8'));if(!state.config||typeof state.node!=='string'||!/^[a-f0-9]{48}$/.test(state.token))throw Error('Invalid native data');}catch(e){if(e.code!=='ENOENT')throw e;}
let queue=Promise.resolve();
const save=fn=>{const task=queue.then(async()=>{const next=structuredClone(state);fn(next);await fs.writeFile(statefile+'.tmp',JSON.stringify(next),{mode:0o600});await fs.rename(statefile+'.tmp',statefile);state=next;});queue=task.catch(()=>{});return task;};
const json=(body,status=200,headers={})=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers}});
const equal=(a,b)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);};
function source(){if(!state.node)throw Error('请先在页面顶部保存你的原始节点');return state.node;}
const uuid='00000000-0000-4000-8000-000000000001';
function config(){return {...createSubscriptionEngine({},uuid).defaults,...state.config,uuid,kvEnabled:true,coreVersion:'local-node-1'};}
const testerRoot=fileURLToPath(new URL('./local/',import.meta.url));
let running=0;const waiting=[];
async function withSlot(fn,signal){
 if(waiting.length>=100)throw Error('检测队列已满，请减少线程');
 if(running>=3)await new Promise(resolve=>waiting.push(resolve));
 running++;
 try{if(signal?.aborted)throw Error('测试已停止');return await fn();}finally{running--;waiting.shift()?.();}
}
async function probe(address,port,signal){
 const node=source();
 await nativeResolve(address);
 const host=String(address).replace(/^\[|\]$/g,'');
 const ips=(host.includes(':')?'['+host+']':host)+':'+port;
 const link=compileSubscription({name:state.name,node,mode:'cdn',cdnConfirmed:true,keepOriginal:false,ips}).nodes;
 return withSlot(async()=>{
  const tester=createTester(testerRoot),key=randomBytes(32).toString('hex');
  const headers={Authorization:'Bearer '+key,'Content-Type':'application/json'};
  const start=await tester(new Request('http://localhost/api/checks',{method:'POST',headers,body:JSON.stringify({kind:'delay',links:[link]})}),key);
  if(start.status!==202)throw Error('检测任务无法启动');
  for(let i=0;i<100;i++){
   await new Promise(r=>setTimeout(r,150));
   const result=await(await tester(new Request('http://localhost/api/checks',{headers}),key)).json();
   if(!result.done)continue;
   if(result.error)throw Error(result.error);
   const row=result.results[0];
   return {success:row.status==='可用',latency:row.delay??-1,colo:'',vantage:'local-node',error:row.status==='可用'?'':row.status};
  }
  throw Error('检测超时');
 },signal);
}
const sourceForm=`<section id="nativeSource" style="border:1px solid #ff2bd6;padding:22px;margin-bottom:24px;background:#11091c">
<h2 style="color:#00f0ff">自建节点模式 · 本地测试版 2</h2>
<p>下方保留 CFNEW 原版控制台。优选测试会把候选地址套入本轮原始节点，通过实际代理连接检测；结果取决于这台软路由的当前网关线路。</p>
<label>本轮原始节点（每次一条 VLESS / VMess WS + TLS）</label><textarea id="nativeNode" rows="3" style="width:100%;box-sizing:border-box;background:#05030e;color:#00f0ff;padding:12px" spellcheck="false"></textarea>
<label>名称</label><input id="nativeName" style="width:100%;box-sizing:border-box;background:#05030e;color:#00f0ff;padding:12px">
<label style="display:block;margin:12px 0"><input id="nativeKeep" type="checkbox"> 订阅保留原始节点作为备用</label>
<button type="button" id="nativeSave">保存原始节点</button> <button type="button" id="nativeDownload">下载套用后的节点</button> <button type="button" id="nativeOriginal">测试原始节点</button> <a href="/" style="color:#00f0ff">原版 Worker 模式</a>
<p id="nativeMessage" role="status" style="white-space:pre-wrap"></p>
<details><summary>本地模式说明</summary><p>候选获取、随机生成、在线优选、结果勾选、覆盖／追加、配置保存、订阅导出沿用原界面。优选结果保存到本机；节点 UUID、SNI、Host、路径以原始链接为准。Worker 的地区、ProxyIP、SOCKS5、Free CPU、协议切换等设置不会改变你的 3x-ui 服务端；需要使用这些 Worker 能力时进入原版 Worker 模式。</p></details>
</section>`;
const nativeScript=await fs.readFile(new URL('./native-bridge.js',import.meta.url),'utf8');
async function render(request,theme){
 const engine=createSubscriptionEngine(config(),uuid);
 let html=await(await engine.render(new Request('https://native.invalid/'+uuid))).text();
 const context={host:'https://native.invalid',uuid,apiBase:'/native',preferredApi:'/native/api/preferred/',subUrl:new URL('/native/sub/'+state.token,request.url).href,subPath:'/native/sub/'+state.token,localNode:true};
 const boot='<script>window.CFNEW='+JSON.stringify(context).replaceAll('<','\\u003c')+';</script>';
 html=html.replace('<head>','<head>'+boot+theme).replace('<div class="container">','<div class="container">'+sourceForm).replace('</body>','<script>'+nativeScript+'</script></body>');
 return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8'}});
}
async function linksForSubscription(){
 let ips=String(state.config.yx||'').replace(/,/g,'\n');
 if(state.config.yxURL){
  const urls=String(state.config.yxURL).split(/[\r\n,]+/).filter(Boolean);if(urls.length>10)throw Error('列表 URL 最多 10 个');
  for(const url of urls)ips+='\n'+await nativeFetchList(url);
 }
 if(state.config.yxby==='yes')ips='';
 return compileSubscription({node:source(),name:state.name,mode:ips.trim()?'cdn':'original',cdnConfirmed:true,keepOriginal:state.keepOriginal,ips}).nodes.split('\n');
}
async function subscribe(request){
 const url=new URL(request.url),target=(url.searchParams.get('target')||(/clash|mihomo|stash/i.test(request.headers.get('user-agent')||'')?'clash':'base64')).toLowerCase();
 const links=await linksForSubscription();
 if(['surge','surge2','surge3','surge4'].includes(target))return new Response('CFNEW 原版 Surge 导出仅支持 Trojan。当前原始节点为 VLESS／VMess，不能通过订阅转换改变服务端协议；请使用 V2ray、Clash 或匹配原始协议的客户端。',{status:422,headers:{'Content-Type':'text/plain; charset=utf-8'}});
 if(['raw','base64','v2ray','ss','ssr'].includes(target))return new Response(target==='raw'?links.join('\n'):Buffer.from(links.join('\n')).toString('base64'),{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
 if(links.some(s=>s.startsWith('vmess://'))){
  if(!['clash','clashmeta','meta','clashr','stash'].includes(target))return new Response('此测试版 VMess 支持原始链接、Base64 和 Clash；其他格式请使用支持 VMess 的客户端。',{status:422});
  const proxies=links.map((s,i)=>({...convert(s,i),name:state.name+'-'+(i+1)}));
  return json({'mixed-port':7890,mode:'rule',proxies,'proxy-groups':[{name:'自建节点',type:'select',proxies:proxies.map(p=>p.name)}],rules:['MATCH,自建节点']});
 }
 // 保留 CFNEW 原生格式转换，输入替换成真实的自建节点链接。
 const engine=createSubscriptionEngine({...config(),ech:'no',jk:state.config.jk||'no'},uuid,{links});
 return engine.subscribe(new Request(url,{headers:request.headers}));
}
export async function handleNative(request,theme){
 const url=new URL(request.url),route=url.pathname;
 try{
  if(route.startsWith('/native/sub/')){
   if(!['GET','HEAD'].includes(request.method))return json({error:'Method not allowed'},405);
   if(!validSubscriptionToken(route.slice('/native/sub/'.length)))return json({error:'订阅不存在'},404);
   return await subscribe(request);
  }
  if(!['GET','HEAD'].includes(request.method)&&request.headers.get('Origin')&&request.headers.get('Origin')!==url.origin)return json({error:'跨站请求被拒绝'},403);
  if(route==='/native/login')return json({ok:true,authentication:'administrator-session'});
  if((route==='/native'||route==='/native/')&&request.method==='GET')return render(request,theme);
  if(route==='/native/source'){
   if(request.method==='GET')return json({node:state.node,name:state.name,keepOriginal:state.keepOriginal});
   if(request.method==='DELETE'){await save(s=>{s.node='';s.name='自建节点';s.keepOriginal=true;});return json({success:true});}
   if(request.method==='POST'){
    const input=await request.json(),nodes=importNodes(input.node);
    if(nodes.length!==1||!nodes[0].eligible)throw Error('本轮请填写一条参数完整的 VLESS / VMess WS + TLS 节点（含 SNI、Host、路径）');
    const node=nodes[0].scheme==='vless'?new URL(nodes[0].link).toString():nodes[0].link;
    await save(s=>{s.node=node;s.name=String(input.name||'自建节点').slice(0,80);s.keepOriginal=input.keepOriginal!==false;});return json({success:true});
   }
  }
  if(route==='/native/api/config'){
   if(request.method==='GET')return json(config());
   if(request.method==='POST'){
    const input=await request.json();if(!input||Array.isArray(input)||typeof input!=='object')throw Error('配置格式错误');
    const allowed=createSubscriptionEngine({},uuid).defaults;
    await save(s=>{for(const [k,v] of Object.entries(input))if(Object.hasOwn(allowed,k)&&['string','boolean','number'].includes(typeof v)){if(String(v).length>240000)throw Error('配置内容过长');s.config[k]=v;}});
    return json({success:true,config:config()});
   }
  }
  if(route==='/native/api/preferred/list'&&request.method==='POST')return new Response(await nativeFetchList((await request.json()).url,request.signal),{headers:{'Content-Type':'text/plain; charset=utf-8'}});
  if(route==='/native/api/preferred/probe'&&request.method==='POST'){
   const input=await request.json();return json(await probe(input.address,input.port,request.signal));
  }
  if(route==='/native/test-original'&&request.method==='POST'){
   const node=source(),p=convert(node,0);return json(await probe(p.server,p.port,request.signal));
  }
  if(route==='/native/region')return json({region:'LOCAL',detectionMethod:'本地原始节点',note:'没有 Worker 地区；实际出口取决于原始节点'});
  if(route==='/native/test-api')return json({detectedRegion:'本地原始节点模式（未测出口国家）',timestamp:new Date().toISOString()});
  if(route==='/native/api/preferred-ips')return json({success:true,ips:String(state.config.yx||'').split(/[\r\n,]+/).filter(Boolean)});
  return json({error:'接口不存在'},404);
 }catch(e){return json({success:false,error:e.message,message:e.message,latency:-1},400);}
}

export const localSubscriptionPath=()=>'/native/sub/'+state.token;

export const subscriptionInfo=()=>({enabled:state.subscriptionEnabled!==false,token:state.subscriptionEnabled===false?null:state.token,legacyCount:(state.legacyTokenHashes||[]).length});
export function validSubscriptionToken(value){if(state.subscriptionEnabled===false||typeof value!=='string'||value.length<16||value.length>512)return false;return equal(value,state.token)||(state.legacyTokenHashes||[]).includes(createHash('sha256').update(value).digest('hex'));}
export async function manageSubscription(action,value){
 if(action==='rotate')await save(s=>{s.token=randomBytes(24).toString('hex');s.subscriptionEnabled=true;s.legacyTokenHashes=[];});
 else if(action==='revoke')await save(s=>{s.subscriptionEnabled=false;s.legacyTokenHashes=[];});
 else if(action==='legacy'){
  if(typeof value!=='string'||value.length<16||value.length>512)throw Error('旧订阅令牌长度须为16–512');
  await save(s=>{s.legacyTokenHashes=[...new Set([...(s.legacyTokenHashes||[]),createHash('sha256').update(value).digest('hex')])];if(s.legacyTokenHashes.length>20)throw Error('最多20个迁移令牌');});
 }else throw Error('未知操作');
 return subscriptionInfo();
}
export async function persistNative(){await save(()=>{});}

export const renderLocalSubscription=request=>subscribe(request);
