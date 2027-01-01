// Shared validation vocabulary for the Worker and the browser.
const languages={'Python':'py','JavaScript':'js','TypeScript':'ts','Java':'java','C':'c','C++':'cpp','C#':'cs','PHP':'php','SQL':'sql','HTML':'html','CSS':'css','Kotlin':'kt','Rust':'rs','Go':'go','Bash':'sh','JSON':'json','Plain text':'txt'};
const stages=['Backlog','To Do','In Progress','In Review','Completed'];
const cardStates={
 code:['Open','Resolved'],task:stages,bug:['Open','Investigating','Resolved'],
 feature:['Proposed','Approved','Declined','In Progress','Implemented'],
 question:['Open','Resolved'],poll:['Voting'],repository:['Discuss'],invitation:['Pending','Accepted','Declined'],announcement:['Published']
};
const cardNames={task:'Task',bug:'Bug report',feature:'Feature request',question:'Technical question',poll:'Poll',repository:'GitHub repository',invitation:'Project invitation',announcement:'Announcement',code:'Code snippet'};
const availability=['Available','Coding','Debugging','Studying','Busy','In a meeting','Open to collaboration','Away','Offline'];
const reactions=['👍','❤️','🎉','😄','👀','🚀','👎'];
const profileFields={languages:140,interests:160,organization:80,github:200,portfolio:240,availability:30};
const projectFields={description:500,technologies:160,repository:240,milestone:140,skills:160};

// Shared rules for the browser, Android inbox and server notifications.
function wantsAlert(preferences, group, handle, body){
 if(preferences.dnd||preferences.silent||preferences[group?'muteGroups':'muteDirect'])return false;
 return !group||!preferences.mentionsOnly||
   (String(body||'').toLowerCase().match(/@[a-z0-9_]+/g)||[]).includes('@'+handle);
}
