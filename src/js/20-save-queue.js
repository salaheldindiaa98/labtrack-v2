/* ---------- CourseTrack-inspired performance and reliable saving ---------- */
const DEL=Symbol('pending-field-deletion'),gradeCalcCache=new Map();
const WQ={pending:new Map(),flight:null,timer:0,retryTimer:0,retries:0,state:'idle',message:''};
let renderTimer=0,searchTimer=0,gradeCfgFingerprint='',focusDirty=false;
const PAGE=40;
function noteSave(state,message=''){WQ.state=state;WQ.message=message;paintSaveState()}
function paintSaveState(){
 const count=WQ.pending.size+(WQ.flight?.length||0);
 const name=WQ.state==='saving'?'Saving safely…':WQ.state==='unsaved'?`Unsaved (${count}) · retry`:WQ.state==='saved'?'Saved ✓':'';
 document.querySelectorAll('.lab-save').forEach(x=>{x.className='lab-save '+WQ.state;x.textContent=name;x.title=WQ.message||name});document.querySelectorAll('.lab-retry').forEach(x=>{x.style.display=WQ.state==='unsaved'?'inline-block':'none'});
}
function setPath(o,path,v){const parts=path.split('.');let at=o;for(let i=0;i<parts.length-1;i++){if(!at[parts[i]]||typeof at[parts[i]]!=='object')at[parts[i]]={};at=at[parts[i]]}if(v===DEL)delete at[parts.at(-1)];else at[parts.at(-1)]=v}
function applyPaths(student,fields){if(!student)return;for(const [k,v] of Object.entries(fields))setPath(student,k,v);gradeCalcCache.delete(student._)}
function mergeWQOverlay(){const byId=new Map(S.studs.map(s=>[s._,s]));for(const job of WQ.flight||[])applyPaths(byId.get(job.id),job.fields);for(const job of WQ.pending.values())applyPaths(byId.get(job.id),job.fields)}
function fieldValue(obj,path){
 let v=obj;for(const k of path.split('.')){if(v===null||v===undefined)return undefined;v=v[k]}return v;
}
function sameStoredValue(a,b){return a===b||(a===undefined&&b===null)||(a===null&&b===undefined)}
function queueStudentWrite(id,fields){
 const student=S.studs.find(s=>s._===id);if(!S.user||!student)return;
 /* v43: a locked grading item refuses new scores and edits, whoever asks for them. */
 const shut=Object.keys(fields).filter(p=>p.indexOf('g.')===0&&gradeLockBlocksMe(student.lab,p.slice(2)));
 if(shut.length){for(const p of shut)delete fields[p];alert(gradeLockMessage(student.lab,shut[0].slice(2)));renderSoon();if(!Object.keys(fields).length)return}
 const old=WQ.pending.get(id)||{id,fields:{},base:{}};
 for(const [path,value] of Object.entries(fields)){
  if(!(path in old.base))old.base[path]=fieldValue(student,path);
  old.fields[path]=value;
 }
 WQ.pending.set(id,old);
 applyPaths(student,fields);noteSave('saving');renderSoon();
 clearTimeout(WQ.timer);WQ.timer=setTimeout(flushStudentWrites,240);
}
async function flushStudentWrites(){
 clearTimeout(WQ.timer);WQ.timer=0;clearTimeout(WQ.retryTimer);
 if(WQ.flight||!WQ.pending.size||!db||!S.user)return;
 const jobs=[...WQ.pending.values()];WQ.pending.clear();WQ.flight=jobs;
 noteSave('saving');let done=0;const rejected=[];let lockedOut=[];
 try{
  // A transaction reads the latest student document and verifies ONLY the
  // particular grade/status fields being edited. Different fields may be
  // changed safely by different instructors; same-field edits cannot silently
  // overwrite each other. Groups retain one network round trip per 25 students.
  for(;done<jobs.length;done+=25){
   const group=jobs.slice(done,done+25);
   const failed=await db.runTransaction(async tx=>{
    const docs=[];
    for(const job of group)docs.push(await tx.get(St(job.id)));
    /* v43: read the settings document inside the transaction as well, so an item that was
       locked while this edit was being typed is never written to the database. */
    const cfgSnap=await tx.get(Cf()),serverLocks=cfgSnap.exists?(cfgSnap.data().gradeLocks||{}):{};
    const shut=(lab,k)=>{const m=serverLocks?.[lab],lk=m&&typeof m==='object'?m[k]:null;return !!lk&&!(Array.isArray(lk.openTo)&&lk.openTo.includes(S.user?.uid))};
    const conflicts=[];
    for(let i=0;i<group.length;i++){
     const job=group[i],snap=docs[i];
     if(!snap.exists){conflicts.push(job);continue}
     const live=snap.data();let changed=false;
     for(const [path,v] of Object.entries(job.fields)){
      const latest=fieldValue(live,path),expected=job.base?.[path];
      if(!sameStoredValue(latest,expected)&&!sameStoredValue(latest,v===DEL?undefined:v))changed=true;
     }
     if(changed){conflicts.push(job);continue}
     const data={},blocked=[];
     for(const [key,v] of Object.entries(job.fields)){
      if(key.indexOf('g.')===0&&shut(live.lab,key.slice(2))){blocked.push(key.slice(2));continue}
      data[key]=v===DEL?FV():v;
     }
     if(blocked.length)lockedOut.push({id:job.id,lab:live.lab,item:blocked[0],
      restore:Object.fromEntries(blocked.map(k=>['g.'+k,fieldValue(live,'g.'+k)]))});
     if(!Object.keys(data).length)continue;
     tx.update(St(job.id),data);
    }
    return conflicts;
   });
   rejected.push(...failed);
  }
  WQ.flight=null;WQ.retries=0;invalidateRosterCache();syncStudentView();
  if(lockedOut.length){
   const seen=new Set();lockedOut=lockedOut.filter(x=>{const k=x.id+'|'+x.item;if(seen.has(k))return false;seen.add(k);return true});
   /* put back what is actually saved, so the screen never shows a score that was refused */
   for(const x of lockedOut){const st=S.studs.find(s=>s._===x.id);if(st&&x.restore)applyPaths(st,Object.fromEntries(Object.entries(x.restore).map(([k,v])=>[k,v===undefined?DEL:v])))}
   noteSave('unsaved',`${lockedOut.length} change(s) were not saved because the grading item is locked.`);
   alert(`${lockedOut.length} change(s) were NOT saved because the grading item is locked.\n\n`+gradeLockMessage(lockedOut[0].lab,lockedOut[0].item));
  }
  if(rejected.length){
   if(WQ.pending.size)WQ.timer=setTimeout(flushStudentWrites,100);
   noteSave('unsaved',`${rejected.length} changes were not applied because another instructor edited the same student field.`);
   alert(`${rejected.length} student change(s) were NOT saved because the records changed on another device. Latest server values are shown. Review the grades/status and enter your intended changes again.`);
  }else if(WQ.pending.size){WQ.timer=setTimeout(flushStudentWrites,80)}else noteSave('saved');
 }catch(e){
  WQ.flight=null;
  for(const job of jobs.slice(done)){
   const newer=WQ.pending.get(job.id);const base={...(job.base||{})};
   if(newer)for(const [k,v] of Object.entries(newer.base||{}))if(!(k in base))base[k]=v;
   WQ.pending.set(job.id,{id:job.id,fields:{...job.fields,...(newer?.fields||{})},base});
  }
  noteSave('unsaved',String(e?.message||e));
  if(/permission-denied|unauthenticated|invalid-argument|not-found|failed-precondition/.test(String(e?.code||''))){alert('Student changes were NOT saved. Check permission or data and choose Retry save. '+e.message)}
  else{WQ.retries++;WQ.retryTimer=setTimeout(flushStudentWrites,Math.min(30000,1500*2**Math.min(WQ.retries,4)))}
 }
}
async function safeSignOut(){
 if(WQ.pending.size||WQ.flight){flushStudentWrites();if(!confirm('Some student changes are still saving. Sign out anyway? You may lose unsaved changes.'))return}
 await auth.signOut();
}
window.addEventListener('online',()=>flushStudentWrites());
window.addEventListener('pagehide',()=>{if(WQ.pending.size&&!WQ.flight)flushStudentWrites()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&WQ.pending.size)flushStudentWrites()});
window.addEventListener('beforeunload',e=>{if(WQ.pending.size||WQ.flight){e.preventDefault();e.returnValue=''}});
function renderSoon(){if(FO){focusDirty=true;return}if(isSearchActive()){renderSearch();return}if(renderTimer)return;renderTimer=setTimeout(()=>{renderTimer=0;render()},70)}
/* v36: typing-safe search. Android/iOS keyboards compose text (IME); rebuilding the input
   while composing duplicates letters (AAAHHMM). So: never re-render during composition,
   route every background refresh through renderSearch(), and keep the same input node. */
let imeComposing=false,kbHidden=false;
/* v37: Android "back" hides the keyboard but leaves the field focused. A background refresh used to
   re-focus the field, which popped the keyboard open again. Remember when the keyboard is hidden. */
if(window.visualViewport){let base=visualViewport.height;visualViewport.addEventListener('resize',()=>{const h=visualViewport.height;if(h>base)base=h;kbHidden=h>base-120});
 document.addEventListener('focusin',e=>{if(e.target?.dataset?.f)kbHidden=false},true)}
const isSearchField=el=>!!el&&(el.dataset?.f==='gq'||el.dataset?.f==='aq');
const isSearchActive=()=>isSearchField(document.activeElement);
document.addEventListener('compositionstart',e=>{if(isSearchField(e.target))imeComposing=true},true);
document.addEventListener('compositionend',e=>{if(isSearchField(e.target)){imeComposing=false;renderSearch()}},true);
function renderSearch(){clearTimeout(searchTimer);searchTimer=setTimeout(()=>{searchTimer=0;
 if(FO){focusDirty=true;return}
 if(imeComposing){return}
 const active=document.activeElement;if(isSearchField(active)){
  const field=active,key=field.dataset.f,ss=field.selectionStart,se=field.selectionEnd,anchor=document.createComment('live-search-input');
  field.replaceWith(anchor);render();
  const replacement=document.querySelector(`[data-f="${key}"]`);
  if(replacement){replacement.replaceWith(field);const want=key==='gq'?S.gq:S.aq;if(field.value!==want)field.value=want;if(!kbHidden)field.focus({preventScroll:true});try{if(ss!==null)field.setSelectionRange(ss,se)}catch(_){}}
  else anchor.replaceWith(field);
  anchor.remove();
 }else render();},300)}
function pageLimit(kind,key){const keyName=kind+'PageKey',limitName=kind+'PageLimit';if(S[keyName]!==key){S[keyName]=key;S[limitName]=PAGE}return S[limitName]||PAGE}
function moreStudents(kind,total,n){if(n>=total)return'';return `<div class="card" style="text-align:center;margin-top:8px"><span class=m>Showing ${n} of ${total} students</span><div class=row style="justify-content:center"><button class=g onclick="S.${kind}PageLimit+=${PAGE};render()">Show ${Math.min(PAGE,total-n)} more</button><button class=g onclick="S.${kind}PageLimit=1e9;render()">Show all</button></div></div>`}
