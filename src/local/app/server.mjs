import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import platform from './src/platform.mjs';
import {createTester} from './tester.mjs';
import {candidates} from './candidates.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dir=path.resolve(process.env.DATA_DIR||path.join(root,'data'));
const port=Number(process.env.PORT||8789),host=process.env.HOST||'127.0.0.1';
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('PORT must be 1024–65535');
await fs.mkdir(dir,{recursive:true,mode:0o700});
const file=path.join(dir,'records.json'),keyfile=path.join(dir,'admin-key.txt');
let records={};
try {records=JSON.parse(await fs.readFile(file,'utf8'));if(!records||Array.isArray(records)||typeof records!=='object')throw Error('Invalid records');}
catch(e){if(e.code!=='ENOENT')throw Error('Cannot read data/records.json; restore a backup before starting.');}
let key;
try{key=(await fs.readFile(keyfile,'utf8')).trim();if(key.length<32)throw Error('Invalid management key');}
catch(e){if(e.code!=='ENOENT')throw e;key=randomBytes(32).toString('hex');await fs.writeFile(keyfile,key,{mode:0o600,flag:'wx'});}
let queue=Promise.resolve();
const mutate=fn=>{
 const job=queue.then(async()=>{
  const next={...records};fn(next);
  const temp=file+'.tmp';
  await fs.writeFile(temp,JSON.stringify(next),{mode:0o600});
  await fs.rename(temp,file);
  records=next;
 });
 queue=job.catch(()=>{});
 return job;
};
const env={ADMIN_TOKEN:key,SUBS:{
 get:async(k,t)=>Object.hasOwn(records,k)?(t==='json'?JSON.parse(records[k]):records[k]):null,
 put:(k,v)=>mutate(next=>{next[k]=v;}),
 delete:k=>mutate(next=>{delete next[k];}),
 list:async()=>({keys:Object.keys(records).map(name=>({name})),list_complete:true})
}};
const tester=createTester(root);
const server=http.createServer(async(req,res)=>{
 try{
  let size=0;const chunks=[];
  for await(const chunk of req){size+=chunk.length;if(size>16000000){res.writeHead(413);res.end('Input too large');return;}chunks.push(chunk);}
  const authority=req.headers.host||'127.0.0.1:'+port;
  if(!/^[a-zA-Z0-9.\[\]:-]+$/.test(authority)){res.writeHead(400);res.end('Invalid host');return;}
  const request=new Request(new URL(req.url,'http://'+authority),{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});
  const route=new URL(request.url).pathname;
  const result=route==='/api/checks'?await tester(request,key):route==='/api/candidates'?await candidates(request,key):await platform.fetch(request,env);
  res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
 }catch{res.writeHead(500);res.end('Request failed');}
});
server.on('error',err=>{console.error(err.code==='EADDRINUSE'?'Port is already in use. Close the other copy or change PORT.':err.message);process.exitCode=1;});
server.listen(port,host,()=>{
 const url='http://127.0.0.1:'+port+'/';
 console.log('Entry Workshop is running: '+url);
 console.log('Management key file: '+keyfile);
 console.log('Keep this window open. Press Ctrl+C to stop.');
 if(process.env.OPEN_BROWSER==='1'&&process.platform==='win32'){
  const child=spawn('explorer.exe',[url],{windowsHide:true,stdio:'ignore'});child.on('error',()=>{});
 }
});
const stop=()=>server.close(async()=>{await queue;process.exit(0);});
process.on('SIGINT',stop);process.on('SIGTERM',stop);
