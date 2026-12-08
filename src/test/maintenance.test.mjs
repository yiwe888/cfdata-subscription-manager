import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createMaintenance} from '../maintenance.mjs';

test('maintenance drains requests/jobs, persists restart state, and releases explicitly',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'etm-maintenance-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 let busy=false;const gate=await createMaintenance(dir,()=>busy);
 const release=gate.acquire();assert.equal(typeof release,'function');
 const entering=gate.enter();assert.equal(gate.acquire(),null);await entering;
 assert.equal(gate.status().ready,false);await assert.rejects(gate.leave(),/draining/);
 release();release();busy=true;assert.equal(gate.status().ready,false);
 busy=false;assert.equal(gate.status().ready,true);
 const restarted=await createMaintenance(dir,()=>false);assert.equal(restarted.status().ready,true);
 await restarted.leave();assert.equal((await createMaintenance(dir,()=>false)).blocked(),false);
});
test('new enter cannot be undone by an earlier queued leave',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'etm-maintenance-race-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const gate=await createMaintenance(dir,()=>false);await gate.enter();
 await Promise.all([gate.leave(),gate.enter()]);
 assert.equal(gate.blocked(),true);assert.equal(gate.status().ready,true);
 assert.equal((await createMaintenance(dir,()=>false)).blocked(),true);
});
test('failed marker persistence fails closed',async()=>{
 const gate=await createMaintenance(path.join(os.tmpdir(),'missing-'+Date.now(),'child'),()=>false);
 await assert.rejects(gate.enter());assert.equal(gate.blocked(),true);assert.equal(gate.status().ready,false);
});
