import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
function snapshot(file){
 const s=new DatabaseSync(':memory:');
 s.exec('PRAGMA foreign_keys=OFF');
 s.exec(readFileSync(file,'utf8'));
 const result=new Map();
 for(const {name} of s.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all()){
   const rows=s.prepare('SELECT * FROM "'+name.replaceAll('"','""')+'"').all();
   result.set(name,createHash('sha256').update(JSON.stringify(rows.map(r=>JSON.stringify(r)).sort())).digest('hex'));
 }
 s.close();return result;
}
const [a,b]=process.argv.slice(2).map(snapshot);
const changed=[...new Set([...a.keys(),...b.keys()])].filter(t=>a.get(t)!==b.get(t));
if(changed.length){console.log('Changes require reconciliation:',changed.join(', '));process.exit(2)}
console.log('Source snapshot still matches every exported table.');
