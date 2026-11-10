import http from 'node:http';
const origin=new URL(process.env.PUBLIC_ORIGIN||'http://127.0.0.1:3101');
const request=http.get({hostname:'127.0.0.1',port:Number(process.env.PORT||3101),path:'/health',headers:{Host:origin.host},timeout:3000},response=>{response.resume();process.exitCode=response.statusCode===200?0:1;});
request.on('timeout',()=>request.destroy());request.on('error',()=>{process.exitCode=1;});
