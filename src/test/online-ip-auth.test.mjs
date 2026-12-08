import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {injectManagementBridge} from '../auth.mjs';

test('local online IP iframe uses authenticated HTML route; Worker keeps embedded template',async()=>{
 const html=await fs.readFile(new URL('../edge-admin.html',import.meta.url),'utf8');
 const start=html.indexOf('function openOnlineOptimizeModal()');
 const end=html.indexOf("modal.classList.add('show');",start);
 const fn=html.slice(start,end)+"modal.classList.add('show');}";
 for(const local of [true,false]){
  const frame={dataset:{},removeAttribute(k){delete this[k];}};
  const modal={classList:{add(){}}};
  const document={body:{dataset:{},style:{}},getElementById:id=>id==='onlineOptimizeFrame'?frame:id==='onlineOptimizeModal'?modal:{innerHTML:'<html><head></head></html>'}};
  vm.runInNewContext(fn+';openOnlineOptimizeModal();',{document,window:local?{EDTLOCAL:{}}:{}});
  assert.equal(frame.src,local?'/local/ips/':undefined);
  assert.equal(frame.srcdoc,local?undefined:'<html><head></head></html>');
 }
 const ip=await fs.readFile(new URL('../ips/index.html',import.meta.url),'utf8');
 assert.ok(injectManagementBridge(ip).indexOf('/auth-bridge.js')<injectManagementBridge(ip).indexOf('/local/domains/local-enhancements.js'));
});
