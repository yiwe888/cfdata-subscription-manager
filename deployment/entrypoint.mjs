import {redact} from '../src/auth.mjs';
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export function runtimeSettings(env){
 const uid=Number(env.PUID||1000),gid=Number(env.PGID||1000);
 if(!Number.isInteger(uid)||uid<1||uid>2147483647||!Number.isInteger(gid)||gid<1||gid>2147483647)throw Error('PUID/PGID must be positive non-root IDs');
 const bind=env.PUBLIC_BIND_ADDRESS||'127.0.0.1',lan=!['127.0.0.1','::1','localhost'].includes(bind);
 if(lan&&env.ALLOW_LAN!=='1')throw Error('LAN access requires explicit ALLOW_LAN=1');
 const origin=new URL(env.PUBLIC_ORIGIN||'http://127.0.0.1:3101');
 if(!['http:','https:'].includes(origin.protocol)||origin.origin!==(env.PUBLIC_ORIGIN||'http://127.0.0.1:3101'))throw Error('Invalid PUBLIC_ORIGIN');
 if(lan&&['127.0.0.1','localhost','[::1]'].includes(origin.hostname))throw Error('LAN access requires its explicit PUBLIC_ORIGIN');
 return {uid,gid,lan,dir:env.LOCAL_DATA_DIR||'/data'};
}
async function digest(file){const h=createHash('sha256');for await(const b of createReadStream(file))h.update(b);return h.digest('hex');}
export async function initialize(){
 if(process.platform!=='linux'||!['x64','arm64'].includes(process.arch))throw Error('Unsupported iStoreOS CPU architecture');
 const root=fileURLToPath(new URL('../',import.meta.url)),settings=runtimeSettings(process.env),{dir,uid,gid,lan}=settings;
 const lock=JSON.parse(await fs.readFile(path.join(root,'deployment/dependencies.lock.json'),'utf8'));
 if(lock.platform!==(process.arch==='arm64'?'linux/arm64':'linux/amd64'))throw Error('Dependency architecture mismatch');
 if(process.version!==lock.node.version)throw Error('Node version differs from dependency lock');
 for(const b of lock.binaries){const target=path.join(root,b.target);if(await digest(target)!==b.unpackedSha256)throw Error(b.name+' dependency checksum mismatch');await fs.access(target,fs.constants.X_OK);}
 if(await digest(path.join(root,lock.rules.file))!==lock.rules.sha256)throw Error('Rule checksum mismatch');
 await fs.mkdir(dir,{recursive:true,mode:0o700});const stat=await fs.lstat(dir);if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Data path must be a real directory');
 if(lan&&process.env.MANAGEMENT_NO_LOGIN!=='1'){try{const state=JSON.parse(await fs.readFile(path.join(dir,'admin-auth.json'),'utf8'));if(!state.hash||!state.salt)throw Error();}catch{throw Error('Complete administrator setup through localhost before enabling LAN');}}
 if(process.getuid()===0){await fs.chown(dir,uid,gid);await fs.chmod(dir,0o700);process.setgroups([]);process.setgid(gid);process.setuid(uid);}
 else if(process.getuid()!==uid||process.getgid()!==gid)throw Error('Container user must match PUID/PGID');
 await fs.access(dir,fs.constants.R_OK|fs.constants.W_OK|fs.constants.X_OK);
 // Existing nested data is never recursively chowned. Operators must prepare copied data explicitly.
 await import('../src/edge-server.mjs');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))initialize().catch(e=>{console.error('Startup failed: '+redact(e.message));process.exitCode=1;});
