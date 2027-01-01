// Keep the normal browser download available. On unreliable networks keep
// completed ranges in this tab and retry only missing parts of the public APK.
function enableResumableDownload(){
 const panel=document.getElementById('slowNetwork');
 if(!panel||!window.crypto?.subtle||!window.AbortController)return;
 const button=document.getElementById('resumeApk'),save=document.getElementById('saveApk');
 const meter=panel.querySelector('progress'),status=panel.querySelector('[role=status]');
 const url=document.querySelector('.download').href,total=meter.max;
 const expected=document.querySelector('.hash code').textContent.trim();
 if(!Number.isSafeInteger(total)||total<1024||!/^[a-f0-9]{64}$/.test(expected))return;
 const size=512*1024,count=Math.ceil(total/size);
 const parts=new Array(count);
 let active=null;
 panel.hidden=false;
 async function receive(index,signal){
   const start=index*size,end=Math.min(total,start+size)-1;
   for(let attempt=0;attempt<3&&!signal.aborted;attempt++){
     const request=new AbortController();
     const abort=()=>request.abort();
     signal.addEventListener('abort',abort,{once:true});
     const timer=setTimeout(abort,60000);
     try{
       const r=await fetch(url,{headers:{Range:'bytes='+start+'-'+end},signal:request.signal,
         cache:'no-store',credentials:'omit',redirect:'error'});
       if(r.status!==206||r.headers.get('content-range')!=='bytes '+start+'-'+end+'/'+total)
         throw Error('Missing range');
       const data=await r.arrayBuffer();
       if(data.byteLength!==end-start+1)throw Error('Incomplete range');
       if(signal.aborted)return;
       parts[index]=data;
       meter.value+=data.byteLength;
       status.textContent=Math.floor(100*meter.value/total)+'% downloaded. Keep this page open.';
       return;
     }catch(e){
       if(attempt===2)throw e;
       if(!signal.aborted)await new Promise(resolve=>setTimeout(resolve,750*(attempt+1)));
     }finally{
       abort();clearTimeout(timer);signal.removeEventListener('abort',abort);
     }
   }
 }
 button.onclick=async()=>{
   if(active){active.abort();return}
   const control=new AbortController();
   active=control;
   button.textContent='Pause download';
   meter.hidden=false;
   status.textContent='Downloading DevChat. Keep this page open.';
   let index=0;
   async function next(){
     while(index<count&&!control.signal.aborted){
       const current=index++;
       if(!parts[current])await receive(current,control.signal);
     }
   }
   try{
     await Promise.all([next(),next(),next()]);
     if(control.signal.aborted)throw Error('Paused');
     button.disabled=true;
     status.textContent='Checking your download…';
     const apk=new Blob(parts,{type:'application/vnd.android.package-archive'});
     const hash=await crypto.subtle.digest('SHA-256',await apk.arrayBuffer());
     const actual=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
     if(actual!==expected){
       parts.fill(null);meter.value=0;
       button.textContent='Retry download';
       status.textContent='The file did not match the release. Please download it again.';
       return;
     }
     parts.fill(null);
     save.download=new URL(url).pathname.split('/').pop();
     save.href=URL.createObjectURL(apk);
     button.hidden=true;save.hidden=false;
     status.textContent='Download verified. Tap Save to keep the file on your device.';
   }catch{
     const paused=control.signal.aborted;
     control.abort();
     button.textContent='Resume download';
     status.textContent=(paused?'Paused. ':'Connection interrupted. ')+
       Math.floor(100*meter.value/total)+'% saved in this tab.';
   }finally{active=null;button.disabled=false}
 };
}
enableResumableDownload();
const wave=document.querySelector('.wave');
for(const size of [6,11,17,9,23,27,14,8,15,21,19,7,11,5,8,10,23,25,15,9,6,15,20,13,9,5]){
 const bar=document.createElement('i');bar.style.height=size+'px';wave.append(bar);
}
const forwarded=location.pathname==='/download'||location.pathname==='/download/';
const shareURL=location.origin+(forwarded?'/download':'/');
if(forwarded){
 for(const link of document.querySelectorAll('a[href="https://devchat-oliver.vercel.app/"]'))link.href='/';
}
const qr=qrcode(0,'M');
qr.addData(shareURL);qr.make();
const n=qr.getModuleCount(),canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
canvas.width=canvas.height=(n+8)*6;
canvas.style.width=canvas.style.height=(n+8)*3+'px';
ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
ctx.fillStyle='#09111d';
for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))ctx.fillRect((x+4)*6,(y+4)*6,6,6);
document.querySelector('.scan').hidden=false;
const share=document.getElementById('shareApp');
const shareLabel=share.querySelector('span');
shareLabel.textContent=navigator.share?'Share DevChat':'Copy download link';
share.onclick=async()=>{
 if(navigator.share){
   try{await navigator.share({title:'DevChat for Android',url:shareURL});return}
   catch(e){if(e.name==='AbortError')return}
 }
 try{
   await navigator.clipboard.writeText(shareURL);
   shareLabel.textContent='Link copied';
   setTimeout(()=>shareLabel.textContent=navigator.share?'Share DevChat':'Copy download link',2400);
 }catch{shareLabel.textContent=shareURL}
};
