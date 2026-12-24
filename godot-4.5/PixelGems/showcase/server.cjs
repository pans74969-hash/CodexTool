const http=require("http"),fs=require("fs"),path=require("path")
const files=new Map(fs.readdirSync("dist",{recursive:true}).filter(x=>fs.statSync("dist/"+x).isFile()).map(x=>["/"+x.replaceAll("\\","/"),"dist/"+x]))
http.createServer((q,r)=>{
let u=q.url.split("?")[0],f=files.get(u.endsWith("/")?u+"index.html":u)
const wasm=u==='/gems/core45.wasm'
if(wasm)f='dist/gems/runtime.bin'
if(!f||!["GET","HEAD"].includes(q.method))return r.writeHead(404).end()
let br=path.basename(f)+'.br'
if(fs.existsSync(br)){
 r.setHeader('Vary','Accept-Encoding')
 if(/\bbr\b/.test(q.headers['accept-encoding']||'')){f=br;r.setHeader('Content-Encoding','br')}
 else if(wasm)r.setHeader('Content-Encoding','gzip')
}
let size=fs.statSync(f).size,m=/^bytes=(\d+)-(\d*)$/.exec(q.headers.range),start=m?+m[1]:0,end=m&&m[2]?Math.min(+m[2],size-1):size-1
if(start>end)return r.writeHead(416).end()
if(m)r.setHeader("Content-Range","bytes "+start+"-"+end+"/"+size)
r.writeHead(m?206:200,{"Content-Type":{wasm:"application/wasm",html:"text/html; charset=utf-8",js:"text/javascript",png:"image/png",mp4:"video/mp4",txt:"text/plain"}[path.extname(u.endsWith("/")?"index.html":u).slice(1)]||"application/octet-stream","Content-Length":end-start+1,"Accept-Ranges":"bytes","Cache-Control":wasm||q.url.endsWith("?v=2")?"public,max-age=31536000,immutable":"no-cache","X-Content-Type-Options":"nosniff"})
if(q.method==="HEAD")return r.end()
let s=fs.createReadStream(f,{start,end});r.on("close",()=>s.destroy());s.pipe(r)
}).listen(18974,"127.0.0.1")
