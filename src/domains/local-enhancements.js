const rankPhaseNames={idle:'尚未开始',preparing:'准备节点',verification:'重复验通（每节点 3 次）',download:'逐个下载 4 MiB 样本',done:'排名完成',failed:'任务失败',stopped:'已停止'};
let localRankSnapshot={rows:[]};let rankPolling=false;
async function showPoolStatus(){try{const s=await(await fetch('/local/pools/status')).json();document.getElementById('poolStatus').textContent='候选库：'+s.source+'；域名 '+s.counts['cf_domains.txt']+' 个；CF IPv4 '+s.counts['cf-v4.txt']+' 段 / IPv6 '+s.counts['cf-v6.txt']+' 段；更新于 '+(s.updatedAt?new Date(s.updatedAt).toLocaleString():'部署时');}catch(e){document.getElementById('poolStatus').textContent='读取候选库状态失败：'+e.message;}}
document.getElementById('updatePool').onclick=async function(){this.disabled=true;const out=document.getElementById('poolStatus');out.textContent='正在更新 GitHub 域名库及 Cloudflare 官方地址段…';try{const r=await fetch('/local/pools/update',{method:'POST'});const data=await r.json();if(!r.ok)throw Error(data.error);await showPoolStatus();out.textContent+='；更新成功，请重新导入候选库';}catch(e){out.textContent='更新失败，旧库继续可用：'+e.message;}finally{this.disabled=false;}};
let rankSelection=new Set(),lastRankId=null;
const rankElement=id=>document.getElementById(id);
const rankPicked=()=>localRankSnapshot.rows.filter(r=>!r.original&&rankSelection.has(r.address));
const rankPassed=()=>rankPicked().filter(r=>r.rank);
function updateRankSelection(){const picked=rankPicked(),passed=rankPassed();rankElement('rankSelectedCount').textContent='已选 '+picked.length+' 个，其中 '+passed.length+' 个通过完整测速可导出';rankElement('rankExport').disabled=!localRankSnapshot.done||!passed.length;rankElement('rankSave').disabled=!localRankSnapshot.done||!passed.length;rankElement('rankRetest').disabled=!localRankSnapshot.done||!picked.length;}
rankElement('rankSave').textContent='选中通过节点追加到面板';rankElement('rankExport').textContent='下载选中通过节点';
rankElement('rankSave').insertAdjacentHTML('beforebegin','<button id="rankRetest" class="btn secondary" type="button" disabled>复测选中节点</button>');
rankElement('rankStatus').insertAdjacentHTML('afterend','<p id="rankSelectedCount">已选 0 个</p>');
rankElement('rankBody').parentElement.querySelector('thead tr').insertAdjacentHTML('afterbegin','<th><input id="rankSelectAll" type="checkbox" aria-label="全选真实测速结果"></th>');
const rankPanel=rankElement('rankStart').closest('section');rankPanel.querySelector('.panel-body>p').textContent='下方候选列表勾选多少就测多少，最多 500 个；未勾选才按数量取最快入口。每节点验通 3 次，至少成功 2 次后单并发下载 4 MiB。排名结果可勾选复测、追加或下载；复测保留未选中结果。原节点仅作对照，不随选中节点导出。流量随数量增加。';
rankElement('rankSelectAll').onchange=function(){for(const r of localRankSnapshot.rows)if(!r.original)this.checked?rankSelection.add(r.address):rankSelection.delete(r.address);renderRank(localRankSnapshot);};
rankElement('rankBody').addEventListener('change',e=>{const address=e.target.dataset.rankAddress;if(!address)return;e.target.checked?rankSelection.add(address):rankSelection.delete(address);updateRankSelection();});
function renderRank(s){localRankSnapshot=s;if(s.id!==lastRankId){rankSelection.clear();lastRankId=s.id;}
 rankElement('rankStatus').textContent=(rankPhaseNames[s.phase]||s.phase)+(s.error?'：'+s.error:'');
 const rows=[...s.rows].sort((a,b)=>(a.original?1:0)-(b.original?1:0)||(a.rank||999)-(b.rank||999));
 rankElement('rankBody').innerHTML=rows.map(r=>'<tr><td>'+(r.original?'':'<input type="checkbox" aria-label="选择排名节点 '+escapeHtml(r.address)+'" data-rank-address="'+escapeHtml(r.address)+'" '+(rankSelection.has(r.address)?'checked ':'')+(!s.done?'disabled':'')+'>')+'</td><td>'+escapeHtml(r.original?'原节点对照':r.rank||'—')+'</td><td>'+escapeHtml(r.address)+'</td><td>'+(r.successes||0)+'/3</td><td>'+(r.nodeLatency??'—')+'</td><td>'+(r.downloadSuccess?r.mbps:'—')+'</td><td>'+escapeHtml(r.downloadError||r.error||r.status||'等待')+'</td></tr>').join('');
 rankElement('rankStart').disabled=!s.done;rankElement('rankStop').disabled=s.done;rankElement('rankSelectAll').disabled=!s.done;
 const selectable=s.rows.filter(r=>!r.original);rankElement('rankSelectAll').checked=!!selectable.length&&selectable.every(r=>rankSelection.has(r.address));updateRankSelection();
}
async function pollRank(){if(rankPolling)return;rankPolling=true;try{for(;;){const r=await fetch('/local/rank/status');if(!r.ok)throw Error('读取排名状态失败');const s=await r.json();renderRank(s);if(s.done)break;await new Promise(r=>setTimeout(r,1000));}}catch(e){rankElement('rankStatus').textContent='状态读取失败：'+e.message;rankElement('rankStart').disabled=false;}finally{rankPolling=false;}}
async function startRanking(rows,merge=false){if(state.latencyRun){rankElement('rankStatus').textContent='请先等待入口筛选或复测完成';return;}if(!rows.length){rankElement('rankStatus').textContent='请先勾选节点';return;}if(rows.length>500){rankElement('rankStatus').textContent='单轮最多 500 个，请缩小勾选范围';return;}rankElement('rankStart').disabled=true;
 try{const r=await fetch('/local/rank/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({candidates:rows.map(r=>r.address),merge})});const d=await r.json();if(!r.ok)throw Error(d.error||'启动失败');await pollRank();}catch(e){rankElement('rankStatus').textContent=e.message;rankElement('rankStart').disabled=false;}}
rankElement('rankStart').onclick=()=>{const picked=selectedResults();const count=Math.max(1,Math.min(30,Number(rankElement('rankCount').value)||20));const rows=picked.length?picked:[...state.results].filter(r=>!r.retestError).sort((a,b)=>a.latency-b.latency).slice(0,count);startRanking(rows);};
rankElement('rankRetest').onclick=()=>startRanking(rankPicked(),true);
rankElement('rankStop').onclick=async()=>{await fetch('/local/rank/stop',{method:'POST'});await pollRank();};
rankElement('rankSave').onclick=()=>{const rows=rankPassed();if(!rows.length)return;if(typeof sendSelectedResultsToParent==='function')sendSelectedResultsToParent(rows.map(r=>r.address));else window.parent.postMessage({type:'bestcf-save-results',lines:rows.map(r=>r.address).join('\n')},location.origin);rankElement('rankStatus').textContent=rows.length+' 个选中通过节点已追加，返回面板后点击保存';};
rankElement('rankExport').onclick=async()=>{try{const rows=rankPassed();const r=await fetch('/local/rank/export',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({addresses:rows.map(r=>r.address)})});if(!r.ok){const e=await r.json();throw Error(e.error);}const url=URL.createObjectURL(await r.blob()),a=document.createElement('a');a.href=url;a.download='选中测速节点.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){rankElement('rankStatus').textContent=e.message;}};
const footer=document.getElementById('invertSelectBtn').parentElement;footer.insertAdjacentHTML('beforeend','<button class="btn secondary" type="button" id="retestSelectedEntrance">复测选中入口</button><button class="btn secondary" type="button" id="rankSelectedCandidates">真实测速选中节点</button>');
rankElement('rankSelectedCandidates').onclick=()=>startRanking(selectedResults());
rankElement('retestSelectedEntrance').onclick=async function(){const rows=selectedResults();if(!rows.length){els.selectionStatus.textContent='请先勾选要复测的入口';return;}if(state.latencyRun||!localRankSnapshot.done){els.selectionStatus.textContent='请先结束正在进行的检测';return;}
 const run={stopped:false,controllers:new Set()};state.latencyRun=run;this.disabled=true;let completed=0,successes=0;
 try{const ipMode=typeof parseAddressWithPort==='function';let batchId;
 if(ipMode){const r=await fetch('/local/batch-start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({candidates:rows.map(r=>r.address),threads:Number(els.threadsInput.value)||16,timeout:Number(els.timeoutInput.value)||500,entranceOnly:true,domain:false})});const data=await r.json();if(!r.ok)throw Error(data.error);batchId=data.id;run.batchId=batchId;}
 await runPool(rows,Number(els.threadsInput.value)||16,async row=>{try{const fresh=await testLatency(row.address,Number(els.timeoutInput.value)||500,run);Object.assign(row,fresh,{retestError:null});successes++;}catch(e){row.retestError=e.message;row.type='入口复测失败';state.selectedIds.delete(String(row.id));}finally{completed++;els.latencyStatus.textContent='入口复测 '+completed+'/'+rows.length;renderResults();}},run);
 els.latencyStatus.textContent='复测完成：'+successes+'/'+rows.length+' 通过，未选中的结果已保留';
 }catch(e){els.latencyStatus.textContent='复测失败：'+e.message;}finally{state.latencyRun=null;this.disabled=false;renderResults();}};
showPoolStatus();pollRank();
if(rankElement('showRouterRanking'))rankElement('showRouterRanking').onclick=()=>{rankElement('networkWarningOverlay').classList.remove('is-visible');rankElement('rankStart').scrollIntoView({block:'center'});};


// Keep single-row speed tests visible and serialize them with ranking downloads.
if(typeof renderSpeedCell==='function'&&typeof startSingleSpeedTest==='function'){
 const originalSpeedCell=renderSpeedCell;
 const rankingBusy=()=>localRankSnapshot.done===false;
 renderSpeedCell=function(item,index){
  if(rankingBusy())return '<button type="button" class="link-btn" disabled title="真实测速排名正在使用下载通路，请先停止上方排名或等待完成">排名占用中</button>';
  if(item.speedState==='testing')return '<span class="muted">单节点测速中…</span>';
  const cell=originalSpeedCell(item,index);
  return item.speedError?cell+'<small style="display:block;max-width:240px;white-space:normal;color:#e89b73">'+escapeHtml(item.speedError)+'</small>':cell;
 };
 startSingleSpeedTest=async function(index){
  const result=state.results[index];if(!result||result.speedState==='testing')return;
  if(rankingBusy()){els.latencyStatus.textContent='排名正在检测，单节点测速需等待完成或先停止上方排名';renderResults();return;}
  if(state.latencyRun||state.speedRun){result.speedError='另一个检测正在运行，请等待完成';renderResults();return;}
  const run={stopped:false,controllers:new Set(),single:true};state.speedRun=run;result.speedState='testing';result.speedError='';renderResults();
  try{const speed=await testDownloadSpeed(result.parsed,run);result.speedState='done';result.speedMbps=speed;els.latencyStatus.textContent=result.address+' 单节点测速完成：'+formatSpeedMbps(speed)+' Mbps（1 MiB 样本）';}
  catch(e){result.speedState=run.stopped?'stopped':'failed';result.speedError=e.message||'连接失败';els.latencyStatus.textContent=result.address+' 测速失败：'+result.speedError;}
  finally{result.speedRemaining=null;if(state.speedRun===run)state.speedRun=null;renderResults();}
 };
 let lastBusy;
 const originalRankRenderer=renderRank;
 renderRank=function(s){originalRankRenderer(s);const busy=rankingBusy();if(busy!==lastBusy){lastBusy=busy;renderResults();}};
 const originalStartRanking=startRanking;
 startRanking=async function(rows,merge=false){if(state.speedRun){rankElement('rankStatus').textContent='单节点测速正在进行，请等待完成';return;}return originalStartRanking(rows,merge);};
}
