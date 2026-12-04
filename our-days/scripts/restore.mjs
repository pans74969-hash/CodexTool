import path from 'node:path';
import {restoreBackup} from '../lib/backup.mjs';
if(process.argv.length!==4)throw Error('用法：node scripts/restore.mjs 备份目录 新的数据目录');
console.log(await restoreBackup(path.resolve(process.argv[2]),path.resolve(process.argv[3])));
