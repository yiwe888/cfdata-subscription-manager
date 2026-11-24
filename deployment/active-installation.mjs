// Private host-side desired state; never serve this file through HTTP or commit it to Git.
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
export async function writePrivateJSON(file,value) {
  await fs.mkdir(path.dirname(file),{recursive:true,mode:0o700});
  const temp=file+'.'+randomUUID()+'.tmp',handle=await fs.open(temp,'wx',0o600);
  try{await handle.writeFile(JSON.stringify(value)+'\n');await handle.sync();}finally{await handle.close();}
  await fs.rename(temp,file);
  if(process.platform!=='win32'){const dir=await fs.open(path.dirname(file),'r');try{await dir.sync();}finally{await dir.close();}}
}
export async function readActive(stateDir,name) {
  const value=JSON.parse(await fs.readFile(path.join(stateDir,'active.json'),'utf8'));
  if(value.schema!==1||value.instance!==name||!/^[a-f0-9]{64}$/.test(value.containerId)||
     !Array.isArray(value.createArgs)||value.createArgs[0]!=='create'||value.createArgs[1]!=='--name'||value.createArgs[2]!==name||
     typeof value.volume!=='string'||!value.volume)throw Error('Invalid active installation');
  return value;
}
export async function recreateManaged({stateDir,name,run}) {
  const value=await readActive(stateDir,name);
  // A deployment launcher may only fill an absent container; it never replaces a live one.
  const named=await run(['ps','-aq','--filter','name=^/'+name+'$','--no-trunc']);
  if(named){if(named!==value.containerId)throw Error('Unexpected existing container');await run(['start',named]);return value;}
  if(await run(['ps','-q','--filter','volume='+value.volume]))throw Error('Data volume already has a running writer');
  const id=await run(value.createArgs);
  if(!/^[a-f0-9]{64}$/.test(id))throw Error('Invalid created container ID');
  const next={...value,containerId:id};
  await writePrivateJSON(path.join(stateDir,'active.json'),next);
  await run(['start',id]);
  return next;
}
