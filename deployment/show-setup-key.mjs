// Explicit local installation helper. Do not send its output to shared logs.
import fs from 'node:fs/promises';
import path from 'node:path';
import {runtimeSettings} from './entrypoint.mjs';
try{
 const {dir,uid,gid}=runtimeSettings(process.env);
 if(process.getuid()===0){process.setgroups([]);process.setgid(gid);process.setuid(uid);}
 if(process.getuid()!==uid||process.getgid()!==gid)throw Error('User mismatch');
 const key=(await fs.readFile(path.join(dir,'setup-key'),'utf8')).trim();
 if(!key)throw Error('Missing key');
 process.stdout.write(key+'\n');
}catch{console.error('无法读取初始化密钥：确认服务已启动，并且尚未完成管理员初始化。');process.exitCode=1;}
