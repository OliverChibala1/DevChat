import {readFileSync} from 'node:fs';
export const read=file=>readFileSync('worker/'+file,'utf8');
export const files={
 PAGE:read('page.html'),CSS:read('style.css'),MANIFEST:read('manifest.webmanifest'),SW:read('sw.js'),
 APP:['schema','vendor/qrcode','app','dashboard-tools','vault-crypto','enhancements','workspace','review','player'].map(f=>read(f+'.js').replace(/^export /gm,'')).join('\n')
};
