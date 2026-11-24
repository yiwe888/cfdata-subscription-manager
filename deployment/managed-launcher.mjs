// Run only in the privileged updater environment, not the ordinary management container.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readActive,recreateManaged} from './active-installation.mjs';
import {fileJournal} from './update-transaction.mjs';
const execute=promisify(execFile);

export async function managedCommand({name,stateDir,command,run}) {
 if(!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(name||'')||!path.isAbsolute(stateDir||'')||!['status','start','stop'].includes(command))throw Error('Invalid managed launcher configuration');
 return fileJournal(path.join(stateDir,'journal')).exclusive(async()=>{
  const transaction=await fileJournal(path.join(stateDir,'journal')).read();
  if(command!=='status'&&transaction&&!['complete','rolled-back'].includes(transaction.status))throw Error('Pending update must be recovered first');
  const active=await readActive(stateDir,name);
  if(command==='start') {
   const next=await recreateManaged({stateDir,name,run});
   return {instance:name,containerId:next.containerId,status:'started'};
  }
  const id=await run(['ps','-aq','--filter','name=^/'+name+'$','--no-trunc']);
  if(id&&id!==active.containerId)throw Error('Unexpected container identity');
  if(!id)return {instance:name,status:'absent'};
  if(command==='stop'){await run(['stop','--time=30',id]);return {instance:name,status:'stopped'};}
  const item=JSON.parse(await run(['inspect',id]))[0];
  return {instance:name,containerId:id,status:item.State.Status,health:item.State.Health?.Status||'not-configured'};
 });
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
 try {
  if(process.argv.length!==3)throw Error('Expected one command');
  const result=await managedCommand({name:process.env.ETM_INSTANCE,stateDir:process.env.ETM_UPDATE_STATE,command:process.argv[2],
   run:async args=>{try{return (await execute('docker',args,{timeout:180000,maxBuffer:4*1024*1024})).stdout.trim();}catch{throw Error('Docker command failed');}}});
  console.log(JSON.stringify(result));
 }catch{console.error('Managed command failed. Check instance, private state, Docker access and pending recovery. No configuration details were printed.');process.exitCode=1;}
}
