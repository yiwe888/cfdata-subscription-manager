// Privileged, fixed-instance host tool. Never import this into the web server.
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile, spawn} from 'node:child_process';
import {createWriteStream,createReadStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {writePrivateJSON} from './active-installation.mjs';
const exec = promisify(execFile);
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function createDockerAdapter({name, expectedId, dataSource, stateDir, architecture,
  verifyCandidate, localTestImage, docker='docker'}) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(name) || !/^[a-f0-9]{64}$/.test(expectedId) ||
    !['amd64','arm64'].includes(architecture) || typeof verifyCandidate!=='function') throw Error('Invalid updater configuration');
  const root=path.resolve(stateDir);
  async function run(args) {
    try { return (await exec(docker,args,{timeout:180000,maxBuffer:4*1024*1024})).stdout.trim(); }
    catch { throw Error('Docker operation failed'); } // Docker errors may contain private environment/config values.
  }
  async function digest(file){const h=createHash('sha256');for await(const chunk of createReadStream(file))h.update(chunk);return h.digest('hex');}
  const inspect = async target => JSON.parse(await run(['inspect',target]))[0];
  function directory(c) {
    if(c.instance!==name||!/^[a-f0-9-]{36}$/.test(c.id))throw Error('Wrong update target');
    return path.join(root,c.id);
  }
  async function save(c,value) {
    const dir=directory(c);await fs.mkdir(dir,{recursive:true,mode:0o700});
    const file=await fs.open(path.join(dir,'original.json'),'wx',0o600);
    try{await file.writeFile(JSON.stringify(value));await file.sync();}finally{await file.close();}
  }
  async function original(c) {
    const old=JSON.parse(await fs.readFile(path.join(directory(c),'original.json'),'utf8'));
    if(old.Id!==expectedId)throw Error('Recovery identity mismatch');return old;
  }
  async function health(id) {
    // Exec uses the container's trusted PUBLIC_ORIGIN only as Host; traffic is loopback.
    const code="const u=new URL(process.env.PUBLIC_ORIGIN);fetch('http://127.0.0.1:'+process.env.PORT+'/health',{headers:{host:u.host},signal:AbortSignal.timeout(3000)}).then(async r=>{if(!r.ok)process.exit(1);console.log(JSON.stringify(await r.json()))}).catch(()=>process.exit(1))";
    return JSON.parse(await run(['exec',id,'node','-e',code]));
  }
  async function wait(id,predicate) {
    for(let i=0;i<60;i++){try{const state=await health(id);if(predicate(state))return;}catch{}await sleep(500);}
    throw Error('Service did not reach expected maintenance state');
  }
  async function candidate(c) {
    const file=path.join(directory(c),'candidate.id');
    try {const id=(await fs.readFile(file,'utf8')).trim();const d=await inspect(id);
      if(d.Config.Labels?.['etm.update.transaction']!==c.id||d.Config.Labels?.['etm.update.instance']!==name)throw Error('Candidate mismatch');return d;
    }catch(e){if(e.code==='ENOENT')return null;throw e;}
  }
  return {
    async preflight(c) {
      const old=await inspect(name);
      if(old.Id!==expectedId||!old.State.Running||old.HostConfig.NetworkMode!=='host'||old.HostConfig.AutoRemove||
        old.Mounts.length!==1||old.Mounts[0].Destination!=='/data'||old.Mounts[0].Source!==dataSource||!old.Mounts[0].RW||
        !['bind','volume'].includes(old.Mounts[0].Type)||old.HostConfig.Privileged||old.HostConfig.Devices?.length||
        old.HostConfig.Mounts?.length) throw Error('Unsupported or changed instance');
      if(localTestImage && (old.Config.Labels?.['etm.isolated-test']!=='true'||!/^sha256:[a-f0-9]{64}$/.test(localTestImage)))throw Error('Local image restricted to isolated fixtures');
      const h=await health(expectedId);if(h.maintenance?.protocol!==1||h.maintenance.enabled)throw Error('Maintenance protocol required');
      await save(c,old);
      let active=null;
      try{active=JSON.parse(await fs.readFile(path.join(root,'active.json'),'utf8'));if(active.instance!==name||active.containerId!==expectedId)throw Error('Active installation mismatch');}
      catch(error){if(error.code!=='ENOENT')throw error;}
      await writePrivateJSON(path.join(directory(c),'active-before.json'),{active});
    },
    async pull(c) {
      if(localTestImage){if(c.image!==localTestImage&&c.image!=='ghcr.io/yiwe888/edgetunnel-manager@'+localTestImage)throw Error('Unexpected test image');}
      else {if(!/^ghcr\.io\/yiwe888\/edgetunnel-manager@sha256:[a-f0-9]{64}$/.test(c.image))throw Error('Untrusted image');await run(['pull',c.image]);}
      const image=await inspect(localTestImage||c.image);
      if(image.Architecture!==architecture||image.Os!=='linux')throw Error('Image architecture mismatch');
    },
    async quiesce() {await run(['kill','--signal=SIGUSR2',expectedId]);await wait(expectedId,h=>h.maintenance?.ready===true);},
    async prepare(c) {await original(c);},
    async stop() {await run(['update','--restart=no',expectedId]);await run(['stop','--time=30',expectedId]);},
    async backup(c) {
      const old=await inspect(expectedId);if(old.State.Running)throw Error('Snapshot requires stopped writer');
      const oldConfig=await original(c),file=path.join(directory(c),'snapshot.tar');
      const child=spawn(docker,['run','--rm','--network=none','--read-only','--volumes-from',expectedId+':ro','--entrypoint','tar',oldConfig.Image,'-cf','-','-C','/data','.'],{stdio:['ignore','pipe','pipe']});
      child.stderr.resume();
      const ended=new Promise((resolve,reject)=>{child.on('error',()=>reject(Error('Snapshot process failed')));child.on('close',code=>code===0?resolve():reject(Error('Snapshot failed')));});
      const timeout=setTimeout(()=>child.kill('SIGKILL'),180000);
      try{await Promise.all([pipeline(child.stdout,createWriteStream(file,{flags:'wx',mode:0o600})),ended]);}finally{clearTimeout(timeout);}
      const handle=await fs.open(file,'r');try{await handle.sync();}finally{await handle.close();}
      await fs.writeFile(path.join(directory(c),'snapshot.sha256'),await digest(file),{mode:0o600});
    },
    async switch(c) {
      const old=await original(c),h=old.HostConfig,config=old.Config;
      const volume=name+'-update-'+c.id,rollback=name+'-previous-'+c.id;
      await run(['volume','create','--label','etm.update.transaction='+c.id,volume]);
      await run(['rename',expectedId,rollback]);
      const args=['create','--name',name,'--network','host','--restart=no',
        '--label','etm.update.transaction='+c.id,'--label','etm.update.instance='+name,'--mount','type=volume,source='+volume+',target=/data'];
      if(config.User)args.push('--user',config.User);
      if(config.WorkingDir)args.push('--workdir',config.WorkingDir);
      if(h.ReadonlyRootfs)args.push('--read-only');
      for(const [key,val] of Object.entries(h.Tmpfs||{}))args.push('--tmpfs',key+':'+val);
      for(const [flag,values] of [['--cap-add',h.CapAdd],['--cap-drop',h.CapDrop],['--security-opt',h.SecurityOpt],['--dns',h.Dns]])for(const value of values||[])args.push(flag,value);
      if(h.Memory)args.push('--memory',String(h.Memory));
      if(h.NanoCpus)args.push('--cpus',String(h.NanoCpus/1e9));
      if(h.PidsLimit>0)args.push('--pids-limit',String(h.PidsLimit));
      if(h.LogConfig?.Type){args.push('--log-driver',h.LogConfig.Type);for(const [k,v] of Object.entries(h.LogConfig.Config||{}))args.push('--log-opt',k+'='+v);}
      for(const value of config.Env||[])args.push('--env',value);
      if(config.Entrypoint?.length)args.push('--entrypoint',config.Entrypoint[0]);
      args.push(localTestImage||c.image,...(config.Entrypoint||[]).slice(1),...(config.Cmd||[]));
      const id=await run(args);
      await writePrivateJSON(path.join(directory(c),'candidate-plan.json'),{schema:1,instance:name,containerId:id,volume,createArgs:args});
      const idFile=await fs.open(path.join(directory(c),'candidate.id'),'wx',0o600);try{await idFile.writeFile(id);await idFile.sync();}finally{await idFile.close();}
      const archive=path.join(directory(c),'snapshot.tar');
      if(await digest(archive)!==await fs.readFile(path.join(directory(c),'snapshot.sha256'),'utf8'))throw Error('Snapshot checksum mismatch');
      const helper=await run(['create','--name',name+'-restore-'+c.id,'--network=none','--mount','type=volume,source='+volume+',target=/data','--entrypoint','tar',old.Image,'-xpf','/tmp/snapshot.tar','-C','/data']);
      await run(['cp',archive,helper+':/tmp/snapshot.tar']);
      await run(['start','--attach',helper]);
      if((await inspect(helper)).State.ExitCode!==0)throw Error('Snapshot restore failed');
      await run(['start',id]);await wait(id,h=>h.maintenance?.ready===true);
    },
    async verify(c) {const d=await candidate(c);if(!d||await verifyCandidate({containerId:d.Id,backupFile:path.join(directory(c),'snapshot.tar'),run})!==true)throw Error('Candidate functional validation failed');},
    async resume(c) {
      const d=await candidate(c),old=await original(c);if(!d)throw Error('Missing candidate');
      const policy=old.HostConfig.RestartPolicy;
      const restart=policy.Name+(policy.Name==='on-failure'&&policy.MaximumRetryCount?':'+policy.MaximumRetryCount:'');
      const plan=JSON.parse(await fs.readFile(path.join(directory(c),'candidate-plan.json'),'utf8'));
      plan.createArgs=plan.createArgs.map(v=>v==='--restart=no'?'--restart='+restart:v);
      await writePrivateJSON(path.join(root,'active.json'),plan);
      await run(['update','--restart='+restart,d.Id]);
      await run(['kill','--signal=SIGUSR1',d.Id]);await wait(d.Id,h=>h.maintenance?.enabled===false);
    },
    async restore(c) {
      const old=await original(c);let d=await candidate(c);
      // Creation may have succeeded before candidate.id was persisted. Recover by fixed name plus labels.
      if(!d){try{const found=await inspect(name);if(found.Id!==expectedId){if(found.Config.Labels?.['etm.update.transaction']!==c.id||found.Config.Labels?.['etm.update.instance']!==name)throw Error('Unexpected container');d=found;}}catch(error){if(error.message!=='Docker operation failed')throw error;}}
      if(d){await run(['update','--restart=no',d.Id]);if(d.State.Running)await run(['stop','--time=30',d.Id]);if(d.Name!=='/'+name+'-failed-'+c.id)await run(['rename',d.Id,name+'-failed-'+c.id]);}
      const prior=await inspect(expectedId);
      if(prior.Name!=='/'+name)await run(['rename',expectedId,name]);
      if(!prior.State.Running)await run(['start',expectedId]);
      await wait(expectedId,h=>h.maintenance?.protocol===1);
      await run(['kill','--signal=SIGUSR1',expectedId]);await wait(expectedId,h=>h.maintenance?.enabled===false);
      const policy=old.HostConfig.RestartPolicy;
      await run(['update','--restart='+policy.Name+(policy.Name==='on-failure'&&policy.MaximumRetryCount?':'+policy.MaximumRetryCount:''),expectedId]);
      // Restoring pre-existing desired state is mandatory if activation had already changed it.
      const priorFile=path.join(directory(c),'active-before.json');
      const previous=JSON.parse(await fs.readFile(priorFile,'utf8'));
      if(previous.active)await writePrivateJSON(path.join(root,'active.json'),previous.active);
      else await fs.rm(path.join(root,'active.json'),{force:true});
    }
  };
}
