// The Android shell is signed with the APK. No server code, secrets or user data.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {files} from './client.mjs';
const target=process.argv[2];
if(!target)throw Error('Specify an output directory');
const dest=join(target,'shell');
mkdirSync(dest,{recursive:true});
const save=(name,bytes)=>writeFileSync(join(dest,name),bytes);
const mobile=file=>readFileSync('android/client/'+file,'utf8');
save('index.html',files.PAGE.replace('<html lang="en">','<html lang="en" class="android">')
 .replace('href="/style.css"','href="/android/style.css"').replace('src="/app.js"','src="/android/app.js"'));
save('app.js',files.APP+'\n'+mobile('mobile.js'));
save('style.css',files.CSS+'\n'+mobile('mobile.css'));
save('manifest.webmanifest',files.MANIFEST);
for(const size of [192,512])save('icon-'+size+'.png',readFileSync('worker/icons/icon-'+size+'.png'));
