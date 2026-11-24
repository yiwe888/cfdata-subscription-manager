// 原版 CFNEW 页面继续负责候选获取、随机生成、结果列表及配置操作。
async function nativeApi(route,body){
 const r=await fetch('/native'+route,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await r.json();if(!r.ok)throw Error(data.error||data.message||'请求失败');return data;
}
const nativeMsg=text=>document.getElementById('nativeMessage').textContent=text;
async function nativeCopy(text){
 if(navigator.clipboard&&window.isSecureContext)return navigator.clipboard.writeText(text);
 const t=document.createElement('textarea');t.value=text;t.style.position='fixed';t.style.opacity='0';document.body.append(t);t.select();const ok=document.execCommand('copy');t.remove();if(!ok)throw Error('请手动复制显示的订阅地址');
}
if(!navigator.clipboard){try{Object.defineProperty(navigator,'clipboard',{value:{writeText:nativeCopy}});}catch{}}
document.addEventListener('DOMContentLoaded',async()=>{
 try{
  const source=await nativeApi('/source');document.getElementById('nativeNode').value=source.node;document.getElementById('nativeName').value=source.name;document.getElementById('nativeKeep').checked=source.keepOriginal;
  nativeMsg(source.node?'原始节点已加载。修改后请先保存，再使用下方原版优选功能。':'先保存原始节点，再在下方配置管理中展开在线优选。');
 }catch(e){nativeMsg(e.message);}
 document.getElementById('nativeSave').onclick=async()=>{
  try{await nativeApi('/source',{node:document.getElementById('nativeNode').value,name:document.getElementById('nativeName').value,keepOriginal:document.getElementById('nativeKeep').checked});nativeMsg('已保存原始节点。可以使用下方 CFNEW 在线优选；覆盖／追加保存后，订阅直接套用这些地址。');}catch(e){nativeMsg(e.message);}
 };
 document.getElementById('nativeOriginal').onclick=async function(){this.disabled=true;nativeMsg('正在测试原始节点的实际代理连接…');try{const r=await nativeApi('/test-original',{});nativeMsg(r.success?'原始节点可用：'+r.latency+' ms':'原始节点检测失败：'+(r.error||r.message));}catch(e){nativeMsg(e.message);}finally{this.disabled=false;}};
 document.getElementById('nativeDownload').onclick=async()=>{
  try{const r=await fetch(window.CFNEW.subUrl+'?target=raw');const text=await r.text();if(!r.ok)throw Error(text);const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='CFNEW-自建节点.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){nativeMsg(e.message);}
 };
 // Worker 地区不能用于推断自建节点出口，不显示原脚本的默认国家。
 setTimeout(()=>{for(const id of ['cfStatus','regionStatus','geoInfo','backupStatus','currentIP','regionMatch']){const el=document.getElementById(id);if(el)el.textContent='本地节点模式：地区、回源和传输参数来自原始节点，不探测 Worker。';}},1200);
});
