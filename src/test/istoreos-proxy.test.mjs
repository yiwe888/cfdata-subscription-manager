import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import http from 'node:http';import net from 'node:net';import {once} from 'node:events';import {spawn} from 'node:child_process';
test('explicit no-login: allowlisted reverse proxy, CSRF, upload and token boundary',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'etm-proxy-'));const sock=net.createServer();sock.listen(0,'127.0.0.1');await once(sock,'listening');const port=sock.address().port;await new Promise(r=>sock.close(r));const origin='http://127.0.0.1:'+port,proxy='https://panel.example.invalid';
 const child=spawn(process.execPath,['src/edge-server.mjs'],{cwd:new URL('../../',import.meta.url),env:{...process.env,LOCAL_DATA_DIR:dir,HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:origin,ADDITIONAL_ORIGINS:proxy,MANAGEMENT_NO_LOGIN:'1'},windowsHide:true,stdio:'ignore'});
 const req=(host,url,body,headers={})=>new Promise((resolve,reject)=>{const q=http.request({host:'127.0.0.1',port,path:url,method:body===undefined?'GET':'POST',headers:{Host:host,...headers}},r=>{let text='';r.on('data',b=>text+=b);r.on('end',()=>resolve({status:r.statusCode,text}));});q.on('error',reject);q.end(body===undefined?undefined:JSON.stringify(body));});
 try{for(let i=0;i<100;i++){try{if((await req(new URL(origin).host,'/health')).status===200)break;}catch{}await new Promise(r=>setTimeout(r,30));}
 assert.equal((await req('untrusted.invalid','/admin')).status,421);assert.equal((await req('panel.example.invalid','/admin')).status,200);
 const {csrf}=JSON.parse((await req('panel.example.invalid','/auth/session')).text);
 assert.equal((await req('panel.example.invalid','/local/cfdata/upload',{name:'a.txt',content:'192.0.2.1:2083#fictional'},{Origin:proxy})).status,403);
 const headers={Origin:proxy,'X-CSRF-Token':csrf,'Content-Type':'application/json'};
 assert.equal((await req('panel.example.invalid','/local/cfdata/upload',{name:'a.txt',content:'192.0.2.1:2083#fictional'},headers)).status,200);
 assert.equal((await req('panel.example.invalid','/local/cfdata/upload',{name:'b.txt',content:'192.0.2.2 443'},{...headers,Origin:'https://untrusted.invalid'})).status,403);
 assert.equal((await req('panel.example.invalid','/sub?token=invalid')).status,404);
 const d=JSON.parse((await req('panel.example.invalid','/local/cfdata/status')).text);assert.equal(d.config.uploadedFile.count,1);
 }finally{if(child.exitCode===null){child.kill();await once(child,'exit');}await fs.rm(dir,{recursive:true,force:true});}
});
