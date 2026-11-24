const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' };
const encode = value => btoa(Array.from(new TextEncoder().encode(value), b => String.fromCharCode(b)).join(''));
const decode = value => new TextDecoder('utf-8', {fatal:true}).decode(Uint8Array.from(atob(value), c => c.charCodeAt(0)));

function normalizeEntry(value) {
  const host = String(value).trim().toLowerCase().replace(/\.$/, '');
  if (/^[\d.]+$/.test(host)) {
    const parts = host.split('.');
    if (parts.length !== 4 || parts.some(p => !/^(0|[1-9][0-9]{0,2})$/.test(p) || Number(p) > 255)) throw new Error('Invalid IPv4');
    return host;
  }
  const labels = host.split('.');
  if (host.length > 253 || labels.length < 2 || /^\d+$/.test(labels.at(-1)) || labels.some(p => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(p))) throw new Error('Invalid domain');
  return host;
}

function vmessTemplate(link) {
  const node = JSON.parse(decode(link.slice(8)));
  if (node.net !== 'ws' || node.tls !== 'tls') throw new Error('Expected VMess WS TLS');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(node.id)) throw new Error('Invalid UUID');
  if (!node.path) throw new Error('Path required');
  // Preserve the original WebSocket authority when replacing the connection address.
  const host = node.host || normalizeEntry(node.add);
  if (!node.host && /^[\d.]+$/.test(host)) throw new Error('Explicit Host domain required');
  if ([true, 1, '1', 'true'].includes(node.allowInsecure)) throw new Error('Insecure TLS');
  // Empty SNI previously defaulted to the original server name. Pin it before replacing add.
  const sni = node.sni || node.add;
  if (typeof sni !== 'string' || !sni.includes('.') || /^[\d.]+$/.test(sni) || /[\s/:]/.test(sni)) throw new Error('Explicit TLS domain required');
  return {...node, host, sni, alpn:'http/1.1'};
}

// Conventional WebSocket uses HTTP/1.1; advertising h2 can break Xray dialing.
export function compatibleWsTlsLink(link) {
  if(link.startsWith('vmess://')) {
    const node=JSON.parse(decode(link.slice(8)));
    if(node.net==='ws'&&node.tls==='tls')node.alpn='http/1.1';
    return 'vmess://'+encode(JSON.stringify(node));
  }
  const node=new URL(link);
  if(node.protocol==='vless:'&&node.searchParams.get('type')==='ws'&&node.searchParams.get('security')==='tls')node.searchParams.set('alpn','http/1.1');
  return node.toString();
}

export function generate(user, pools, requestedPool) {
  const poolName = requestedPool || user.defaultPool;
  if (!user.allowedPools?.includes(poolName)) throw new Error('Pool not allowed');
  const pool = pools[poolName];
  if (!Array.isArray(pool) || !pool.length || pool.length > 500) throw new Error('Invalid pool');
  const vmess = user.node.startsWith('vmess://') ? vmessTemplate(user.node) : null;
  const base = vmess ? null : new URL(user.node);
  if (!vmess) {
  if (base.protocol !== 'vless:' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(base.username)) throw new Error('Expected VLESS UUID');
  if (base.searchParams.get('security') !== 'tls' || base.searchParams.get('type') !== 'ws') throw new Error('Only VLESS WS TLS is supported');
  if (!base.searchParams.get('sni') || !base.searchParams.get('host') || !base.searchParams.get('path')) throw new Error('Explicit SNI, Host and path required');
  if (base.searchParams.get('flow')) throw new Error('Flow is incompatible with this prototype');
  if (['1', 'true'].includes(base.searchParams.get('allowInsecure'))) throw new Error('Certificate verification must remain enabled');
  }
  const seen = new Set();
  return pool.map((entry, index) => {
    // Only change the dial address; TLS SNI and WebSocket Host remain the origin.
    let address, port;
    try {
    const raw=String(entry.ip).trim();
    let explicitPort;
    if(raw.startsWith('[')){
      const m=raw.match(/^\[([^\]]+)\](?::([0-9]+))?$/);
      if(!m)throw Error('Invalid entry');
      address=new URL('http://['+m[1]+']/').hostname.slice(1,-1);
      if(!address.includes(':'))throw Error('Invalid entry');
      explicitPort=m[2];
    }else if((raw.match(/:/g)||[]).length>1){
      address=new URL('http://['+raw+']/').hostname.slice(1,-1);
    }else{
      const m=raw.match(/^([^:]+)(?::([0-9]+))?$/);
      if(!m)throw Error('Invalid entry');
      address=normalizeEntry(m[1]);explicitPort=m[2];
    }
    port=explicitPort ? Number(explicitPort) : (entry.port ?? 443);
    if (explicitPort && entry.port !== undefined && entry.port !== port) throw new Error('Conflicting ports');
    if (![443,2053,2083,2087,2096,8443].includes(port)) throw new Error('Unsupported HTTPS port');
     } catch(error) {
      const reasons={'Invalid entry':'格式无效，请填写域名、IPv4 或 IPv6；IPv6 带端口须用 [IPv6]:端口','Invalid IPv4':'IPv4 地址格式无效','Invalid domain':'域名格式无效','Unsupported HTTPS port':'端口不适用于当前 TLS 模式；支持 443、2053、2083、2087、2096、8443','Conflicting ports':'端口设置冲突'};
      throw new Error('入口第 '+(index+1)+' 项（'+String(entry.ip).slice(0,150)+'）：'+(reasons[error.message]||'格式无效'));
    }
    if (seen.has(address+':'+port)) return null;
    seen.add(address+':'+port);
    if (vmess) return 'vmess://' + encode(JSON.stringify({...vmess, add:address, port, ps:`${user.label || 'CDN'}-${poolName}-${index + 1}`}));
    const node = new URL(base);
    node.searchParams.set('alpn','http/1.1');
    node.hostname = address.includes(':')?'['+address+']':address;
    node.port = String(port);
    node.hash = `${user.label || 'CDN'}-${poolName}-${index + 1}`;
    return node.toString();
  }).filter(Boolean).join('\n');
}

async function equalToken(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest('SHA-256', enc.encode(s))));
  const aa = new Uint8Array(x), bb = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < aa.length; i++) diff |= aa[i] ^ bb[i];
  return diff === 0;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const response = (body, status = 200) => new Response(body, { status, headers });
    if (request.method !== 'GET') return response('Method not allowed', 405);
    if (url.pathname === '/health') return response('cf-entry-sub prototype 0.1\n');
    if (url.pathname !== '/sub') return response('Not found', 404);
    const token = url.searchParams.get('token') || '';
    if (token.length < 32 || token.length > 256) return response('Unauthorized', 401);
    try {
      // Store CONFIG_JSON as a Worker secret; do not put credentials in source code.
      const config = JSON.parse(env.CONFIG_JSON);
      let user;
      for (const candidate of config.users || []) {
        if (typeof candidate.token === 'string' && candidate.token.length >= 32 && await equalToken(token, candidate.token)) user = candidate;
      }
      if (!user || user.enabled === false) return response('Unauthorized', 401);
      if (user.expiresAt && (!Number.isFinite(Date.parse(user.expiresAt)) || Date.parse(user.expiresAt) <= Date.now())) return response('Subscription expired', 403);
      const format = url.searchParams.get('format') || 'base64';
      if (!['base64', 'raw'].includes(format)) return response('Unsupported format', 400);
      const nodes = generate(user, config.pools, url.searchParams.get('pool'));
      return response(format === 'raw' ? nodes + '\n' : btoa(nodes));
    } catch {
      // Never expose source nodes, tokens or configuration exceptions to clients.
      return response('Subscription configuration unavailable', 503);
    }
  }
};
