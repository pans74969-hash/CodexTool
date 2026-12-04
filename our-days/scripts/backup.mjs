import {DatabaseSync} from 'node:sqlite';
import path from 'node:path';
import {createBackup} from '../lib/backup.mjs';
const directory=path.resolve(process.argv[2]||process.env.DATA_DIR||'data');
const db=new DatabaseSync(path.join(directory,'app.sqlite'),{readOnly:true});
try{console.log(await createBackup(db,directory,process.argv[3]&&path.resolve(process.argv[3])));}finally{db.close();}
