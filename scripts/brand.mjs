// Deterministic assets from one path. Requires librsvg's rsvg-convert.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,unlinkSync,rmdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {tmpdir} from 'node:os';
const temp=mkdtempSync(tmpdir()+'/devchat-brand-');
const logo=readFileSync('brand/devchat.svg','utf8');
const path=logo.match(/fill-rule="evenodd" d="([^"]+)"/)[1];
const colors=Array.from(logo.matchAll(/stop-color="(#[0-9A-F]+)"/g),m=>m[1]);
const res='android/app/src/main/res/';
function save(file,content){mkdirSync(dirname(file),{recursive:true});writeFileSync(file,content)}
function render(svg,size,file){
 save(temp+'/mark.svg',svg);mkdirSync(dirname(file),{recursive:true});
 execFileSync('rsvg-convert',['-w',String(size),temp+'/mark.svg','-o',file],{timeout:10000});
}
const maskable=logo.replace('rx="29"','rx="0"').replace('scale(1.32)','scale(1.16)');
for(const px of [192,512]){
 render(logo,px,'worker/icons/icon-'+px+'.png');
 render(maskable,px,'worker/icons/maskable-'+px+'.png');
}
render(logo,32,'worker/icons/favicon.png');
for(const [bucket,px] of Object.entries({mdpi:48,hdpi:72,xhdpi:96,xxhdpi:144,xxxhdpi:192})){
 render(logo,px,res+'mipmap-'+bucket+'/ic_launcher.png');
 render(logo.replace('rx="29"','rx="54"').replace('scale(1.32)','scale(1.22)'),px,res+'mipmap-'+bucket+'/ic_launcher_round.png');
}
const ns='xmlns:android="http://schemas.android.com/apk/res/android"';
const vector=(body,size=108)=>`<vector ${ns} android:width="${size}dp" android:height="${size}dp" android:viewportWidth="108" android:viewportHeight="108">
 ${body}
</vector>\n`;
save(res+'drawable/ic_brand_background.xml',`<shape ${ns} android:shape="rectangle">
 <gradient android:angle="315" android:startColor="${colors[0]}" android:centerColor="${colors[1]}" android:endColor="${colors[2]}"/>
</shape>\n`);
const mark=(color,scale)=>`<group android:pivotX="54" android:pivotY="54" android:scaleX="${scale}" android:scaleY="${scale}">
  <path android:fillType="evenOdd" android:fillColor="${color}" android:pathData="${path}"/>
 </group>`;
save(res+'drawable/ic_brand_foreground.xml',vector(mark('#F1FFF9',.98)));
save(res+'drawable/ic_brand_mono.xml',vector(mark('#FFFFFF',.98)));
save(res+'drawable/ic_message.xml',vector(mark('#FFFFFF',1.64),24));
for(const version of [26,33])for(const name of ['ic_launcher','ic_launcher_round']){
 save(res+'mipmap-anydpi-v'+version+'/'+name+'.xml',`<adaptive-icon ${ns}>
 <background android:drawable="@drawable/ic_brand_background"/>
 <foreground android:drawable="@drawable/ic_brand_foreground"/>${version===33?'\n <monochrome android:drawable="@drawable/ic_brand_mono"/>':''}
</adaptive-icon>\n`);
}
const showcase=['Circle','Rounded square','Squircle','Themed'].map((label,i)=>{
 const mask=['<circle cx="54" cy="54" r="36"/>','<rect x="18" y="18" width="72" height="72" rx="18"/>',
 '<path d="M54 18C83 18 90 25 90 54C90 83 83 90 54 90C25 90 18 83 18 54C18 25 25 18 54 18Z"/>','<circle cx="54" cy="54" r="36"/>'][i];
 return `<g transform="translate(${i*162+14} 18) scale(1.45)"><clipPath id="clip${i}">${mask}</clipPath><g clip-path="url(#clip${i})">
 <rect width="108" height="108" fill="${i===3?'#88ecd0':'url(#emerald)'}"/><path fill="${i===3?'#064634':'#f1fff9'}" fill-rule="evenodd" d="${path}" transform="translate(54 54) scale(.98) translate(-54 -54)"/></g>
 <text x="54" y="113" text-anchor="middle" font-family="sans-serif" fill="#ebfff9" font-size="10">${label}</text></g>`;
}).join('');
render(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 670 218">${logo.match(/<defs>[\s\S]+?<\/defs>/)[0]}<rect width="670" height="218" rx="18" fill="#0c151c"/>${showcase}</svg>`,1005,'brand/launcher-preview.png');
unlinkSync(temp+'/mark.svg');rmdirSync(temp);
