import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {createApp} from './lib/app.mjs';
try{const runtime=JSON.parse(await readFile(new URL('./config/public-runtime.json',import.meta.url),'utf8'));for(const key of ['APP_ORIGIN','SETUP_TOKEN','LOCAL_SETUP_ONLY','DISABLE_EVENTS','TUNNEL_PORT'])if(runtime[key]!==undefined&&process.env[key]===undefined)process.env[key]=String(runtime[key]);}catch(error){if(error.code!=='ENOENT')throw error;}
const port=Number(process.env.PORT||18866),host=process.env.HOST||'127.0.0.1';
if(!['127.0.0.1','localhost','::1'].includes(host)&&!process.env.APP_ORIGIN)throw Error('对外监听必须配置 APP_ORIGIN 和 SETUP_TOKEN');
const app=await createApp();
app.server.on('error',error=>{console.error(error.message);process.exitCode=1;});
app.server.listen(port,host,()=>{console.log(`Our Days: http://${host}:${port}`);app.automaticBackup();});
let tunnelServer;
if(process.env.TUNNEL_PORT){const tunnelPort=Number(process.env.TUNNEL_PORT);if(!Number.isInteger(tunnelPort)||tunnelPort===port||tunnelPort<1024||tunnelPort>65535)throw Error('TUNNEL_PORT 无效');tunnelServer=http.createServer((req,res)=>{req.fromPublicTunnel=true;app.server.emit('request',req,res);});tunnelServer.requestTimeout=60000;tunnelServer.headersTimeout=15000;tunnelServer.on('error',error=>{console.error(error.message);process.exitCode=1;});tunnelServer.listen(tunnelPort,'127.0.0.1',()=>console.log('Tunnel origin: http://127.0.0.1:'+tunnelPort));}
let closing=false;for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{if(closing)return;closing=true;if(tunnelServer)await new Promise(resolve=>tunnelServer.close(resolve));await app.close();process.exit(0);});
