import {frameHeaders} from './frame-policy.mjs';
import {checkCandidates} from './candidate-proxy-check.mjs';
import {createMaintenance} from './maintenance.mjs';
import {managerRelease} from './manager-release.mjs';
import {createUpdateChecker} from './update-check.mjs';
import {createAuth,redact,injectManagementBridge} from './auth.mjs';
import {createScheduler} from './cfdata-scheduler.mjs';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import worker,{MD5MD5,生成随机IP} from './edge-worker.mjs';
import {handleNative,localSubscriptionPath,validSubscriptionToken,subscriptionInfo,manageSubscription,persistNative,renderLocalSubscription} from './native.mjs';
import {compileSubscription} from './local/app/src/importer.mjs';
import {createTester} from './local/app/tester.mjs';
import {nativeFetchList,nativeResolve} from './native-resolve.mjs';
import {BlockList,isIP} from 'node:net';
import {createBatchProber} from './batch-prober.mjs';
import {createPoolStore} from './pool-store.mjs';
import {createRanker} from './ranker.mjs';
for(const method of ['log','warn','error']){const output=console[method].bind(console);console[method]=(...args)=>output(...args.map(v=>redact(v instanceof Error?v.message:typeof v==='string'?v:JSON.stringify(v))));}
const root=path.dirname(fileURLToPath(import.meta.url)),dir=process.env.LOCAL_DATA_DIR||'/data';
const allowedOrigins=[process.env.PUBLIC_ORIGIN||'http://127.0.0.1:'+(process.env.PORT||3101),...(process.env.ADDITIONAL_ORIGINS||'').split(',').filter(Boolean)];
for(const value of allowedOrigins){const u=new URL(value);if(!['http:','https:'].includes(u.protocol)||u.origin!==value)throw Error('Invalid allowed origin');}
const originByHost=new Map(allowedOrigins.map(value=>[new URL(value).host,value]));
if(originByHost.size!==allowedOrigins.length)throw Error('Duplicate allowed host');
const auth=await createAuth({dir,origin:process.env.PUBLIC_ORIGIN||'http://127.0.0.1:'+(process.env.PORT||3101),allowMigration:process.env.AUTH_MIGRATION_ACK==='1',allowedOrigins});
const authBridge=await fs.readFile(path.join(root,'auth-bridge.js'),'utf8');
const updates=createUpdateChecker();
const kvdir=path.join(dir,'kv');await fs.mkdir(kvdir,{recursive:true,mode:0o700});
const admin=await fs.readFile(path.join(root,'edge-admin.html'),'utf8'),banner=await fs.readFile(path.join(root,'edge-banner.html'),'utf8');
let cfRanges=new BlockList();
const pools=await createPoolStore(dir,path.join(root,'domains'),url=>nativeFetchList(url,AbortSignal.timeout(20000)),files=>{const next=new BlockList();for(const [file,family] of [['cf-v4.txt','ipv4'],['cf-v6.txt','ipv6']])for(const cidr of files[file].trim().split(/\s+/)){const [address,prefix]=cidr.split('/');next.addSubnet(address,Number(prefix),family);}cfRanges=next;});
const batchProber=createBatchProber(path.join(root,'local'),{check:(...args)=>cfRanges.check(...args)});
const ranker=createRanker(path.join(root,'local'));
let writeQueue=Promise.resolve();
const kv={async get(key,type){if(!/^[A-Za-z0-9_.-]+$/.test(key)||key.startsWith('.'))throw Error('Invalid key');try{const s=await fs.readFile(path.join(kvdir,key),'utf8');return type==='json'?JSON.parse(s):s;}catch(e){if(e.code==='ENOENT')return null;throw e;}},put(key,value){if(key==='log.json')value=JSON.stringify(JSON.parse(String(value)),(_k,v)=>typeof v==='string'?redact(v):v);if(!/^[A-Za-z0-9_.-]+$/.test(key)||key.startsWith('.'))throw Error('Invalid key');const job=writeQueue.then(async()=>{await fs.writeFile(path.join(kvdir,key)+'.tmp',String(value),{mode:0o600});await fs.rename(path.join(kvdir,key)+'.tmp',path.join(kvdir,key));});writeQueue=job.catch(()=>{});return job;}};
const env={KV:kv,ADMIN:randomBytes(24).toString('hex'),KEY:randomBytes(24).toString('hex'),UUID:'00000000-0000-4000-8000-000000000001'};
const cf={colo:'LOCAL',asn:0,asOrganization:'本地软路由',country:'XX',city:'Local',timezone:'Asia/Shanghai',httpProtocol:'HTTP/1.1',tlsVersion:'本地管理'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
const background=new Set();
let scheduler;
const maintenance=await createMaintenance(dir,()=>background.size>0||speedBusy||scheduler?.busy()||!ranker.status().done||!batchProber.status().done);
process.on('SIGUSR2',()=>{maintenance.enter().catch(()=>console.error('Maintenance activation failed'));});
process.on('SIGUSR1',()=>{maintenance.leave().catch(()=>console.error('Maintenance release failed'));});
async function native(request,route){const url=new URL(request.url);url.pathname=route;return handleNative(new Request(url,request),'');}
async function official(request){
 const url=new URL(request.url);url.protocol='https:';
 const headers=new Headers(request.headers);headers.set('Cookie','auth='+await MD5MD5((headers.get('User-Agent')||'null')+env.KEY+env.ADMIN));
 const forwarded=new Request(url,{method:request.method,headers,...(!['GET','HEAD'].includes(request.method)?{body:await request.arrayBuffer()}: {})});
 Object.defineProperty(forwarded,'cf',{value:cf});
 return worker.fetch(forwarded,env,{waitUntil:promise=>{const task=Promise.resolve(promise).catch(()=>{});background.add(task);task.finally(()=>background.delete(task));}});
}
async function syncPreferred(request){
 const config=JSON.parse(await kv.get('config.json')||'{}');let ips=await kv.get('ADD.txt')||'';
 if(config.优选订阅生成?.本地IP库?.随机IP){
  const req=new Request('https://localhost/');Object.defineProperty(req,'cf',{value:cf});
  const result=await 生成随机IP(req,Math.min(100,config.优选订阅生成.本地IP库.随机数量||16),443);ips=result[1];
 }
 if(ips==='null')ips='';
 return native(new Request(request.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({yx:ips,yxURL:''})}),'/native/api/config');
}
let speedBusy=false;
async function speed(request){
 if(scheduler.busy())return json({error:"请等待 CFData 优选结束"},409);
 if(!ranker.status().done)return json({error:'请等待真实测速排名完成'},409);
 if(speedBusy)return json({error:'已有下载测速进行中，请稍后重试'},409);speedBusy=true;
 try{
  const input=await request.json(),source=await(await handleNative(new Request(new URL('/native/source',request.url)),'')).json();
  const host=String(input.address).replace(/^\[|\]$/g,'');const ips=(host.includes(':')?'['+host+']':host)+':'+Number(input.port||443);
  const links=compileSubscription({node:source.node,name:source.name,mode:'cdn',cdnConfirmed:true,keepOriginal:false,ips}).nodes.split('\n');
  const tester=createTester(path.join(root,'local')),key=randomBytes(32).toString('hex'),headers={Authorization:'Bearer '+key,'Content-Type':'application/json'};
  const started=await tester(new Request('http://localhost/api/checks',{method:'POST',headers,body:JSON.stringify({kind:'speed',links})}),key);if(started.status!==202)throw Error('测速任务无法启动');
  for(let i=0;i<120;i++){await new Promise(r=>setTimeout(r,150));const state=await(await tester(new Request('http://localhost/api/checks',{headers}),key)).json();if(!state.done)continue;if(state.error)throw Error(state.error);const row=state.results[0];if(row.status!=='测速完成')throw Error(row.status+(row.error?'：'+row.error:''));return json({success:true,mbps:row.mbps,bytes:row.bytes,sampleLimit:1048576});}
  throw Error('测速超时');
 }catch(e){return json({error:redact(e.message),success:false},400);}finally{speedBusy=false;}
}
scheduler=await createScheduler({dir,bin:path.join(root,'tools','cfdata'),verifyCandidates:async(rows,signal,progress)=>{const source=await(await handleNative(new Request('http://localhost/native/source'),'')).json();return checkCandidates({source,rows,root:path.join(root,'local'),signal,progress});},readPublished:async()=>await kv.get('ADD.txt')||'',isBusy:()=>maintenance.blocked()||!auth.initialized()||speedBusy||!ranker.status().done||!batchProber.status().done,publish:async text=>{
 const cfg=JSON.parse(await kv.get('config.json')||'{}');
 if(cfg.优选订阅生成?.本地IP库?.随机IP)throw Error('请先在订阅管理中选择自定义优选模式');
 await kv.put('ADD.txt',text);
}});
process.on('SIGTERM',()=>{scheduler.close();server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),4000).unref();});
async function handle(request,peer){
 const url=new URL(request.url),route=url.pathname;
 if(!allowedOrigins.includes(url.origin))return json({error:'Host不匹配，请设置PUBLIC_ORIGIN'},421);
 if(route==='/health')return json({ok:true,initialized:auth.initialized(),maintenance:maintenance.status()});
 if(process.env.MANAGEMENT_NO_LOGIN==='1'&&['/login','/setup','/logout'].includes(route))return new Response(null,{status:302,headers:{Location:'/admin'}});
 if((route==='/login'||route==='/setup')&&request.method==='GET')return new Response(await fs.readFile(path.join(root,'auth.html')),{headers:{'Content-Type':'text/html; charset=utf-8'}});
 const authResponse=await auth.route(request,peer);if(authResponse)return authResponse;
 const publicSubscription=route==='/sub'||route.startsWith('/native/sub/');
 if(publicSubscription){
  if(!['GET','HEAD'].includes(request.method))return json({error:'Method not allowed'},405);
  const token=route==='/sub'?url.searchParams.get('token'):route.slice('/native/sub/'.length);
  if(!validSubscriptionToken(token))return json({error:'订阅不存在'},404);
 }else{
  const denied=auth.guard(request);if(denied){if(request.method==='GET'&&(request.headers.get('accept')||'').includes('text/html'))return new Response(null,{status:302,headers:{Location:'/login'}});return denied;}
 }
 if(route==='/local/overview')return new Response(await fs.readFile(path.join(root,'manager-overview.html')),{headers:{'Content-Type':'text/html; charset=utf-8'}});
 if(route==='/local/updates'){
  if(request.method==='GET')return json(updates.status());
  if(request.method==='POST')return json(await updates.check());
  return json({error:'Method not allowed'},405);
 }
 if(route==='/local/system')return new Response(await fs.readFile(path.join(root,'manager-system.html')),{headers:{'Content-Type':'text/html; charset=utf-8'}});
 if(route==='/local/manager.css')return new Response(await fs.readFile(path.join(root,'manager.css')),{headers:{'Content-Type':'text/css; charset=utf-8'}});
 if(route==='/local/manager-version')return Response.json(managerRelease);
 if(route==='/auth-bridge.js')return new Response(authBridge,{headers:{'Content-Type':'text/javascript'}});
 if((route==='/local/security'||route==='/logout'))return new Response(await fs.readFile(path.join(root,'security.html')),{headers:{'Content-Type':'text/html; charset=utf-8'}});
 if(route==='/admin/init'&&request.method!=='POST')return json({error:'重置需要POST及CSRF令牌'},405);
 if(route==='/local/subscription'){
  if(request.method==='GET'){await persistNative();return json(subscriptionInfo());}
  if(request.method==='POST'){const input=await request.json();return json(await manageSubscription(input.action,input.token));}
  return json({error:'Method not allowed'},405);
 }
 if(!['GET','HEAD'].includes(request.method)&&request.headers.get('Origin')&&request.headers.get('Origin')!==url.origin)return json({error:'跨站请求被拒绝'},403);
 if(scheduler.busy()&&!['GET','HEAD'].includes(request.method)&&['/native/source','/native/api/config','/admin/config.json','/admin/init'].includes(route))return json({error:'检测中不能修改原始节点或订阅配置，请等待结束'},409);
 if(route==='/local/cfdata')return new Response(await fs.readFile(path.join(root,'cfdata.html')),{headers:{'Content-Type':'text/html; charset=utf-8'}});
 if(route.startsWith('/local/cfdata/')){
  try{
   const action=route.slice('/local/cfdata/'.length);
   if(action==='status'&&request.method==='GET')return json(scheduler.status());
   if(request.method!=='POST')return json({error:'Method not allowed'},405);
   if(action==='upload')return json(await scheduler.upload(await request.json()));
   if(action==='config')return json(await scheduler.configure(await request.json()));
   if(action==='start'){const input=await request.json();return json(await scheduler.start({preview:input.preview===true}),202);}
   if(action==='stop')return json(scheduler.stop());
   if(action==='publish')return json(await scheduler.publishResult((await request.json()).id));
   if(action==='restore')return json(await scheduler.restore((await request.json()).id));
   return json({error:'Not found'},404);
  }catch(e){return json({error:redact(e.message)},400);}
 }
 if(scheduler.busy()&&['/local/rank/start','/local/batch-start','/local/probe','/local/domain-probe','/local/speed'].includes(route))return json({error:'CFData 优选运行中，请稍后再检测'},409);
 if(route==='/')return new Response(null,{status:302,headers:{Location:'/local/overview'}});
 if(route==='/health')return json({ok:true,mode:'edgetunnel-local',version:'test-1'});
 if(route==='/version')return json({Version:20261008222327,local:true});
 if(route==='/admin'){
  return new Response(admin.replace('__LOCAL_BANNER__',banner).replace('__LOCAL_BOOT__','').replace('<head>','<head><script>window.EDTLOCAL={mode:"original-node"};</script>'),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
 }
 if(route==='/local/bridge.js')return new Response(await fs.readFile(path.join(root,'edge-bridge.js')),{headers:{'Content-Type':'text/javascript; charset=utf-8'}});
 if(route==='/local/ips/'||route==='/local/ips')return new Response(await fs.readFile(path.join(root,'ips','index.html')),{headers:{'Content-Type':'text/html; charset=utf-8'}});
 if(route==='/local/pools/status')return json(pools.status());
 if(route==='/local/pools/update'&&request.method==='POST'){try{return json({success:true,...await pools.update()});}catch(e){return json({success:false,error:redact(e.message),retained:true,...pools.status()},502);}}
 if(route==='/local/rank/status')return json(ranker.status());
 if(route==='/local/rank/stop'&&request.method==='POST'){await ranker.stop();return json({ok:true});}
 if(route==='/local/rank/start'&&request.method==='POST'){if(speedBusy||!batchProber.status().done)return json({error:'请先停止其他节点检测'},409);try{const source=await(await handleNative(new Request(new URL('/native/source',request.url)),'')).json();if(!source.node)throw Error('请先保存原始节点');return json(await ranker.start(await request.json(),source));}catch(e){return json({error:redact(e.message)},400);}}
 if(route==='/local/rank/export'&&request.method==='POST'){try{return new Response(ranker.export((await request.json()).addresses),{headers:{'Content-Type':'text/plain; charset=utf-8','Content-Disposition':'attachment; filename="ranked-nodes.txt"'}});}catch(e){return json({error:redact(e.message)},400);}}
 if(route==='/local/batch-status')return json(batchProber.status());
 if(route==='/local/batch-start'&&request.method==='POST'){if(!ranker.status().done)return json({error:'请先停止真实测速排名'},409);const source=await(await handleNative(new Request(new URL('/native/source',request.url)),'')).json();const input=await request.json();if(input.entranceOnly!==true&&!source.node)return json({error:'真实代理检测需要先保存原始节点'},400);return json(await batchProber.start(input,source));}
 if(route==='/local/batch-stop'&&request.method==='POST'){await batchProber.stop();return json({ok:true});}
 if(route==='/local/probe'){const input=await request.clone().json();if(input.batchId)return json(await batchProber.result(input.batchId,input.address,input.port));return native(request,'/native/api/preferred/probe');}
 if(route==='/local/domain-probe'&&request.method==='POST'){
  const input=await request.clone().json(),domain=String(input.address||'').toLowerCase();
  if(isIP(domain)||!/^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain))return json({error:'请填写域名，不是 IP 地址'},400);
  if(input.batchId)return json(await batchProber.result(input.batchId,domain,input.port));
  const addresses=(await nativeResolve(domain)).map(a=>a.address);
  const matched=addresses.filter(a=>cfRanges.check(a,isIP(a)===6?'ipv6':'ipv4'));
  if(!matched.length)return json({success:false,error:'域名当前没有解析到 Cloudflare 公网网段',addresses});
  const response=await native(request,'/native/api/preferred/probe');const result=await response.json();return json({...result,addresses:matched,cloudflare:true},response.status);
 }
 if(route.startsWith('/local/domains/')){
  const name=route.slice('/local/domains/'.length)||'index.html';
  if(!['index.html','script.js','local-enhancements.js','style.css','cf_domains.txt'].includes(name))return json({error:'Not found'},404);
  return new Response(name==='cf_domains.txt'?pools.read(name):await fs.readFile(path.join(root,'domains',name)),{headers:{'Content-Type':name.endsWith('.html')?'text/html; charset=utf-8':name.endsWith('.js')?'text/javascript; charset=utf-8':name.endsWith('.css')?'text/css; charset=utf-8':'text/plain; charset=utf-8'}});
 }
 if(route==='/local/list'){
  const source=new URL(url.searchParams.get('url'));
  const bundled=source.hostname==='www.cloudflare.com'&&/^\/ips-v[46]\/?$/.test(source.pathname);
  const text=bundled?pools.read(source.pathname.includes('v4')?'cf-v4.txt':'cf-v6.txt'):await nativeFetchList(source.href,request.signal);
  return new Response(text,{headers:{'Content-Type':'text/plain; charset=utf-8'}});
 }
 if(route==='/local/speed')return speed(request);
 if(route.startsWith('/native/'))return handleNative(request,'');
 if(route==='/sub'||route==='/local/download'){
  const sync=await syncPreferred(request);if(!sync.ok)return sync;
  const target=route==='/local/download'?'raw':url.searchParams.get('target')||(url.searchParams.has('clash')?'clash':url.searchParams.has('sb')?'singbox':url.searchParams.has('b64')?'base64':null);
  const next=new URL(localSubscriptionPath(),request.url);if(target)next.searchParams.set('target',target==='mixed'?'raw':target);
  return renderLocalSubscription(new Request(next,{headers:request.headers}));
 }
 if(route==='/admin/config.json'&&request.method==='GET'){
  const result=await official(request);if(!result.ok)return result;const config=await result.json();
  const source=await(await handleNative(new Request(new URL('/native/source',request.url)),'')).json();
  if(source.node){const p=(await import('./local/app/tester.mjs')).convert(source.node,0);config.LINK=source.node;config.UUID=p.uuid;config.HOST=p['ws-opts'].headers.Host||p.server;config.HOSTS=[config.HOST];config.PATH=p['ws-opts'].path;config.完整节点路径=config.PATH;config.Fingerprint=p['client-fingerprint'];config.ALPN=(p.alpn||[]).join(',');config.本地原始协议=p.type;}
  await persistNative();
  if(config.优选订阅生成)config.优选订阅生成.TOKEN=subscriptionInfo().token||'';
  return json(config);
 }
 if(route.startsWith('/admin/'))return official(request);
 return json({error:'本地版仅提供管理、优选和订阅；代理由原始服务端处理'},404);
}
const server=http.createServer(async(req,res)=>{
 const release=req.url==='/health'?()=>{}:maintenance.acquire();
 if(!release){res.writeHead(503,{'Content-Type':'application/json','Retry-After':'30','Connection':'close'});res.end(JSON.stringify({error:'平台维护中，请稍后重试'}));return;}
 try{const chunks=[];let length=0;for await(const chunk of req){length+=chunk.length;if(length>2097152){res.writeHead(413);res.end('输入过长');return;}chunks.push(chunk);}const requestOrigin=originByHost.get(req.headers.host);if(!requestOrigin){res.writeHead(421);res.end('Host not allowed');return;}if(!req.url.startsWith('/')||/^[/][\/\\]/.test(req.url)){res.writeHead(400);res.end('Invalid target');return;}const request=new Request(new URL(req.url,requestOrigin).href,{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});const result=await handle(request,req.socket.remoteAddress);let output=await result.arrayBuffer();if((result.headers.get('Content-Type')||'').includes('text/html')&&!['/login','/setup'].includes(new URL(request.url).pathname)){output=Buffer.from(injectManagementBridge(Buffer.from(output).toString('utf8')));}res.writeHead(result.status,{...Object.fromEntries(result.headers),'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',...frameHeaders(new URL(request.url).pathname)});res.end(req.method==='HEAD'?'':Buffer.from(output));}catch(e){res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:redact(e.message)}));}finally{release();}
});
server.listen(Number(process.env.PORT||3101),process.env.HOST||'127.0.0.1',()=>console.log('edgetunnel 本地适配版已启动'));
