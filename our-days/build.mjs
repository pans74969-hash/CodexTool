import {build} from 'esbuild';
import {mkdir,cp,writeFile} from 'node:fs/promises';
await mkdir('dist/editor',{recursive:true});
const {metafile}=await build({entryPoints:['src/editor.jsx','src/tutorial-editor.jsx','src/migrate.js'],outdir:'dist/editor',entryNames:'[name]',bundle:true,conditions:['production'],format:'esm',splitting:true,minify:true,metafile:true,define:{'process.env.NODE_ENV':'"production"'},loader:{'.woff2':'file','.woff':'file','.ttf':'file'},chunkNames:'chunks/[name]-[hash]',assetNames:'assets/[name]-[hash]'});
await cp('node_modules/@excalidraw/excalidraw/dist/prod/fonts','dist/editor/fonts',{recursive:true});
await cp('licenses/EXCALIDRAW-LICENSE.txt','dist/editor/EXCALIDRAW-LICENSE.txt');
const editorModules=new Set(['dist/editor/editor.js']);
for(const file of editorModules){
 for(const dependency of metafile.outputs[file].imports){
  if(!dependency.external&&dependency.kind==='import-statement')editorModules.add(dependency.path);
 }
}
const preloads=[...editorModules].map(file=>'<link rel="modulepreload" href="/'+file.slice('dist/'.length)+'">').join('');
await writeFile('dist/editor.html','<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>白板</title>'+preloads+'<script src="/editor-bootstrap.js"></script><link rel="stylesheet" href="/editor/editor.css"><script type="module" src="/editor/editor.js"></script></head><body><div id="root"></div></body></html>');
console.log('Built local Excalidraw editor.');
const tutorialModules=new Set(['dist/editor/tutorial-editor.js']);
for(const file of tutorialModules)for(const dependency of metafile.outputs[file].imports)if(!dependency.external&&dependency.kind==='import-statement')tutorialModules.add(dependency.path);
const tutorialPreloads=[...tutorialModules].map(file=>'<link rel="modulepreload" href="/'+file.slice(5)+'">').join('');
await writeFile('dist/tutorial.html','<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>白板练习</title>'+tutorialPreloads+'<script src="/editor-bootstrap.js"></script><link rel="stylesheet" href="/editor/tutorial-editor.css"><script type="module" src="/editor/tutorial-editor.js"></script></head><body><div id="root"></div></body></html>');
