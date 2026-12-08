async function edgeApi(route,body){const r=await fetch(route,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Error(data.error||data.message||'请求失败');return data;}
const edgeMessage=text=>document.getElementById('edgeMessage').textContent=text;
async function edgeCopy(text){const t=document.createElement('textarea');t.value=text;t.style.position='fixed';t.style.opacity='0';document.body.append(t);t.select();const ok=document.execCommand('copy');t.remove();if(!ok)throw Error('请手动复制');}
if(!navigator.clipboard){try{Object.defineProperty(navigator,'clipboard',{value:{writeText:edgeCopy}});}catch{}}
document.addEventListener('DOMContentLoaded',async()=>{
 try{const s=await edgeApi('/native/source');document.getElementById('edgeNode').value=s.node;document.getElementById('edgeName').value=s.name;document.getElementById('edgeKeep').checked=s.keepOriginal;edgeMessage(s.node?'原始节点已加载。点击“开始本地优选”即可测试候选地址。':'先粘贴并保存原始节点，再点击“开始本地优选”。');}catch(e){edgeMessage(e.message);}
 document.getElementById('edgeSave').onclick=async()=>{try{await edgeApi('/native/source',{node:document.getElementById('edgeNode').value,name:document.getElementById('edgeName').value,keepOriginal:document.getElementById('edgeKeep').checked});edgeMessage('原始节点已保存。优选结果保存到原版的自定义地址后，即可导出套用节点。');}catch(e){edgeMessage(e.message);}};
 document.getElementById('edgeTest').onclick=async function(){this.disabled=true;edgeMessage('正在通过原始节点测试…');try{const r=await edgeApi('/native/test-original',{});edgeMessage(r.success?'原始节点可用：'+r.latency+' ms':'检测失败：'+(r.error||r.message));}catch(e){edgeMessage(e.message);}finally{this.disabled=false;}};
 document.getElementById('edgeOptimize').onclick=()=>{if(typeof openOnlineOptimizeModal==='function')openOnlineOptimizeModal();else edgeMessage('面板尚未加载完成，请稍后点击');};
 document.getElementById('edgeDomain').onclick=()=>chooseOnlineDomainOptimize();
 document.getElementById('edgeDownload').onclick=async()=>{try{const r=await fetch('/local/download');const text=await r.text();if(!r.ok)throw Error(text);const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='edgetunnel-自建节点.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){edgeMessage(e.message);}};
});
