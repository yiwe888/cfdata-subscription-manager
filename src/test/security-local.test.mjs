import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createAuth,redact} from '../auth.mjs';
const password='Isolated-Test-Password-Only';
test('administrator lifecycle, expiry, CSRF, migration guard and redaction',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'etm-auth-'));let clock=0;
 try{
  const origin='http://127.0.0.1:9911',auth=await createAuth({dir,origin,now:()=>clock});
  const call=(route,body,headers={})=>auth.route(new Request(origin+route,{method:'POST',headers:{Origin:origin,...headers},body:JSON.stringify(body)}));
  assert.equal((await call('/auth/setup',{setupKey:'wrong'})).status,403);
  const setupKey=(await fs.readFile(path.join(dir,'setup-key'),'utf8')).trim();
  assert.equal((await call('/auth/setup',{setupKey,username:'tester',password})).status,200);
  assert.equal(await fs.access(path.join(dir,'setup-key')).then(()=>true,()=>false),false);
  assert.equal((await call('/auth/setup',{})).status,409);
  assert.equal((await call('/auth/login',{username:'tester',password:'wrong'})).status,401);
  const login=await call('/auth/login',{username:'tester',password});const cookie=login.headers.get('set-cookie').split(';')[0],{csrf}=await login.json();
  assert.match(login.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
  assert.equal(auth.guard(new Request(origin+'/native/source',{headers:{cookie}})),null);
  assert.equal(auth.guard(new Request(origin+'/native/source',{method:'POST',headers:{cookie}})).status,403);
  assert.equal(auth.guard(new Request(origin+'/native/source',{method:'POST',headers:{cookie,Origin:origin,'X-CSRF-Token':csrf}})),null);
  clock=8*3600000;assert.equal(auth.guard(new Request(origin+'/native/source',{headers:{cookie}})).status,401);
  const disk=await fs.readFile(path.join(dir,'admin-auth.json'),'utf8');assert.ok(!disk.includes(password));
  const restarted=await createAuth({dir,origin});assert.equal(restarted.guard(new Request(origin+'/native/source',{headers:{cookie}})).status,401);
  await fs.writeFile(path.join(dir,'native.json'),'{}');await fs.rm(path.join(dir,'admin-auth.json'));
  await assert.rejects(createAuth({dir,origin}),/migration/);
  const text=redact('https://user:secret@example.invalid/?token=secret vless://private-node');assert.ok(!text.includes('secret'));assert.ok(!text.includes('private-node'));
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('isolated HTTP management boundary, subscription formats, revocation and restart',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'etm-http-'));
 const socket=net.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');const port=socket.address().port;await new Promise(r=>socket.close(r));
 const origin='http://127.0.0.1:'+port;let child,output='';
 const launch=async()=>{child=spawn(process.execPath,['--import','data:text/javascript,'+encodeURIComponent("const original=globalThis.fetch;globalThis.fetch=(input,options)=>{const u=new URL(typeof input==='string'?input:input.url);if(!['127.0.0.1','localhost'].includes(u.hostname))throw Error('External network disabled in isolated tests');return original(input,options);};"),'src/edge-server.mjs'],{cwd:new URL('../../',import.meta.url),env:{...process.env,LOCAL_DATA_DIR:dir,HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:origin},windowsHide:true,stdio:['ignore','pipe','pipe']});child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);for(let i=0;i<100;i++){if(child.exitCode!==null)throw Error('Isolated server failed to start');try{if((await fetch(origin+'/health')).ok)return;}catch{}await new Promise(r=>setTimeout(r,50));}throw Error('Isolated server start timeout');};
 const stop=async()=>{if(child&&child.exitCode===null){child.kill();await once(child,'exit');}};
 try{
  await launch();
  for(const route of ['/native/source','/native/login','/admin/config.json','/local/download','/local/cfdata/status','/admin','/local/subscription'])assert.equal((await fetch(origin+route)).status,401,route);
  assert.equal((await fetch(origin+'/sub?token=not-valid')).status,404);
  const post=(route,data,headers={})=>fetch(origin+route,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(data)});
  const setupKey=(await fs.readFile(path.join(dir,'setup-key'),'utf8')).trim();
  assert.equal((await post('/auth/setup',{setupKey,username:'tester',password})).status,200);
  let login=await post('/auth/login',{username:'tester',password}),cookie=login.headers.get('set-cookie').split(';')[0],csrf=(await login.json()).csrf;
  let headers={cookie,'X-CSRF-Token':csrf};
  const link='vmess://'+Buffer.from(JSON.stringify({v:'2',add:'example.invalid',port:443,id:'00000000-0000-4000-8000-000000000099',net:'ws',host:'example.invalid',sni:'example.invalid',tls:'tls',path:'/test',scy:'auto',ps:'fictional'})).toString('base64');
  assert.equal((await post('/native/source',{node:link}, {cookie})).status,403);
  assert.equal((await post('/native/source',{node:link,name:'fictional'},headers)).status,200);
  assert.equal((await post('/native/source',{node:link},{...headers,Origin:'http://evil.invalid'})).status,403);
  const info=await(await fetch(origin+'/local/subscription',{headers})).json();const token=info.token;
  const raw=await fetch(origin+'/sub?token='+token+'&target=raw');assert.equal(raw.status,200);assert.match(await raw.text(),/^vmess:\/\//);
  const clash=await(await fetch(origin+'/sub?token='+token+'&clash')).json();assert.equal(clash.proxies[0].server,'example.invalid');
  const base64=await(await fetch(origin+'/sub?token='+token+'&b64')).text();assert.match(Buffer.from(base64,'base64').toString(),/^vmess:\/\//);
  assert.equal((await fetch(origin+'/native/source',{headers:{Authorization:'Bearer '+token}})).status,401);
  const configResponse=await fetch(origin+'/admin/config.json',{headers});assert.equal(configResponse.status,200);const config=await configResponse.json();assert.equal(config.优选订阅生成.TOKEN,token);config.优选订阅生成.本地IP库.随机IP=false;assert.equal((await post('/admin/config.json',config,headers)).status,200);assert.equal((await fetch(origin+'/admin/init',{headers})).status,405);
  const cfdataHtml=await(await fetch(origin+'/local/cfdata',{headers})).text();assert.match(cfdataHtml,/auth-bridge.js/);assert.ok(cfdataHtml.indexOf('auth-bridge.js')<cfdataHtml.indexOf('<script type="module">'));
  const html=await(await fetch(origin+'/admin',{headers})).text();assert.match(html,/auth-bridge.js/);
  assert.ok(html.indexOf('window.EDTLOCAL=')<html.indexOf('function updateVersionBadge('));
  for(const route of ['/local/system','/local/manager-version','/local/manager.css','/local/overview','/local/updates']){
   assert.equal((await fetch(origin+route,{headers})).status,200);
   assert.equal((await fetch(origin+route)).status,401);
  }
  const release=await(await fetch(origin+'/local/manager-version',{headers})).json();assert.equal(release.otaAvailable,false);assert.match(release.version,/^0\.1\.0-dev/);
  assert.equal((await post('/local/updates',{}, {cookie})).status,403);
  const update=await(await post('/local/updates',{},headers)).json();assert.equal(update.configured,false);assert.equal(update.canInstall,false);

  assert.equal((await post('/local/subscription',{action:'legacy',token:'old-client-token-for-isolated-test'},headers)).status,200);
  assert.equal((await fetch(origin+'/sub?token=old-client-token-for-isolated-test')).status,200);
  await stop();await launch();assert.equal((await fetch(origin+'/native/source',{headers})).status,401);
  assert.equal((await fetch(origin+'/sub?token='+token)).status,200);
  login=await post('/auth/login',{username:'tester',password});cookie=login.headers.get('set-cookie').split(';')[0];csrf=(await login.json()).csrf;headers={cookie,'X-CSRF-Token':csrf};
  assert.equal((await post('/local/subscription',{action:'revoke'},headers)).status,200);
  assert.equal((await fetch(origin+'/sub?token='+token)).status,404);
  assert.equal((await fetch(origin+'/sub?token=old-client-token-for-isolated-test')).status,404);
  assert.equal((await fetch(origin+'/local/download',{headers})).status,200);
  const rotated=await(await post('/local/subscription',{action:'rotate'},headers)).json();assert.notEqual(rotated.token,token);
  assert.equal((await fetch(origin+'/sub?token='+rotated.token)).status,200);
  assert.equal((await post('/auth/logout',{},headers)).status,200);assert.equal((await fetch(origin+'/native/source',{headers})).status,401);
  assert.ok(!output.includes(password));assert.ok(!output.includes(token));assert.ok(!output.includes(link));
 }finally{await stop();await fs.rm(dir,{recursive:true,force:true});}
});
