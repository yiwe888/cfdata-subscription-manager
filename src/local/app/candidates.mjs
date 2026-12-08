import {randomInt} from 'node:crypto';
export async function candidates(request,key){
 const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
 if(request.headers.get('Authorization')!=='Bearer '+key)return reply({error:'管理密钥错误'},401);
 if(request.headers.get('Origin')&&request.headers.get('Origin')!==new URL(request.url).origin)return reply({error:'跨站请求被拒绝'},403);
 if(request.method!=='GET')return reply({error:'不支持的方法'},405);
 try{
  const response=await fetch('https://www.cloudflare.com/ips-v4/',{signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error();
  const ranges=(await response.text()).trim().split(/\s+/);
  if(!ranges.length||ranges.length>100)throw Error();
  const ips=new Set();
  for(const range of ranges){
   const match=range.match(/^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/);
   if(!match)throw Error();
   const octets=match[1].split('.').map(Number),prefix=Number(match[2]);
   if(octets.some(n=>n>255)||prefix<8||prefix>28)throw Error();
   const size=2**(32-prefix),base=Math.floor(octets.reduce((n,v)=>n*256+v,0)/size)*size;
   for(let i=0;i<10;i++){
    const n=base+randomInt(1,size-1);
    ips.add([24,16,8,0].map(shift=>(n>>>shift)&255).join('.'));
   }
  }
  return reply({ips:[...ips],source:'Cloudflare 官方 IPv4 网段随机抽样；尚未测速'});
 }catch{return reply({error:'获取 Cloudflare 官方网段失败，请稍后重试，或手动粘贴候选 IP／域名'},502);}
}
