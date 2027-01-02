// Pure helpers shared by the dashboard and automated tests.
export function summarizeChats(rows,isOnline,ownHandle){
 const peers=rows.filter(p=>p.handle!==ownHandle);
 return {unread:peers.filter(p=>Number(p.unread)>0).length,groups:peers.filter(p=>!!p.group).length,online:peers.filter(p=>!p.group&&isOnline(p)).length};
}
export function filterDashboardChats(rows,filter,query,display,isOnline,ownHandle){
 const needle=query.trim().toLowerCase();
 return rows.filter(p=>{
   if(filter==='unread'&&(p.handle===ownHandle||!(Number(p.unread)>0)))return false;
   if(filter==='groups'&&!p.group)return false;
   if(filter==='online'&&(p.handle===ownHandle||p.group||!isOnline(p)))return false;
   return [display(p),p.handle,p.details?.username,p.attachment_name,p.body].some(s=>typeof s==='string'&&s.toLowerCase().includes(needle));
 });
}
