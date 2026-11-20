import fs from 'node:fs/promises';
import path from 'node:path';
import {randomBytes, scrypt as scryptCallback, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
const scrypt=promisify(scryptCallback),random=()=>randomBytes(32).toString('hex');
const equal=(a,b)=>{const x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length===y.length&&timingSafeEqual(x,y);};
export const redact=value=>String(value).replace(/(https?:\/\/|socks5h?:\/\/)[^\s/@]+:[^\s/@]+@/gi,'$1[redacted]@').replace(/([?&](?:[^&=\s]+)=)[^&\s"<>]+/gi,'$1[redacted]').replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,'[uuid]').replace(/(?:vmess|vless|trojan|ss):\/\/[^\s"<>]+/gi,'[node]');
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store',...headers}});
export async function createAuth({dir,origin,allowMigration=false,allowedOrigins=[origin],now=Date.now}){
 const canonical=new URL(origin);if(!['http:','https:'].includes(canonical.protocol)||canonical.origin!==origin)throw Error('PUBLIC_ORIGIN must be an HTTP(S) origin');
 if(process.env.MANAGEMENT_NO_LOGIN==='1'){
  const csrf=random();
  const validOrigin=request=>allowedOrigins.includes(new URL(request.url).origin)&&request.headers.get('origin')===new URL(request.url).origin;
  return {origin,initialized:()=>true,
   route(request){const p=new URL(request.url).pathname;
    if(request.method==='GET'&&p==='/auth/session')return json({csrf,username:'本地管理',passwordless:true});
    if(request.method==='GET'&&p==='/auth/status')return json({initialized:true,passwordless:true});
    return p.startsWith('/auth/')?json({error:'免登录模式无需账户操作'},405):null;
   },
   guard(request){if(['GET','HEAD'].includes(request.method))return null;
    return validOrigin(request)&&equal(request.headers.get('x-csrf-token'),csrf)?null:json({error:'跨站请求或CSRF令牌无效'},403);
   }
  };
 }
 await fs.mkdir(dir,{recursive:true,mode:0o700});
 const file=path.join(dir,'admin-auth.json'),setupFile=path.join(dir,'setup-key');let admin=null,setup='',initializing=false;
 try{admin=JSON.parse(await fs.readFile(file,'utf8'));if(typeof admin.username!=='string'||!/^[a-f0-9]{64}$/.test(admin.salt)||!/^[a-f0-9]{128}$/.test(admin.hash))throw Error('Invalid administrator state');}catch(e){if(e.code!=='ENOENT')throw e;}
 if(!admin){
  const old=await fs.access(path.join(dir,'native.json')).then(()=>true,()=>false);
  if(old&&!allowMigration)throw Error('Existing data: review subscription migration and explicitly set AUTH_MIGRATION_ACK=1 before upgrade');
  try{setup=(await fs.readFile(setupFile,'utf8')).trim();if(!/^[a-f0-9]{64}$/.test(setup))throw Error('Invalid setup state');}catch(e){if(e.code!=='ENOENT')throw e;setup=random();await fs.writeFile(setupFile,setup+'\n',{mode:0o600,flag:'wx'});}
 }
 const sessions=new Map(),attempts=new Map(),secure=canonical.protocol==='https:';
 const cookie=(value,age,request)=>'etm_session='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(new URL(request.url).protocol==='https:'?'; Secure':'');
 function session(request){const id=(request.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('etm_session='))?.slice(12);const s=sessions.get(id);if(!s||s.expires<=now()){sessions.delete(id);return null;}return {...s,id};}
 function sameOrigin(request){return allowedOrigins.includes(new URL(request.url).origin)&&request.headers.get('origin')===new URL(request.url).origin;}
 function limited(key){const t=now();for(const [k,v]of attempts)if(v.until<=t)attempts.delete(k);const row=attempts.get(key)||{count:0,until:t+60000};attempts.set(key,row);return ++row.count>10;}
 async function route(request,peer='local'){
  const url=new URL(request.url),p=url.pathname;
  if(p==='/auth/status'&&request.method==='GET')return json({initialized:!!admin});
  if(!p.startsWith('/auth/'))return null;
  if(p==='/auth/session'&&request.method==='GET'){const s=session(request);return s?json({csrf:s.csrf,username:admin.username}):json({error:'请登录'},401);}
  if(request.method!=='POST')return json({error:'Method not allowed'},405);
  if(!sameOrigin(request))return json({error:'跨站请求被拒绝'},403);
  if(p==='/auth/logout'){const s=session(request);if(!s||!equal(request.headers.get('x-csrf-token'),s.csrf))return json({error:'认证失效'},403);sessions.delete(s.id);return json({ok:true},200,{'Set-Cookie':cookie('',0,request)});}
  if(!['/auth/setup','/auth/login'].includes(p))return json({error:'Not found'},404);
  if(limited(peer)||limited('global'))return json({error:'尝试过多，请一分钟后重试'},429);
  let input;try{input=await request.json();}catch{return json({error:'输入格式错误'},400);}
  if(!input||Array.isArray(input)||typeof input!=='object')return json({error:'输入格式错误'},400);
  if(p==='/auth/setup'){
   if(admin||initializing)return json({error:'管理员已初始化或正在初始化'},409);
   if(!equal(input.setupKey,setup))return json({error:'初始化密钥错误'},403);
   if(typeof input.username!=='string'||!/^[A-Za-z0-9_.-]{3,64}$/.test(input.username)||typeof input.password!=='string'||input.password.length<12||input.password.length>256)return json({error:'用户名3–64位；密码12–256位'},400);
   initializing=true;
   try{const salt=random(),hash=(await scrypt(input.password,salt,64)).toString('hex');const next={username:input.username,salt,hash};await fs.writeFile(file,JSON.stringify(next),{mode:0o600,flag:'wx'});admin=next;setup='';await fs.rm(setupFile,{force:true});return json({ok:true});}finally{initializing=false;}
  }
  if(!admin)return json({error:'请先初始化'},409);
  if(typeof input.password!=='string'||input.password.length>256)return json({error:'登录失败'},401);
  const hash=(await scrypt(input.password,admin.salt,64)).toString('hex');if(!equal(input.username,admin.username)||!equal(hash,admin.hash))return json({error:'登录失败'},401);
  for(const [id,s]of sessions)if(s.expires<=now())sessions.delete(id);if(sessions.size>=100)sessions.delete(sessions.keys().next().value);
  const id=random(),csrf=random();sessions.set(id,{csrf,expires:now()+8*3600000});return json({ok:true,csrf},200,{'Set-Cookie':cookie(id,28800,request)});
 }
 function guard(request){const s=session(request);if(!s)return json({error:'请重新登录'},401);if(!['GET','HEAD'].includes(request.method)&&(!sameOrigin(request)||!equal(request.headers.get('x-csrf-token'),s.csrf)))return json({error:'跨站请求或CSRF令牌无效'},403);return null;}
 return {route,guard,initialized:()=>!!admin,origin};
}

// HTML permits an omitted head element. Install the bridge before page scripts in both forms.
export function injectManagementBridge(html){
 const bridge='<script src="/auth-bridge.js"></script>';
 if(/<head(?:\s|>)/i.test(html))return html.replace(/<head[^>]*>/i,m=>m+bridge);
 if(/<html(?:\s|>)/i.test(html))return html.replace(/<html[^>]*>/i,m=>m+bridge);
 return bridge+html;
}
