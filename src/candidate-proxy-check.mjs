import {randomBytes} from 'node:crypto';
import {compileSubscription} from './local/app/src/importer.mjs';
import {createTester,convert} from './local/app/tester.mjs';

export function buildCandidateLinks(source,rows){
 return rows.map(row=>{
  const address=(row.address.includes(':')?'['+row.address+']':row.address)+':'+row.port;
  const output=compileSubscription({node:source.node,name:'CFData check',mode:'cdn',cdnConfirmed:true,keepOriginal:false,ips:address});
  const links=output.nodes.split('\n').filter(Boolean);
  if(links.length!==1||output.report[0]?.action!=='已生成优选入口')throw Error('原始节点不支持候选套用，请使用 VMess/VLESS WS+TLS');
  const config=convert(links[0],0);
  if(config.server!==row.address||config.port!==row.port)throw Error('候选套用结果与原地址或端口不一致，停止发布');
  return links[0];
 });
}
export async function checkCandidates({source,rows,root,signal,progress=()=>{},testerFactory=createTester}){
 if(rows.length>1000){
  const all=[],results=[];
  for(let offset=0;offset<rows.length;offset+=1000){
   if(signal?.aborted)throw Error('任务已停止，保留原订阅');
   const batch=await checkCandidates({source,rows:rows.slice(offset,offset+1000),root,signal,testerFactory,progress:n=>progress(offset+n,rows.length)});
   all.push(...batch.rows);results.push(...batch.verification.results);
  }
  return {rows:all,verification:{checked:rows.length,passed:all.length,failed:rows.length-all.length,results}};
 }
 if(!rows.length)return {rows:[],verification:{checked:0,passed:0,failed:0,results:[]}};
 const links=buildCandidateLinks(source,rows),tester=testerFactory(root,{concurrency:2,timeoutMs:8000,delaySamples:2});
 const key=randomBytes(24).toString('hex');
 const call=(method,body)=>tester(new Request('http://localhost/api/checks',{method,headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),key);
 const cancel=()=>{void call('DELETE');};signal?.addEventListener('abort',cancel,{once:true});
 try{
  if(signal?.aborted)throw Error('任务已停止，保留原订阅');
  if((await call('POST',{kind:'delay',links})).status!==202)throw Error('真实代理检测无法启动，保留原订阅');
  const deadline=Date.now()+30000+rows.length*22000;
  while(true){
   if(signal?.aborted)throw Error('任务已停止，保留原订阅');
   const state=await(await call('GET')).json();
   const finished=state.results.filter(r=>!['等待检测','检测中'].includes(r.status)).length;progress(finished,rows.length);
   if(state.done){
    if(state.error||state.results.length!==rows.length)throw Error('真实代理检测内核失败，保留原订阅');
    const results=rows.map((row,index)=>{const result=state.results.find(r=>r.index===index);const ok=result?.status==='可用'&&Number.isFinite(result.delay);return {address:row.address,port:row.port,ok,delay:ok?result.delay:null,status:ok?'代理连通':'连接失败或超时'};});
    const passed=rows.filter((_,i)=>results[i].ok);
    return {rows:passed,verification:{checked:rows.length,passed:passed.length,failed:rows.length-passed.length,results}};
   }
   if(Date.now()>deadline)throw Error('真实代理检测超过时限，保留原订阅');
   await new Promise(r=>setTimeout(r,250));
  }
 }finally{signal?.removeEventListener('abort',cancel);await call('DELETE');}
}
