import fs from 'node:fs/promises';import path from 'node:path';import {BlockList,isIP} from 'node:net';import {createHash} from 'node:crypto';
export const poolSources={'cf_domains.txt':'https://raw.githubusercontent.com/cmliu/CF-Pages-BestCF/main/cf_domains.txt','cf-v4.txt':'https://www.cloudflare.com/ips-v4','cf-v6.txt':'https://www.cloudflare.com/ips-v6'};
export function validatePools(files){
 for(const name of Object.keys(poolSources)){
  const lines=[...new Set(String(files[name]||'').split(/\r?\n/).map(x=>x.trim()).filter(x=>x&&!x.startsWith('#')))];
  if(lines.length<(name==='cf_domains.txt'?20:2)||lines.length>10000)throw Error(name+' 数量异常');
  for(const line of lines){if(name==='cf_domains.txt'){if(!/^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i.test(line))throw Error('域名库内容无效');}else{const [ip,prefix,...extra]=line.split('/');const family=name==='cf-v4.txt'?4:6;if(extra.length||isIP(ip)!==family||!/^\d+$/.test(prefix||'')||Number(prefix)<0||Number(prefix)>(family===4?32:128))throw Error('CF 地址段内容无效');const block=new BlockList();block.addSubnet(ip,Number(prefix),family===4?'ipv4':'ipv6');}}
  files[name]=lines.join('\n')+'\n';
 }return files;
}
export async function createPoolStore(dir,bundled,fetchText,onChange=()=>{}){
 const file=path.join(dir,'candidate-pools.json');let busy=false,snapshot;
 try{snapshot=JSON.parse(await fs.readFile(file,'utf8'));validatePools(snapshot.files);}catch(e){if(e.code!=='ENOENT')console.warn('候选库缓存无效，使用内置库');snapshot={updatedAt:null,files:Object.fromEntries(await Promise.all(Object.keys(poolSources).map(async n=>[n,await fs.readFile(path.join(bundled,n),'utf8')])))};validatePools(snapshot.files);}
 onChange(snapshot.files);
 function status(){return {updatedAt:snapshot.updatedAt,source:snapshot.updatedAt?'上次更新的本地缓存':'部署内置库',counts:Object.fromEntries(Object.entries(snapshot.files).map(([n,s])=>[n,s.trim().split('\n').length])),sources:poolSources,sha256:createHash('sha256').update(JSON.stringify(snapshot.files)).digest('hex')};}
 return {read:name=>snapshot.files[name],status,async update(){if(busy)throw Error('候选库正在更新');busy=true;try{
 const files=Object.fromEntries(await Promise.all(Object.entries(poolSources).map(async([name,url])=>[name,await fetchText(url)])));validatePools(files);
 const next={updatedAt:new Date().toISOString(),files};await fs.writeFile(file+'.tmp',JSON.stringify(next),{mode:0o600});await fs.rename(file+'.tmp',file);snapshot=next;onChange(files);return status();
 }finally{busy=false;}}};
}
