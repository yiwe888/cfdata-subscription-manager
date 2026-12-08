import legacy, {generate} from './worker.mjs';
import {html} from './ui.mjs';
import {compileSubscription, utf8Base64, InputError} from './importer.mjs';
const common={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...common,'Content-Type':'application/json; charset=utf-8'}});
function validate(input) {
  if(typeof input.name!=='string'||!input.name.trim()||input.name.length>80) throw Error('请填写 1–80 字的订阅名称');
  if(typeof input.node!=='string'||input.node.length>120000) throw Error('节点链接过长或无效');
  if(typeof input.ips!=='string'||input.ips.length>240000) throw Error('IP 列表无效');
  let {nodes,report}=compileSubscription(input);
  let selectedIndices;
  if(input.selectedIndices!==undefined){
    const all=nodes.split('\n');
    if(!Array.isArray(input.selectedIndices)||!input.selectedIndices.length||input.selectedIndices.length>all.length||new Set(input.selectedIndices).size!==input.selectedIndices.length||input.selectedIndices.some(i=>!Number.isInteger(i)||i<0||i>=all.length))throw new InputError('请选择至少一个有效节点');
    selectedIndices=input.selectedIndices;
    nodes=selectedIndices.map(i=>all[i]).join('\n');
  }
  return {name:input.name.trim(),node:input.node.trim(),ips:input.ips.trim(),mode:input.mode,cdnConfirmed:input.cdnConfirmed===true,keepOriginal:input.keepOriginal!==false,enabled:input.enabled!==false,selectedIndices,nodes,report};
}
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
async function authorized(request,env){
  if(!env.ADMIN_TOKEN || env.ADMIN_TOKEN.length<32) return false;
  const value=request.headers.get('Authorization')||'';
  const enc=new TextEncoder();
  const a=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(value)));
  const b=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode('Bearer '+env.ADMIN_TOKEN)));
  return a.reduce((n,v,i)=>n|(v^b[i]),0)===0;
}
export default {async fetch(request,env){
  const url=new URL(request.url),path=url.pathname;
  if(path==='/'&&request.method==='GET')return new Response(html,{headers:{...common,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"}});
  if(path==='/health')return json({ok:true,version:'0.3',storage:!!env.SUBS});
  if(path==='/sub')return legacy.fetch(request,env);
  if(path.startsWith('/s/')){
    if(request.method!=='GET')return json({error:'Method not allowed'},405);
    const token=path.slice(3);
    if(!/^[a-f0-9]{48}$/.test(token))return json({error:'订阅不存在'},404);
    if(!env.SUBS)return json({error:'存储尚未配置'},503);
    const record=await env.SUBS.get('sub:'+token,'json');
    if(!record||!record.enabled)return json({error:'订阅不存在或已停用'},404);
    try{
      const {nodes}=validate(record);
      const format=url.searchParams.get('format')||'base64';
      if(!['raw','base64'].includes(format))return json({error:'不支持该格式'},400);
      return new Response(format==='raw'?nodes:utf8Base64(nodes),{headers:{...common,'Content-Type':'text/plain; charset=utf-8','profile-update-interval':'24'}});
    }catch{return json({error:'订阅配置不可用'},503);}
  }
  if(!path.startsWith('/api/'))return json({error:'Not found'},404);
  if(!await authorized(request,env))return json({error:'请先输入正确的管理密钥'},401);
  if(!['GET','POST','PUT','DELETE'].includes(request.method))return json({error:'Method not allowed'},405);
  if(request.method!=='GET'&&request.headers.get('Origin')&&request.headers.get('Origin')!==url.origin)return json({error:'跨站请求被拒绝'},403);
  if(!env.SUBS)return json({error:'存储尚未配置'},503);
  const key=path.slice('/api/subscriptions/'.length);
  try{
    if(path==='/api/subscriptions'&&request.method==='GET'){
      let cursor;const items=[];
      do{const page=await env.SUBS.list({prefix:'sub:',cursor}); for(const entry of page.keys){const row=await env.SUBS.get(entry.name,'json');if(row)items.push(row);}cursor=page.list_complete?undefined:page.cursor;}while(cursor);
      return json(items.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)));
    }
    if(path==='/api/preview'&&request.method==='POST'){
      const body=await request.text();if(body.length>150000)return json({error:'输入内容过长'},413);
      return json(validate(JSON.parse(body)));
    }
    if((path==='/api/subscriptions'&&request.method==='POST')||(path.startsWith('/api/subscriptions/')&&request.method==='PUT')){
      const body=await request.text();if(body.length>150000)return json({error:'输入内容过长'},413);
      const data=validate(JSON.parse(body));delete data.nodes;delete data.report;
      const token=request.method==='POST'?random():key;
      if(!/^[a-f0-9]{48}$/.test(token))return json({error:'无效订阅'},400);
      if(request.method==='PUT'&&!await env.SUBS.get('sub:'+token))return json({error:'订阅不存在'},404);
      const row={...data,token,updatedAt:new Date().toISOString()};
      await env.SUBS.put('sub:'+token,JSON.stringify(row));return json(row);
    }
    if(path.startsWith('/api/subscriptions/')&&request.method==='DELETE'){
      if(!/^[a-f0-9]{48}$/.test(key))return json({error:'无效订阅'},400);
      await env.SUBS.delete('sub:'+key);return json({ok:true});
    }
    return json({error:'Not found'},404);
  }catch(error){return json({error:error instanceof InputError||error.message.startsWith('请')?error.message:'配置无效，请检查节点和优选参数'},400);}
}};
