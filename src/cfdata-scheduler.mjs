import {redact} from './auth.mjs';
import {isIP} from 'node:net';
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
export const defaults={enabled:false,time:'03:00',scheduleMode:'daily',intervalMinutes:60,sourceType:'url',uploadedFile:null,officialIP:4,officialDC:'',sourceURL:'https://bestcf.pages.dev/random-region/US/all.txt',managementProxy:'',port:443,threads:30,delay:200,resultLimit:2000,speedThreads:1,speedMin:10,keep:200,minPublish:1,speedURL:'auto',scanMode:'tcping',relink:false,maxMinutes:180};
export function validate(input){
 const c={...defaults,...input};
 if(!['url','file','official'].includes(c.sourceType))throw Error('候选来源无效');
 if(![4,6].includes(c.officialIP)||!/^([A-Za-z]{3})?$/.test(c.officialDC))throw Error('官方 IP 类型或数据中心无效');
 if(c.uploadedFile&&(!/^[a-f0-9-]{36}$/.test(c.uploadedFile.id)))throw Error('文件标识无效');
 if(c.sourceType==='file'&&!c.uploadedFile)throw Error('请先上传候选文件');
 if(c.sourceType==='url'){const u=new URL(c.sourceURL);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('源地址必须是无账号密码的 HTTP/HTTPS URL');}
 if(!['daily','interval'].includes(c.scheduleMode))throw Error('定时模式无效');
 if(!Number.isSafeInteger(c.intervalMinutes)||c.intervalMinutes<1||c.intervalMinutes>525600)throw Error('执行间隔须为 1–525600 的整数分钟');
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(c.time))throw Error('时间格式应为 HH:MM');
 for(const [k,min,max] of [['port',1,65535],['threads',1,100],['delay',1,10000],['resultLimit',1,10000],['speedThreads',1,5],['keep',1,500],['minPublish',1,500],['maxMinutes',1,360]])if(!Number.isInteger(c[k])||c[k]<min||c[k]>max)throw Error(k+' 超出范围 '+min+'–'+max);
 if(!Number.isFinite(c.speedMin)||c.speedMin<=0||c.speedMin>1000)throw Error('最低速度必须大于 0 MB/s');
 // minPublish retained only for old configuration compatibility.
 if(!['tcping','httping'].includes(c.scanMode))throw Error('扫描方式无效');
 if(c.speedURL!=='auto'){const s=new URL(c.speedURL.includes('://')?c.speedURL:'https://'+c.speedURL);if(!['http:','https:'].includes(s.protocol)||s.username||s.password)throw Error('测速 URL 无效');}
 if(c.managementProxy){const p=new URL(c.managementProxy);if(!['http:','https:','socks5:','socks5h:'].includes(p.protocol))throw Error('资料下载代理格式无效');} c.enabled=!!c.enabled;c.relink=!!c.relink;return Object.fromEntries(Object.keys(defaults).map(k=>[k,c[k]]));
}
export function csvRows(text){
 const rows=[];let row=[],v='',q=false;text=text.replace(/^\uFEFF/,'');
 for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){if(q&&text[i+1]==='"'){v+='"';i++;}else q=!q;}else if(ch===','&&!q){row.push(v);v='';}else if(ch==='\n'&&!q){row.push(v.replace(/\r$/,''));rows.push(row);row=[];v='';}else v+=ch;}
 if(q)throw Error('CSV 格式不完整');if(v||row.length){row.push(v.replace(/\r$/,''));rows.push(row);}return rows;
}

export function normalizeCandidates(text,fallbackPort=443){
 if(typeof text!=='string')throw Error('候选文件必须是文本');
 const out=[],seen=new Set();let columns=null;
 for(const [index,raw] of text.replace(/^\uFEFF/,'').split(/\r?\n/).entries()){
  let line=raw.trim().replace(/\\+$/,'').trim().split('#')[0].trim();
  if(!line)continue;
  const fail=msg=>{throw Error('候选文件第 '+(index+1)+' 行：'+msg);};
  if(line.includes('/'))fail('不支持 CIDR 网段，请使用官方优选或具体 IP 地址');
  let host,port;
  if(line.includes(',')){
   const cells=csvRows(line)[0].map(x=>x.trim());
   if(!columns){const ip=cells.findIndex(x=>/^(ip|ip地址|address)$/i.test(x)),pt=cells.findIndex(x=>/^(port|端口|端口号)$/i.test(x));if(ip>=0){columns={ip,pt};continue;}}
   host=cells[columns?columns.ip:0];port=cells[columns?columns.pt:1];
  }else{
   const parts=line.split(/\s+/);
   if(parts.length===2){[host,port]=parts;}
   else if(parts.length===1){
    const bracket=line.match(/^\[([^\]]+)\](?::(\d+))?$/);
    if(bracket){host=bracket[1];port=bracket[2];}
    else if(isIP(line)){host=line;}
    else {const match=line.match(/^([^:]+):(\d+)$/);if(match){host=match[1];port=match[2];}}
   }
  }
  if(host?.startsWith('[')&&host.endsWith(']'))host=host.slice(1,-1);
  if(!host||!isIP(host))fail('需要有效 IP，可用 IP:端口#备注 或 IP 空格 端口');
  const n=port===undefined||port===''?fallbackPort:Number(port);
  if((port!==undefined&&port!==''&&!/^\d+$/.test(String(port)))||!Number.isInteger(n)||n<1||n>65535)fail('端口必须在 1–65535 之间');
  const key=host+' '+n;if(!seen.has(key)){seen.add(key);out.push(key);}
 }
 if(!out.length)throw Error('候选文件中没有有效 IP 地址');
 return {text:out.join('\n')+'\n',count:out.length};
}

export function qualified(text,c){
 const [header,...rows]=csvRows(text);if(!header)throw Error('没有测速结果');
 const col=label=>{const i=header.indexOf(label);if(i<0)throw Error('结果缺少字段：'+label);return i;};
 const ip=col('IP地址'),port=col('端口号'),delay=col('网络延迟'),speed=col('下载速度');const seen=new Set();
 return rows.map(r=>({address:r[ip],port:Number(r[port]),delay:parseFloat(r[delay]),speed:parseFloat(r[speed]),unit:r[speed]})).filter(r=>{
  if(!r.address||!/^([a-zA-Z0-9.:-]+)$/.test(r.address)||!Number.isInteger(r.port)||r.port<1||r.port>65535||!Number.isFinite(r.delay)||r.delay<0||r.delay>c.delay||!Number.isFinite(r.speed)||r.speed<c.speedMin||!/MB\/s/i.test(r.unit))return false;
  const key=r.address+':'+r.port;if(seen.has(key))return false;seen.add(key);return true;
 }).sort((a,b)=>b.speed-a.speed||a.delay-b.delay);
}
export function listText(rows){return rows.map(r=>(r.address.includes(':')?'['+r.address+']':r.address)+':'+r.port+'#CFData '+r.delay+'ms '+r.speed+'MB/s').join('\n');}
export function nextRun(c,now=Date.now()){
 if(!c.enabled)return null;if(c.scheduleMode==='interval')return new Date(now+c.intervalMinutes*60000).toISOString();const [h,m]=c.time.split(':').map(Number);const d=new Date(now+8*3600000);let n=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),h-8,m);if(n<=now)n+=86400000;return new Date(n).toISOString();
}
export async function createScheduler({dir,bin,publish,readPublished,isBusy=()=>false,runEngine=null,verifyCandidates=null,clock=Date.now,timerFactory=setInterval}){
 const base=path.join(dir,'cfdata');await fs.mkdir(base,{recursive:true,mode:0o700});
 async function read(name,fallback){try{return JSON.parse(await fs.readFile(path.join(base,name),'utf8'));}catch(e){if(e.code==='ENOENT')return fallback;throw e;}}
 async function save(name,data){const file=path.join(base,name),tmp=file+'.'+randomUUID()+'.tmp';await fs.writeFile(tmp,JSON.stringify(data,null,2),{mode:0o600});await fs.rename(tmp,file);}
 let config=validate(await read('config.json',defaults)),history=await read('history.json',[]),state={running:false,status:'待运行'},child=null,cancelled=false,busy=false,next=nextRun(config,clock()),log='',currentJob=null,downloadAbort=null,verifyAbort=null;
 let tickBusy=false;
 const scheduleKey=c=>JSON.stringify([c.enabled,c.scheduleMode,c.time,c.intervalMinutes]);
 let schedule=await read('schedule.json',{});
 if(schedule.key===scheduleKey(config)&&Number.isFinite(Date.parse(schedule.nextRun))&&config.enabled)next=schedule.nextRun;
 else schedule={key:scheduleKey(config),nextRun:next,skippedCount:0,lastSkippedAt:null};
 async function persistSchedule(){schedule={...schedule,key:scheduleKey(config),nextRun:next};await save('schedule.json',schedule);}
 async function tick(){
  if(tickBusy||!next||clock()<Date.parse(next))return;
  tickBusy=true;
  try{
   const due=Date.parse(next),now=clock();
   next=config.scheduleMode==='interval'?new Date(due+(Math.floor((now-due)/(config.intervalMinutes*60000))+1)*config.intervalMinutes*60000).toISOString():nextRun(config,now);
   const blocked=busy||isBusy();
   if(blocked){schedule.skippedCount=(schedule.skippedCount||0)+1;schedule.lastSkippedAt=new Date(now).toISOString();}
   await persistSchedule();
   if(!blocked&&!busy&&!isBusy())await start();
  }catch(e){append('定时调度失败：'+redact(e.message)+'\n');}
  finally{tickBusy=false;}
 }
 async function pruneSources(){
  const keep=config.uploadedFile?.id;if(!keep)return;
  const folder=path.join(base,'sources');await fs.access(path.join(folder,keep));
  for(const item of await fs.readdir(folder,{withFileTypes:true})){
   if(item.isFile()&&/^[a-f0-9-]{36}$/.test(item.name)&&item.name!==keep)await fs.unlink(path.join(folder,item.name));
  }
 }
 await pruneSources().catch(e=>{log='候选旧文件清理未完成：'+e.message+'\n';});
 function status(){const safe=c=>({...c,managementProxy:'',hasManagementProxy:!!c.managementProxy});return {config:safe(config),state:{...state,status:redact(state.status)},history:history.map(({before,text,...r})=>({...r,config:safe(r.config),error:r.error?redact(r.error):undefined})),nextRun:next,schedule:{skippedCount:schedule.skippedCount||0,lastSkippedAt:schedule.lastSkippedAt||null},log:redact(log),engine:'CFData-WEB v1.8.5'};}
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
   if(c.sourceType==='file'){const content=await fs.readFile(path.join(base,'sources',c.uploadedFile.id),'utf8');const normalized=normalizeCandidates(content,c.port);append('已识别 '+normalized.count+' 个候选地址\n');await fs.writeFile(path.join(job,'source.txt'),normalized.text,{mode:0o600});sourceArgs=['-nsbfile',path.join(job,'source.txt')];}
   if(c.sourceType==='url'&&!c.managementProxy){
    state.status='正在下载最新候选源（IPv4）';downloadAbort=new AbortController();let content;
    for(let attempt=1;attempt<=3;attempt++){try{content=await downloadSource(c.sourceURL,AbortSignal.any([downloadAbort.signal,AbortSignal.timeout(45000)]));break;}catch(e){append('源下载尝试 '+attempt+'：'+e.message+'\n');if(cancelled||attempt===3)throw e;}}
    downloadAbort=null;if(cancelled)throw Error('任务已停止');await fs.writeFile(path.join(job,'source.txt'),content,{mode:0o600});append('已读取最新候选源 '+Buffer.byteLength(content)+' 字节\n');sourceArgs=['-nsbfile',path.join(job,'source.txt')];
   }
   const args=['-cli','-config',path.join(base,'engine-config.json'),'-mode','nsb','-proxy',c.managementProxy,...sourceArgs,'-nsbfallbackport',String(c.port),'-nsbthreads',String(c.threads),'-nsbdelay',String(c.delay),'-nsbresultlimit','2147483647','-nsbspeedtest',String(c.speedThreads),'-nsbspeedmin',String(c.speedMin),'-nsbspeedlimit','2147483647','-nsburl',c.speedURL,'-nsbtls=true','-relink='+c.relink,'-scanmode',c.scanMode,'-out','results.csv','-outformat','csv','-outfields','ip,port,latency,speed','-outqualified','qualified','-outendrow','0','-github=false','-edgetunnel=false','-skipgeo=true','-nocolor=true','-progress=true'];
   if(c.sourceType==='official'){const end=args.indexOf('-relink='+c.relink);args.splice(args.indexOf('-mode'),end-args.indexOf('-mode'),'-mode','official','-proxy',c.managementProxy,'-offiptype',String(c.officialIP),'-offdc',c.officialDC,'-offport',String(c.port),'-offthreads',String(c.threads),'-offdelay',String(c.delay),'-offspeedmin',String(c.speedMin),'-offspeedlimit','2147483647','-offurl',c.speedURL);}
   // The upstream CLI creates its configuration and exits on first launch.
   const exists=await fs.access(path.join(base,'engine-config.json')).then(()=>true,()=>false);
   if(!exists){state.status='初始化测速程序';await (runEngine||execute)(args,job,1);}
   if(cancelled)throw Error('任务已停止');state.status='正在优选与测速';await (runEngine||execute)(args,job,c.maxMinutes);
   const raw=await fs.readFile(path.join(job,'results.csv'),'utf8').catch(()=>{throw Error('本轮没有合格导出结果，保留原订阅');});
   let rows=qualified(raw,c);record.speedQualified=rows.length;
   if(!verifyCandidates)throw Error('真实代理校验未配置，保留原订阅');
   verifyAbort=new AbortController();
   const checked=await verifyCandidates(rows,verifyAbort.signal,(done,total)=>{state.status='正在验证真实代理连通性 '+done+'/'+total;});
   verifyAbort=null;record.proxyQualified=checked.rows.length;rows=[...checked.rows].sort((a,b)=>b.speed-a.speed||a.delay-b.delay).slice(0,c.keep);record.verification=checked.verification;
   append('测速达标 '+record.speedQualified+' 个；代理连通 '+rows.length+' 个；其余未发布。各候选端口保持不变。\n');
   if(!rows.length)throw Error('没有通过全部验证的地址，保留原订阅');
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
 await persistSchedule();
 const timer=timerFactory(()=>{void tick();},15000);timer.unref?.();
 return {status,busy:()=>busy,
  async upload({name,content}){
   if(busy)throw Error('任务运行中不能替换候选文件');
   if(typeof name!=='string'||!/^[-\w .\u0080-\uffff]+\.(txt|csv)$/i.test(name)||name.length>120)throw Error('仅支持 TXT/CSV 文件名');
   if(typeof content!=='string'||!content.trim()||Buffer.byteLength(content)>256*1024||/[\x00-\x08\x0e-\x1f]/.test(content)||/^\s*</.test(content))throw Error('请上传非空 UTF-8 文本，最大 256 KB');
   const normalized=normalizeCandidates(content,config.port);
   busy=true;const id=randomUUID();let committed=false;try{await fs.mkdir(path.join(base,'sources'),{recursive:true,mode:0o700});
   await fs.writeFile(path.join(base,'sources',id),content,{mode:0o600});
   const c={...config,uploadedFile:{id,name,count:normalized.count,bytes:Buffer.byteLength(content),uploadedAt:new Date().toISOString()}};
   await save('config.json',c);config=c;committed=true;await pruneSources();return status();
   }catch(e){if(!committed)await fs.unlink(path.join(base,'sources',id)).catch(()=>{});throw e;}finally{busy=false;}
  },async configure(input){if(busy||tickBusy)throw Error('任务运行中，请先停止再修改参数');tickBusy=true;try{const c=validate({...config,...input,uploadedFile:config.uploadedFile,managementProxy:input.clearManagementProxy?'':input.managementProxy||config.managementProxy});await save('config.json',c);const changed=scheduleKey(c)!==scheduleKey(config);config=c;if(changed){next=nextRun(c,clock());schedule={key:scheduleKey(c),nextRun:next,skippedCount:0,lastSkippedAt:null};}await persistSchedule();return status();}finally{tickBusy=false;}},start,
  stop(){cancelled=true;downloadAbort?.abort();verifyAbort?.abort();const p=child;p?.kill('SIGTERM');setTimeout(()=>{if(child===p)p?.kill('SIGKILL');},3000).unref();return status();},
  async publishResult(id){if(busy||isBusy())throw Error('任务运行中不能发布');busy=true;try{const r=history.find(x=>x.id===id);if(!r||r.status!=='预览完成，未发布'||!r.text)throw Error('此结果不可发布');if(Date.now()-Date.parse(r.finishedAt)>86400000)throw Error('测试结果已超过一天，请重新检测');if(await readPublished()!==r.before)throw Error('优选列表已经变化，请重新运行');if(!verifyCandidates||!Array.isArray(r.rows))throw Error('旧预览缺少真实代理验证，请重新检测');
   cancelled=false;verifyAbort=new AbortController();const checked=await verifyCandidates(r.rows,verifyAbort.signal,(done,total)=>{state={running:true,status:'发布前验证代理 '+done+'/'+total};});
   verifyAbort=null;r.verification=checked.verification;if(cancelled)throw Error('任务已停止，保留原订阅');
   if(!checked.rows.length)throw Error('代理连通数不足，保留原订阅');
   if(await readPublished()!==r.before)throw Error('优选列表已经变化，请重新运行');
   r.rows=checked.rows;r.count=checked.rows.length;r.text=listText(checked.rows);await publish(r.text);r.status='已发布';r.preview=false;r.publishedAt=new Date().toISOString();await save('history.json',history);state={running:false,status:'已发布测试结果',count:r.count};return status();}finally{busy=false;verifyAbort=null;state.running=false;}},
  async restore(id){if(busy||isBusy())throw Error('任务运行中不能回退');busy=true;try{const r=history.find(x=>x.id===id);if(!r||typeof r.before!=='string')throw Error('没有可恢复的版本');await publish(r.before);state={running:false,status:'已恢复该轮发布前的优选列表'};return status();}finally{busy=false;}},
  close(){clearInterval(timer);cancelled=true;downloadAbort?.abort();verifyAbort?.abort();child?.kill('SIGTERM');}
 };
}
