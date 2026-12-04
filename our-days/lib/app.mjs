import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createHash,createHmac,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {readFile,writeFile,mkdir,stat,readdir,lstat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {brotliCompress,constants as zlibConstants,gzip} from 'node:zlib';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import '../dist/calendar-rules.js';
import {createBackup} from './backup.mjs';
import {calendarShell} from './calendar-shell.mjs';

const derive=promisify(scrypt),hash=s=>createHash('sha256').update(s).digest('hex');
const dateFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
const day=()=>dateFormat.format(new Date());
const fail=(status,message,extra={})=>Object.assign(Error(message),{status,extra});
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&s>='1900-01-01'&&!isNaN(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
const validMood=(catalog,value)=>typeof value==='string'&&Object.hasOwn(catalog,value);
const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
function validateMoods(value,catalog){
 if(!isRecord(value))throw fail(400,'心情记录格式无效');
 for(const [date,moods] of Object.entries(value)){
  if(!validDate(date)||!isRecord(moods)||!Object.keys(moods).length)throw fail(400,'心情记录格式无效');
  for(const [user,mood] of Object.entries(moods)){
   if(!['me','partner'].includes(user)||!validMood(catalog,mood))throw fail(400,'心情记录格式无效');
  }
 }
 return value;
}
const json=(res,status,value,headers={})=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8',...headers});res.end(JSON.stringify(value));};
async function bytes(req,limit){
 if(Number(req.headers['content-length'])>limit)throw fail(413,'文件或数据过大');
 const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>limit)throw fail(413,'文件或数据过大');chunks.push(chunk);}return Buffer.concat(chunks);
}
async function body(req,limit=5*1024*1024){try{return JSON.parse((await bytes(req,limit)).toString('utf8'));}catch(error){if(error.status)throw error;throw fail(400,'数据格式无效');}}
function password(value){if(typeof value!=='string'||value.length<6||value.length>128)throw fail(400,'密码需要 6–128 个字符');return value;}
async function passwordHash(value,salt=randomBytes(16).toString('hex')){const key=await derive(value,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024});return salt+':'+key.toString('hex');}
async function verifyPassword(value,stored){const [salt,key]=stored.split(':');return timingSafeEqual(Buffer.from((await passwordHash(value,salt)).split(':')[1],'hex'),Buffer.from(key,'hex'));}
const extensionTypes={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};
const compressBrotli=promisify(brotliCompress),compressGzip=promisify(gzip);
const brotliOptions={params:{[zlibConstants.BROTLI_PARAM_QUALITY]:4}};
const textExtensions=new Set(['.html','.css','.js','.svg']);
const hashedEditorFile=/^editor\/(?:chunks|assets)\/[^/]+-[A-Z0-9]{8}\.(?:js|css|woff2?|ttf)$/;

function staticEncoding(acceptEncoding=''){
 const qualities=new Map();
 for(const value of acceptEncoding.split(',')){
  const [encoding,...parameters]=value.trim().toLowerCase().split(';');
  const weight=parameters.find(parameter=>parameter.trimStart().startsWith('q='));
  const quality=weight===undefined?1:Number(weight.trim().slice(2));
  if(quality>=0&&quality<=1)qualities.set(encoding.trim(),quality);
 }
 const wildcard=qualities.get('*')??0;
 const br=qualities.get('br')??wildcard,gz=qualities.get('gzip')??wildcard;
 if((qualities.get('identity')??0)>Math.max(br,gz))return null;
 if(br>0&&br>=gz)return 'br';
 return gz>0?'gzip':null;
}

const appScripts=['calendar-rules.js','moods.js','calendar.js','editor-bridge.js','music.js'];
const editorAssets=['editor/editor.js','editor/editor.css','editor-bootstrap.js'];
const tutorialAssets=['editor/tutorial-editor.js','editor/tutorial-editor.css','editor-bootstrap.js'];
const appAssets=['calendar.css','music.css','cloud.css','cloud.js','views.js',...appScripts,'editor.html',...editorAssets,'tutorial.html',...tutorialAssets];
const fileStamp=info=>[info.size,info.mtimeMs,info.ctimeMs].join(':');
const moodCatalogs=new WeakMap();
function moodCatalog(asset,filename){
 if(!moodCatalogs.has(asset)){
  const context={};
  runInNewContext(asset.content.toString('utf8'),context,{filename,timeout:100});
  if(!isRecord(context.CalendarMoods))throw Error('Invalid mood catalog');
  moodCatalogs.set(asset,context.CalendarMoods);
 }
 return moodCatalogs.get(asset);
}

async function staticContent(file,template,assetPaths,getStatic){
 let content=await readFile(file).catch(()=>{throw fail(404,'文件不存在');});
 if(template){
  const assets=await Promise.all(assetPaths.map(asset=>readFile(asset).catch(()=>Buffer.alloc(0))));
  const version=hash(Buffer.concat(assets)).slice(0,16);
  let html=content.toString('utf8');
  if(template==='calendar'){
   let preloads=appScripts.slice(0,3).map(name=>'<link rel="preload" as="script" href="'+name+'">').join('');
   const calendarStyle=assets[appAssets.indexOf('calendar.css')].toString('utf8');
   const moodSheet=calendarStyle.match(/url\(['"]?(mood-crayon\.svg(?:\?v=\d+)?)['"]?\)/)?.[1];
   if(moodSheet)preloads+='<link rel="preload" as="image" href="'+moodSheet+'">';
   const moodFile=path.join(path.dirname(file),'moods.js');
   const moods=moodCatalog(await getStatic(moodFile),moodFile);
   html=calendarShell(html,moods).replace('</head>','<meta name="app-version" content="'+version+'">'+preloads+'</head>');
   const editor=assets[appAssets.indexOf('editor.html')].toString('utf8');
   const modules=[...editor.matchAll(/rel="modulepreload" href="(\/editor\/chunks\/[^"\/]+-[A-Z0-9]{8}\.js)"/g)].map(match=>match[1]);
   html=html.replace('data-src="/editor.html"','data-src="/editor.html?v='+version+'" data-warm-modules="'+modules.join(' ')+'"');
  }
  html=html.replace(/ (src|href)="([^"?]+\.(?:css|js))"/g,(match,attr,url)=>{
   if(template==='editor'&&!editorAssets.includes(url.replace(/^\//,'')))return match;
   return ' '+attr+'="'+url+'?v='+version+'"';
  });
  content=Buffer.from(html);
 }
 return {content,etag:'"' + hash(content) + '"',encoded:new Map()};
}

function staticCache(){
 const entries=new Map(),limit=16*1024*1024;
 let size=0;
 async function getStatic(file,template){
  const assets=template==='calendar'?appAssets:template==='editor'?editorAssets:template==='tutorial'?tutorialAssets:[];
  const assetPaths=assets.map(name=>path.join(path.dirname(file),name));
  const info=await stat(file).catch(()=>{throw fail(404,'文件不存在');});
  if(!info.isFile())throw fail(404,'文件不存在');
  const stamps=await Promise.all(assetPaths.map(asset=>stat(asset).then(fileStamp).catch(()=>'-')));
  const stamp=[fileStamp(info),...stamps].join('|'),previous=entries.get(file);
  if(previous){entries.delete(file);if(previous.stamp===stamp){entries.set(file,previous);return previous.value;}size-=previous.size;}
  const weight=info.size+(template?64*1024:0);
  const value=staticContent(file,template,assetPaths,getStatic);
  if(weight>limit)return value;
  const entry={stamp,value,size:weight};entries.set(file,entry);size+=weight;
  while(size>limit){const oldest=entries.keys().next().value;size-=entries.get(oldest).size;entries.delete(oldest);}
  value.catch(()=>{if(entries.get(file)===entry){entries.delete(file);size-=weight;}});
  return value;
 }
 return getStatic;
}

async function sendStatic(req,res,file,relative,getStatic,probe){
 const normalized=relative.split(path.sep).join('/');
 const template=normalized==='index.html'?'calendar':normalized==='editor.html'?'editor':normalized==='tutorial.html'?'tutorial':undefined;
 const {content,etag,encoded:variants}=await getStatic(file,template);
 const extension=path.extname(file),compressible=textExtensions.has(extension)&&content.length>=1024;
 const headers={
  'Content-Type':extensionTypes[extension]||'application/octet-stream',
  'Cache-Control':hashedEditorFile.test(normalized)?'public, max-age=31536000, immutable':'no-cache',
  ETag:'W/'+etag
 };
 if(template||normalized==='moods.js'||normalized==='editor/editor.js')headers['CDN-Cache-Control']='no-store';
 if(compressible)headers.Vary='Accept-Encoding';
 const matchingTag=req.headers['if-none-match']?.split(',').some(tag=>['*',etag,'W/'+etag].includes(tag.trim()));
 if(matchingTag&&!probe){res.writeHead(304,headers);res.end();return;}

 const encoding=compressible?staticEncoding(req.headers['accept-encoding']):null;
 if(encoding&&!variants.has(encoding)){
  const variant=encoding==='br'?compressBrotli(content,brotliOptions):compressGzip(content);
  variants.set(encoding,variant);
  variant.catch(()=>variants.delete(encoding));
 }
 const encoded=encoding?await variants.get(encoding):content;
 if(encoding)headers['Content-Encoding']=encoding;
 headers['Content-Length']=encoded.length;
 if(probe)Object.assign(headers,probe());
 res.writeHead(200,headers);
 res.end(req.method==='HEAD'?undefined:encoded);
}

function mediaType(data,declared){
 if(data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';
 if(data[0]===255&&data[1]===216&&data[2]===255)return 'image/jpeg';
 if(/^GIF8[79]a/.test(data.subarray(0,6).toString()))return 'image/gif';
 if(data.subarray(0,4).toString()==='RIFF'&&data.subarray(8,12).toString()==='WEBP')return 'image/webp';
 if(data.subarray(0,4).toString()==='RIFF'&&data.subarray(8,12).toString()==='WAVE')return 'audio/wav';
 if(data.subarray(0,4).toString()==='fLaC')return 'audio/flac';
 if(data.subarray(0,4).toString()==='OggS')return 'audio/ogg';
 if(data.subarray(0,3).toString()==='ID3'||(data[0]===255&&(data[1]&224)===224))return declared==='audio/aac'?'audio/aac':'audio/mpeg';
 if(data.subarray(4,8).toString()==='ftyp')return 'audio/mp4';
 if(data.subarray(0,4).equals(Buffer.from([26,69,223,163])))return 'audio/webm';
 throw fail(415,'仅支持常用图片或音频文件');
}

const musicTypes={'.mp3':'audio/mpeg','.m4a':'audio/mp4','.aac':'audio/aac','.wav':'audio/wav','.ogg':'audio/ogg','.oga':'audio/ogg','.opus':'audio/ogg','.flac':'audio/flac','.webm':'audio/webm'};

async function folderTracks(directory){
 const entries=await readdir(directory,{withFileTypes:true}).catch(error=>{
  if(error.code==='ENOENT')return [];
  throw error;
 });
 return entries.filter(entry=>entry.isFile()&&Object.hasOwn(musicTypes,path.extname(entry.name).toLowerCase()))
  .sort((a,b)=>a.name.localeCompare(b.name,'zh-CN',{numeric:true}))
  .map(({name})=>({id:hash(name),name:path.parse(name).name,file:path.join(directory,name),mime:musicTypes[path.extname(name).toLowerCase()]}));
}

function streamMedia(req,res,file,{size,mime}){
 let start=0,end=size-1,status=200;
 const range=req.headers.range;
 if(range){
  const match=range.match(/^bytes=(\d*)-(\d*)$/);
  if(!match||(!match[1]&&!match[2]))throw fail(416,'范围无效');
  if(!match[1])start=Math.max(0,size-Number(match[2]));
  else{start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]));}
  if(start>end||start>=size)throw fail(416,'范围无效');
  status=206;
 }
 const headers={'Content-Type':mime,'Content-Length':end-start+1,'Accept-Ranges':'bytes','Content-Disposition':'inline'};
 if(status===206)headers['Content-Range']=`bytes ${start}-${end}/${size}`;
 res.writeHead(status,headers);
 if(req.method==='HEAD'||size===0)res.end();
 else createReadStream(file,{start,end}).on('error',()=>res.destroy()).pipe(res);
}

export async function createApp(options={}){
 const dataDir=path.resolve(options.dataDir||process.env.DATA_DIR||fileURLToPath(new URL('../data/',import.meta.url)));
 const musicDir=path.join(dataDir,'music');
 const publicDir=path.resolve(options.publicDir||fileURLToPath(new URL('../dist/',import.meta.url)));
 const getStatic=staticCache();
 const moodFile=path.join(publicDir,'moods.js');
 const loadMoodCatalog=async()=>moodCatalog(await getStatic(moodFile),moodFile);
 const publicOrigin=options.publicOrigin??process.env.APP_ORIGIN??'';
 const setupToken=options.setupToken??process.env.SETUP_TOKEN??'';
 const localSetupOnly=options.localSetupOnly??(process.env.LOCAL_SETUP_ONLY==='1');
 const eventsEnabled=options.eventsEnabled??(process.env.DISABLE_EVENTS!=='1');
 const leaseMs=options.leaseMs||45000,maxStorage=options.maxStorage||512*1024*1024;
 if(publicOrigin&&(!/^https:\/\//.test(publicOrigin)||new URL(publicOrigin).origin!==publicOrigin))throw Error('APP_ORIGIN 必须是完整 HTTPS 来源，不含路径');
 if(publicOrigin&&setupToken.length<32)throw Error('部署环境必须设置至少 32 字符的 SETUP_TOKEN');
 await mkdir(path.join(dataDir,'assets'),{recursive:true,mode:0o700});
 await mkdir(musicDir,{recursive:true,mode:0o700});
 const bundledTracks=await folderTracks(fileURLToPath(new URL('../music/',import.meta.url)));
 const bundledIds=new Set(bundledTracks.map(track=>track.id));
 let playlist;
 async function musicTracks(){
  const stamp=await stat(musicDir).then(fileStamp).catch(error=>{if(error.code==='ENOENT')return null;throw error;});
  if(stamp===null){playlist=null;return bundledTracks;}
  if(playlist?.stamp===stamp)return playlist.tracks;
  const tracks=folderTracks(musicDir).then(customTracks=>[
   ...bundledTracks,...customTracks.filter(track=>!bundledIds.has(track.id))
  ]);
  const next={stamp,tracks};playlist=next;
  try{return await next.tracks;}catch(error){if(playlist===next)playlist=null;throw error;}
 }
 const db=new DatabaseSync(path.join(dataDir,'app.sqlite'),{timeout:5000});
 db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT NOT NULL,password_hash TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),csrf TEXT NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS meetings(date TEXT PRIMARY KEY,owner TEXT NOT NULL,place TEXT NOT NULL DEFAULT '',updated_by TEXT NOT NULL,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS documents(id TEXT PRIMARY KEY,value TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 0,updated_by TEXT,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS assets(id TEXT PRIMARY KEY,mime TEXT NOT NULL,size INTEGER NOT NULL,name TEXT NOT NULL,created_by TEXT NOT NULL,created_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS leases(id TEXT PRIMARY KEY,session_id TEXT NOT NULL,client_id TEXT NOT NULL,token TEXT NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS board_object_leases(element_id TEXT PRIMARY KEY,session_id TEXT NOT NULL,client_id TEXT NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS board_mutations(id TEXT PRIMARY KEY,actor TEXT NOT NULL,client_id TEXT NOT NULL,payload_hash TEXT NOT NULL,created_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS board_history(id INTEGER PRIMARY KEY,value TEXT NOT NULL,revision INTEGER NOT NULL,created_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,actor TEXT NOT NULL,action TEXT NOT NULL,target TEXT NOT NULL,created_at INTEGER NOT NULL);`);
 const document=id=>{const row=db.prepare('SELECT * FROM documents WHERE id=?').get(id);return row?{...row,value:JSON.parse(row.value)}:null;};
 function putDocument(id,value,actor='system'){db.prepare(`INSERT INTO documents(id,value,revision,updated_by,updated_at) VALUES(?,?,1,?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value,revision=revision+1,updated_by=excluded.updated_by,updated_at=excluded.updated_at`).run(id,JSON.stringify(value),actor,Date.now());}
 const revisionQuery=db.prepare('SELECT revision FROM documents WHERE id=?');
 const boardRevision=()=>revisionQuery.get('board').revision;
 if(!document('board'))putDocument('board',{elements:[],files:{}},'system');
 if(!document('rules'))putDocument('rules',[],'system');
 const configured=()=>!!db.prepare('SELECT 1 FROM users LIMIT 1').get();
 const tutorialCompleted=id=>!!document('tutorial-completed:'+id)?.value;
 const viewerState=(viewer,csrf)=>({...state(),viewer,csrf,tutorialCompleted:tutorialCompleted(viewer.id)});
 const audit=(actor,action,target)=>db.prepare('INSERT INTO audit(actor,action,target,created_at) VALUES(?,?,?,?)').run(actor,action,target,Date.now());
 const streams=new Map(),attempts=new Map();let hashing=0,backupPending=null,cachedBoard;
 function notify(kind){for(const [res,session]of streams){if(!db.prepare('SELECT 1 FROM sessions WHERE id=? AND expires>?').get(session,Date.now())){res.end();streams.delete(res);}else res.write('event: update\ndata: '+JSON.stringify({kind,time:Date.now()})+'\n\n');}}
 function lease(){const row=db.prepare('SELECT l.*,u.id user_id,u.name FROM leases l JOIN sessions s ON s.id=l.session_id JOIN users u ON u.id=s.user_id WHERE l.id=\'board\' AND l.expires>? AND s.expires>?').get(Date.now(),Date.now());return row;}
 function publicLease(){const row=lease();return row?{owner:row.user_id,name:row.name,expiresAt:row.expires}:null;}
 function moodState(){
  const saved=document('moods');
  return {moods:saved?.value??{},moodRevision:saved?.revision??0,moodToday:day()};
 }
 function state(){const mood=moodState();return {realtime:eventsEnabled,people:db.prepare('SELECT id,name FROM users ORDER BY id').all(),meetings:db.prepare('SELECT date,owner AS by,place FROM meetings ORDER BY date').all(),...mood,rules:document('rules').value,music:document('music')?.value||null,boardRevision:boardRevision(),canMigrate:canMigrate(mood.moods),lease:publicLease()};}
 function canMigrate(moods=document('moods')?.value??{}){return !document('migration')&&!db.prepare('SELECT 1 FROM meetings LIMIT 1').get()&&!Object.keys(moods).length&&!document('board').value.elements.length&&!document('music');}
 function saveMood(date,user,mood){
  db.exec('BEGIN IMMEDIATE');
  try{
   const moods=document('moods')?.value??{},entries=moods[date]??{};
   if(mood===null)delete entries[user];else entries[user]=mood;
   if(Object.keys(entries).length)moods[date]=entries;else delete moods[date];
   putDocument('moods',moods,user);
   db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error;}
  notify('moods');
  return moodState();
 }
 function objectLeases(){return db.prepare('SELECT l.element_id id,l.client_id clientId,u.id owner,u.name,l.expires expiresAt FROM board_object_leases l JOIN sessions s ON s.id=l.session_id JOIN users u ON u.id=s.user_id WHERE l.expires>? AND s.expires>?').all(Date.now(),Date.now());}
 function boardVersions(doc){return cachedBoard?.revision===doc.revision?cachedBoard.versions:Object.fromEntries(doc.value.elements.map(element=>[element.id,hash(JSON.stringify(element))]));}
 function board(){
  if(cachedBoard?.revision!==boardRevision()){
   const doc=document('board');
   cachedBoard={revision:doc.revision,...doc.value,versions:boardVersions(doc)};
  }
  return {...cachedBoard,objectLeases:objectLeases(),lease:publicLease()};
 }
 function objectClient(value){if(typeof value!=='string'||!/^[a-zA-Z0-9-]{16,64}$/.test(value))throw fail(400,'客户端标识无效');return value;}
 function objectIds(value){if(!Array.isArray(value)||value.length>10000||value.some(id=>typeof id!=='string'||!id||id.length>128)||new Set(value).size!==value.length)throw fail(400,'对象标识无效');return value;}
 function objectConflicts(ids,auth,clientId){return objectLeases().filter(item=>ids.includes(item.id)&&item.clientId!==clientId||ids.includes(item.id)&&!db.prepare('SELECT 1 FROM board_object_leases WHERE element_id=? AND session_id=?').get(item.id,auth.id));}
 function session(req,res,secure){const raw=req.headers.cookie?.match(/(?:^|;\s*)our_days_session=([a-f0-9]{64})(?:;|$)/)?.[1];if(!raw)return null;const found=db.prepare('SELECT s.*,u.name FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=? AND s.expires>?').get(hash(raw),Date.now())||null;if(found&&found.expires<Date.now()+83*86400000){found.expires=Date.now()+90*86400000;db.prepare('UPDATE sessions SET expires=? WHERE id=?').run(found.expires,found.id);res.setHeader('Set-Cookie',`our_days_session=${raw}; HttpOnly; SameSite=Strict; Path=/; Max-Age=7776000${secure?'; Secure':''}`);}return found;}
 function newSession(res,userId,secure){
  const raw=randomBytes(32).toString('hex'),csrf=randomBytes(32).toString('hex'),expires=Date.now()+90*86400000;
  db.prepare('INSERT INTO sessions(id,user_id,csrf,expires) VALUES(?,?,?,?)').run(hash(raw),userId,csrf,expires);
  res.setHeader('Set-Cookie',`our_days_session=${raw}; HttpOnly; SameSite=Strict; Path=/; Max-Age=7776000${secure?'; Secure':''}`);
  return {user:{id:userId,name:db.prepare('SELECT name FROM users WHERE id=?').get(userId).name},csrf};
 }
 function origin(req){
  const host=req.headers.host||'';
  if(publicOrigin&&host===new URL(publicOrigin).host)return publicOrigin;
  const loopback=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
  const forwarded=req.headers['cf-connecting-ip']||req.headers['cf-ray']||req.headers['x-forwarded-for']||req.headers['x-forwarded-host'];
  if(loopback&&!req.fromPublicTunnel&&!forwarded&&/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host))return 'http://'+host;
  throw fail(403,'访问来源不匹配');
 }
 const loginProofKey=randomBytes(32),loginProofLifetime=5*60;
 const loginProofCookie=expected=>expected.startsWith('https:')?'__Host-our_days_login':'our_days_login';
 const signLoginProof=value=>createHmac('sha256',loginProofKey).update(value).digest('hex');
 function issueLoginProof(res,expected){
  const expires=Math.floor(Date.now()/1000)+loginProofLifetime;
  const value=expires+'.'+randomBytes(24).toString('hex');
  const token=value+'.'+signLoginProof(value);
  res.setHeader('Set-Cookie',loginProofCookie(expected)+'='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+loginProofLifetime+(expected.startsWith('https:')?'; Secure':''));
  json(res,200,{token});
 }
 function validLoginProof(req,expected){
  const token=req.headers['x-login-proof'];
  const match=typeof token==='string'&&token.match(/^(\d{10}\.([a-f0-9]{48}))\.([a-f0-9]{64})$/);
  if(!match||Number(match[1].slice(0,10))<=Math.floor(Date.now()/1000))return false;
  const cookieName=loginProofCookie(expected)+'=';
  const cookie=req.headers.cookie?.split(';').map(item=>item.trim()).find(item=>item.startsWith(cookieName))?.slice(cookieName.length);
  return cookie===token&&timingSafeEqual(Buffer.from(match[3],'hex'),Buffer.from(signLoginProof(match[1]),'hex'));
 }
 function authorizeWrite(req,auth,expected,allowLoginProof=false){
  const requestOrigin=req.headers.origin,fetchSite=req.headers['sec-fetch-site'];
  let sameOrigin=requestOrigin===expected;
  if(requestOrigin===undefined||requestOrigin==='null'){
   // Some embedded browsers omit Origin. Use the same-origin Referer instead.
   const referer=req.headers.referer;
   if(typeof referer==='string'){
    try{sameOrigin=new URL(referer).origin===expected;}catch{}
   }else{
    sameOrigin=fetchSite==='same-origin'||(auth&&req.headers['x-csrf-token']===auth.csrf)||(allowLoginProof&&validLoginProof(req,expected));
   }
  }
  if(!sameOrigin||fetchSite==='cross-site')throw fail(403,'请求来源无效',{code:'invalid-origin'});
  if(auth&&req.headers['x-csrf-token']!==auth.csrf)throw fail(403,'登录校验失败，请刷新');
 }
 async function guardedHash(fn){if(hashing>=2)throw fail(429,'请稍后再试');hashing++;try{return await fn();}finally{hashing--;}}
 function checkLease(req,auth){const held=lease();if(!held||held.session_id!==auth.id||held.token!==req.headers['x-edit-lease'])throw fail(409,'编辑权已失效，草稿已保留',{lease:publicLease()});return held;}
 function validateScene(value){
  if(!value||!Array.isArray(value.elements)||value.elements.length>10000||!value.files||typeof value.files!=='object'||Array.isArray(value.files))throw fail(400,'画布数据无效');
  const types=new Set(['text','rectangle','diamond','ellipse','arrow','line','freedraw','image','frame','embeddable','iframe','magicframe']);
  for(const element of value.elements)if(!element||typeof element.id!=='string'||element.id.length>128||!types.has(element.type)||!Number.isFinite(element.x)||!Number.isFinite(element.y))throw fail(400,'画布元素无效');
  const files={};for(const [id,file]of Object.entries(value.files)){
   if(!/^[a-zA-Z0-9_-]{1,128}$/.test(id)||['__proto__','constructor','prototype'].includes(id)||!file||!/^[a-f0-9]{64}$/.test(file.assetId)||!db.prepare('SELECT 1 FROM assets WHERE id=? AND mime LIKE \'image/%\'').get(file.assetId))throw fail(400,'画布附件缺失');
   files[id]={assetId:file.assetId,created:Number(file.created)||Date.now(),mimeType:db.prepare('SELECT mime FROM assets WHERE id=?').get(file.assetId).mime};
  }
  for(const element of value.elements)if(element.type==='image'&&!element.isDeleted&&!files[element.fileId])throw fail(400,'图片尚未上传');
  return {elements:value.elements,files};
 }
 // Older notes did not store their date. Recover the earliest observed text
 // from retained snapshots before recompiling newly supported expressions.
 const historicalDays=new Map();
 for(const snapshot of db.prepare('SELECT value,created_at FROM board_history ORDER BY revision').all()){
  for(const element of JSON.parse(snapshot.value).elements||[]){
   if(element.isDeleted||element.type!=='text')continue;
   const timestamp=Number.isFinite(element.updated)&&element.updated>946684800000?Math.min(element.updated,snapshot.created_at):snapshot.created_at;
   const recordedOn=dateFormat.format(new Date(timestamp));
   for(const line of String(element.originalText??element.text??'').split('\n')){const key=hash(element.id+'\0'+line.trim());if(!historicalDays.has(key)||recordedOn<historicalDays.get(key))historicalDays.set(key,recordedOn);}
  }
 }
 function compileRules(scene,previous=document('rules').value,today=day()){
  const blocks=scene.elements.filter(e=>!e.isDeleted&&e.type==='text'&&e.customData?.role!=='heading').flatMap(e=>String(e.originalText??e.text??'').split('\n').map(text=>({id:e.id,text,recordedOn:historicalDays.get(hash(e.id+'\0'+text.trim()))||today})));
  return globalThis.CalendarRules.compile(blocks,previous,today);
 }
 db.exec('BEGIN IMMEDIATE');try{
  const boardDocument=document('board'),savedRules=document('rules').value;
  const compiledRules=compileRules(boardDocument.value,savedRules,dateFormat.format(new Date(boardDocument.updated_at)));
  if(JSON.stringify(savedRules)!==JSON.stringify(compiledRules))putDocument('rules',compiledRules);
  db.exec('COMMIT');
 }catch(error){db.exec('ROLLBACK');db.close();throw error;}
 async function automaticBackup(){if(!configured()||backupPending)return;const last=document('last-backup')?.value;if(last===day())return;backupPending=createBackup(db,dataDir).then(()=>putDocument('last-backup',day())).catch(error=>console.error('Backup failed:',error.message)).finally(()=>{backupPending=null;});await backupPending;}

 let timingLogMinute,timingLogCount=0;
 function originTiming(req,res,url,started){
  if(started===null||!['GET','HEAD'].includes(req.method))return;
  const route=url.pathname,id=url.searchParams.get('diag');
  if(!/^[a-f0-9]{12,32}$/.test(id)||!['/','/api/health','/editor.html','/editor/editor.js'].includes(route)&&!/^\/editor\/chunks\/chunk-[A-Z0-9]{8}\.js$/.test(route))return;
  return ()=>{
   const headersMs=performance.now()-started;
   const minute=Math.floor(Date.now()/60000);
   if(minute!==timingLogMinute){timingLogMinute=minute;timingLogCount=0;}
   if(timingLogCount<12){
    timingLogCount++;
    const ray=String(req.headers['cf-ray']||'');
    res.once('finish',()=>console.info('Origin timing',JSON.stringify({
     id,route,status:res.statusCode,headersMs:Number(headersMs.toFixed(2)),
     finishMs:Number((performance.now()-started).toFixed(2)),
     cfRay:/^[a-f0-9]{16}(?:-[A-Z]{3})?$/.test(ray)?ray:undefined
    })));
   }
   return {'Server-Timing':'our-days-node;dur='+headersMs.toFixed(2),'X-Our-Days-Diagnostic':id,'Cache-Control':'no-store','CDN-Cache-Control':'no-store'};
  };
 }
 const server=http.createServer(async(req,res)=>{
  const timingStarted=req.url?.includes('diag=')?performance.now():null;
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options','SAMEORIGIN');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' blob: data:; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self' blob: data:; worker-src 'self' blob:; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'");
  try{
   if(req.url==='/api/health'&&req.method==='GET'){json(res,200,{ok:true});return;}
   const expected=origin(req);
   // Cloudflare terminates TLS; the tunnel reports the visitor's original scheme.
   // Redirect before serving a page so credentials and Secure cookies use HTTPS.
   if(req.fromPublicTunnel&&expected.startsWith('https:')&&req.headers['x-forwarded-proto']==='http'&&['GET','HEAD'].includes(req.method)){
    const target=new URL(req.url,expected);
    if(target.origin!==expected)throw fail(403,'访问来源不匹配');
    res.writeHead(308,{Location:target.href,'Cache-Control':'no-store'});res.end();return;
   }
   const url=new URL(req.url,expected),route=url.pathname,method=req.method;
   const probe=timingStarted===null?undefined:originTiming(req,res,url,timingStarted);
   if(route==='/api/health'&&method==='GET'){json(res,200,{ok:true},probe?.());return;}
   const auth=route.startsWith('/api/')?session(req,res,expected.startsWith('https:')):null;
   const includeState=url.searchParams.get('initial')==='1';
   const withInitial=value=>includeState&&value.user?{...value,initialState:viewerState(value.user,value.csrf)}:value;
   if(route==='/api/session'&&method==='GET'){json(res,200,withInitial({configured:configured(),setupTokenRequired:!!publicOrigin&&expected===publicOrigin,setupAllowed:!(localSetupOnly&&expected===publicOrigin),user:auth?{id:auth.user_id,name:auth.name}:null,csrf:auth?.csrf||null}));return;}
   if(route==='/api/login-proof'&&method==='GET'){
    if(req.headers['sec-fetch-site']==='cross-site')throw fail(403,'请求来源无效');
    issueLoginProof(res,expected);return;
   }
   if(['POST','PUT','PATCH','DELETE'].includes(method))authorizeWrite(req,route==='/api/login'||route==='/api/setup'?null:auth,expected,route==='/api/login'&&method==='POST');
   if(route==='/api/setup'&&method==='POST'){
    if(configured())throw fail(409,'账号已创建，请登录');
    if(localSetupOnly&&expected===publicOrigin)throw fail(403,'请在运行网站的电脑本机创建账号');
    if(expected===publicOrigin&&(!setupToken||typeof req.headers['x-setup-token']!=='string'||!timingSafeEqual(Buffer.from(hash(req.headers['x-setup-token'])),Buffer.from(hash(setupToken)))))throw fail(403,'初始化口令无效');
    const input=await body(req,8192);const users=['me','partner'].map(id=>{const user=input[id];if(!user||typeof user.name!=='string'||!user.name.trim()||user.name.length>30)throw fail(400,'请填写两人的名字');return {id,name:user.name.trim(),password:password(user.password)};});
    if(users[0].name===users[1].name)throw fail(400,'两人的姓名需要不同，用于登录');
    const hashes=await guardedHash(()=>Promise.all(users.map(user=>passwordHash(user.password))));
    db.exec('BEGIN IMMEDIATE');try{if(configured())throw fail(409,'账号已创建');users.forEach((user,i)=>db.prepare('INSERT INTO users(id,name,password_hash) VALUES(?,?,?)').run(user.id,user.name,hashes[i]));audit('me','setup','workspace');db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');throw error;}
    json(res,201,withInitial(newSession(res,'me',expected.startsWith('https:'))));return;
   }
   if(route==='/api/login'&&method==='POST'){
    const input=await body(req,4096),name=typeof input.name==='string'?input.name.trim():'';
    const user=name&&name.length<=30?db.prepare('SELECT * FROM users WHERE name=?').get(name):undefined;
    const key=req.socket.remoteAddress+'|'+(user?.id||'unknown'),now=Date.now();
    let rate=attempts.get(key);if(!rate||rate.until<now){rate={count:0,until:now+15*60000};attempts.set(key,rate);}if(++rate.count>10)throw fail(429,'尝试过多，请稍后再试');
    if(typeof input.password!=='string'||input.password.length>128)throw fail(401,'姓名或密码不正确');
    const matched=await guardedHash(()=>verifyPassword(input.password,user?.password_hash||'00000000000000000000000000000000:'+ '00'.repeat(64)));
    if(!user||!matched)throw fail(401,'姓名或密码不正确');attempts.delete(key);json(res,200,withInitial(newSession(res,user.id,expected.startsWith('https:'))));return;
   }
   if(route.startsWith('/api/')&&!auth)throw fail(401,'请先登录');
   if(route==='/api/logout'&&method==='POST'){db.prepare('DELETE FROM leases WHERE session_id=?').run(auth.id);db.prepare('DELETE FROM sessions WHERE id=?').run(auth.id);res.setHeader('Set-Cookie','our_days_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'+(expected.startsWith('https:')?'; Secure':''));notify('lease');json(res,200,{ok:true});return;}
   if(route==='/api/password'&&method==='POST'){
    const input=await body(req,4096),current=db.prepare('SELECT password_hash FROM users WHERE id=?').get(auth.user_id);
    password(input.next);if(typeof input.current!=='string'||input.current.length>128)throw fail(400,'原密码不正确');
    const next=await guardedHash(async()=>{if(!await verifyPassword(input.current,current.password_hash))throw fail(400,'原密码不正确');return passwordHash(input.next);});
    db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(next,auth.user_id);db.prepare('DELETE FROM leases WHERE session_id IN(SELECT id FROM sessions WHERE user_id=?)').run(auth.user_id);db.prepare('DELETE FROM sessions WHERE user_id=?').run(auth.user_id);audit(auth.user_id,'password','account');notify('lease');json(res,200,newSession(res,auth.user_id,expected.startsWith('https:')));return;
   }
   if(route==='/api/state'&&method==='GET'){
    const payload=JSON.stringify(viewerState({id:auth.user_id,name:auth.name},auth.csrf));
    const etag='W/"'+hash(payload)+'"';
    if(req.headers['if-none-match']===etag){res.writeHead(304,{ETag:etag});res.end();return;}
    res.writeHead(200,{'Content-Type':'application/json; charset=utf-8',ETag:etag});res.end(payload);return;
   }
   if(route==='/api/tutorial/complete'&&method==='POST'){
    if(!tutorialCompleted(auth.user_id))putDocument('tutorial-completed:'+auth.user_id,true,auth.user_id);
    json(res,200,{tutorialCompleted:true});return;
   }
   if(route==='/api/events'&&method==='GET'){
    if(!eventsEnabled){res.writeHead(204);res.end();return;}
    if([...streams.values()].filter(id=>id===auth.id).length>=4)throw fail(429,'打开的页面过多');
    res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive','X-Accel-Buffering':'no'});res.write(': connected\n\n');streams.set(res,auth.id);req.on('close',()=>streams.delete(res));return;
   }
   const meeting=route.match(/^\/api\/meetings\/(\d{4}-\d{2}-\d{2})$/);
   if(meeting&&['PUT','DELETE'].includes(method)){
    const date=meeting[1];if(!validDate(date))throw fail(400,'日期无效');
    if(method==='PUT')db.prepare('INSERT INTO meetings(date,owner,updated_by,updated_at) VALUES(?,?,?,?) ON CONFLICT(date) DO NOTHING').run(date,auth.user_id,auth.user_id,Date.now());else db.prepare('DELETE FROM meetings WHERE date=?').run(date);
    audit(auth.user_id,method==='PUT'?'meeting:set':'meeting:remove',date);notify('meetings');json(res,200,state());return;
   }
   const moodDate=route.match(/^\/api\/moods\/(\d{4}-\d{2}-\d{2})$/)?.[1];
   if(moodDate&&['PUT','DELETE'].includes(method)){
    const mood=method==='PUT'?(await body(req,1024))?.mood:null;
    if(!validDate(moodDate))throw fail(400,'日期无效');
    if(method==='PUT'&&!validMood(await loadMoodCatalog(),mood))throw fail(400,'请选择有效的心情');
    if(moodDate!==day())throw fail(409,'日期已变更，请为今天重新选择心情');
    const result=saveMood(moodDate,auth.user_id,mood);
    json(res,200,{...result,canMigrate:canMigrate(result.moods)});return;
   }
   if(route==='/api/board'&&method==='GET'){json(res,200,board());return;}
   if(route==='/api/board/objects'&&method==='GET'){json(res,200,{revision:boardRevision(),objectLeases:objectLeases()});return;}
   if(route==='/api/board/objects'&&['POST','DELETE'].includes(method)){
    const input=await body(req,256*1024),clientId=objectClient(input.clientId);
    if(method==='DELETE'){db.prepare('DELETE FROM board_object_leases WHERE session_id=? AND client_id=?').run(auth.id,clientId);notify('objects');json(res,200,{objectLeases:objectLeases()});return;}
    const ids=objectIds(input.ids),legacy=lease();if(legacy)throw fail(409,legacy.name+'正在使用旧版白板，请刷新旧页面',{board:board()});
    const conflicts=objectConflicts(ids,auth,clientId);if(conflicts.length)throw fail(409,conflicts[0].name+'正在编辑这个对象',{conflicts,board:board()});
    db.exec('BEGIN IMMEDIATE');try{db.prepare('DELETE FROM board_object_leases WHERE session_id=? AND client_id=?').run(auth.id,clientId);for(const id of ids)db.prepare('INSERT OR REPLACE INTO board_object_leases(element_id,session_id,client_id,expires) VALUES(?,?,?,?)').run(id,auth.id,clientId,Date.now()+leaseMs);db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');throw error;}
    notify('objects');json(res,200,{objectLeases:objectLeases()});return;
   }
   if(route==='/api/board'&&method==='PATCH'){
    const input=await body(req),clientId=objectClient(input.clientId),mutationId=objectClient(input.mutationId),payloadHash=hash(JSON.stringify(input));
    const repeated=db.prepare('SELECT * FROM board_mutations WHERE id=?').get(mutationId);
    if(repeated){if(repeated.actor!==auth.user_id||repeated.client_id!==clientId||repeated.payload_hash!==payloadHash)throw fail(409,'同步标识已被使用');json(res,200,board());return;}
    const legacy=lease();if(legacy)throw fail(409,legacy.name+'正在使用旧版白板，请刷新旧页面',{board:board()});
    if(!Array.isArray(input.changes)||!input.changes.length)throw fail(400,'没有可同步的对象');
    const ids=objectIds(input.changes.map(element=>element?.id)),retain=objectIds(input.retainIds||[]),current=document('board'),elements=new Map(current.value.elements.map(element=>[element.id,element]));
    const versions=boardVersions(current);
    const conflicts=objectConflicts([...new Set([...ids,...retain])],auth,clientId);if(conflicts.length)throw fail(409,conflicts[0].name+'正在编辑这个对象',{conflicts,board:board()});
    const stale=ids.filter(id=>!Object.hasOwn(input.baseVersions||{},id)||(input.baseVersions[id]??null)!==(Object.hasOwn(versions,id)?versions[id]:null));
    if(stale.length)throw fail(409,'这个对象已有更新，本机草稿已保留',{conflicts:stale.map(id=>({id})),board:board()});
    for(const element of input.changes)elements.set(element.id,element);
    const merged=[...elements.values()];merged.sort((a,b)=>typeof a.index==='string'&&typeof b.index==='string'?(a.index<b.index?-1:a.index>b.index?1:0):0);
    const value=validateScene({elements:merged,files:{...current.value.files,...input.files}}),rules=compileRules(value);
    db.exec('BEGIN IMMEDIATE');try{
     db.prepare('INSERT INTO board_history(value,revision,created_at) VALUES(?,?,?)').run(JSON.stringify(current.value),current.revision,Date.now());putDocument('board',value,auth.user_id);putDocument('rules',rules,auth.user_id);
     db.prepare('DELETE FROM board_object_leases WHERE session_id=? AND client_id=?').run(auth.id,clientId);for(const id of retain)db.prepare('INSERT OR REPLACE INTO board_object_leases(element_id,session_id,client_id,expires) VALUES(?,?,?,?)').run(id,auth.id,clientId,Date.now()+leaseMs);
     db.prepare('INSERT INTO board_mutations(id,actor,client_id,payload_hash,created_at) VALUES(?,?,?,?,?)').run(mutationId,auth.user_id,clientId,payloadHash,Date.now());
     db.prepare('DELETE FROM board_history WHERE id NOT IN(SELECT id FROM board_history ORDER BY id DESC LIMIT 50)').run();db.prepare('DELETE FROM board_mutations WHERE id NOT IN(SELECT id FROM board_mutations ORDER BY created_at DESC LIMIT 1000)').run();audit(auth.user_id,'board:objects',ids.join(',').slice(0,500));db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}notify('board');json(res,200,board());return;
   }
   if(route==='/api/board/lease'&&method==='POST'){
    if(objectLeases().length)throw fail(409,'已有对象正在编辑，请刷新使用新版白板');
    const input=await body(req,1024);if(typeof input.clientId!=='string'||!/^[a-zA-Z0-9-]{16,64}$/.test(input.clientId))throw fail(400,'客户端标识无效');const held=lease();
    if(held&&(held.session_id!==auth.id||held.client_id!==input.clientId))throw fail(409,held.name+'正在编辑白板',{lease:publicLease()});
    const token=held?.token||randomBytes(32).toString('hex');db.prepare('INSERT OR REPLACE INTO leases(id,session_id,client_id,token,expires) VALUES(\'board\',?,?,?,?)').run(auth.id,input.clientId,token,Date.now()+leaseMs);notify('lease');json(res,200,{token,expiresAt:Date.now()+leaseMs,board:board()});return;
   }
   if(route==='/api/board/lease'&&method==='DELETE'){checkLease(req,auth);db.prepare('DELETE FROM leases WHERE id=\'board\'').run();notify('lease');json(res,200,{ok:true});return;}
   if(route==='/api/board'&&method==='PUT'){
    if(objectLeases().length)throw fail(409,'已有对象正在编辑，请刷新使用新版白板');
    checkLease(req,auth);const input=await body(req);checkLease(req,auth);const current=document('board');if(input.revision!==current.revision)throw fail(409,'白板已有新版本，请先导出草稿再重新加载',{revision:current.revision});
    const value=validateScene(input),rules=compileRules(value);
    db.exec('BEGIN IMMEDIATE');try{db.prepare('INSERT INTO board_history(value,revision,created_at) VALUES(?,?,?)').run(JSON.stringify(current.value),current.revision,Date.now());putDocument('board',value,auth.user_id);putDocument('rules',rules,auth.user_id);db.prepare('DELETE FROM board_history WHERE id NOT IN(SELECT id FROM board_history ORDER BY id DESC LIMIT 50)').run();audit(auth.user_id,'board:save',String(current.revision+1));db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');throw error;}
    notify('board');json(res,200,{revision:current.revision+1,rules});return;
   }
   if(route==='/api/assets'&&method==='POST'){
    const buffer=await bytes(req,50*1024*1024),mime=mediaType(buffer,req.headers['content-type']),id=hash(buffer);
    if(mime.startsWith('image/')&&buffer.length>15*1024*1024)throw fail(413,'单张图片最大 15MB');
    if(!db.prepare('SELECT 1 FROM assets WHERE id=?').get(id)){
     const used=Number(db.prepare('SELECT COALESCE(SUM(size),0) size FROM assets').get().size);if(used+buffer.length>maxStorage)throw fail(413,'共享空间容量已满');
     await writeFile(path.join(dataDir,'assets',id),buffer,{flag:'wx',mode:0o600}).catch(error=>{if(error.code!=='EEXIST')throw error;});
     let name='附件';try{name=decodeURIComponent(req.headers['x-file-name']||name).slice(0,200);}catch{}
     if(Number(db.prepare('SELECT COALESCE(SUM(size),0) size FROM assets').get().size)+buffer.length>maxStorage&&!db.prepare('SELECT 1 FROM assets WHERE id=?').get(id))throw fail(413,'共享空间容量已满');
     db.prepare('INSERT OR IGNORE INTO assets(id,mime,size,name,created_by,created_at) VALUES(?,?,?,?,?,?)').run(id,mime,buffer.length,name,auth.user_id,Date.now());
    }
    json(res,201,{assetId:id,mimeType:mime});return;
   }
   const assetRoute=route.match(/^\/api\/assets\/([a-f0-9]{64})$/);
   if(assetRoute&&['GET','HEAD'].includes(method)){
    const asset=db.prepare('SELECT * FROM assets WHERE id=?').get(assetRoute[1]);if(!asset)throw fail(404,'附件不存在');
    const file=path.join(dataDir,'assets',asset.id);const info=await stat(file);if(info.size!==asset.size)throw fail(500,'附件校验失败');
    streamMedia(req,res,file,asset);return;
   }
   if(route==='/api/background-music'&&method==='GET'){
    const tracks=await musicTracks();
    json(res,200,tracks.map(({id,name,mime})=>({name,mime,url:'/api/background-music/'+id})));return;
   }
   const trackRoute=route.match(/^\/api\/background-music\/([a-f0-9]{64})$/);
   if(trackRoute&&['GET','HEAD'].includes(method)){
    const track=(await musicTracks()).find(item=>item.id===trackRoute[1]);
    if(!track)throw fail(404,'音乐不存在');
    const info=await lstat(track.file).catch(error=>{
     if(error.code==='ENOENT')throw fail(404,'音乐不存在');
     throw error;
    });
    if(!info.isFile())throw fail(404,'音乐不存在');
    streamMedia(req,res,track.file,{mime:track.mime,size:info.size});return;
   }
   if(route==='/api/migrate'&&method==='POST'){
    if(!canMigrate())throw fail(409,'共享空间已有内容，迁移已停止，原数据保留');
    const input=await body(req,16*1024*1024),value=validateScene(input.board);if(!Array.isArray(input.meetings)||input.meetings.some(m=>!validDate(m.date)||!['me','partner'].includes(m.by)))throw fail(400,'迁移日期无效');
    const moods=validateMoods(input.moods===undefined?{}:input.moods,await loadMoodCatalog());
    if(input.music&&(typeof input.music.assetId!=='string'||!db.prepare('SELECT 1 FROM assets WHERE id=? AND mime LIKE \'audio/%\'').get(input.music.assetId)))throw fail(400,'音乐附件缺失');
    const rules=compileRules(value,Array.isArray(input.rules)?input.rules.filter(r=>r&&validDate(r.startDate)):[]);
    db.exec('BEGIN IMMEDIATE');try{
     if(!canMigrate())throw fail(409,'共享空间已有内容');
     for(const m of input.meetings)db.prepare('INSERT OR IGNORE INTO meetings(date,owner,place,updated_by,updated_at) VALUES(?,?,?,?,?)').run(m.date,m.by,String(m.place||'').slice(0,200),auth.user_id,Date.now());
     if(Object.keys(moods).length)putDocument('moods',moods,auth.user_id);
     putDocument('board',value,auth.user_id);putDocument('rules',rules,auth.user_id);if(input.music)putDocument('music',{assetId:input.music.assetId,name:String(input.music.name||'音乐').slice(0,200)},auth.user_id);
     putDocument('legacy',input.legacy||{},auth.user_id);putDocument('migration',{at:Date.now(),by:auth.user_id},auth.user_id);audit(auth.user_id,'migration','workspace');db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}notify('board');notify('meetings');notify('music');json(res,200,state());return;
   }
   if(route==='/api/export'&&method==='GET'){json(res,200,{format:'our-days-cloud-backup',version:1,state:state(),board:board(),legacy:document('legacy')?.value||{}});return;}
   if(route==='/api/backup'&&method==='POST'){if(backupPending)throw fail(409,'备份正在进行');backupPending=createBackup(db,dataDir);try{await backupPending;putDocument('last-backup',day());json(res,200,{ok:true,at:Date.now()});}finally{backupPending=null;}return;}
   if(route.startsWith('/api/'))throw fail(404,'接口不存在');
   if(!['GET','HEAD'].includes(method))throw fail(405,'不支持此操作');
   const file=path.resolve(publicDir,'.'+decodeURIComponent(route==='/'?'/index.html':route)),relative=path.relative(publicDir,file);
   if(relative.startsWith('..')||path.isAbsolute(relative))throw fail(403,'路径无效');
   await sendStatic(req,res,file,relative,getStatic,probe);
  }catch(error){
   if(/^\/api\/(login|login-proof)(\?|$)/.test(req.url)){
    const source=value=>{try{return new URL(value).origin;}catch{return value===undefined?'missing':value==='null'?'null':'invalid';}};
    console.warn('Login diagnostic',JSON.stringify({at:new Date().toISOString(),route:req.url.split('?')[0],status:error.status||500,reason:error.message,origin:source(req.headers.origin),referer:source(req.headers.referer),fetchSite:req.headers['sec-fetch-site']||'missing',browser:String(req.headers['user-agent']||'').slice(0,300),hasCookie:!!req.headers.cookie,hasLoginProof:!!req.headers['x-login-proof']}));
   }
   if(res.headersSent){res.destroy();return;}json(res,error.status||500,{error:error.status?error.message:'服务器暂时无法完成操作',...error.extra});if(!error.status)console.error('Request failed:',error.message);}
 });
 server.requestTimeout=60000;server.headersTimeout=15000;
 const pulse=setInterval(()=>{notify('ping');for(const [key,rate]of attempts)if(rate.until<Date.now())attempts.delete(key);db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());db.prepare('DELETE FROM board_object_leases WHERE expires<? OR session_id NOT IN(SELECT id FROM sessions)').run(Date.now());automaticBackup();},30000);pulse.unref();
 return {server,db,dataDir,automaticBackup,async close(){clearInterval(pulse);for(const res of streams.keys())res.end();streams.clear();await new Promise(resolve=>server.close(resolve));if(backupPending)await backupPending.catch(()=>{});db.close();}};
}
