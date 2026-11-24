import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
export function verifyArtifact(bytes,entry){
 if(!/^[a-f0-9]{64}$/.test(entry.sha256)||hash(bytes)!==entry.sha256)throw Error(entry.name+': SHA256 mismatch');
 if(!['none','gzip'].includes(entry.compression))throw Error('Unsupported compression');
 const plain=entry.compression==='gzip'?gunzipSync(bytes,{maxOutputLength:150*1024*1024}):bytes;
 if(hash(plain)!==entry.unpackedSha256)throw Error(entry.name+': unpacked SHA256 mismatch');
 if(plain.length<20||plain.readUInt32BE(0)!==0x7f454c46||plain.readUInt16LE(18)!==(entry.platform==='linux/arm64'?183:62))throw Error('Expected locked Linux ELF architecture');
 return plain;
}
export async function install(root,{fetcher=fetch,platform=process.platform,arch=process.arch}={}){
 if(platform!=='linux'||!['x64','arm64'].includes(arch))throw Error('Only the current Linux AMD64/ARM64 iStoreOS targets are supported');
 const lock=JSON.parse(await fs.readFile(path.join(root,'deployment/dependencies.lock.json'),'utf8'));
 if(lock.schema!==1||lock.platform!==(arch==='arm64'?'linux/arm64':'linux/amd64'))throw Error('Unsupported dependency lock');
 const rules=await fs.readFile(path.join(root,lock.rules.file));if(hash(rules)!==lock.rules.sha256)throw Error('Rules SHA256 mismatch');
 for(const entry of lock.binaries){
  const url=new URL(entry.url);if(url.protocol!=='https:'||url.hostname!=='github.com'||!url.pathname.includes('/releases/download/'+entry.version+'/'))throw Error('Invalid official asset URL');
  if(!['src/tools/cfdata','src/local/runtime/mihomo'].includes(entry.target))throw Error('Invalid install target');
  if(hash(await fs.readFile(path.join(root,entry.licenseFile)))!==entry.licenseSha256)throw Error('License SHA256 mismatch');
  const response=await fetcher(entry.url,{signal:AbortSignal.timeout(180000)});if(!response.ok)throw Error(entry.name+': HTTP '+response.status);
  const chunks=[];let size=0;for await(const chunk of response.body){size+=chunk.length;if(size>100*1024*1024)throw Error('Asset too large');chunks.push(chunk);}
  const plain=verifyArtifact(Buffer.concat(chunks),entry),target=path.join(root,entry.target),tmp=target+'.installing';
  await fs.mkdir(path.dirname(target),{recursive:true});
  try{await fs.writeFile(tmp,plain,{mode:0o755});await fs.chmod(tmp,0o755);await fs.rename(tmp,target);}finally{await fs.rm(tmp,{force:true});}
  console.log(entry.name+' '+entry.version+' verified and installed');
 }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 install(fileURLToPath(new URL('../',import.meta.url))).catch(e=>{console.error(e.message);process.exitCode=1;});
}
