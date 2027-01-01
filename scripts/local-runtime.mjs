import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
export function localRuntime(filePath=':memory:'){
 const sqlite=new DatabaseSync(filePath);
 sqlite.exec('CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)');
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort()){
   if(sqlite.prepare('SELECT 1 FROM local_migrations WHERE name=?').get(file))continue;
   sqlite.exec('BEGIN');
   try{
     sqlite.exec(readFileSync('drizzle/'+file,'utf8').replaceAll('--> statement-breakpoint',''));
     sqlite.prepare('INSERT INTO local_migrations VALUES(?)').run(file);
     sqlite.exec('COMMIT');
   }catch(err){sqlite.exec('ROLLBACK');throw err}
 }
 const DB={prepare(sql){const s=sqlite.prepare(sql);return {bind(...args){return {async first(){return s.get(...args)||null},async all(){return {results:s.all(...args)}},async run(){return s.run(...args)},exec(){return s.run(...args)}}}}},async batch(statements){sqlite.exec('BEGIN');try{const out=statements.map(x=>x.exec());sqlite.exec('COMMIT');return out}catch(e){sqlite.exec('ROLLBACK');throw e}}};
 const objects=new Map();
 const VOICE={
   async put(key,data){objects.set(key,new Uint8Array(data))},
   async head(key){const bytes=objects.get(key);return bytes?{size:bytes.length}:null},
   async get(key,options){let bytes=objects.get(key);if(!bytes)return null;if(options?.range){const {offset,length}=options.range;bytes=bytes.slice(offset,offset+length)}return{body:bytes,size:bytes.length}},
   async delete(key){objects.delete(key)}
 };
 return {DB,VOICE,objects,sqlite,DEVCHAT_AUTH_PEPPER:'preview-only-pepper-not-for-production-1234567890',DEVCHAT_SITES_AUTH:'true'};
}
export function fixtureWav(){
 // 500 ms of silence: valid PCM WAV used only for local upload/playback tests.
 const count=4000,b=new Uint8Array(44+count*2),v=new DataView(b.buffer);
 const put=(offset,s)=>[...s].forEach((c,i)=>b[offset+i]=c.charCodeAt(0));
 put(0,'RIFF');v.setUint32(4,b.length-8,true);put(8,'WAVE');put(12,'fmt ');v.setUint32(16,16,true);
 v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,16000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);put(36,'data');v.setUint32(40,count*2,true);return b;
}
