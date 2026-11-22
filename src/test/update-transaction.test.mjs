import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {generateKeyPairSync} from 'node:crypto';
import {signRelease} from '../../deployment/sign-release.mjs';
import {fileJournal, createUpdateTransaction} from '../../deployment/update-transaction.mjs';

const keys = generateKeyPairSync('ed25519');
const privateKey = keys.privateKey.export({type:'pkcs8',format:'pem'});
const publicKey = keys.publicKey.export({type:'spki',format:'pem'});
const now = Date.now();
function release(sequence = 1) {
  return signRelease({schema:1, product:'edgetunnel-manager', channel:'stable', sequence,
    version:'0.2.0', issuedAt:new Date(now-1000).toISOString(), expiresAt:new Date(now+86400000).toISOString(),
    commit:'a'.repeat(40), dataSchema:1, changes:[],
    images:{'linux/amd64':'ghcr.io/yiwe888/edgetunnel-manager@sha256:'+'b'.repeat(64)}}, privateKey);
}
async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'etm-transaction-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const journal = fileJournal(dir), calls=[];
  const adapter = Object.fromEntries(['preflight','pull','quiesce','prepare','stop','backup','switch','verify','resume','restore']
    .map(step=>[step,async context=>{calls.push({step,context});}]));
  const make = (instance='isolated-test') => createUpdateTransaction({instance, publicKey, journal, adapter, arch:'x64', current:'0.1.0', clock:()=>now});
  return {journal,adapter,calls,make};
}
test('transaction persists ordered intents and refuses replay across new coordinator', async t=>{
  const f=await fixture(t);
  assert.equal((await f.make().run(release())).status,'complete');
  assert.deepEqual(f.calls.map(c=>c.step),['preflight','pull','quiesce','prepare','stop','backup','switch','verify','resume']);
  await assert.rejects(f.make().run(release()), /eligible/);
  await assert.rejects(f.make('other-instance').recover(), /mismatched/);
});
test('verification failure restores image and data; failed recovery is persisted and retryable', async t=>{
  const f=await fixture(t);f.adapter.verify=async()=>{throw Error('sensitive detail must not escape');};
  let failRestore=true;
  f.adapter.restore=async c=>{f.calls.push({step:'restore',context:c});if(failRestore)throw Error('private Docker details');};
  await assert.rejects(f.make().run(release()), /recovery incomplete/);
  assert.equal((await f.journal.read()).status,'recovery-needed');
  await assert.rejects(f.make().run(release(2)), /Recover pending/);
  failRestore=false;assert.equal((await f.make().recover()).status,'rolled-back');
  assert.ok(f.calls.filter(c=>c.step==='restore').every(c=>c.context.restoreData));
  assert.equal(JSON.stringify(await f.journal.read()).includes('private'),false);
});
test('interruption at every durable intent recovers conservatively and never runs replacement twice', async t=>{
  for(const step of ['pull','quiesce','prepare','stop','backup','switch','verify','resume']) {
    const f=await fixture(t);
    await f.journal.exclusive(()=>f.journal.write({schema:1,id:'11111111-1111-4111-8111-111111111111',instance:'isolated-test',sequence:1,status:'intent',step}));
    await f.make().recover();await f.make().recover();
    assert.equal(f.calls.length,step==='pull'?0:1);
    if(f.calls.length)assert.equal(f.calls[0].context.restoreData,['switch','verify','resume'].includes(step));
  }
});
test('busy target, tampered release and concurrent owner do not mutate the instance', async t=>{
  const f=await fixture(t);f.adapter.preflight=async()=>{throw Error('busy');};
  await assert.rejects(f.make().run(release()), /busy/);assert.equal(await f.journal.read(),null);
  const bad=release();bad.payload=Buffer.from('{}').toString('base64');
  await assert.rejects(f.make().run(bad));assert.equal(f.calls.length,0);
  await f.journal.exclusive(async()=>{await assert.rejects(f.make().recover(),{code:'EEXIST'});});
});
test('failure recording final success still requires rollback, not a false success', async t=>{
  const f=await fixture(t), write=f.journal.write;
  f.journal.write=async record=>{if(record.status==='complete')throw Error('disk failure');return write(record);};
  await assert.rejects(f.make().run(release()), /previous instance restored/);
  assert.equal((await f.journal.read()).status,'rolled-back');
  assert.equal(f.calls.at(-1).context.restoreData,true);
});
