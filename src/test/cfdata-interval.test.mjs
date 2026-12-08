import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createScheduler,validate,nextRun} from '../cfdata-scheduler.mjs';
const wait=async fn=>{for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('wait timeout');};
test('daily compatibility and arbitrary integer-minute interval',()=>{
 const c=validate({enabled:true});assert.equal(c.scheduleMode,'daily');
 assert.equal(nextRun(c,Date.parse('2026-11-23T18:00:00Z')),'2026-11-23T19:00:00.000Z');
 for(const n of [1,60,73,360])assert.equal(Date.parse(nextRun(validate({...c,scheduleMode:'interval',intervalMinutes:n}),0)),n*60000);
 for(const n of [0,-1,1.5,'60',Infinity])assert.throws(()=>validate({intervalMinutes:n}));
});
test('interval persists, skips busy slots, never overlaps, and preserves failed subscription',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'etm-interval-'));let now=Date.now(),poll,externalBusy=true,calls=0,release,published='old';
 const opts={dir,bin:'unused',clock:()=>now,timerFactory:fn=>{poll=fn;return {unref(){}};},isBusy:()=>externalBusy,readPublished:async()=>published,publish:async x=>published=x,runEngine:async()=>{calls++;await new Promise(r=>release=r);throw Error('fixture failure');}};
 let s=await createScheduler(opts);
 try{
  await s.configure({enabled:true,sourceType:'official',scheduleMode:'interval',intervalMinutes:60});
  const first=s.status().nextRun;s.close();now+=10000;s=await createScheduler(opts);assert.equal(s.status().nextRun,first);
  now=Date.parse(first);poll();await wait(()=>s.status().schedule.skippedCount===1);await new Promise(r=>setTimeout(r,20));assert.equal(calls,0);
  externalBusy=false;now=Date.parse(s.status().nextRun);poll();await wait(()=>calls===1);
  now=Date.parse(s.status().nextRun);poll();await wait(()=>s.status().schedule.skippedCount===2);assert.equal(calls,1);
  release();await wait(()=>!s.busy());assert.equal(published,'old');
  const next=s.status().nextRun;await s.configure({delay:201});assert.equal(s.status().nextRun,next);
  s.close();s=await createScheduler(opts);assert.equal(s.status().nextRun,next);assert.equal(s.status().schedule.skippedCount,2);
  await s.configure({enabled:false});assert.equal(s.status().nextRun,null);
 }finally{release?.();s.close();await fs.rm(dir,{recursive:true,force:true});}
});
