import {createPublicKey,verify} from 'node:crypto';
import fs from 'node:fs/promises';
import {managerRelease} from './manager-release.mjs';

const MAX_BYTES=65536;
const repository='https://github.com/yiwe888/cfdata-subscription-manager';
function versionParts(value){
 const match=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(dev\.[0-9]+))?$/.exec(value);
 if(!match)throw Error('版本格式不受支持');
 return [...match.slice(1,4).map(Number),match[4]?0:1];
}
function newer(a,b){const aa=versionParts(a),bb=versionParts(b);for(let i=0;i<aa.length;i++){if(aa[i]!==bb[i])return aa[i]>bb[i];}return false;}
export function validateManifest(envelope,publicKey,{now=Date.now(),arch=process.arch,current=managerRelease.version,dataSchema=1}={}){
 if(!['x64','arm64'].includes(arch))throw Error('当前架构不在更新支持范围');
 if(typeof envelope.payload!=='string'||typeof envelope.signature!=='string'||envelope.payload.length>MAX_BYTES)throw Error('更新清单格式无效');
 const key=createPublicKey(publicKey);if(key.asymmetricKeyType!=='ed25519')throw Error('更新公钥必须为 Ed25519');
 const payload=Buffer.from(envelope.payload,'base64'),signature=Buffer.from(envelope.signature,'base64');
 if(signature.length!==64||!verify(null,payload,key,signature))throw Error('更新清单签名校验失败');
 const m=JSON.parse(payload.toString('utf8'));
 if(m.schema!==1||m.product!=='edgetunnel-manager'||m.channel!=='stable'||!Number.isSafeInteger(m.sequence)||m.sequence<1)throw Error('更新清单产品或渠道不匹配');
 versionParts(m.version);if(m.version.includes('-'))throw Error('稳定渠道不接受开发版本');
 const issued=Date.parse(m.issuedAt),expires=Date.parse(m.expiresAt);
 if(!Number.isFinite(issued)||!Number.isFinite(expires)||issued>now+300000||expires<=now||expires<=issued||expires-issued>31*86400000)throw Error('更新清单已过期或时间无效，请检查设备时间');
 if(!/^[a-f0-9]{40}$/.test(m.commit))throw Error('缺少源码提交标识');
 if(!Array.isArray(m.changes)||m.changes.length>20||m.changes.some(v=>typeof v!=='string'||v.length>500))throw Error('更新说明无效');
 const platform=arch==='x64'?'linux/amd64':'linux/arm64';const image=m.images?.[platform];
 if(typeof image!=='string'||!/^ghcr\.io\/yiwe888\/edgetunnel-manager@sha256:[a-f0-9]{64}$/.test(image))throw Error('缺少当前架构的固定镜像摘要');
 const compatible=m.dataSchema===dataSchema;
 return {version:m.version,commit:m.commit,sequence:m.sequence,expiresAt:m.expiresAt,platform,image,changes:m.changes,
  compatible,available:compatible&&newer(m.version,current),releaseURL:repository+'/releases/tag/v'+m.version,
  message:!compatible?'此版本需要数据迁移，当前不支持自动升级':newer(m.version,current)?'发现兼容版本；升级执行器尚未启用':'当前没有更高的兼容稳定版本'};
}
export function createUpdateChecker({url=process.env.OTA_MANIFEST_URL,keyFile=process.env.OTA_PUBLIC_KEY_FILE,fetchImpl=fetch,readFile=fs.readFile,clock=Date.now,arch=process.arch}={}){
 let last=null,busy=false,lastAttempt=-Infinity,highestSequence=0;
 const configured=!!url&&!!keyFile;
 function status(){return {configured,checking:busy,currentVersion:managerRelease.version,canInstall:false,...(last||{message:configured?'尚未检查更新':'未配置签名更新源；当前没有正式 OTA 发行通道'})};}
 async function check(){
  if(!configured)return status();
  if(busy||clock()-lastAttempt<30000)return status();
  busy=true;lastAttempt=clock();
  try{
   const target=new URL(url);
   if(target.protocol!=='https:'||target.username||target.password||target.port||target.search||target.hash||target.hostname!=='raw.githubusercontent.com'||!target.pathname.startsWith('/yiwe888/cfdata-subscription-manager/'))throw Error('更新源必须是本项目 GitHub 原始文件地址');
   const publicKey=await readFile(keyFile,'utf8');
   const response=await fetchImpl(target,{redirect:'error',signal:AbortSignal.timeout(12000),headers:{Accept:'application/json'}});
   if(!response.ok)throw Error('更新源暂不可访问');
   if(Number(response.headers.get('content-length'))>MAX_BYTES)throw Error('更新清单过大');
   let size=0;const chunks=[];for await(const chunk of response.body){size+=chunk.length;if(size>MAX_BYTES)throw Error('更新清单过大');chunks.push(chunk);}
   const result=validateManifest(JSON.parse(Buffer.concat(chunks).toString('utf8')),publicKey,{now:clock(),arch});
   if(result.sequence<highestSequence)throw Error('拒绝较旧的发行清单');
   highestSequence=result.sequence;
   last={checkedAt:new Date(clock()).toISOString(),release:result,message:result.message};
  }catch{
   // Do not echo remote payloads, filesystem paths or transport credentials.
   last={checkedAt:new Date(clock()).toISOString(),message:'检查失败：请核对更新源、公钥、设备时间及清单签名；没有执行升级',failed:true};
  }finally{busy=false;}
  return status();
 }
 return {status,check};
}
