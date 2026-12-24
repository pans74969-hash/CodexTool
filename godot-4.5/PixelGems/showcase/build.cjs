const fs=require('node:fs'), z=require('node:zlib'), path=require('node:path')
process.chdir(__dirname)
const src=path.resolve(process.argv[2]||'../build/web')
fs.mkdirSync('dist/gems',{recursive:true})
for(const file of ['index.js','index.audio.worklet.js','index.audio.position.worklet.js','LICENSE.txt','assets.bin','runtime.bin']) fs.copyFileSync(path.join(src,file),'dist/gems/'+file)
fs.copyFileSync('../../../nienie/index.html','dist/crab.html')
let html=fs.readFileSync('index.html','utf8')
for(const name of ['gems/index.js','gems/assets.bin','gems/runtime.bin','crab.html']){
 const raw=fs.readFileSync('dist/'+name)
 const data=name.endsWith('runtime.bin')?z.gunzipSync(raw):raw
 fs.writeFileSync(path.basename(name)+'.br',z.brotliCompressSync(data,{params:{[z.constants.BROTLI_PARAM_QUALITY]:10}}))
 if(name.endsWith('assets.bin'))html=html.replaceAll('365760',String(data.length)).replaceAll('display=1','display='+require('node:crypto').createHash('sha256').update(data).digest('hex').slice(0,12))
 if(name.endsWith('runtime.bin'))html=html.replaceAll('38057390',String(data.length))
}
for(const f of ['dist/index.html','dist/gems/index.html'])fs.writeFileSync(f,html)
