// MediaRecorder WebM can have no finite duration in the container header.
// Decode authenticated bytes on demand. The decoded sample count drives both
// the waveform and playback clock, independent of the sender's wall timer.
let audioEngine,currentPlayer,press;
function voicePlayer(url,elapsed){
 const box=el('div','voicePlayer'),wave=el('canvas'),seek=el('input'),clock=el('span','small'),error=el('small','error');
 let buffer,source,offset=0,started=0,rate=1,frame=0,busy=false;
 const play=btn('▶',toggle,'playNote'),speed=btn('1×',()=>{
   const running=!!source;pause();rate=rate===1?1.5:rate===1.5?2:1;speed.textContent=rate+'×';if(running)start();
 },'speed');
 play.ariaLabel='Play voice note';speed.ariaLabel='Playback speed';
 wave.width=460;wave.height=74;wave.ariaLabel='Audio waveform';
 seek.type='range';seek.min=0;seek.max=1000;seek.value=0;seek.disabled=true;seek.ariaLabel='Seek voice note';
 const track=el('div','wave');track.append(wave,seek);
 box.append(play,track,speed,clock,error);
 function position(){return source?Math.min(buffer.duration,offset+(audioEngine.currentTime-started)*rate):offset}
 function paint(){
   const t=position(),duration=buffer?.duration||elapsed/1000;
   clock.textContent=durationText(t*1000,true)+' / '+durationText(duration*1000);
   seek.value=duration?1000*t/duration:0;
   if(source){
     if(!box.isConnected){pause();return}
     frame=requestAnimationFrame(paint);
   }
 }
 function pause(){
   if(!source)return;offset=position();source.onended=null;source.stop();source.disconnect();source=null;
   cancelAnimationFrame(frame);play.textContent='▶';play.ariaLabel='Play voice note';paint();
 }
 function start(){
   currentPlayer?.();currentPlayer=pause;
   if(offset>=buffer.duration)offset=0;
   source=audioEngine.createBufferSource();source.buffer=buffer;source.playbackRate.value=rate;source.connect(audioEngine.destination);
   source.onended=()=>{pause();offset=0;paint()};
   started=audioEngine.currentTime;source.start(0,offset);
   play.textContent='Ⅱ';play.ariaLabel='Pause voice note';paint();
 }
 function draw(){
   const samples=buffer.getChannelData(0),ctx=wave.getContext('2d');
   ctx.fillStyle=getComputedStyle(box).color;
   for(let i=0;i<58;i++){
     let peak=0;
     for(let j=Math.floor(samples.length*i/58);j<samples.length*(i+1)/58;j++)peak=Math.max(peak,Math.abs(samples[j]));
     const h=Math.max(3,Math.min(72,peak*100));ctx.fillRect(i*8,37-h/2,5,h);
   }
 }
 async function toggle(){
   if(busy)return;if(source)return pause();busy=true;error.textContent='';play.textContent='…';
   try{
     audioEngine??=new (window.AudioContext||window.webkitAudioContext)();
     await audioEngine.resume();
     if(!buffer){
       const res=await fetch(url,{cache:'no-store',credentials:'same-origin'});
       if(!res.ok)throw Error();
       buffer=await audioEngine.decodeAudioData(await res.arrayBuffer());
       draw();seek.disabled=false;
     }
     if(box.isConnected)start();
   }catch{error.textContent='Unable to play. Check your connection or audio format.';play.textContent='↻';play.ariaLabel='Retry voice note'}
   finally{busy=false}
 }
 seek.oninput=()=>{const running=!!source,fraction=Number(seek.value)/1000;pause();offset=buffer.duration*fraction;if(running)start();else paint()};
 paint();return box;
}
function previewAudio(s){
 $('previewPlayer').replaceChildren(voicePlayer(s.url,s.elapsed));
 if(offlineEnabled)storeAudioDraft(s).catch(()=>toast('Voice draft is only available until you close this page.'));
}
async function storeAudioDraft(s){
 const account=me.account_id,db=await openQueueDb(),key=await queueKey(db,account);
 const iv=crypto.getRandomValues(new Uint8Array(12)),aad=new TextEncoder().encode(account+':audio');
 const meta=JSON.stringify({peer:s.peer,type:s.blob.type,clientId:s.clientId,elapsed:s.elapsed,context:replyContext})+'\n';
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},key,await new Blob([meta,s.blob]).arrayBuffer());
 if(voiceSession===s)await idbWrite(db,'keys',t=>t.put({account:account+':audio',iv,cipher}));
}
async function removeAudioDraft(account){
 if(!account)return;
 const db=await openQueueDb();await idbWrite(db,'keys',t=>t.delete(account+':audio'));
}
async function restoreAudio(){
 if(!offlineEnabled||voiceSession)return;
 const account=me.account_id,db=await openQueueDb(),r=await idbRequest(db.transaction('keys').objectStore('keys').get(account+':audio'));
 if(!r)return;
 const key=await queueKey(db,account,false);
 const bytes=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:r.iv,additionalData:new TextEncoder().encode(account+':audio')},key,r.cipher));
 const i=bytes.indexOf(10),s=JSON.parse(new TextDecoder().decode(bytes.slice(0,i)));
 if(me?.account_id!==account||voiceSession||selected?.handle!==s.peer||unavailable)return;
 s.blob=new Blob([bytes.slice(i+1)],{type:s.type});s.url=URL.createObjectURL(s.blob);s.phase='review';
 voiceSession=s;setContext(s.context);previewAudio(s);renderVoice();
}
function meter(s){
 text('pauseVoice','Pause');
 try{
   const ac=s.meter=new AudioContext(),an=ac.createAnalyser(),canvas=$('micLevel'),ctx=canvas.getContext('2d');
   ac.createMediaStreamSource(s.stream).connect(an);an.fftSize=256;
   const samples=new Uint8Array(an.fftSize);
   function draw(){
     if(voiceSession!==s||s.phase!=='recording')return;
     ctx.clearRect(0,0,96,32);an.getByteTimeDomainData(samples);ctx.strokeStyle='#14b8a6';ctx.beginPath();
     samples.forEach((v,i)=>ctx.lineTo(i*96/256,s.paused?16:v-112));ctx.stroke();requestAnimationFrame(draw);
   }
   draw();
 }catch{show('micLevel',false)}
}
$('pauseVoice').onclick=()=>{
 const s=voiceSession;if(s?.phase!=='recording')return;
 if(s.paused){s.recorder.resume();s.started=performance.now()-s.elapsed}
 else{s.recorder.pause();s.elapsed=Math.round(performance.now()-s.started)}
 s.paused=!s.paused;text('pauseVoice',s.paused?'Resume':'Pause');text('recordLabel',s.paused?'Paused':'Recording voice note');
};
$('micBtn').onpointerdown=e=>{
 if(e.button!==0)return;
 press={x:e.clientX,y:e.clientY};press.timer=setTimeout(()=>{press.held=true;recordVoice()},320);
};
document.addEventListener('pointerup',e=>{
 if(!press)return;const p=press;clearTimeout(p.timer);press=null;
 if(!p.held)return;
 if(e.clientX<p.x-55)discardVoice();
 else if(e.clientY<p.y-55)text('recordHint','Locked · Tap stop to finish');
 else if(voiceSession?.phase==='recording')stopRecording();
 else if(voiceSession?.phase==='requesting')discardVoice();
});
document.addEventListener('pointercancel',()=>{clearTimeout(press?.timer);press=null});
window.addEventListener('beforeunload',e=>{if(voiceSession||dirtyProfile&&$('settingsDialog').open){e.preventDefault();e.returnValue=true}});
window.visualViewport?.addEventListener('resize',()=>{
 const box=$('messages'),bottom=box.scrollHeight-box.scrollTop-box.clientHeight<90;
 $('app').style.height=visualViewport.height+'px';if(bottom)box.scrollTop=box.scrollHeight;
});
init();
