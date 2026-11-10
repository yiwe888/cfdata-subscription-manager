import {redact} from './auth.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
export async function downloadSource(url,signal,redirects=0){
 if(redirects>5)throw Error('源重定向过多');const u=new URL(url);if(!['http:','https:'].includes(u.protocol))throw Error('源协议无效');
 return new Promise((resolve,reject)=>{
  const req=(u.protocol==='https:'?https:http).get(u,{family:4,signal,headers:{'User-Agent':'CFData-Local-Scheduler/1.0','Cache-Control':'no-cache'}},res=>{
   if([301,302,303,307,308].includes(res.statusCode)&&res.headers.location){res.resume();resolve(downloadSource(new URL(res.headers.location,u).href,signal,redirects+1));return;}
   if(res.statusCode!==200){res.resume();reject(Error('源下载 HTTP '+res.statusCode));return;}
   let size=0;const chunks=[];res.on('data',b=>{size+=b.length;if(size>5*1024*1024){req.destroy(Error('候选源超过 5 MB'));return;}chunks.push(b);});res.on('error',reject);res.on('end',()=>{const text=Buffer.concat(chunks).toString('utf8');if(!text.trim()||/^\s*<!doctype html|^\s*<html/i.test(text))reject(Error('候选源为空或返回网页'));else resolve(text);});
  });req.on('error',reject);
 });
}
export const defaults={enabled:false,time:'03:00',sourceURL:'https://bestcf.pages.dev/random-region/US/all.txt',managementProxy:'',port:443,threads:30,delay:200,resultLimit:2000,speedThreads:1,speedMin:10,keep:200,minPublish:1,speedURL:'auto',scanMode:'tcping',relink:false,maxMinutes:180};
export function validate(input){
 const c={...defaults,...input};
 const u=new URL(c.sourceURL);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('源地址必须是无账号密码的 HTTP/HTTPS URL');
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(c.time))throw Error('时间格式应为 HH:MM');
 for(const [k,min,max] of [['port',1,65535],['threads',1,100],['delay',1,10000],['resultLimit',1,10000],['speedThreads',1,5],['keep',1,500],['minPublish',1,500],['maxMinutes',1,360]])if(!Number.isInteger(c[k])||c[k]<min||c[k]>max)throw Error(k+' 超出范围 '+min+'–'+max);
 if(!Number.isFinite(c.speedMin)||c.speedMin<=0||c.speedMin>1000)throw Error('最低速度必须大于 0 MB/s');
 if(c.minPublish>c.keep)throw Error('最少发布数量不能大于保留数量');
 if(!['tcping','httping'].includes(c.scanMode))throw Error('扫描方式无效');
 if(c.speedURL!=='auto'){const s=new URL(c.speedURL.includes('://')?c.speedURL:'https://'+c.speedURL);if(!['http:','https:'].includes(s.protocol)||s.username||s.password)throw Error('测速 URL 无效');}
 if(c.managementProxy){const p=new URL(c.managementProxy);if(!['http:','https:','socks5:','socks5h:'].includes(p.protocol))throw Error('资料下载代理格式无效');} c.enabled=!!c.enabled;c.relink=!!c.relink;return Object.fromEntries(Object.keys(defaults).map(k=>[k,c[k]]));
}
export function csvRows(text){
 const rows=[];let row=[],v='',q=false;text=text.replace(/^\uFEFF/,'');
 for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){if(q&&text[i+1]==='"'){v+='"';i++;}else q=!q;}else if(ch===','&&!q){row.push(v);v='';}else if(ch==='\n'&&!q){row.push(v.replace(/\r$/,''));rows.push(row);row=[];v='';}else v+=ch;}
 if(q)throw Error('CSV 格式不完整');if(v||row.length){row.push(v.replace(/\r$/,''));rows.push(row);}return rows;
}
export function qualified(text,c){
 const [header,...rows]=csvRows(text);if(!header)throw Error('没有测速结果');
 const col=label=>{const i=header.indexOf(label);if(i<0)throw Error('结果缺少字段：'+label);return i;};
 const ip=col('IP地址'),port=col('端口号'),delay=col('网络延迟'),speed=col('下载速度');const seen=new Set();
 return rows.map(r=>({address:r[ip],port:Number(r[port]),delay:parseFloat(r[delay]),speed:parseFloat(r[speed]),unit:r[speed]})).filter(r=>{
  if(!r.address||!/^([a-zA-Z0-9.:-]+)$/.test(r.address)||!Number.isInteger(r.port)||r.port<1||r.port>65535||!Number.isFinite(r.delay)||r.delay<0||r.delay>c.delay||!Number.isFinite(r.speed)||r.speed<c.speedMin||!/MB\/s/i.test(r.unit))return false;
  const key=r.address+':'+r.port;if(seen.has(key))return false;seen.add(key);return true;
 }).sort((a,b)=>b.speed-a.speed||a.delay-b.delay).slice(0,c.keep);
}
export function listText(rows){return rows.map(r=>(r.address.includes(':')?'['+r.address+']':r.address)+':'+r.port+'#CFData '+r.delay+'ms '+r.speed+'MB/s').join('\n');}
export function nextRun(c,now=Date.now()){
 if(!c.enabled)return null;const [h,m]=c.time.split(':').map(Number);const d=new Date(now+8*3600000);let n=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),h-8,m);if(n<=now)n+=86400000;return new Date(n).toISOString();
}
export async function createScheduler({dir,bin,publish,readPublished,isBusy=()=>false,runEngine=null}){
 const base=path.join(dir,'cfdata');await fs.mkdir(base,{recursive:true,mode:0o700});
 async function read(name,fallback){try{return JSON.parse(await fs.readFile(path.join(base,name),'utf8'));}catch(e){if(e.code==='ENOENT')return fallback;throw e;}}
 async function save(name,data){const file=path.join(base,name),tmp=file+'.'+randomUUID()+'.tmp';await fs.writeFile(tmp,JSON.stringify(data,null,2),{mode:0o600});await fs.rename(tmp,file);}
 let config=validate(await read('config.json',defaults)),history=await read('history.json',[]),state={running:false,status:'待运行'},child=null,cancelled=false,busy=false,next=nextRun(config),log='',currentJob=null,downloadAbort=null;
 function status(){const safe=c=>({...c,managementProxy:'',hasManagementProxy:!!c.managementProxy});return {config:safe(config),state:{...state,status:redact(state.status)},history:history.map(({before,text,...r})=>({...r,config:safe(r.config),error:r.error?redact(r.error):undefined})),nextRun:next,log:redact(log),engine:'CFData-WEB v1.8.5'};}
 function append(data){log=(log+String(data).replace(/\x1b\[[0-9;]*m/g,'')).slice(-18000);}
 async function execute(args,cwd,minutes){
  return new Promise((resolve,reject)=>{child=spawn(bin,args,{cwd,env:{...process.env,GOMAXPROCS:'1',GOMEMLIMIT:'220MiB',HTTP_PROXY:'',HTTPS_PROXY:'',ALL_PROXY:'',http_proxy:'',https_proxy:'',all_proxy:''},stdio:['ignore','pipe','pipe']});let timed=false,killTimer;
   child.stdout.on('data',append);child.stderr.on('data',append);const timer=setTimeout(()=>{timed=true;child?.kill('SIGTERM');killTimer=setTimeout(()=>child?.kill('SIGKILL'),3000);},minutes*60000);
   child.once('error',e=>{clearTimeout(timer);clearTimeout(killTimer);child=null;reject(e);});
   child.once('close',(code)=>{clearTimeout(timer);clearTimeout(killTimer);child=null;if(cancelled)reject(Error('任务已停止，保留原订阅'));else if(timed)reject(Error('任务超过时限，保留原订阅'));else if(code!==0)reject(Error('CFData 执行失败（退出码 '+code+'），查看日志'));else resolve();});
  });
 }
 async function finishRun(c,preview){
  const id=new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,8),job=path.join(base,id);currentJob=job;
  const startedAt=new Date().toISOString();let record={id,startedAt,config:c,preview,status:'失败',count:0};
  try{
   await fs.mkdir(job,{mode:0o700});const before=await readPublished();
   let sourceArgs=['-nsbsourceurl',c.sourceURL];
   if(!c.managementProxy){
    state.status='正在下载最新候选源（IPv4）';downloadAbort=new AbortController();let content;
    for(let attempt=1;attempt<=3;attempt++){try{content=await downloadSource(c.sourceURL,AbortSignal.any([downloadAbort.signal,AbortSignal.timeout(45000)]));break;}catch(e){append('源下载尝试 '+attempt+'：'+e.message+'\n');if(cancelled||attempt===3)throw e;}}
    downloadAbort=null;if(cancelled)throw Error('任务已停止');await fs.writeFile(path.join(job,'source.txt'),content,{mode:0o600});append('已读取最新候选源 '+Buffer.byteLength(content)+' 字节\n');sourceArgs=['-nsbfile',path.join(job,'source.txt')];
   }
   const args=['-cli','-config',path.join(base,'engine-config.json'),'-mode','nsb','-proxy',c.managementProxy,...sourceArgs,'-nsbfallbackport',String(c.port),'-nsbthreads',String(c.threads),'-nsbdelay',String(c.delay),'-nsbresultlimit',String(c.resultLimit),'-nsbspeedtest',String(c.speedThreads),'-nsbspeedmin',String(c.speedMin),'-nsbspeedlimit',String(c.keep),'-nsburl',c.speedURL,'-nsbtls=true','-relink='+c.relink,'-scanmode',c.scanMode,'-out','results.csv','-outformat','csv','-outfields','ip,port,latency,speed','-outqualified','qualified','-outendrow','0','-github=false','-edgetunnel=false','-skipgeo=true','-nocolor=true','-progress=true'];
   // The upstream CLI creates its configuration and exits on first launch.
   const exists=await fs.access(path.join(base,'engine-config.json')).then(()=>true,()=>false);
   if(!exists){state.status='初始化测速程序';await (runEngine||execute)(args,job,1);}
   if(cancelled)throw Error('任务已停止');state.status='正在优选与测速';await (runEngine||execute)(args,job,c.maxMinutes);
   const raw=await fs.readFile(path.join(job,'results.csv'),'utf8').catch(()=>{throw Error('本轮没有合格导出结果，保留原订阅');});
   const rows=qualified(raw,c);if(rows.length<c.minPublish)throw Error('仅 '+rows.length+' 个地址达标，低于最少发布数量 '+c.minPublish+'，保留原订阅');
   if(cancelled)throw Error('任务已停止，保留原订阅');const text=listText(rows);record={...record,count:rows.length,rows,text,before};
   if(!preview){if(await readPublished()!==before)throw Error('检测期间优选列表被手动修改，本轮未覆盖');await publish(text);}
   record.status=preview?'预览完成，未发布':'已发布';state={running:true,status:record.status,count:rows.length};
  }catch(e){record.error=redact(e.message);state={running:true,status:redact(e.message)};}
  finally{
   record.finishedAt=new Date().toISOString();history=[record,...history].slice(0,10);
   try{await save('history.json',history);await fs.writeFile(path.join(base,'last.log'),redact(log),{mode:0o600});}catch(e){append('\n保存历史失败：'+e.message);}
   await fs.rm(job,{recursive:true,force:true}).catch(()=>{});currentJob=null;busy=false;state.running=false;
  }
 }
 async function start({preview=false,override=null}={}){if(busy||isBusy())throw Error('已有检测任务运行，请等待结束');const c=validate(override?{...config,...override,enabled:false}:config);busy=true;cancelled=false;log='';state={running:true,status:'准备运行',startedAt:new Date().toISOString(),preview};void finishRun(c,preview);return status();}
 const timer=setInterval(()=>{if(next&&Date.now()>=Date.parse(next)&&!busy&&!isBusy()){next=nextRun(config);start().catch(e=>{state={running:false,status:e.message};});}},15000);timer.unref();
 return {status,busy:()=>busy,async configure(input){if(busy)throw Error('任务运行中，请先停止再修改参数');const c=validate({...input,managementProxy:input.clearManagementProxy?'':input.managementProxy||config.managementProxy});await save('config.json',c);config=c;next=nextRun(c);return status();},start,
  stop(){cancelled=true;downloadAbort?.abort();const p=child;p?.kill('SIGTERM');setTimeout(()=>{if(child===p)p?.kill('SIGKILL');},3000).unref();return status();},
  async publishResult(id){if(busy||isBusy())throw Error('任务运行中不能发布');busy=true;try{const r=history.find(x=>x.id===id);if(!r||r.status!=='预览完成，未发布'||!r.text)throw Error('此结果不可发布');if(Date.now()-Date.parse(r.finishedAt)>86400000)throw Error('测试结果已超过一天，请重新检测');if(await readPublished()!==r.before)throw Error('优选列表已经变化，请重新运行');await publish(r.text);r.status='已发布';r.preview=false;r.publishedAt=new Date().toISOString();await save('history.json',history);state={running:false,status:'已发布测试结果',count:r.count};return status();}finally{busy=false;}},
  async restore(id){if(busy||isBusy())throw Error('任务运行中不能回退');busy=true;try{const r=history.find(x=>x.id===id);if(!r||typeof r.before!=='string')throw Error('没有可恢复的版本');await publish(r.before);state={running:false,status:'已恢复该轮发布前的优选列表'};return status();}finally{busy=false;}},
  close(){clearInterval(timer);cancelled=true;downloadAbort?.abort();child?.kill('SIGTERM');}
 };
}
