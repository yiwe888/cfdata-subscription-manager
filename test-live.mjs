import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
const base='http://10.10.10.141:3102';
const hash=s=>createHash('sha256').update(s).digest('hex');
async function get(p){const r=await fetch(base+p);assert.equal(r.status,200,p);return r.text();}
async function post(p,b){const r=await fetch(base+p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});const d=await r.json();assert.equal(r.status,200,d.error);return d;}
const before=await get('/admin/ADD.txt'),oldSub=await get('/sub?target=raw');
const state=JSON.parse(await get('/local/cfdata/status')),r=state.history.find(x=>x.status==='预览完成，未发布');assert.ok(r,'real successful preview exists');
await post('/local/cfdata/publish',{id:r.id});
const after=await get('/admin/ADD.txt'),sub=await get('/sub?target=raw');assert.notEqual(hash(before),hash(after));assert.notEqual(hash(oldSub),hash(sub));assert.equal(after.trim().split('\n').length,2);
await post('/local/cfdata/restore',{id:r.id});assert.equal(hash(before),hash(await get('/admin/ADD.txt')));assert.equal(hash(oldSub),hash(await get('/sub?target=raw')));
const cross=await fetch(base+'/local/cfdata/stop',{method:'POST',headers:{origin:'http://example.com','content-type':'application/json'},body:'{}'});assert.equal(cross.status,403);
console.log('PASS: real CFData result -> published address list -> changed subscription -> restored exact original list and subscription; cross-origin write rejected.');
