import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const port=Number(process.env.PORT||8789);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid PORT');
const url='http://127.0.0.1:'+port;
let running=false;
try{
 const health=await fetch(url+'/health',{signal:AbortSignal.timeout(2000)});
 const info=await health.json();
 if(info.ok&&info.storage){
  const key=(await fs.readFile(path.join(process.env.DATA_DIR||path.join(root,'data'),'admin-key.txt'),'utf8')).trim();
  const auth=await fetch(url+'/api/subscriptions',{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(2000)});
  running=auth.status===200;
 }
}catch{}
if(running){
 console.log('Entry Workshop is already running: '+url);
 if(!process.argv.includes('--check')){
  const browser=spawn('explorer.exe',[url],{windowsHide:true,stdio:'ignore'});
  browser.on('error',()=>console.log('Please open '+url+' in your browser.'));
 }
}else if(process.argv.includes('--check')){
 process.exitCode=2;
}else{
 const child=spawn(process.execPath,[path.join(root,'app/server.mjs')],{cwd:root,env:{...process.env,OPEN_BROWSER:'1'},stdio:'inherit'});
 child.on('error',e=>{console.error(e.message);process.exitCode=1;});
 child.on('exit',code=>{process.exitCode=code??1;});
}
