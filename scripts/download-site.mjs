import {readFileSync,writeFileSync,mkdirSync,copyFileSync,mkdtempSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
const candidate=process.argv.includes('--candidate');
const version=candidate?'3.4.2':'3.4.1', apk='DevChat-'+version+'.apk';
const binary=readFileSync('android/app/build/'+apk);
const hash=createHash('sha256').update(binary).digest('hex');
// Stage only the explicitly public, standalone release files.
mkdirSync('.devchat-local',{recursive:true,mode:0o700});
const dest=mkdtempSync('.devchat-local/devchat-android-');
const page=readFileSync('download-site/index.html','utf8')
 .replaceAll('{{VERSION}}',version).replace('{{SIZE}}',(binary.length/1000000).toFixed(1))
 .replace('{{BYTES}}',String(binary.length)).replace('{{HASH}}',hash);
writeFileSync(join(dest,'index.html'),page);
writeFileSync(join(dest,apk),binary);
// Preserve existing direct links when a newer build is released.
for(const [previous,checksum] of [
 ...candidate?[['DevChat-3.4.1.apk','5af442f880841cd1fcbd5a683144f40b3ee96f1343b8151d4237d3c9546a3be8']]:[],
 ['DevChat-3.4.0.apk','f6cddcff4555818f458aa6d95dc2cdd8051099d853ad16ed2d527250016afce2'],
 ['DevChat-3.3.1.apk','d4988cdc61e4ffb87790cf6d3f2107daefacb207b33a26c9677574cf23e58c7c'],
 ['DevChat-3.1.0.apk','db5194e0f1deb75c91dfd3b1f144dbf0db3e6b29e071e6222373c6ab099fb1da'],
 ['DevChat-3.2.0.apk','d991daea42f1bd9e829265ea2fad205c8b9369f90d45a4f9cd3dc1f09ddddb3f'],
 ['DevChat-3.3.0.apk','87f5e602e115db049ea5b86ea66a3a87fc00734dda60c135e24536a37b4056ac']
]){
 const prior=readFileSync('android/app/build/'+previous);
 if(createHash('sha256').update(prior).digest('hex')!==checksum)throw Error('Unexpected previous build');
 writeFileSync(join(dest,previous),prior);
}
for(const file of ['site.css','site.js','vercel.json'])copyFileSync('download-site/'+file,join(dest,file));
for(const file of ['qrcode.js','LICENSE-qrcode.txt'])copyFileSync('worker/vendor/'+file,join(dest,file));
copyFileSync('worker/icons/icon-192.png',join(dest,'icon.png'));
console.log(dest);
