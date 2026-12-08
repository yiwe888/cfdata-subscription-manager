import fs from 'node:fs/promises';
import path from 'node:path';

// Host/container-owner signals only. No public endpoint may enable or disable this gate.
export async function createMaintenance(dir, isBusy) {
  const marker = path.join(dir, '.update-maintenance');
  let enabled = false, persisted = false, active = 0, generation = 0, queue = Promise.resolve();
  async function syncDirectory() {
    if(process.platform==='win32')return;
    const handle=await fs.open(dir,'r');try{await handle.sync();}finally{await handle.close();}
  }
  try { await fs.access(marker); enabled = persisted = true; }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  return {
    blocked: () => enabled,
    enter() {
      enabled = true;
      const enteredGeneration=++generation;
      persisted=false;
      queue = queue.catch(() => {}).then(async () => {
        const file = await fs.open(marker, 'w', 0o600);
        try { await file.writeFile('maintenance-v1\n'); await file.sync(); } finally { await file.close(); }
        await syncDirectory();
        if(enteredGeneration===generation)persisted = true;
      });
      return queue;
    },
    leave() {
      const requestedGeneration=generation;
      queue = queue.catch(() => {}).then(async () => {
        if(requestedGeneration!==generation)return;
        if (active || isBusy()) throw Error('Maintenance still draining');
        await fs.rm(marker, {force:true});
        await syncDirectory();
        if(requestedGeneration===generation)enabled = persisted = false;
      });
      return queue;
    },
    acquire() { if (enabled) return null; active++; let released=false; return () => {if(!released){released=true;active--;}}; },
    status() { return {protocol:1, enabled, ready:enabled && persisted && active===0 && !isBusy()}; }
  };
}
