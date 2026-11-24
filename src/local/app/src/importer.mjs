import {generate,compatibleWsTlsLink} from './worker.mjs';

export const utf8Base64 = value => btoa(Array.from(new TextEncoder().encode(value), b => String.fromCharCode(b)).join(''));
const unbase64 = value => {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  return new TextDecoder('utf-8', {fatal:true}).decode(Uint8Array.from(atob(normalized), c => c.charCodeAt(0)));
};
export class InputError extends Error {}
const fail = message => { throw new InputError(message); };

// Imported links remain private. No remote subscription or converter is contacted.
export function importNodes(text) {
  if (typeof text !== 'string' || !text.trim() || text.length > 120000) fail('请粘贴节点链接或 Base64 订阅内容（最多 120 KB）');
  let source = text.trim();
  if (!source.includes('://')) {
    try { source = unbase64(source.replace(/\s/g, '')); } catch { fail('请检查 Base64 订阅内容'); }
  }
  const links = [...new Set(source.split(/\r?\n/).map(s => s.trim()).filter(Boolean))];
  if (!links.length || links.length > 100) fail('请一次导入 1–100 个原始节点');
  return links.map((link, index) => {
    let scheme, eligible = false, reason = '该协议保留原节点，不套用普通 CF CDN';
    try {
      scheme = link.split('://')[0].toLowerCase();
      if (!['vmess','vless','trojan','ss','ssr','hysteria2','hy2','tuic','hysteria'].includes(scheme)) throw Error();
      if (scheme === 'vmess') {
        const p = JSON.parse(unbase64(link.slice(8)));
        if (!p.add || !p.id || !(Number(p.port)>0 && Number(p.port)<=65535)) throw Error();
      } else if (scheme === 'ssr') {
        if (unbase64(link.slice(6)).split(':').length < 6) throw Error();
      } else if (scheme !== 'ss') {
        const p = new URL(link);
        if (!p.hostname || !p.username) throw Error();
      } else if (link.length < 12) throw Error();
      if (['vmess','vless'].includes(scheme)) {
        try {
          generate({node:link,allowedPools:['check'],defaultPool:'check'}, {check:[{ip:'192.0.2.1'}]});
          eligible = true;
          reason = '参数支持 WS + TLS；仍需确认源站域名已接入 CF CDN';
        } catch { reason = '未满足 WS + TLS 和完整回源参数要求，保留原节点'; }
      }
    } catch { fail(`请检查第 ${index+1} 个节点，格式无效或协议暂不支持`); }
    return {link, scheme, eligible, reason};
  });
}

export function compileSubscription(input) {
  const imported = importNodes(input.node);
  const legacy = input.mode === undefined;
  const mode = input.mode || 'cdn';
  if (!['original','cdn'].includes(mode)) fail('请选择原节点订阅或 CDN 优选模式');
  if (mode === 'cdn' && !legacy && input.cdnConfirmed !== true) fail('请确认要优选的源站域名已接入 CF CDN，且 WS + TLS 回源正常');
  const ips = [...new Set(String(input.ips || '').split(/\r?\n/).flatMap(line => line.split(/[#＃]/, 1)[0].trim().split(/[\s,，]+/)).filter(Boolean))];
  const limit = legacy ? 50 : 500;
  if (mode === 'cdn' && (!ips.length || ips.length > limit)) fail(`请填写 1–${limit} 个优选 IPv4、IPv6 或域名`);
  const output = [], report = [];
  imported.forEach((entry,index) => {
    if (mode === 'cdn' && entry.eligible) {
      let generated;
      try {
        generated = generate({node:entry.link,label:`${input.name}-${index+1}`,allowedPools:['CF'],defaultPool:'CF'}, {CF:ips.map(ip=>({ip}))}).split('\n');
      } catch(error) { if(error.message.startsWith('入口第 '))fail(error.message); fail('请检查入口：填写 IPv4、IPv6 或域名，可带 :443、:2053、:2083、:2087、:2096、:8443；不含 https:// 或路径'); }
      output.push(...generated);
      if (input.keepOriginal !== false && !legacy) output.push(compatibleWsTlsLink(entry.link));
      report.push({index:index+1,protocol:entry.scheme,action:'已生成优选入口',count:generated.length,reason:entry.reason});
    } else {
      output.push(entry.eligible?compatibleWsTlsLink(entry.link):entry.link);
      report.push({index:index+1,protocol:entry.scheme,action:'保留原节点',count:1,reason:mode==='original'?'已选择原节点模式':entry.reason});
    }
  });
  if(output.length>1000) fail('请减少原节点或优选 IP，生成结果不能超过 1000 个入口');
  return {nodes:[...new Set(output)].join('\n'),report};
}


