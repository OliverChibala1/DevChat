// Media remains private. Keep previews and download object URLs out of offline storage.
const dataSaver=()=>options.lowData??navigator.connection?.saveData??false;
function mediaPreview(img,src,holder){
 img.loading='lazy';img.decoding='async';
 if(options.autoPhotos??!dataSaver()){img.src=src;holder.append(img);return}
 const load=btn('Load photo',()=>{img.src=src;load.replaceWith(img)},'chip loadPhoto');
 holder.append(load);
}
let previewUrl='';
async function prepareFile(original){
 const peer=selected?.handle,epoch=authEpoch;
 if(!peer||!original)return;
 let file=original;
 const quality=options.quality||'Balanced',economy=quality==='Data saver'||dataSaver();
 const target=economy?Math.min(MAX_FILE_BYTES,160*1024):features.partBytes&&file.size<=MAX_FILE_BYTES?MAX_FILE_BYTES:Math.min(MAX_FILE_BYTES,quality==='High'?MAX_FILE_BYTES:420*1024);
 if(/^image\/(png|jpe?g|webp)$/.test(file.type)&&file.size>target){
   if(file.size>20*1024*1024)return toast('Choose a photo under 20 MB.');
   const src=URL.createObjectURL(file),image=new Image();
   try{
     image.src=src;await image.decode();
     const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
     for(const width of economy?[1080,800,600,420]:[1920,1440,1080,800,520]){
       const scale=Math.min(1,width/Math.max(image.width,image.height));
       canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
       ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
       const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',economy?.7:quality==='High'?.91:.83));
       if(blob&&blob.size<=target&&blob.size<file.size){
         file=new File([blob],original.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'});break;
       }
     }
   }catch{return toast('Unable to prepare this photo.')}
   finally{URL.revokeObjectURL(src)}
 }
 if(selected?.handle!==peer||epoch!==authEpoch||fileSending||$('fileDialog').open)return;
 previewFile(file);
 if($('fileDialog').open&&/^image\/(png|jpeg|gif|webp)$/.test(file.type)){
   const img=el('img','sendPreview');img.alt='Photo preview';previewUrl=URL.createObjectURL(file);
   img.src=previewUrl;$('fileTarget').after(img);
   if(original!==file)text('fileSize',sizeText(file.size)+' · Optimized for sending');
 }
}
$('fileDialog').addEventListener('close',()=>{
 if(previewUrl)URL.revokeObjectURL(previewUrl);
 previewUrl='';document.querySelector('.sendPreview')?.remove();
});
const ongoingMedia=new Set();
async function transfer(url,file,progress){
 const part=features.partBytes,epoch=authEpoch;
 if(!file||!part||file.size<=part)return transferPart(url,file,progress);
 const suffix='&total='+file.size+'&part=';
 const report=(start,count)=>n=>progress(n.endsWith('%')?Math.floor(100*(start+count*parseInt(n)/100)/file.size)+'%':n);
 const first=await transferPart(url+suffix+'first',file.slice(0,part,file.type),report(0,part));
 if(epoch!==authEpoch)throw Error('Session changed.');
 if(first.ok&&first.id)return first;
 if(!first.ticket)throw Error('Upload interrupted. Please retry.');
 return transferPart(url+suffix+'last&ticket='+encodeURIComponent(first.ticket),file.slice(part,file.size,file.type),report(part,file.size-part));
}
function transferPart(url,file,progress){
 return new Promise((resolve,reject)=>{
   const xhr=new XMLHttpRequest();xhr.open(file?'POST':'GET',url);
   xhr.timeout=120000;xhr.responseType=file?'json':'blob';
   const fail=()=>reject(Error('Transfer interrupted. Check your connection and retry.'));
   xhr.onerror=xhr.ontimeout=xhr.onabort=fail;
   xhr.onloadend=()=>ongoingMedia.delete(xhr);
   xhr.onload=()=>{
     if(xhr.status!==200||!xhr.response){reject(Error(xhr.response?.error||'Transfer failed. Please retry.'));return}
     resolve(xhr.response);
   };
   (file?xhr.upload:xhr).onprogress=e=>progress(e.lengthComputable?Math.min(100,Math.round(e.loaded*100/e.total))+'%':sizeText(e.loaded));
   if(file)xhr.setRequestHeader('Content-Type',file.type||'application/octet-stream');
   ongoingMedia.add(xhr);xhr.send(file||null);
 });
}
function browserDownload(anchor){
 if(androidBuild)return;
 const epoch=authEpoch;
 anchor.onclick=async e=>{
   if(e.ctrlKey||e.metaKey||e.shiftKey)return;
   e.preventDefault();if(anchor.ariaBusy==='true'||epoch!==authEpoch)return;
   const size=anchor.nextElementSibling,original=size.textContent;
   anchor.ariaBusy='true';
   try{
     const file=await transfer(anchor.href,null,n=>size.textContent='Downloading · '+n);
     if(epoch!==authEpoch)return;
     const link=el('a');link.href=URL.createObjectURL(file);link.download=anchor.download;
     document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
     size.textContent=original;
   }catch{size.textContent='Download interrupted · Tap to retry'}
   finally{anchor.ariaBusy='false'}
 };
}
function dataSettings(){
 const d=sheet('Storage & data'),account=me.account_id;
 const low=field(d,'Low-data mode','lowData','checkbox',dataSaver());
 const auto=field(d,'Load shared photos automatically','autoPhotos','checkbox',options.autoPhotos??!dataSaver());
 const quality=field(d,'Photo quality','quality',['Data saver','Balanced','High'],options.quality||'Balanced');
 function save(){
   if(account!==me?.account_id)return;
   Object.assign(options,{lowData:low.checked,autoPhotos:auto.checked,quality:quality.value});saveOptions();
 }
 low.onchange=()=>{if(low.checked)auto.checked=false;save()};
 auto.onchange=quality.onchange=save;
 d.append(el('p','small','Low-data mode reduces background checks and photo size. Files and voice notes load on request.'+(features.partBytes?' With low-data mode off, photos up to 5 MB keep their original quality.':'')));
 const summary=el('article','tile'),quota=el('p','small','Checking your media allowance…');
 d.append(summary,quota);
 summary.append(el('strong','','On this device'),el('span','small',queueRows.length+' pending messages'));
 navigator.storage?.estimate?.().then(r=>{
   if(Number.isFinite(r.usage))summary.append(el('span','small','Site storage estimate · '+sizeText(r.usage)));
 }).catch(()=>{});
 openQueueDb().then(db=>idbRequest(db.transaction('vaults').objectStore('vaults').get(account))).then(v=>{
   summary.append(el('span','small',v?'Encrypted history record · '+sizeText(new Blob([JSON.stringify(v)]).size):'No local history vault'));
 }).catch(()=>{});
 summary.append(el('span','small','Files saved to Downloads are managed by your device. Private media is not kept in the app cache.'));
 api('media-usage').then(v=>{
   if(!d.open||account!==me?.account_id)return;
   if(v.large){
     quota.textContent='Large files · '+sizeText(v.large.used)+' of '+sizeText(v.large.limit)+(v.large.nearCapacity?' · Shared storage nearly full.':v.large.used>=v.large.limit*.85?' · Your storage is nearly full.':'');
     d.append(el('p','small','Small files · '+sizeText(v.used)+' of '+sizeText(v.limit)+(v.nearCapacity?' · Shared storage nearly full.':'')));
     return;
   }
   quota.textContent=v.managed?'Cloud media since 3.4 · '+sizeText(v.used)+' of '+sizeText(v.limit)+
     (v.nearCapacity?' · Shared storage nearly full.':v.used>=v.limit*.85?' · Your storage is nearly full.':''):'Cloud media usage is unavailable.';
 }).catch(()=>quota.textContent='Cloud usage unavailable. Reconnect or update the server.');
}
