import https from 'node:https';
import http from 'node:http';
import fs from 'node:fs/promises';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createScheduler} from '/app/src/cfdata-scheduler.mjs';
import {handleNative,localSubscriptionPath} from '/app/src/native.mjs';
const dir='/data/7b-final';await fs.mkdir(dir,{recursive:true});
const checks=[];let fail=false;const observed=[];
function respond(q,r){observed.push({path:q.url,sni:q.socket.servername||null});if(q.url.includes('trace')){r.setHeader('Content-Type','text/plain');r.end('ip=127.0.0.1\ncolo=TEST\nloc=US\nvisit_scheme=https\ntls=TLSv1.3\n');}else{r.setHeader('Content-Length',1048576);r.end(Buffer.alloc(1048576));}}
const server=http.createServer((q,r)=>r.end(fail?'127.0.0.1 19444\n':'127.0.0.1 8443\n'));server.listen(18888,'127.0.0.1');await once(server,'listening');
const tls=https.createServer({key:await fs.readFile('/test-key.pem'),cert:await fs.readFile('/test-cert.pem')},respond);tls.listen(8443,'127.0.0.1');await once(tls,'listening');
async function post(route,body){const r=await handleNative(new Request('http://localhost'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),'');assert.equal(r.status,200);return r;}
async function sub(format='raw'){const r=await handleNative(new Request('http://localhost'+localSubscriptionPath()+'?target='+format),'');assert.equal(r.status,200,await r.clone().text());return r.text();}
const node='vmess://'+Buffer.from(JSON.stringify({v:'2',ps:'stage7b',add:'example.invalid',port:'443',id:'00000000-0000-4000-8000-000000000099',net:'ws',tls:'tls',host:'example.invalid',sni:'example.invalid',path:'/test',scy:'auto'})).toString('base64');
await post('/native/source',{node,name:'stage7b',keepOriginal:false});
let live='192.0.2.10:443';await post('/native/api/config',{yx:live,yxURL:''});const before=await sub();
const s=await createScheduler({dir,bin:'/app/src/tools/cfdata',readPublished:async()=>live,publish:async text=>{await post('/native/api/config',{yx:text,yxURL:''});live=text;await fs.writeFile(dir+'/published.txt',text);}});
async function run(preview){await s.start({preview});while(s.busy())await new Promise(r=>setTimeout(r,100));const v=s.status();await fs.writeFile(dir+(fail?'/failure.log':'/success.log'),v.log);return v;}
try{
 await s.configure({...s.status().config,enabled:false,sourceURL:'http://127.0.0.1:18888/candidates',speedURL:'https://127.0.0.1:8443/download',threads:1,delay:200,speedThreads:1,speedMin:10,resultLimit:1,keep:1,minPublish:1,maxMinutes:1});
 const v=await run(true);assert.equal(v.history[0].count,1,v.state.status);assert.equal(await sub(),before);checks.push('TLS candidate and preview without subscription mutation');
 const history=JSON.parse(await fs.readFile(dir+'/cfdata/history.json'));assert.equal(history[0].status,'预览完成，未发布');
 await s.publishResult(v.history[0].id);const published=await sub();assert.notEqual(published,before);const decoded=JSON.parse(Buffer.from(published.slice(8),'base64'));assert.equal(decoded.add,'127.0.0.1');assert.equal(Number(decoded.port),8443);checks.push('Publish updates actual native subscription address and port');
 const h=JSON.parse(await fs.readFile(dir+'/cfdata/history.json'));assert.equal(h[0].status,'已发布');assert.ok(h[0].publishedAt);checks.push('Published history persisted');
 const clash=JSON.parse(await sub('clash'));clash.rules=['MATCH,REJECT'];clash['mixed-port']=17891;clash['external-controller']='127.0.0.1:19091';clash['geo-auto-update']=false;await fs.writeFile(dir+'/clash.json',JSON.stringify(clash));
 const m=spawn('/app/src/local/runtime/mihomo',['-d',dir+'/mihomo','-f',dir+'/clash.json'],{stdio:['ignore','pipe','pipe']});let mlog='';m.stdout.on('data',b=>mlog+=b);m.stderr.on('data',b=>mlog+=b);try{let ready=false;for(let i=0;i<50;i++){try{const r=await fetch('http://127.0.0.1:19091/version');const j=await r.json();assert.equal(j.version,'v1.19.33');ready=true;break;}catch{}await new Promise(r=>setTimeout(r,100));}assert.ok(ready);checks.push('Mihomo v1.19.33 starts with generated Clash subscription; traffic rejected');}finally{m.kill();await once(m,'exit');await fs.writeFile(dir+'/mihomo.log',mlog);}
 fail=true;const f=await run(false);assert.equal(f.history[0].count,0);assert.equal(f.history[0].status,'失败');assert.equal(await sub(),published);checks.push('Next failed automatic publish preserves valid subscription');
 await s.restore(v.history[0].id);assert.equal(await sub(),before);checks.push('Rollback restores byte-identical previous subscription');
 assert.ok(observed.some(x=>x.sni==='speed.cloudflare.com'&&x.path.includes('trace')));checks.push('Observed upstream scan SNI and trace request');
 const result={passed:checks,thresholds:{maxLatencyMs:200,minSpeedMBps:10},observed,history:s.status().history.map(x=>({id:x.id,status:x.status,count:x.count})),note:'Offline loopback fixture only, not real bandwidth or proxy connectivity'};await fs.writeFile(dir+'/result.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}catch(e){console.error(e.message);console.error(s.status().log);process.exitCode=1;}finally{s.close();server.close();tls.close();}

