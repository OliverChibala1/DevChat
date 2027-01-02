import {readFileSync} from 'node:fs';
export const read=file=>readFileSync('worker/'+file,'utf8');
export const iconFiles=['icon-192.png','icon-512.png','maskable-192.png','maskable-512.png','favicon.png'];
export const files={
 PAGE:read('page.html'),CSS:read('style.css'),MANIFEST:read('manifest.webmanifest'),SW:read('sw.js'),
 APP:['schema','vendor/qrcode','app','dashboard-tools','vault-crypto','enhancements','workspace','review','transfers','player'].map(f=>read(f+'.js').replace(/^export /gm,'')).join('\n')
};
