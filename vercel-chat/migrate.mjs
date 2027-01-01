// Run locally, never deploy this file or its inputs. Default is an offline rehearsal.
// Read only exports created by the owner using the project's database backup command.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {parseEnv} from 'node:util';
import {createHash} from 'node:crypto';
import {createClient} from '@libsql/client';

const [file,mode='--rehearse',credentials]=process.argv.slice(2);
if(!file||!['--rehearse','--import-empty','--check'].includes(mode))throw Error('Supply an owner-created backup and --rehearse, --import-empty or --check.');
const src=new DatabaseSync(':memory:');
src.exec('PRAGMA foreign_keys=OFF');
src.exec(readFileSync(file,'utf8'));
src.exec('PRAGMA foreign_keys=ON');
const migrations=readdirSync('drizzle').filter(s=>s.endsWith('.sql')).sort();
const applied=src.prepare('SELECT name FROM d1_migrations ORDER BY id').all().map(r=>r.name);
if(applied.join()!==migrations.join()){
 if(mode!=='--rehearse'||applied.join()!==migrations.slice(0,-1).join())throw Error('Export does not have the live release schema.');
 src.exec(readFileSync('drizzle/'+migrations.at(-1),'utf8'));
 src.prepare('INSERT INTO d1_migrations(name) VALUES(?)').run(migrations.at(-1));
}
if(src.prepare('PRAGMA foreign_key_check').get()||src.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Invalid backup.');
const tables=src.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid").all();
const rest=src.prepare("SELECT sql FROM sqlite_master WHERE type IN ('index','trigger') AND sql IS NOT NULL ORDER BY rowid").all();
const quoted=name=>'"'+name.replaceAll('"','""')+'"';
const hash=rows=>createHash('sha256').update(JSON.stringify(rows.map(r=>JSON.stringify(Object.values(r))).sort())).digest('hex');
const options={url:':memory:'};
if(mode!=='--rehearse'){
 const settings=parseEnv(readFileSync(credentials,'utf8'));
 if(!/^(libsql|https):\/\/[a-z0-9.-]+\.turso\.io\/?$/i.test(settings.TURSO_DATABASE_URL)||!settings.TURSO_AUTH_TOKEN)throw Error('Missing Vercel Turso values.');
 options.url=settings.TURSO_DATABASE_URL.replace(/^libsql:/,'https:');
 options.authToken=settings.TURSO_AUTH_TOKEN;
}
const dst=createClient(options);
try{
 const existing=(await dst.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_litestream_%'")).rows;
 if(mode!=='--check'&&existing.length)throw Error('Destination must be empty. No existing tables may be changed.');
 const expected=new Map(),batch=['PRAGMA defer_foreign_keys=ON'];
 let total=0;
 for(const {name,sql} of tables){
   batch.push(sql);
   const rows=src.prepare('SELECT * FROM '+quoted(name)).all();
   expected.set(name,hash(rows));total+=rows.length;
   for(const row of rows)batch.push({
     sql:'INSERT INTO '+quoted(name)+' ('+Object.keys(row).map(quoted).join(',')+') VALUES ('+Object.keys(row).map(()=>'?').join(',')+')',
     args:Object.values(row)
   });
 }
 // Restore the high-water marks, including sequences with deleted rows.
 for(const {name,seq} of src.prepare('SELECT name,seq FROM sqlite_sequence').all()){
   batch.push({sql:'DELETE FROM sqlite_sequence WHERE name=?',args:[name]});
   batch.push({sql:'INSERT INTO sqlite_sequence(name,seq) VALUES(?,?)',args:[name,seq]});
 }
 batch.push(...rest.map(r=>r.sql));
 if(mode!=='--check')await dst.batch(batch,'write');
 const checks=await dst.batch([...tables.map(t=>'SELECT * FROM '+quoted(t.name)),'PRAGMA foreign_key_check','SELECT name,seq FROM sqlite_sequence'],'read');
 for(const [i,{name}] of tables.entries())if(hash(checks[i].rows)!==expected.get(name))throw Error('Row mismatch in '+name);
 if(checks.at(-2).rows.length)throw Error('Destination foreign key failure');
 if(hash(checks.at(-1).rows)!==hash(src.prepare('SELECT name,seq FROM sqlite_sequence').all()))throw Error('Sequence mismatch');
 console.log('Verified',tables.length,'tables and',total,'rows. All row digests, foreign keys and sequences match.',mode);
}finally{src.close();dst.close()}
