import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import http from 'node:http';
import https from 'node:https';
import tls from 'node:tls';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
export function convert(link,index){
 const name='node-'+index;
 let p;
 if(link.startsWith('vmess://')){
  const n=JSON.parse(Buffer.from(link.slice(8),'base64').toString());
  if(n.net!=='ws'||n.tls!=='tls')throw Error('unsupported');
  p={name,type:'vmess',server:n.add,port:Number(n.port),uuid:n.id,alterId:Number(n.aid||0),cipher:n.scy||'auto',tls:true,servername:n.sni||n.add,network:'ws','ws-opts':{path:n.path||'/',headers:{Host:n.host}},'client-fingerprint':n.fp||'chrome'};
  if(n.alpn)p.alpn=String(n.alpn).split(',');
  if([true,1,'1','true'].includes(n.allowInsecure))throw Error('unsupported');
 }else{
  const n=new URL(link),q=n.searchParams;
  if(n.protocol!=='vless:'||q.get('type')!=='ws'||q.get('security')!=='tls'||q.get('flow'))throw Error('unsupported');
  if(['1','true'].includes(q.get('allowInsecure')))throw Error('unsupported');
  p={name,type:'vless',server:n.hostname.replace(/^\[|\]$/g,''),port:Number(n.port||443),uuid:decodeURIComponent(n.username),tls:true,servername:q.get('sni')||n.hostname,network:'ws','ws-opts':{path:q.get('path')||'/',headers:{Host:q.get('host')||n.hostname}},'client-fingerprint':q.get('fp')||'chrome'};
  if(q.get('alpn'))p.alpn=q.get('alpn').split(',');
 }
 if(!p.server||!Number.isInteger(p.port)||p.port<1||p.port>65535||!p.uuid)throw Error('unsupported');
 p.alpn=['http/1.1'];
 return p;
}
const freePort=()=>new Promise((resolve,reject)=>{const s=net.createServer();s.once('error',reject);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
export function download(port,limit=1048576,timeout=15000){
 return new Promise((resolve,reject)=>{
  let tunnel,request,socket,agent,done=false;const start=performance.now();let bytes=0;
  const finish=(err)=>{if(done)return;done=true;clearTimeout(timer);request?.destroy();tunnel?.destroy();socket?.destroy();agent?.destroy();err?reject(err):resolve({bytes,mbps:Number((bytes*8/((performance.now()-start)/1000)/1e6).toFixed(2))});};
  const timer=setTimeout(()=>finish(Error('timeout')),timeout);
  tunnel=http.request({host:'127.0.0.1',port,method:'CONNECT',path:'speed.cloudflare.com:443'});
  tunnel.on('error',finish);
  tunnel.on('connect',(res,raw,head)=>{
   socket=raw;if(res.statusCode!==200)return finish(Error('connect'));
   if(head.length)raw.unshift(head);
   socket=tls.connect({socket:raw,servername:'speed.cloudflare.com',rejectUnauthorized:true});
   socket.on('error',finish);
   socket.once('secureConnect',()=>{
   agent=new https.Agent({keepAlive:false});
   agent.createConnection=(_options,callback)=>{if(callback){callback(null,socket);return;}return socket;};
   request=https.request({hostname:'speed.cloudflare.com',path:'/__down?bytes='+limit,method:'GET',agent,headers:{'User-Agent':'Mozilla/5.0','Accept-Encoding':'identity',Connection:'close'}},res=>{
    if(res.statusCode!==200)return finish(Error('HTTP '+res.statusCode));
    res.on('data',b=>{bytes+=b.length;if(bytes>=limit)finish();});
    res.on('end',()=>bytes>=limit?finish():finish(Error('下载样本不足')));res.on('error',finish);
   });request.on('error',finish);request.end();
   });
  });tunnel.end();
 });
}
export function createTester(root,options={}){
 const nodeTimeout=Math.max(100,Math.min(30000,Number(options.timeoutMs)||5000));
 let active=null;
 return async(request,key)=>{
  const url=new URL(request.url);
  const reply=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
  if(request.headers.get('Authorization')!=='Bearer '+key)return reply({error:'管理密钥错误'},401);
  if(request.headers.get('Origin')&&request.headers.get('Origin')!==url.origin)return reply({error:'跨站请求被拒绝'},403);
  if(request.method==='GET')return reply(active?{id:active.id,done:active.done,results:active.results,error:active.error}:{done:true,results:[]});
  if(request.method==='DELETE'){if(active){active.cancelled=true;active.stop?.();}return reply({ok:true});}
  if(request.method!=='POST')return reply({error:'不支持的方法'},405);
  if(active&&!active.done)return reply({error:'已有检测正在进行，请等待完成'},409);
  let input;try{input=await request.json();}catch{return reply({error:'无效输入'},400);}
  if(!Array.isArray(input.links)||!input.links.length||input.links.length>1000||input.links.some(x=>typeof x!=='string'||x.length>12000))return reply({error:'请选择 1–1000 个节点'},400);
  if(!['delay','speed'].includes(input.kind))return reply({error:'无效检测类型'},400);
  if(input.kind==='speed'&&input.links.length>(options.maxSpeedLinks||5))return reply({error:'下载测速数量超过本轮上限'},400);
  const job=active={id:randomBytes(8).toString('hex'),done:false,results:input.links.map((_,index)=>({index,status:'等待检测'}))};
  run(job,input).catch(()=>{if(!job.cancelled)job.error='检测内核无法启动或配置不被支持';}).finally(()=>{job.done=true;});
  return reply({id:job.id},202);
 };
 async function run(job,input){
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'entry-check-'));
  let child;
  const cleanup=()=>{if(child&&child.exitCode===null)child.kill();};
  job.stop=cleanup;
  process.once('exit',cleanup);
  try{
   const proxies=[];
   input.links.forEach((link,i)=>{try{proxies.push(convert(link,i));}catch{job.results[i].status='暂不支持检测';}});
   if(!proxies.length)return;
   const apiPort=await freePort(),proxyPort=await freePort(),secret=randomBytes(24).toString('hex');
   const config={'mixed-port':proxyPort,'bind-address':'127.0.0.1','allow-lan':false,'external-controller':'127.0.0.1:'+apiPort,secret,mode:'rule','log-level':'silent',ipv6:true,proxies,'proxy-groups':[{name:'TEST',type:'select',proxies:proxies.map(p=>p.name)}],rules:['MATCH,TEST']};
   await fs.writeFile(path.join(temp,'config.json'),JSON.stringify(config),{mode:0o600});
   child=spawn(path.join(root,'runtime',process.platform==='win32'?'mihomo.exe':'mihomo'),['-d',temp,'-f',path.join(temp,'config.json')],{windowsHide:true,stdio:'ignore'});
   let failure;child.on('error',e=>{failure=e;});
   const call=(route,options={})=>fetch('http://127.0.0.1:'+apiPort+route,{...options,headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},signal:AbortSignal.timeout(Math.max(8000,nodeTimeout+2000))});
   let ready=false;
   for(let i=0;i<50;i++){if(failure||child.exitCode!==null)throw Error('core');try{if((await call('/version')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}
   if(!ready)throw Error('core');
   let cursor=0;
   async function worker(){
    while(cursor<proxies.length&&!job.cancelled){
     const proxy=proxies[cursor++],index=Number(proxy.name.slice(5)),result=job.results[index];result.status='检测中';
     try{
      if(input.kind==='delay'){
       const samples=[],attempts=Math.max(1,Math.min(5,Number(options.delaySamples)||1));
       let lastError='连接失败';
       for(let sample=0;sample<attempts&&!job.cancelled;sample++){
        try{const response=await call('/proxies/'+proxy.name+'/delay?url='+encodeURIComponent('https://www.gstatic.com/generate_204')+'&timeout='+nodeTimeout);
        const data=await response.json();if(!response.ok||!Number.isFinite(data.delay))throw Error(data.message||'连接超时');samples.push(data.delay);}catch(e){lastError=e.message;}
       }
       Object.assign(result,{attempts,successes:samples.length,samples});
       if(!samples.length)throw Error(lastError);
       const sorted=[...samples].sort((a,b)=>a-b);
       Object.assign(result,{status:'可用',delay:Math.round((sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2)});
      }else{
       const response=await call('/proxies/TEST',{method:'PUT',body:JSON.stringify({name:proxy.name})});if(!response.ok)throw Error();
       Object.assign(result,{status:'测速完成',...await download(proxyPort,options.sampleBytes||1048576,options.downloadTimeout||15000)});
      }
     }catch(error){result.status='超时或连接失败';result.error=error.code||error.message;}
    }
   }
   await Promise.all(Array.from({length:input.kind==='speed'?1:Math.min(32,Math.max(1,Number(options.concurrency)||3))},worker));
  }finally{
   if(child&&child.exitCode===null){const exited=new Promise(r=>child.once('exit',r));child.kill();await Promise.race([exited,new Promise(r=>setTimeout(r,2000))]);}
   process.removeListener('exit',cleanup);
   if(path.dirname(path.resolve(temp))!==path.resolve(os.tmpdir())||!path.basename(temp).startsWith('entry-check-'))throw Error('Invalid temporary directory');
   await fs.rm(temp,{recursive:true,force:true,maxRetries:3,retryDelay:200});
  }
 }
}

