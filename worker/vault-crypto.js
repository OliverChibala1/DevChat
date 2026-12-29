// A local cache vault, not a messaging E2EE protocol. The user's offline passphrase
// protects cached history; the derived key is held in memory only.
export async function deriveVaultKey(passphrase,salt){
 if(typeof passphrase!=='string'||passphrase.length<12||passphrase.length>128)throw Error('Use an offline passphrase of 12–128 characters.');
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(passphrase),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function sealVault(key,account,value){
 const iv=crypto.getRandomValues(new Uint8Array(12)),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode('devchat-offline-v1:'+account)},key,new TextEncoder().encode(JSON.stringify(value)));
 return {iv,cipher};
}
export async function unsealVault(key,account,iv,cipher){
 const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode('devchat-offline-v1:'+account)},key,cipher);
 return JSON.parse(new TextDecoder().decode(clear));
}
