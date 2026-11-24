import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {once} from 'node:events';

test('Linux signals drain the HTTP service and survive process restart', {skip:process.platform==='win32',timeout:20000},async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'etm-maintenance-http-'));
 const socket=net.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');
 const port=socket.address().port;await new Promise(r=>socket.close(r));
 const origin='http://127.0.0.1:'+port;let child;
 const start=()=>{child=spawn(process.execPath,[new URL('../edge-server.mjs',import.meta.url).pathname],
   {env:{...process.env,LOCAL_DATA_DIR:dir,HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:origin,MANAGEMENT_NO_LOGIN:'1'},stdio:'ignore'});};
 const stop=async()=>{if(child&&child.exitCode===null){const done=once(child,'exit');child.kill('SIGTERM');await done;}};
 t.after(async()=>{await stop();await fs.rm(dir,{recursive:true,force:true});});
 async function health(predicate){for(let i=0;i<100;i++){try{const d=await(await fetch(origin+'/health')).json();if(predicate(d))return d;}catch{}await new Promise(r=>setTimeout(r,50));}throw Error('Health state timeout');}
 start();await health(d=>d.maintenance?.enabled===false);
 assert.equal((await fetch(origin+'/local/overview')).status,200);
 child.kill('SIGUSR2');await health(d=>d.maintenance?.ready);
 for(const route of ['/local/overview','/sub','/local/cfdata/start','/auth/login']) {
   assert.equal((await fetch(origin+route,{method:route.endsWith('start')||route.endsWith('login')?'POST':'GET'})).status,503);
 }
 await stop();start();await health(d=>d.maintenance?.ready);
 assert.equal((await fetch(origin+'/local/overview')).status,503);
 child.kill('SIGUSR1');await health(d=>d.maintenance?.enabled===false);
 assert.equal((await fetch(origin+'/local/overview')).status,200);
});
