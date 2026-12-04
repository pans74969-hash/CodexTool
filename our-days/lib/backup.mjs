import {backup,DatabaseSync} from 'node:sqlite';
import {mkdir,readdir,readFile,writeFile,cp,stat} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import path from 'node:path';

const digest=buffer=>createHash('sha256').update(buffer).digest('hex');
export async function createBackup(db,dataDir,targetRoot=path.join(dataDir,'backups')){
 const directory=path.join(targetRoot,new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,8));
 await mkdir(directory,{recursive:true,mode:0o700});
 await backup(db,path.join(directory,'app.sqlite'));
 await cp(path.join(dataDir,'assets'),path.join(directory,'assets'),{recursive:true});
 const files=['app.sqlite',...(await readdir(path.join(directory,'assets'))).map(name=>'assets/'+name)];
 const hashes={};for(const name of files)hashes[name]=digest(await readFile(path.join(directory,name)));
 await writeFile(path.join(directory,'manifest.json'),JSON.stringify({format:'our-days-server-backup',version:1,createdAt:new Date().toISOString(),hashes},null,2),{mode:0o600});
 return directory;
}
export async function restoreBackup(source,target){
 const manifest=JSON.parse(await readFile(path.join(source,'manifest.json'),'utf8'));
 if(manifest.format!=='our-days-server-backup'||manifest.version!==1||!manifest.hashes?.['app.sqlite'])throw Error('无效备份');
 const names=Object.keys(manifest.hashes);
 for(const name of names){
  if(name!=='app.sqlite'&&!/^assets\/[a-f0-9]{64}$/.test(name))throw Error('备份路径无效');
  if(digest(await readFile(path.join(source,name)))!==manifest.hashes[name])throw Error('备份校验失败：'+name);
 }
 // Restore into a fresh directory; never replace a running database.
 try{await stat(target);throw Error('目标目录已存在，请使用一个新的目录');}catch(error){if(error.code!=='ENOENT')throw error;}
 await mkdir(target,{recursive:true,mode:0o700});await mkdir(path.join(target,'assets'),{mode:0o700});
 for(const name of names)await cp(path.join(source,name),path.join(target,name));
 const db=new DatabaseSync(path.join(target,'app.sqlite'));
 try{
  if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('数据库完整性校验失败');
  for(const asset of db.prepare('SELECT id FROM assets').all())if(!manifest.hashes['assets/'+asset.id])throw Error('附件缺失：'+asset.id);
  db.exec('DELETE FROM sessions; DELETE FROM leases;');if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='board_object_leases'").get())db.exec('DELETE FROM board_object_leases;');
 }finally{db.close();}
 return target;
}
