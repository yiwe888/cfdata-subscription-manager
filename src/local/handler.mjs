import fs from 'node:fs/promises';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import platform from './app/src/platform.mjs';
import {createTester} from './app/tester.mjs';
import {candidates} from './app/candidates.mjs';
import {fileURLToPath} from 'node:url';

const root=path.dirname(fileURLToPath(import.meta.url));
const dir=process.env.LOCAL_DATA_DIR||'/data';
await fs.mkdir(dir,{recursive:true,mode:0o700});
const file=path.join(dir,'records.json'),keyfile=path.join(dir,'admin-key.txt');
let records={};
try{records=JSON.parse(await fs.readFile(file,'utf8'));if(!records||Array.isArray(records)||typeof records!=='object')throw Error('Invalid records');}catch(e){if(e.code!=='ENOENT')throw e;}
let key;
try{key=(await fs.readFile(keyfile,'utf8')).trim();if(key.length<32)throw Error('Invalid key');}catch(e){if(e.code!=='ENOENT')throw e;key=randomBytes(32).toString('hex');await fs.writeFile(keyfile,key,{mode:0o600,flag:'wx'});}
let queue=Promise.resolve();
const mutate=fn=>{const job=queue.then(async()=>{const next={...records};fn(next);await fs.writeFile(file+'.tmp',JSON.stringify(next),{mode:0o600});await fs.rename(file+'.tmp',file);records=next;});queue=job.catch(()=>{});return job;};
const env={ADMIN_TOKEN:key,SUBS:{get:async(k,t)=>Object.hasOwn(records,k)?(t==='json'?JSON.parse(records[k]):records[k]):null,put:(k,v)=>mutate(n=>{n[k]=v;}),delete:k=>mutate(n=>{delete n[k];}),list:async()=>({keys:Object.keys(records).map(name=>({name})),list_complete:true})}};
const tester=createTester(root);
export async function handleLocal(request){
 const url=new URL(request.url);url.pathname=url.pathname.slice('/local'.length)||'/';
 const forwarded=new Request(url,request);
 if(url.pathname==='/api/checks')return tester(forwarded,key);
 if(url.pathname==='/api/candidates')return candidates(forwarded,key);
 return platform.fetch(forwarded,env);
}
