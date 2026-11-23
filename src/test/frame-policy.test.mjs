import test from 'node:test';
import assert from 'node:assert/strict';
import {frameHeaders} from '../frame-policy.mjs';
test('only exact local optimization panels allow same-origin framing',()=>{
 for(const p of ['/local/ips','/local/ips/','/local/domains','/local/domains/']){
  assert.equal(frameHeaders(p)['X-Frame-Options'],'SAMEORIGIN');
  assert.equal(frameHeaders(p)['Content-Security-Policy'],"frame-ancestors 'self'");
 }
 for(const p of ['/admin','/login','/setup','/local/security','/local/ips/other','/sub']){
  assert.equal(frameHeaders(p)['X-Frame-Options'],'DENY');
  assert.equal(frameHeaders(p)['Content-Security-Policy'],"frame-ancestors 'none'");
 }
});
