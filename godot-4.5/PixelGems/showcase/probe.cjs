const http=require('http'),https=require('https'),fs=require('fs')
const local=process.argv[2]==='local'
const site=local?'http://127.0.0.1:18974':'https://play.pansenzs.cn'
function get(file,match){
 return new Promise(resolve=>{
 const req=(local?http:https).get(site+'/'+file+(local?'':'?check='+Date.now()),{headers:file?{Range:'bytes=0-767','Accept-Encoding':'identity'}:{},signal:AbortSignal.timeout(local?3000:9000)},res=>{
 let data=''
 res.on('aborted',()=>resolve('stream'));res.on('error',()=>resolve('stream'))
 res.on('data',chunk=>{data+=chunk.toString();if(data.length>16000){resolve(res.statusCode===200&&match.test(data)?'ok':'content');res.destroy()}})
 res.on('end',()=>resolve(![200,206].includes(res.statusCode)?String(res.statusCode):match.test(data)?'ok':'content'))
 });req.on('error',err=>resolve(err.code||'network'))
 })
}
async function probe(){
 const routes=[['',/onMineral/]]
 if(local||process.argv[2]==='deep')routes.push(['gems/assets.bin',/^GDPC/],['crab.html',/脆皮爆浆蟹/],['gems/index.js',/\w/])
 if(local)for(const f of ['dist/gems/runtime.bin','runtime.bin.br','dist/gems/index.js','dist/gems/assets.bin','dist/crab.html'])if(!fs.existsSync(f)||fs.statSync(f).size<1000)return 'missing:'+f
 const checks=await Promise.all(routes.map(([f,m])=>get(f,m)))
 const i=checks.findIndex(x=>x!=='ok')
 return i<0?'ok':(routes[i][0]||'home')+':'+checks[i]
}
probe().then(x=>console.log(x))
