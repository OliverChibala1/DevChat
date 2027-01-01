
// Packaged Android client. Native calls are limited to the trusted main frame.
(()=>{
 const bridge=window.DevChatDevice;
 const post=(type,value='',extra={})=>bridge?.postMessage(JSON.stringify({type,value,...extra}));
 let notifications=false,pendingText='',emojiPeer='',lastInbox=null,shareOpen=false,photoUrl='';
 const retry=btn('Retry connection',async()=>{
   if(me){await refreshChats();await refreshThread();return}
   await init();
 },'textBtn retryLink');
 $('authError').after(retry);
 const connectionButton=btn('Offline · Retry',async()=>{await refreshChats();await refreshThread()},'reconnect');
 $('app').before(connectionButton);
 function network(){
   const offline=!navigator.onLine;
   retry.hidden=!!me||!(offline||$('authError').textContent.startsWith('You are offline')||$('authError').textContent.startsWith('Could not reach'));
   connectionButton.hidden=!me||!offline;
 }
 window.addEventListener('offline',network);
 window.addEventListener('online',network);
 new MutationObserver(network).observe($('authError'),{childList:true,subtree:true});
 network();

 function alertStatus(){
   text('pushStatus',!bridge?'Update Android System WebView to enable alerts.':
     notifications?'Android checks periodically. Alerts may be delayed.':'Periodic background checks on this phone.');
   text('togglePush',notifications?'Disable':'Enable');
   $('togglePush').disabled=!bridge;show('testPush',notifications&&!!bridge);
 }
 function offerShare(){
   if(!pendingText||!me||shareOpen||document.hidden||document.querySelector('dialog[open]')||voiceSession||editing||!lastInbox)return;
   shareOpen=true;
   const value=pendingText;
   pendingText='';
   const d=sheet('Share to DevChat'),list=el('div','shareTargets');
   d.append(el('p','shareSnippet',value));
   const q=field(d,'Choose a conversation','chat','search');
   d.append(list);
   const render=()=>{
     list.replaceChildren();
     for(const p of [me,...chats.filter(c=>c.handle!==me.handle)]){
       if(!display(p).toLowerCase().includes(q.value.toLowerCase()))continue;
       const row=btn('',async()=>{
         const epoch=authEpoch;
         d.close();
         await openThread(p);
         if(epoch!==authEpoch||selected?.handle!==p.handle||blocked||unavailable)return;
         const input=$('messageInput'),draft=input.value;
         if(draft.length+value.length+(draft?1:0)>4000){
           toast('This draft is full. Finish it before sharing.');return;
         }
         input.setSelectionRange(draft.length,draft.length);
         insertText((draft?'\n':'')+value);
       },'menuItem shareTo');
       const av=el('div','avatar mini');avatar(av,p);row.append(av,el('span','',display(p)));list.append(row);
     }
     if(!list.children.length)list.append(el('p','small','No matching conversations.'));
   };
   q.oninput=render;render();
   d.addEventListener('close',()=>{shareOpen=false});
 }
 document.addEventListener('visibilitychange',offerShare);
 document.addEventListener('close',()=>setTimeout(offerShare,200),true);

 function inbox(){
   lastInbox=true;offerShare();network();
 }

 // Keep photos within the backend limit without cropping screenshots to squares.
 async function photo(original){
   const peer=selected.handle, epoch=authEpoch;
   let file=original;
   if(file.size>MAX_FILE_BYTES && /^image\/(png|jpe?g|webp)$/.test(file.type)){
     if(file.size>20*1024*1024){toast('Choose a photo under 20 MB.');return}
     const src=URL.createObjectURL(file),image=new Image();
     try{
       image.src=src;await image.decode();
       const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
       for(const width of [1920,1440,1080,800,520]){
         const scale=Math.min(1,width/Math.max(image.width,image.height));
         canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
         ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
         ctx.drawImage(image,0,0,canvas.width,canvas.height);
         const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.82));
         if(blob&&blob.size<=MAX_FILE_BYTES){
           file=new File([blob],original.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'});break;
         }
       }
     }catch{toast('Unable to prepare this photo.');return}
     finally{URL.revokeObjectURL(src)}
   }
   if(selected?.handle!==peer||epoch!==authEpoch||fileSending||$('fileDialog').open)return;
   previewFile(file);
   if($('fileDialog').open && /^image\/(png|jpeg|gif|webp)$/.test(file.type)){
     const img=el('img','sendPreview');img.alt='Photo preview';photoUrl=URL.createObjectURL(file);
     img.src=photoUrl;$('fileTarget').after(img);
     if(original!==file)text('fileSize',sizeText(file.size)+' · Optimized for sending');
   }
 }
 $('fileDialog').addEventListener('close',()=>{
   if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl='';document.querySelector('.sendPreview')?.remove();
 });

 function media(){
   const d=sheet('Shared media','wide'),list=el('div'),peer=selected.handle;
   let mode='Photos';
   const tabs=actions(...['Photos','Files','Voice'].map(t=>btn(t,()=>{mode=t;render()},'chip')));
   d.append(tabs,list);
   function render(){
     if(!d.open||selected?.handle!==peer)return;
     for(const n of tabs.children)n.classList.toggle('active',n.textContent===mode);
     list.className=mode==='Photos'?'mediaGrid':'mediaRows';list.replaceChildren();
     for(const m of threadRows.slice().reverse()){
       if(isMarked(m,'hidden')||m.id<=prefs(peer).cleared)continue;
       const image=m.kind==='file'&&m.attachment_mime?.startsWith('image/');
       if((image?'Photos':m.kind==='file'?'Files':m.kind==='voice'?'Voice':'')!==mode)continue;
       const url='/api/attachment/'+(selected.group?'group/':'direct/')+m.id;
       if(image){
         const item=btn('',()=>{
           const view=sheet(m.attachment_name||'Photo','wide'),img=el('img','attachmentPhoto');
           img.src=url+'?preview=1';img.alt=m.attachment_name||'Photo';view.append(img);
           if(bridge)view.append(btn('Save to phone',()=>post('save',url,{name:m.attachment_name})));
         },'mediaPhoto');
         const img=el('img');img.loading='lazy';img.src=url+'?preview=1';img.alt=m.attachment_name||'Photo';item.append(img);list.append(item);
       }else{
         const row=btn(m.kind==='file'?m.attachment_name:'Voice note · '+durationText(m.audio_duration_ms),()=>{
           d.close();
           jumpMessage(m.id);
         },'menuItem');
         row.append(el('small','',dateLabel(m.created_at)));list.append(row);
         if(m.kind==='file'&&bridge)list.append(btn('Save to phone',()=>post('save',url,{name:m.attachment_name}),'textBtn'));
       }
     }
     if(!list.children.length)list.append(el('p','small','Nothing here yet.'));
     if(hasMore)list.append(btn('Load earlier messages',async()=>{await older();render()}));
   }
   render();
 }

 window.devchatAndroid={connected:!!bridge,inbox,photo,media,alertStatus,
   session(){lastInbox=null;post('session',me.account_id);network()},
   logout(){lastInbox=null;pendingText='';notifications=false;post('logout');document.querySelector('.newMessage')?.remove();connectionButton.hidden=true},
   share:value=>post('share',value)
 };
 if(!bridge)return;
 bridge.onmessage=event=>{
   const {type,value}=JSON.parse(event.data);
   if(type==='incoming'){pendingText=value;offerShare()}
   if(type==='alerts'){notifications=value==='on';alertStatus()}
   if(type==='emoji'&&emojiPeer===selected?.handle&&!voiceSession&&!blocked&&!unavailable)insertText(value);
 };
 $('emoji').onclick=()=>{emojiPeer=selected?.handle;post('emoji')};
 $('togglePush').onclick=()=>post('alerts');
 $('testPush').onclick=()=>post('testAlerts');
 const browserAlerts=btn('Faster alerts with browser push',()=>{
   const d=sheet('Browser notifications');
   d.append(el('p','small','Sign in to DevChat in your phone’s browser. Go to Profile → Notifications & storage and tap Enable.'),
     el('p','small','Alerts open in the browser. Turn off periodic checks in the app if you receive two alerts.'),
     btn('Open DevChat in browser',()=>{d.close();post('browserAlerts')},'primary action'));
 },'textBtn');
 $('testPush').after(browserAlerts);
 document.addEventListener('click',e=>{
   const link=e.target.closest('a.attachmentLink');
   if(link){e.preventDefault();post('save',link.pathname,{name:link.download})}
 });
 post('ready');
})();
