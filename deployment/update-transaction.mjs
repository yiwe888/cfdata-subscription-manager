// OTA transaction core, not a Docker executor or public HTTP endpoint.
// The adapter must be bound to one configured instance and implement idempotent recovery.
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {validateManifest} from '../src/update-check.mjs';

const steps = ['pull', 'quiesce', 'prepare', 'stop', 'backup', 'switch', 'verify', 'resume'];
const terminal = new Set(['complete', 'rolled-back']);

export function fileJournal(directory) {
  const root = path.resolve(directory), file = path.join(root, 'transaction.json');
  return {
    async exclusive(action) {
      await fs.mkdir(root, {recursive: true, mode: 0o700});
      if(process.platform==='linux') {
        // Kernel lock is shared across PID namespaces and is released after holder death.
        // The helper exits on stdin EOF if this coordinator is killed; no PID guessing/deleting locks.
        const holder=spawn('flock',['-n','-E','75',path.join(root,'transaction.lock'),process.execPath,'-e',
          "process.stdout.write('locked\\n');process.stdin.resume();"],{stdio:['pipe','pipe','ignore']});
        const closed=once(holder,'close');closed.catch(()=>{});
        try {
          await new Promise((resolve,reject)=>{
            holder.once('error',()=>reject(Error('Update lock helper unavailable')));
            holder.stdout.once('data',()=>resolve());
            holder.once('close',()=>{const error=Error('Update lock unavailable or already held');error.code='EEXIST';reject(error);});
          });
          return await action();
        } finally {holder.stdin.end();await closed.catch(()=>{});}
      }
      const lock = await fs.open(path.join(root, 'transaction.lock'), 'wx', 0o600);
      try { return await action(); }
      finally { await lock.close(); await fs.unlink(path.join(root, 'transaction.lock')); }
    },
    async read() {
      try { return JSON.parse(await fs.readFile(file, 'utf8')); }
      catch (error) { if (error.code === 'ENOENT') return null; throw Error('Unreadable update journal'); }
    },
    async write(record) {
      const temp = path.join(root, 'transaction-' + randomUUID() + '.tmp');
      const handle = await fs.open(temp, 'wx', 0o600);
      try { await handle.writeFile(JSON.stringify(record) + '\n'); await handle.sync(); }
      finally { await handle.close(); }
      await fs.rename(temp, file);
      if (process.platform !== 'win32') {
        const dir = await fs.open(root, 'r');
        try { await dir.sync(); } finally { await dir.close(); }
      }
    }
  };
}

export function createUpdateTransaction({instance, publicKey, journal, adapter, arch, current, clock = Date.now}) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(instance)) throw Error('Invalid fixed instance');
  function checkRecord(record) {
    if (record && (record.schema !== 1 || record.instance !== instance ||
      !/^[a-f0-9-]{36}$/.test(record.id) || !Number.isSafeInteger(record.sequence) || record.sequence < 1 ||
      (!steps.includes(record.step) && !terminal.has(record.step)) ||
      !['intent', 'complete', 'rolled-back', 'recovery-needed'].includes(record.status))) {
      throw Error('Invalid or mismatched update journal');
    }
    return record;
  }
  async function recoverRecord(record) {
    if (!record || terminal.has(record.status)) return record;
    const mayHaveSwitched = ['switch', 'verify', 'resume'].includes(record.step);
    try {
      if (record.step !== 'pull') {
        // Repeated restore must stop the replacement before restoring data and starting the old image.
        await adapter.restore({id: record.id, instance, restoreData: mayHaveSwitched});
      }
      const restored = {...record, status: 'rolled-back', step: 'rolled-back', updatedAt: clock()};
      await journal.write(restored);
      return restored;
    } catch {
      await journal.write({...record, status: 'recovery-needed', updatedAt: clock()});
      throw Error('Update recovery incomplete; keep instance isolated and retry recovery');
    }
  }
  return {
    recover: () => journal.exclusive(async () => recoverRecord(checkRecord(await journal.read()))),
    run: envelope => journal.exclusive(async () => {
      const previous = checkRecord(await journal.read());
      if (previous && !terminal.has(previous.status)) throw Error('Recover pending update first');
      // Revalidate here; never trust the web checker's cached result or caller-provided image.
      const release = validateManifest(envelope, publicKey, {arch, current, now: clock()});
      if (!release.available || release.sequence <= (previous?.sequence || 0)) throw Error('Release not eligible');
      const id = randomUUID();
      const context = Object.freeze({id, instance, image: release.image, version: release.version, commit: release.commit});
      // Must check the exact target, idle state and recovery capabilities before any mutation.
      try { await adapter.preflight(context); }
      catch { throw Error('Target is busy or failed update preflight'); }
      let record = {schema: 1, id, instance, sequence: release.sequence, version: release.version,
        image: release.image, commit: release.commit, status: 'intent', step: 'pull', updatedAt: clock()};
      try {
        for (const step of steps) {
          record = {...record, step, updatedAt: clock()};
          await journal.write(record); // Persist intent before every potentially partial side effect.
          await adapter[step](context);
        }
        const complete = {...record, status: 'complete', step: 'complete', updatedAt: clock()};
        await journal.write(complete);
        return complete;
      } catch {
        await recoverRecord(record);
        throw Error('Update failed; previous instance restored');
      }
    })
  };
}
