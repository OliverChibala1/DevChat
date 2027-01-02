// A quotation stores only a conversation-local ID and optional line range.
function referenceData(){return replyContext?{reply:replyContext.id,...replyContext.start?{start:replyContext.start,end:replyContext.end}:{}}:{}}
function lineLabel(ref){return ref?.start?' · L'+ref.start+(ref.end>ref.start?'–'+ref.end:''):''}
function summaryOf(id){
 const m=threadRows.find(m=>m.id===id);return m?(m.info.title||m.body).slice(0,90):'Message #'+id;
}
function setContext(ref){
 replyContext=ref;const box=$('contextBar');box.replaceChildren();show('contextBar',!!ref||!!editing);
 if(ref||editing)box.append(el('strong','',editing?'Editing message':'Replying to '+summaryOf(ref.id)+lineLabel(ref)),btn('Cancel',()=>{if(editing){editing=null;$('messageInput').value=drafts.get(selected.handle)?.body||''}setContext(null);resizeComposer();saveDraft()},'textBtn'));
}
function replyTo(m,start,end){
 if(unavailable||blocked)return toast('You cannot post in this conversation.');
 if(editing||voiceSession)return toast('Finish the current message first.');
 setContext({id:m.id,start,end});$('messageInput').focus();saveDraft();
}
function quote(m){return btn('↳ '+summaryOf(m.reply)+lineLabel(m.info),()=>jumpMessage(m.reply,m.info),'quote')}
async function jumpMessage(id,ref){
 const seq=threadSeq;
 while(threadRows.length&&threadRows[0].id>id&&hasMore){
   const first=threadRows[0];await older();if(seq!==threadSeq||threadRows[0]===first)break;
 }
 const node=$('messages').querySelector('[data-mid="'+id+'"]');
 if(!node)return toast('Message unavailable.');
 node.scrollIntoView({block:'center'});node.classList.add('flash');setTimeout(()=>node.classList.remove('flash'),1800);
 if(ref?.start)viewCode(threadRows.find(m=>m.id===id),ref);
}
function receipt(m){return !m.outgoing||selected.handle===me.handle?'':m.id<=receipts.seen?'Read':m.id<=receipts.delivered?'Delivered':'Sent'}
function isMarked(m,k){return prefs(selected.handle)[k].includes(m.id)}
function mark(m,k){
 const f=prefs(selected.handle);if(isMarked(m,k))f[k]=f[k].filter(x=>x!==m.id);else f[k].push(m.id);
 saveOptions();renderMessages();cacheVault(true);
}
async function change(m,action,value){
 const key=selected.handle;
 await api('message',{peer:key,action,id:m.id,value});
 if(selected?.handle===key)await refreshThread();
}
async function editMessage(body){
 const m=editing;if(sendBusy)return;sendBusy=true;
 try{await change(m,'edit',body);if(m===editing){editing=null;setContext(null);$('messageInput').value=drafts.get(selected.handle)?.body||'';resizeComposer()}}
 catch(e){toast(e.message)}finally{sendBusy=false;updateComposer()}
}
function messageTools(box,m){
 const footer=el('div','messageFooter');
 const counts=new Map();
 for(const f of m.flags)if(f.emoji)counts.set(f.emoji,(counts.get(f.emoji)||0)+1);
 for(const [emoji,count] of counts)box.append(btn(emoji+' '+count,()=>react(m,emoji),'chip'));
 const status=receipt(m);
 footer.append(el('span','msgTime',[m.pinned?'Pinned':'',isMarked(m,'stars')?'★':'',m.edited?'Edited':'',time(m.created_at),androidBuild?'':status].filter(Boolean).join(' · ')));
 if(androidBuild&&status){
   const ticks=el('span','ticks '+status.toLowerCase(),status==='Sent'?'✓':'✓✓');
   ticks.setAttribute('aria-label',status);ticks.title=status;footer.append(ticks);
 }
 const more=btn('•••',()=>messageMenu(m),'more');more.ariaLabel='Message options';footer.append(more);box.append(footer);
 gesture(box,()=>messageMenu(m),()=>replyTo(m));
}
const react=(m,emoji)=>change(m,'react',m.flags.some(f=>f.who===me.handle&&f.emoji===emoji)?'':emoji);
function messageMenu(m){
 const available=m.kind!=='deleted',entries=[
   ['Reply',available&&(()=>replyTo(m))],['Discussion',available&&(()=>discussion(m))],
   ['Copy',()=>copy(m.body,'Copied.')],['Share via Android',window.devchatAndroid?.connected&&['text','code'].includes(m.kind)&&(()=>window.devchatAndroid.share(m.body))],['Forward', ['text','code'].includes(m.kind)&&(()=>forward([m]))],
   ['Edit',m.outgoing&&m.kind==='text'&&(()=>{editing=m;setContext(null);$('messageInput').value=m.body;resizeComposer();$('messageInput').focus()})],
   [isMarked(m,'stars')?'Unstar':'Star',()=>mark(m,'stars')],[m.pinned?'Unpin':'Pin',available&&(()=>change(m,'pin',!m.pinned))],
   ['Select messages',()=>selectMessages(m)],['Message info',()=>{const d=sheet('Message info');d.append(el('p','','@'+m.author+' · '+new Date(m.created_at).toLocaleString()+' '+receipt(m)));for(const f of m.flags)if(f.emoji)d.append(el('p','',f.emoji+' @'+f.who))}],
   ['Delete for me',()=>mark(m,'hidden')],['Delete for everyone',available&&m.outgoing&&Date.now()-m.created_at<900000&&(()=>confirm('Delete for all members?')&&change(m,'delete'))],
   ['Report message',!m.outgoing&&(()=>openReport(selected.handle,m.id))]
 ];
 const d=menu('Message',entries);
 if(available)d.children[0].after(actions(...reactions.map(r=>btn(r,()=>{d.close();return react(m,r)},'chip'))));
}
function selectMessages(m){
 const d=sheet('Select messages');multi.clear();multi.add(m.id);
 const rows=threadRows.filter(x=>!isMarked(x,'hidden')&&x.id>prefs(selected.handle).cleared);
 for(const x of rows)field(d,summaryOf(x.id),String(x.id),'checkbox',m===x).onchange=e=>e.target.checked?multi.add(x.id):multi.delete(x.id);
 const chosen=()=>rows.filter(x=>multi.has(x.id));
 d.append(actions(btn('Copy',()=>copy(chosen().map(x=>x.body).join('\n'),'Copied.')),btn('Forward text & code',()=>{const list=chosen().filter(x=>['text','code'].includes(x.kind));if(list.length){d.close();forward(list)}else feedback('Select text or code.')}),btn('Hide',()=>{for(const x of chosen())mark(x,'hidden');d.close()})));
}
function forward(rows){
 const d=sheet('Forward to');
 for(const p of [...chats.filter(c=>c.handle!==me.handle),me]){
   const payloads=rows.map(m=>({peer:p.handle,kind:m.kind,body:m.body,info:{title:m.info.title,language:m.info.language},client_id:crypto.randomUUID()}));
   d.append(btn(display(p),async()=>{for(const b of payloads)await api('send',b);d.close();toast('Forwarded.');refreshThread();refreshChats()},'menuItem'));
 }
}
$('searchThread').onclick=()=>{
 const d=sheet('Search conversation'),q=field(d,'Search loaded messages','q','search'),list=el('div');let mode='All';
 const render=()=>{
   list.replaceChildren();
   for(const m of threadRows.slice().reverse()){
     if(isMarked(m,'hidden')||m.id<=prefs(selected.handle).cleared||mode==='Starred'&&!isMarked(m,'stars')||mode==='Pinned'&&!m.pinned||!(m.body+' '+(m.info.title||'')).toLowerCase().includes(q.value.toLowerCase()))continue;
     list.append(btn('@'+m.author+' · '+summaryOf(m.id),()=>{d.close();jumpMessage(m.id)},'menuItem'));
   }
   if(hasMore)list.append(btn('Load earlier messages',async()=>{await older();render()}));
   if(!list.children.length)list.append(el('p','small','No results.'));
 };
 if(window.devchatAndroid)d.append(btn('Photos, files & voice notes',()=>{d.close();window.devchatAndroid.media()},'secondary'));
 d.append(actions(...['All','Starred','Pinned'].map(k=>btn(k,()=>{mode=k;render()},'chip'))),list);q.oninput=render;render();q.focus();
};
function insertText(value){
 const n=$('messageInput');n.setRangeText(value,n.selectionStart,n.selectionEnd,'end');n.focus();n.dispatchEvent(new Event('input'));
}
$('emoji').onclick=()=>{
 const d=sheet('Emoji');d.append(actions(...[...reactions,'🙂','😂','🔥','✅','🤔','💻','🐛','🙏','✨','💡'].map(r=>btn(r,()=>{d.close();insertText(r)},'chip'))));
};
function pickFile(type,capture=false){
 const n=$('fileInput');n.accept=type;if(capture)n.setAttribute('capture','environment');else n.removeAttribute('capture');n.click();
}
$('attachBtn').onclick=()=>menu('Share',[
 ['Camera',()=>pickFile('image/*',true)],['Gallery',()=>pickFile('image/*')],['Document',()=>pickFile('')],
 ['Developer profile',()=>insertText(location.origin+'/?profile='+me.handle)],
 ['Mention teammate',selected.group&&(()=>menu('Mention',selected.members.map(p=>['@'+p.handle,()=>insertText('@'+p.handle+' ')])))],
 ...Object.entries(cardNames).filter(([k])=>k==='announcement'?selected.admin:k!=='invitation'||!selected.group&&selected.handle!==me.handle).map(([k,label])=>[label,()=>composeCard(k)])
]);
$('codeBtn').onclick=()=>composeCard('code');
function composeCard(kind,parent=null,start,end,revision=false){
 if(unavailable||blocked)return toast('You cannot post in this conversation.');
 const peer=selected.handle,ref=parent?{reply:parent.id,start,end}:referenceData(),client_id=crypto.randomUUID();
 const d=sheet(revision?'Propose revision':cardNames[kind],kind==='code'?'wide':'');
 if(ref.reply)d.append(el('p','small',summaryOf(ref.reply)+lineLabel(ref)));
 const form=el('form');d.append(form);
 const add=(label,key,t='',v='',max=160)=>field(form,label,key,t,v,max);
 if(kind==='code'){
   add('Snippet title','title','',parent?.info.title||'',100);
   add('Language','language',Object.keys(languages),parent?.info.language||options.language||'Python');
   const source=add('Source code','source','area',revision?parent.body:'',4000);source.className='source';source.spellcheck=false;source.required=true;
   source.onkeydown=e=>{if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();source.setRangeText('    ',source.selectionStart,source.selectionEnd,'end')}};
 }else if(kind==='invitation'){
   const select=add('Your project','team',[]);
   Promise.all(chats.filter(p=>p.group).map(async p=>{const {peer}=await api('thread?peer='+encodeURIComponent(p.handle));if(peer.is_owner)select.add(new Option(p.name,p.handle))})).then(()=>{if(!select.length)feedback('Create a project first.')}).catch(e=>feedback(e.message));
 }else{
   add(kind==='poll'?'Question':kind==='repository'?'Repository name':'Title','title').required=true;
   if(kind!=='poll')add('Description','description','area','',1000);
   if(kind==='poll'){add('One option per line (2–10)','choices','area','',1010).required=true;add('Closing date (UTC)','due','date')}
   if(kind==='repository')add('GitHub URL','url','url','',240).required=true;
   if(['task','bug','feature'].includes(kind))add('Priority','priority',['Low','Normal','High','Critical'],'Normal');
   if(['task','bug'].includes(kind))add('Assigned developer','assignee',['',...new Set((selected.members||[selected,me]).map(p=>p.handle))]);
   if(kind==='task')add('Due date','due','date');
   if(kind==='bug'){add('Language','language',Object.keys(languages));add('Expected','expected','area','',500);add('Actual','actual','area','',500);add('Steps to reproduce','steps','area','',800)}
   if(['question','repository'].includes(kind))add('Technology tags','tags');
   if(kind==='question')add('Related code','related','area','',1000);
 }
 const send=el('button','primary action',revision?'Send revision':'Share '+cardNames[kind].toLowerCase());form.append(send);
 form.onsubmit=async e=>{
   e.preventDefault();if(send.disabled||selected?.handle!==peer)return;
   const {source,choices,...info}=values(form);if(revision)info.revision=true;
   if(choices)info.options=choices.split('\n').map(v=>v.trim()).filter(Boolean);
   const body=kind==='code'?source:kind==='invitation'?form.elements.team.selectedOptions[0]?.text:info.title;
   if(kind!=='code')delete info.title;
   const message={peer,kind,body,info,client_id,...ref};send.disabled=true;
   try{
     await api('send',message);d.close();setContext(null);saveDraft();await refreshThread(true);refreshChats();
   }catch(error){
     if(kind==='code'&&offlineEnabled&&!error.status){
       try{await enqueueMessage(message);d.close();toast('Code queued on this device.');return}catch{}
     }
     feedback(error.message);
   }finally{send.disabled=false}
 };
}
function tokenize(line,node){
 // Deliberately limited lexer. Tokens are text nodes, including markup.
 const re=/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`|\/\/.*|#.*|-- .*|\b(?:def|let|var|const|fn|func|function|class|struct|package|import|from|use|export|public|private|static|void|int|new|in|for|while|if|else|elif|return|await|async|try|except|catch|throw|true|false|null|None|select|where|join|as|insert|into|update|set|val|fun|mut|impl|echo|do|done|fi|end)\b|\b\d+\b)/gi;
 let i=0;
 for(const m of line.matchAll(re)){
   node.append(document.createTextNode(line.slice(i,m.index)),el('span',/^['"`]/.test(m[0])?'literal':/^(#|\/\/|--)/.test(m[0])?'comment':/^\d/.test(m[0])?'number':'keyword',m[0]));i=m.index+m[0].length;
 }
 node.append(document.createTextNode(line.slice(i)));
}
function sourceLines(m,handler,limit=Infinity){
 const box=el('div','sourceLines');
 m.body.split('\n').slice(0,limit).forEach((line,i)=>{
   const row=handler?btn('',()=>handler(i+1),'sourceLine'):el('div','sourceLine'),code=el('code');
   tokenize(line,code);row.append(el('span','lineNo',i+1),code);box.append(row);
 });return box;
}
async function messageById(id){
 const peer=selected.handle;
 const m=threadRows.find(m=>m.id===id)||(await api('thread?peer='+encodeURIComponent(peer)+'&id='+id)).messages[0];
 if(!m||selected?.handle!==peer)throw Error('Message unavailable.');return m;
}
// Align unchanged lines by longest common subsequence. The fallback keeps
// memory bounded for snippets with thousands of very short lines.
function linePairs(a,b){
 const n=a.length,m=b.length;
 if(n*m>500000)return Array.from({length:Math.max(n,m)},(_,i)=>[i<n?i:null,i<m?i:null]);
 const lengths=Array.from({length:n+1},()=>new Uint16Array(m+1));
 for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)
   lengths[i][j]=a[i]===b[j]?1+lengths[i+1][j+1]:Math.max(lengths[i+1][j],lengths[i][j+1]);
 let i=0,j=0;const pairs=[];
 while(i<n||j<m){
   if(i<n&&j<m&&a[i]===b[j]){pairs.push([i++,j++]);continue}
   const from=i,to=j;
   while((i<n||j<m)&&a[i]!==b[j]){
     if(j===m||i<n&&lengths[i+1][j]>=lengths[i][j+1])i++;else j++;
   }
   for(let k=0;k<Math.max(i-from,j-to);k++)pairs.push([from+k<i?from+k:null,to+k<j?to+k:null]);
 }
 return pairs;
}
async function compare(m){
 const original=await messageById(m.reply);
 if(original.kind!=='code')return;
 const d=sheet('Compare revision','wide'),grid=el('div','compare');
 const before=original.body.split('\n'),after=m.body.split('\n'),pairs=linePairs(before,after);
 const sides=[];
 for(const [label,item,idx] of [['Original',original,0],['Proposed',m,1]]){
   const side=el('div'),lines=sourceLines(item),rows=[...lines.children];side.append(el('h3','',label),lines);grid.append(side);
   lines.replaceChildren();
   for(const pair of pairs){
     const line=rows[pair[idx]]||el('div','sourceLine');
     if(before[pair[0]]!==after[pair[1]])line.classList.add('changed');
     lines.append(line);
   }
   sides.push(lines);
 }
 for(const [i,side] of sides.entries())side.onscroll=()=>{if(sides[1-i].scrollTop!==side.scrollTop)sides[1-i].scrollTop=side.scrollTop};
 d.append(grid);
 if(original.accepted===m.id)d.append(el('strong','','Accepted solution'));
 else if(original.outgoing||selected.admin)d.append(btn('Accept solution',async()=>{await change(original,'accept',m.id);d.close();toast('Solution accepted.')},'primary'));
}
function viewCode(m,ref={}){
 if(m?.kind!=='code')return;
 const d=sheet(m.info.title||'Code review','fullscreen');let start=ref.start,end=ref.end;
 const status=el('strong'),lines=sourceLines(m,i=>{
   if(!start||start!==end){start=end=i}else{end=Math.max(i,start);start=Math.min(i,start)}paint();
 });
 function paint(){
   status.textContent=(m.info.language||'Plain text')+(start?lineLabel({start,end}):' · Select a line, then the end of a range');
   [...lines.children].forEach((n,i)=>n.classList.toggle('selected',i+1>=start&&i+1<=end));
 }
 const leave=fn=>()=>{d.close();fn()};
 const tools=actions(btn('Comment',leave(()=>replyTo(m,start,end)),'primary'),btn('Voice note',leave(()=>{replyTo(m,start,end);recordVoice()})),btn('Assign task',leave(()=>composeCard('task',m,start,end))));
 if(!m.info.revision)tools.append(btn('Revise',leave(()=>composeCard('code',m,start,end,true))));
 tools.append(btn('Discussion',()=>discussion(m)),btn('Clear',()=>{start=end=null;paint()},'textBtn'));
 d.append(status,lines,tools);paint();if(start)lines.children[start-1]?.scrollIntoView({block:'center'});
}
async function discussion(m){
 const d=sheet('Discussion','wide'),key=selected.handle;
 const v=await api('thread?peer='+encodeURIComponent(key)+'&discussion='+m.id);
 if(!d.open||selected?.handle!==key)return;
 d.append(el('strong','',summaryOf(m.id)),btn('Reply',()=>{d.close();replyTo(m)},'primary'));
 for(const r of v.messages.reverse()){
   if(r.id===m.id||isMarked(r,'hidden')||r.id<=prefs(key).cleared)continue;
   const c=el('article','tile');c.append(el('strong','','@'+r.author+lineLabel(r.info)+(m.accepted===r.id?' · Accepted':'')));
   if(r.kind==='voice')c.append(voicePlayer('/api/audio/'+(selected.group?'group/':'')+r.id,r.audio_duration_ms));
   else if(r.info.revision)c.append(btn('Compare revision',()=>compare(r)));
   else c.append(el('p','',r.body));
   if(m.kind==='question'&&r.kind==='text'&&(m.outgoing||selected.admin))c.append(btn('Accept answer',async()=>{await change(m,'accept',r.id);d.close()}));
   d.append(c);
 }
}
function cardView(m){
 const c=el('div','cardView'),i=m.info,k=m.kind,manage=m.outgoing||selected.admin;
 c.append(el('span','eyebrow',(i.revision?'Revision':cardNames[k])+' · '+(m.state||'Open')),el('strong','',k==='code'?i.title||i.language||'Code snippet':m.body));
 const bar=actions();
 if(k==='code'){
   c.append(el('small','', (i.language||'Plain text')+' · '+m.body.split('\n').length+' lines'),sourceLines(m,n=>viewCode(m,{start:n,end:n}),9));
   bar.append(btn('Review',()=>viewCode(m),'primary'),btn('Copy',()=>copy(m.body,'Code copied.')),btn('Share',()=>forward([m])));
   const a=el('a','secondary','Download');a.href='data:text/plain;charset=utf-8,'+encodeURIComponent(m.body);a.download=(i.title||'snippet').replace(/[^\w-]/g,'_')+'.'+(languages[i.language]||'txt');bar.append(a);
   if(i.revision)bar.append(btn('Compare',()=>compare(m)));
 }else{
   for(const key of ['description','technologies','skills','priority','assignee','due','language','expected','actual','steps','related','tags'])if(i[key])c.append(el(key==='related'?'pre':'p','',key==='description'?i[key]:key[0].toUpperCase()+key.slice(1)+' · '+i[key]));
   if(k==='invitation')c.append(el('p','small','Owner · @'+m.author+' · Invitation valid for 7 days'));
   if(k==='repository')c.append(link('Open repository ↗',i.url));
   if(k==='poll')i.options.forEach((option,index)=>{
     const votes=m.flags.filter(f=>f.vote===index);
     const vote=btn((votes.some(f=>f.who===me.handle)?'✓ ':'')+option+' · '+votes.length,()=>change(m,'vote',index));
     vote.disabled=!!i.due&&Date.parse(i.due)+86400000<=Date.now();c.append(vote);
   });
   if(k==='invitation'&&!m.outgoing&&m.state==='Pending')for(const label of ['Accepted','Declined'])bar.append(btn(label==='Accepted'?'Accept':'Decline',()=>change(m,'invitation',label)));
 }
 if(m.accepted)c.append(btn('✓ Accepted solution',()=>jumpMessage(m.accepted),'quote'));
 bar.append(btn('Reply',()=>replyTo(m),'textBtn'),btn('Discuss',()=>discussion(m),'textBtn'));
 if((manage||['task','bug'].includes(k)&&i.assignee===me.handle)&&['bug','task','feature','question','code'].includes(k)){
   if(['question','code'].includes(k))bar.append(btn(m.state==='Resolved'?'Reopen':'Resolve',()=>change(m,'state',m.state==='Resolved'?'Open':'Resolved'),'textBtn'));
   else bar.append(btn('Status',()=>menu('Status',cardStates[k].map(s=>[s,()=>change(m,'state',s)])),'textBtn'));
 }
 c.append(bar);return c;
}
