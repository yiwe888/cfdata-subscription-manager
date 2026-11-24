export const html=String.raw`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CFNEW · 自建节点套用</title><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%231e40af'/%3E%3Cpath d='M8 8h16v5H13v11H8z' fill='white'/%3E%3C/svg%3E"><style>
:root{font-family:system-ui,'Microsoft YaHei',sans-serif;color:#17243a;background:#f2f5fa;font-size:16px}*{box-sizing:border-box}body{margin:0}header{background:#102542;color:white;padding:25px max(5vw,20px);display:flex;align-items:center;justify-content:space-between;gap:15px}header b{font-size:23px}header span{color:#c2d3eb;font-size:14px}main{max-width:1240px;margin:32px auto;padding:0 24px}h1{font-size:26px;margin:0 0 8px}p{line-height:1.65;color:#5b6980;margin:8px 0 20px}.bar{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:24px}.bar input{flex:1;min-width:200px}section{background:white;border:1px solid #dce3ee;border-radius:16px;padding:24px;box-shadow:0 6px 25px #19385805}.grid{display:grid;grid-template-columns:1.1fr 1fr;gap:24px}h2{font-size:19px;margin:0 0 20px}label{display:block;font-size:14px;font-weight:600;margin:18px 0 8px}input,textarea,select{width:100%;padding:12px;border:1px solid #cbd5e1;border-radius:8px;background:#fbfcff;color:#17243a;font:inherit}textarea{resize:vertical;min-height:120px;font-family:ui-monospace,monospace;font-size:14px;line-height:1.6}input:focus,textarea:focus{outline:2px solid #4b83fa;outline-offset:1px}button{font:inherit;font-size:14px;font-weight:600;border:1px solid #ccd6e4;background:white;color:#253c5c;padding:11px 16px;border-radius:8px;cursor:pointer}button.primary{background:#225bda;color:white;border-color:#225bda}button:disabled{opacity:.5;cursor:wait}.actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:20px}.hint{font-size:14px;color:#627187}.output{height:285px;background:#102542;color:#d9e8ff;border:0;word-break:break-all}.status{padding:12px 16px;border-radius:8px;background:#e5edfc;margin:16px 0;min-height:46px;font-size:14px}.error{background:#fff0ee;color:#a12721}.saved{margin-top:24px}.row{display:flex;justify-content:space-between;gap:18px;align-items:center;border-top:1px solid #e4eaf2;padding:18px 0}.row strong{display:block}.row small{font-size:13px;color:#63738a}.row .actions{margin:0}.badge{display:inline-block;border:1px solid #b6ccef;border-radius:30px;padding:4px 10px;font-size:12px;color:#2553a0;margin-left:10px}footer{font-size:13px;color:#6a7789;padding:24px 0}#suburl{margin-top:12px} @media(max-width:800px){.grid{grid-template-columns:1fr}main{padding:0 16px;margin-top:24px}section{padding:18px}.row{align-items:flex-start;flex-direction:column}header span{display:none}}
</style><style>:root{color:#e4e9ff;background:#05030e}body{background:radial-gradient(ellipse at top right,#25052f,transparent 65%)}header{background:#10051e;border-bottom:1px solid #7724a3}section{background:#0d091c;border-color:#3c2757}input,textarea,select{background:#090618;color:#e4e9ff;border-color:#483369}button{background:#180c2a;color:#e4e9ff;border-color:#623c86}button.primary{background:#19294b;color:#00f0ff;border-color:#00bdd3}p,.hint,footer{color:#a9a7c5}.status{background:#1b1636;color:#c7d6ff}.error{background:#371322;color:#ff97b3}.badge{color:#00f0ff;border-color:#4c3483}.output{background:#050314}.row{border-color:#3c2757}</style></head><body><header><b>CFNEW <span>自建节点套用 · 测试版</span></b><a href="/" style="color:#00f0ff">返回 CFNEW / Worker 控制台</a><span>原始节点 · 优选入口 · 固定订阅</span></header><main><h1>本地网络优选 · 手动测试版</h1><p>批量导入自己的节点，按需套用 CDN 优选；不适用 CDN 的节点保留原样。更新后订阅地址保持不变。</p><div class="bar"><input id="key" type="password" aria-label="管理密钥" placeholder="输入管理密钥（仅保留在当前页面内存）" autocomplete="off"><button id="login">连接管理后台</button><button id="logout">退出</button></div><div id="message" class="status" role="status">先连接管理后台，或填入示例查看表单。示例 IP 不能用于真实连接。</div><div class="grid"><section><h2>01 / 配置入口</h2><label for="name">订阅名称</label><input id="name" maxlength="80" placeholder="例如：我的联通优选"><label for="node">原始节点</label><textarea id="node" spellcheck="false" placeholder="每行一个节点链接，或粘贴 Base64 订阅内容"></textarea><div class="hint">支持 VMess、VLESS、Trojan、SS、SSR、Hysteria、Hysteria2、TUIC 链接导入。仅 VMess/VLESS 的 WS + TLS 参与 CDN 优选，其余原样保留。</div><label for="mode">生成方式</label><select id="mode"><option value="original">原节点订阅（适合所有已支持协议）</option><option value="cdn">自建节点 + CF CDN 优选</option></select><label><input id="cdnConfirmed" type="checkbox" style="width:auto"> 我已确认参与优选的源站域名已接入 CF CDN，且 WS + TLS 回源正常</label><label><input id="keepOriginal" type="checkbox" checked style="width:auto"> 同时保留原始节点作为备用</label><div class="hint">便携版生成后进行一次真实代理连通性检测。原节点若本来指向 Worker，生成的新入口仍会消耗该 Worker 额度。</div><label for="ips">候选 IP / 域名（最多 500 个）</label><button id="candidates">获取候选 IP</button><div class="hint">从 Cloudflare 官方 IPv4 网段抽样约 150 个候选，尚未测速。填入原始节点后点击生成预览，由这台软路由测试套用后的真实代理通路。测速流量沿软路由当前网关转发。</div><textarea id="ips" spellcheck="false" placeholder="可直接粘贴 域名:端口#备注，每行一条；自动忽略 # 后的备注，IPv6 带端口写为 [IPv6]:443；不带端口默认 443"></textarea><div class="actions"><button id="example">填入示例</button><button id="preview" class="primary">生成预览</button><button id="reset">新建订阅</button></div><div id="inlineMessage" role="status" style="white-space:pre-wrap;margin-top:12px"></div></section><section><h2>02 / 预览与保存 <span id="count" class="badge">0 个入口</span></h2><pre id="report" style="white-space:pre-wrap;font-size:13px"></pre><textarea id="result" class="output" readonly aria-label="生成的节点" placeholder="生成的节点链接会显示在这里"></textarea><div class="actions"><button id="copy">复制节点</button><button id="download">下载节点</button><button id="save" class="primary">保存固定订阅</button></div><div class="actions"><button id="recheck">重新检测延迟</button><button id="speed">所选节点下载测速（最多5个）</button><button id="copygood">复制可用节点</button></div><div class="actions"><button id="removebad">剔除失败节点</button><button id="sortdelay">延迟从低到高</button><button id="selectall">全选</button><button id="selectnone">全不选</button></div><p class="hint">勾选表示保留：预览、复制、下载和保存订阅均只包含勾选项。剔除只取消本轮失败项，未检测和不支持检测项保留。</p><div id="checkStatus" role="status"></div><div id="checks" style="max-height:350px;overflow:auto"></div><label for="suburl">固定订阅地址</label><input id="suburl" readonly placeholder="保存后生成" aria-label="固定订阅地址"><div class="actions"><button id="copyurl">复制订阅地址</button></div><p class="hint">地址持有者可获取节点，请只分享给指定的人。更新配置后，客户端需要刷新订阅。仅自动检测延迟；下载测速需手动选择。</p></section></div><section class="saved"><h2>03 / 已保存的订阅</h2><div id="list" class="hint">连接后台后查看订阅。</div></section><footer>修改仅作用于本平台保存的配置，不会修改 3x-ui。停用订阅不能撤销已下载节点的代理权限。</footer></main><script>
const $=id=>document.getElementById(id);let secret='',current=null,rows=[];
function message(text,error=false){$('inlineMessage').textContent=text;$('inlineMessage').style.color=error?'#a12721':'#2553a0';$('message').textContent=text;$('message').className='status'+(error?' error':'')}
async function api(path,method='GET',body){if(!secret)throw Error('请先在页面顶部输入管理密钥，并点击“连接管理后台”');const response=await fetch(path,{method,headers:{Authorization:'Bearer '+secret,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});const data=await response.json();if(!response.ok)throw Error(data.error||'请求失败');return data}
const form=()=>({name:$('name').value,node:$('node').value,ips:$('ips').value,mode:$('mode').value,cdnConfirmed:$('cdnConfirmed').checked,keepOriginal:$('keepOriginal').checked,enabled:current?current.enabled:true});
async function action(fn){try{await fn()}catch(e){message(e.message,true)}}
function clearResult(){checking=false;chosen.clear();nodeOrder=[];checkGeneration++;testedLinks=[];checkResults=[];$('checks').replaceChildren();$('checkStatus').textContent=''; $('report').textContent='';$('result').value='';$('count').textContent='待重新生成'}
['name','node','ips','mode','cdnConfirmed','keepOriginal'].forEach(id=>$(id).addEventListener('input',clearResult));
async function refresh(){rows=await api('/local/api/subscriptions');$('list').replaceChildren();if(!rows.length){$('list').textContent='还没有订阅。填写上方配置，保存第一组入口。';return}for(const record of rows){const row=document.createElement('div');row.className='row';const info=document.createElement('div');const title=document.createElement('strong');title.textContent=record.name;const meta=document.createElement('small');meta.textContent=(record.enabled?'已启用':'已停用')+' · 更新于 '+new Date(record.updatedAt).toLocaleString();info.append(title,meta);const controls=document.createElement('div');controls.className='actions';for(const [label,fn] of [['编辑',()=>{current=record;mode.value=record.mode||'cdn';cdnConfirmed.checked=record.cdnConfirmed===true;keepOriginal.checked=record.keepOriginal!==false;for(const id of ['name','node','ips'])$(id).value=record[id];$('suburl').value=location.origin+'/local/s/'+record.token;clearResult();message('正在编辑：'+record.name+'。保存后订阅地址不变。')}],[record.enabled?'停用':'启用',async()=>{await api('/local/api/subscriptions/'+record.token,'PUT',{...record,enabled:!record.enabled});if(current?.token===record.token)current={...record,enabled:!record.enabled};await refresh();message('状态已更新；云端变更可能需要短暂传播。')}],['删除',async()=>{if(!confirm('删除订阅“'+record.name+'”？固定地址将失效。'))return;await api('/local/api/subscriptions/'+record.token,'DELETE');if(current?.token===record.token)reset();await refresh();message('已删除订阅')}]] ){const button=document.createElement('button');button.textContent=label;button.onclick=()=>action(fn);controls.append(button)}row.append(info,controls);$('list').append(row)}}
function reset(){clearResult();current=null;mode.value='original';cdnConfirmed.checked=false;keepOriginal.checked=true;$('report').textContent='';for(const id of ['name','node','ips','result','suburl'])$(id).value='';$('count').textContent='0 个入口'}
$('login').onclick=()=>action(async()=>{secret=$('key').value.trim();await refresh();$('key').value='';message('后台已连接，可以生成和保存订阅。')});
$('logout').onclick=()=>{secret='';rows=[];reset();$('key').value='';$('list').replaceChildren();message('已退出，页面中的节点和管理密钥已清除。')};
$('reset').onclick=()=>{reset();message('已切换为新建订阅。')};
$('example').onclick=()=>{reset();$('name').value='演示订阅';$('node').value='vless://00000000-0000-4000-8000-000000000001@origin.example.com:443?security=tls&type=ws&sni=origin.example.com&host=origin.example.com&path=%2Fproxy&encryption=none';$('ips').value='192.0.2.1\n192.0.2.2';message('已填入示例，仅供验证生成流程，不能用于真实连接。')};
$('preview').onclick=()=>action(async()=>{const data=await api('/local/api/preview','POST',form());$('result').value=data.nodes;$('count').textContent=data.nodes.split('\n').length+' 个入口';$('report').textContent=data.report.map(r=>'第 '+r.index+' 个 · '+r.protocol+' · '+r.action+'（'+r.count+'）\n'+r.reason).join('\n');message('已生成，正在检测代理连通性。');await startCheck('delay',data.nodes.split('\n'))});
$('save').onclick=()=>action(async()=>{$('save').disabled=true;try{const record=await api(current?'/local/api/subscriptions/'+current.token:'/local/api/subscriptions',current?'PUT':'POST',saveForm());current=record;$('suburl').value=location.origin+'/local/s/'+record.token;await refresh();message('保存成功。复制固定订阅地址到客户端即可使用。')}finally{$('save').disabled=false}});
function saveForm(){
 if(!testedLinks.length||!chosen.size)throw Error('请先生成并选中要保存的节点');
 return {...form(),selectedIndices:nodeOrder.filter(i=>chosen.has(i))};
}
async function copyText(text){
 if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(text);return;}
 const input=document.createElement('textarea');input.value=text;input.style.position='fixed';input.style.opacity='0';document.body.append(input);input.select();const ok=document.execCommand('copy');input.remove();if(!ok)throw Error('浏览器不允许自动复制，请在输出框中手动选择并复制');
}
$('candidates').onclick=()=>action(async()=>{if($('ips').value.trim()&&!confirm('替换当前候选地址列表？'))return;$('candidates').disabled=true;try{const data=await api('/local/api/candidates');clearResult();$('ips').value=data.ips.join('\n');message('已获取 '+data.ips.length+' 个候选 IP，尚未测速。填写原始节点，选择 CDN 优选，再点击生成预览。')}finally{$('candidates').disabled=false}});
async function copy(id){if(!$(id).value)throw Error('请先生成或保存');await copyText($(id).value);message('已复制')}
$('copy').onclick=()=>action(()=>copy('result'));$('copyurl').onclick=()=>action(()=>copy('suburl'));
$('download').onclick=()=>action(()=>{if(!$('result').value)throw Error('请先生成预览');const url=URL.createObjectURL(new Blob([$('result').value],{type:'text/plain;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='nodes.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});

let checkGeneration=0,testedLinks=[],checkResults=[],nodeOrder=[],chosen=new Set(),checking=false;
function syncPreview(){
 $('result').value=nodeOrder.filter(i=>chosen.has(i)).map(i=>testedLinks[i]).join('\n');
 $('count').textContent='已选 '+chosen.size+' / '+testedLinks.length+' 个';
}
function renderChecks(){
 $('checks').replaceChildren();
 nodeOrder.forEach(i=>{const r=checkResults[i];
  const row=document.createElement('label');row.style.fontWeight='400';
  const box=document.createElement('input');box.type='checkbox';box.value=i;box.style.width='auto';box.checked=chosen.has(i);box.onchange=()=>{box.checked?chosen.add(i):chosen.delete(i);syncPreview();};
  row.append(box,document.createTextNode(' 第 '+(i+1)+' 个：'+r.status+(r.delay!==undefined?' · '+r.delay+' ms':'')+(r.mbps!==undefined?' · '+r.mbps+' Mbps（最多1 MiB样本）':'')));
  $('checks').append(row);
 });
}
async function startCheck(kind,links,indices){
 if(!links.length)throw Error('请先生成节点');
 const generation=checkGeneration;
 const job=await api('/local/api/checks','POST',{kind,links});
 if(kind==='delay'){if(testedLinks.length!==links.length||testedLinks.some((x,i)=>x!==links[i])){testedLinks=links;nodeOrder=links.map((_,i)=>i);chosen=new Set(nodeOrder);}checkResults=links.map((_,index)=>({index,status:'等待检测'}));}checking=true;syncPreview();
 $('checkStatus').textContent=kind==='delay'?'正在检测：每个节点最多5秒，3个并发。':'手动下载测速：每个节点最多1 MiB、15秒。';
 while(generation===checkGeneration){
  const state=await api('/local/api/checks');
  if(generation!==checkGeneration)return;
  if(state.id!==job.id)throw Error('检测任务已变化，请重新检测');
  state.results.forEach((r,i)=>{const target=indices?indices[i]:i;checkResults[target]={...checkResults[target],...r,index:target};});
  renderChecks();
  if(state.done){checking=false;message(state.error||'检测完成，可以筛选和排序节点。',!!state.error);$('checkStatus').textContent=state.error||'检测完成。结果仅代表本机当前网络；勾选需要保留的节点，预览会同步更新。';break;}
  await new Promise(r=>setTimeout(r,700));
 }
}
$('recheck').onclick=()=>action(()=>startCheck('delay',testedLinks.length?testedLinks:$('result').value.split('\n').filter(Boolean)));
$('speed').onclick=()=>action(async()=>{
 const indices=[...document.querySelectorAll('#checks input:checked')].map(x=>Number(x.value));
 if(!indices.length||indices.length>5)throw Error('请勾选1–5个节点');
 await startCheck('speed',indices.map(i=>testedLinks[i]),indices);
});
$('copygood').onclick=()=>action(async()=>{
 const good=nodeOrder.filter(i=>chosen.has(i)&&['可用','测速完成'].includes(checkResults[i].status)).map(i=>testedLinks[i]);
 if(!good.length)throw Error('没有检测通过的节点');
 await copyText(good.join('\n'));message('已复制 '+good.length+' 个检测通过的节点；保存订阅时同样使用已选列表。');
});


$('removebad').onclick=()=>{if(checking)return message('请等待本轮检测完成',true);checkResults.forEach((r,i)=>{if(r.status==='超时或连接失败')chosen.delete(i);});renderChecks();syncPreview();message('已取消保留本轮失败节点；可重新勾选恢复。');};
$('sortdelay').onclick=()=>{nodeOrder.sort((a,b)=>((['可用','测速完成'].includes(checkResults[a].status)&&Number.isFinite(checkResults[a].delay))?checkResults[a].delay:Infinity)-((['可用','测速完成'].includes(checkResults[b].status)&&Number.isFinite(checkResults[b].delay))?checkResults[b].delay:Infinity)||a-b);renderChecks();syncPreview();};
$('selectall').onclick=()=>{chosen=new Set(nodeOrder);renderChecks();syncPreview();};
$('selectnone').onclick=()=>{chosen.clear();renderChecks();syncPreview();};
</script></body></html>`;


