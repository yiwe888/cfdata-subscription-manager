import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
const script=await fs.readFile(new URL('../auth-bridge.js',import.meta.url),'utf8');
test('management navigation follows actual session mode',async()=>{
 for(const passwordless of [false,true]){
  let ready,nav;const element=()=>({children:[],setAttribute(){},append(...v){this.children.push(...v);}});
  const upstreamExit={hidden:false};
  const document={querySelectorAll(selector){assert.equal(selector,'button[onclick="logout()"]');return [upstreamExit];},createElement:element,head:element(),body:{classList:{add(){}},prepend(v){nav=v;}}};
  const window={fetch:async()=>({ok:true,json:async()=>({csrf:'fictional',passwordless})}),addEventListener(event,callback){ready=callback;}};
  vm.runInNewContext(script,{window,document,location:{pathname:'/admin'},Request,URL});await ready();
  const labels=nav.children.map(x=>x.textContent);assert.ok(labels.includes('版本与维护'));assert.ok(labels.includes('订阅访问'));assert.equal(labels.includes('退出登录'),!passwordless);
  assert.equal(upstreamExit.hidden,passwordless);
 }
});
