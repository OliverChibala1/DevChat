import {mkdir,writeFile} from 'node:fs/promises';
const dir='.devchat-secrets';
await mkdir(dir,{mode:0o700});
const key=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
await writeFile(dir+'/vapid-private.jwk',JSON.stringify(await crypto.subtle.exportKey('jwk',key.privateKey)),{mode:0o600,flag:'wx'});
await writeFile(dir+'/vapid-public.txt',Buffer.from(await crypto.subtle.exportKey('raw',key.publicKey)).toString('base64url'),{mode:0o600,flag:'wx'});
console.log('VAPID files created in .devchat-secrets. Back them up securely; never commit them.');
