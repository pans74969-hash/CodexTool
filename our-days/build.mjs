import {build} from 'esbuild';
import {mkdir,cp,writeFile,readFile} from 'node:fs/promises';
await mkdir('dist/editor',{recursive:true});
await build({entryPoints:['src/editor.jsx','src/migrate.js'],outdir:'dist/editor',entryNames:'[name]',bundle:true,conditions:['production'],format:'esm',splitting:true,minify:true,define:{'process.env.NODE_ENV':'"production"'},loader:{'.woff2':'file','.woff':'file','.ttf':'file'},chunkNames:'chunks/[name]-[hash]',assetNames:'assets/[name]-[hash]'});
await cp('node_modules/@excalidraw/excalidraw/dist/prod/fonts','dist/editor/fonts',{recursive:true});
await cp('licenses/EXCALIDRAW-LICENSE.txt','dist/editor/EXCALIDRAW-LICENSE.txt');
await writeFile('dist/editor.html','<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>白板</title><link rel="stylesheet" href="/editor/editor.css"><script src="/editor-bootstrap.js"></script><script type="module" src="/editor/editor.js"></script></head><body><div id="root"></div></body></html>');
console.log('Built local Excalidraw editor.');
