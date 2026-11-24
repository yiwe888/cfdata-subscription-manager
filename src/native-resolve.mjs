import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';
import {resolveAddress,isPublicAddress,fetchPreferredList} from './preferred.mjs';
export async function nativeResolve(host){
 try{return await resolveAddress(host);}catch(error){
  if(isIP(host)||!/^[a-z0-9.-]+$/i.test(host))throw error;
  const local=await lookup(host,{all:true});
  // 仅在网关返回 Fake-IP 保留网段时使用独立公共解析；私网目标仍拒绝。
  if(!local.length||!local.every(a=>a.family===4&&/^198\.(18|19)\./.test(a.address)))throw error;
  const url='https://cloudflare-dns.com/dns-query?name='+encodeURIComponent(host)+'&type=A';
  const r=await fetch(url,{headers:{Accept:'application/dns-json'},signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw Error('公共 DNS 解析失败');
  const answer=await r.json();
  const addresses=(answer.Answer||[]).filter(a=>a.type===1).map(a=>({address:a.data,family:4}));
  if(!addresses.length||addresses.some(a=>!isPublicAddress(a.address)))throw Error('只能访问公网列表地址');
  return addresses;
 }
}
export const nativeFetchList=(url,signal)=>fetchPreferredList(url,signal,nativeResolve);
