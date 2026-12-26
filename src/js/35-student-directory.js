/* v33 compact, permission-controlled student directory. No grades or attendance.
   Sixteen stable shards make initial lookup about 17 docs, rather than reading
   one full student doc per student. Realtime shard listeners deliver only changed
   shards; no persistent browser storage is used for this identity directory. */
const DIR_SHARDS=16;
let directoryMetaUnsub=null,directoryShardUnsubs=[],directoryPartitions=Array(DIR_SHARDS).fill(null),
    directoryRows=[],directoryReady=false,directoryStatus='loading',directoryBootAttempted=false,
    directoryBuildBusy=false,directoryError='',directoryMeta=null;
const directoryMetaRef=()=>db.doc('studentDirectory/meta');
const directoryShardRef=i=>db.doc('studentDirectory/shard-'+String(i).padStart(2,'0'));
function directoryShard(id){let h=2166136261;for(const c of String(id)){h=Math.imul(h^c.charCodeAt(0),16777619)}return (h>>>0)%DIR_SHARDS}
function compactEntry(s){return [String(s.sn??''),String(s.sid??''),String(s.nm??''),String(s.lab??'')]}
function decodedEntry(id,a){return {_ :id,sn:String(a?.[0]??''),sid:String(a?.[1]??''),nm:String(a?.[2]??''),lab:String(a?.[3]??'')}}
function directorySearch(q){const needle=norm(q);return !needle?[]:directoryRows.filter(s=>studentMatch(s,needle)).sort(serialCmp)}
function mergedDirectoryPool(){const rows=directoryReady?directoryRows:[];return [...new Map([...rows,...S.studs].map(s=>[s._,s])).values()].sort(serialCmp)}
function directoryRefresh(){
 if(!['ready','building'].includes(directoryStatus)||directoryPartitions.some(p=>p===null))return;
 const rows=[];for(const part of directoryPartitions)for(const [id,a] of Object.entries(part||{}))
  if(Array.isArray(a)&&a.length===4)rows.push(decodedEntry(id,a));
 directoryRows=rows.sort(serialCmp);directoryReady=true;directoryError='';
 if($('#visitorResults')&&VISITOR?.selected==null){VISITOR.pool=mergedDirectoryPool().filter(s=>s.lab!==S.lab);renderVisitorResults(VISITOR.query)}
 renderSoon();
}
function startDirectoryShards(){
 if(directoryShardUnsubs.length)return;
 for(let i=0;i<DIR_SHARDS;i++)directoryShardUnsubs.push(directoryShardRef(i).onSnapshot(snap=>{
  if(!snap.exists){directoryError='Compact directory is incomplete. Ask an administrator to rebuild it.';directoryReady=false;renderSoon();return}directoryPartitions[i]=snap.data().entries||{};directoryRefresh();
 },e=>{directoryReady=false;directoryError='Directory shard could not load: '+e.message;console.error(e);renderSoon()}));
}
function stopDirectory(){
 if(directoryMetaUnsub){try{directoryMetaUnsub()}catch(_){}directoryMetaUnsub=null}
 for(const stop of directoryShardUnsubs){try{stop()}catch(_){}}directoryShardUnsubs=[];
 directoryPartitions=Array(DIR_SHARDS).fill(null);directoryRows=[];directoryReady=false;directoryMeta=null;
 directoryBootAttempted=false;directoryStatus='loading';directoryError='';directoryBuildBusy=false;
}
function watchDirectory(){if(GR_DEMO)return;
 if(directoryMetaUnsub||!S.user)return;
 directoryMetaUnsub=directoryMetaRef().onSnapshot(snap=>{
  directoryMeta=snap.exists?snap.data():null;directoryStatus=directoryMeta?.status||'missing';
  if(!['ready','building'].includes(directoryStatus))directoryReady=false;
  if(directoryStatus==='ready'||directoryStatus==='building') {
   // Retain the previously loaded directory while an admin rebuilds it.
   if(directoryStatus==='ready')startDirectoryShards();
  }
  if(!snap.exists&&S.admin&&!directoryBootAttempted){
   directoryBootAttempted=true;setTimeout(()=>buildStudentDirectory(true),250);
  }
  renderSoon();
 },e=>{directoryError='Directory unavailable: '+e.message;directoryStatus='error';console.error(e);renderSoon()});
}
async function buildStudentDirectory(automatic=false){
 if(!S.admin)return alert('Only an administrator can initialize or repair the directory.');
 if(directoryBuildBusy)return;
 if(!automatic&&!confirm('Rebuild the compact student directory from Firebase? This reads all students once and refreshes only their serial, ID, name and lab. It does not change student data.'))return;
 directoryBuildBusy=true;const token=S.user.uid+':'+Date.now()+':'+Math.random();const ref=directoryMetaRef();
 try{
  await db.runTransaction(async tx=>{
   const snap=await tx.get(ref),m=snap.exists?snap.data():{};
   if(m.status==='building'&&Number(m.leaseUntil||0)>Date.now())throw new Error('Another administrator is already rebuilding the directory.');
   tx.set(ref,{status:'building',leaseUntil:Date.now()+180000,token},{merge:true});
  });
  const full=await allStudentsOnce({fresh:true}),parts=Array.from({length:DIR_SHARDS},()=>({}));
  for(const x of full.filter(x=>!x.archived))parts[directoryShard(x._)][x._]=compactEntry(x);
  const batch=db.batch();for(let i=0;i<DIR_SHARDS;i++)batch.set(directoryShardRef(i),{entries:parts[i],updatedAt:ts()});
  batch.set(ref,{status:'ready',leaseUntil:0,token:'',count:full.length,updatedAt:ts(),shards:DIR_SHARDS});
  await batch.commit();if(!automatic)alert('Compact student directory refreshed for '+full.length+' students. All-lab search is available on every approved instructor’s device.');
 }catch(e){directoryError='Directory rebuild failed: '+e.message;console.error(e);
  try{await db.runTransaction(async tx=>{const d=await tx.get(ref);if(d.exists&&d.data().token===token)tx.update(ref,{status:'error',leaseUntil:0,token:''})})}catch(_){}
  if(!automatic)alert(directoryError);
 }finally{directoryBuildBusy=false;renderSoon()}
}
/* Changes are grouped per shard. Transactional shard merges protect edits from
   simultaneous instructors who move/add distinct students in the same shard.
   Only the four identity fields are retained; null entries remove an ID. */
async function publishDirectoryChanges(changes){
 if(!changes.length)return;
 if(!directoryMeta||!['ready','building'].includes(directoryMeta.status))return;
 const groups=new Map();for(const change of changes){
  const id=change?._;if(!id)continue;const n=directoryShard(id);
  if(!groups.has(n))groups.set(n,[]);groups.get(n).push(change);
 }
 await Promise.all([...groups].map(async ([i,rows])=>{
  const ref=directoryShardRef(i);await db.runTransaction(async tx=>{
   const snap=await tx.get(ref);if(!snap.exists)throw new Error('Directory shard missing; administrator must rebuild the directory.');
   const entries={...(snap.data().entries||{})};
   for(const r of rows){if(r.deleted)delete entries[r._];else entries[r._]=compactEntry(r)}
   tx.update(ref,{entries,updatedAt:ts()});
  });
 }));
}
async function safelyPublishDirectory(changes){try{await publishDirectoryChanges(changes)}catch(e){
 directoryError='Directory update failed; an administrator should rebuild it: '+e.message;console.error(e);
 alert('Student records were saved, but the compact search directory could not refresh. Ask an administrator to rebuild the directory in Settings. '+e.message);
}}
async function downloadCompactDirectory(){await ensureLib('xlsx');
 const rows=directoryReady?directoryRows:await allStudentsOnce({fresh:true});
 const out=[['Serial','Student ID','Student name','Lab']];for(const s of [...rows].sort(serialCmp))out.push([String(s.sn||''),String(s.sid||''),s.nm||'',labName(s.lab)]);
 const wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet(out);
 ws['!cols']=[{wch:12},{wch:20},{wch:42},{wch:24}];XLSX.utils.book_append_sheet(wb,ws,'Student directory');
 XLSX.writeFile(wb,'LabTrack_Compact_Student_Roster.xlsx');
}

let externalSearchDocs=[],externalSearchToken=0,externalSearchTimer=0,externalSearchState='';
async function loadGlobalSearch(){
 const text=String(S.aq||'').trim(),token=++externalSearchToken;
 externalSearchDocs=[];externalSearchState='';
 if(!text||S.tab!=='att'||!S.user||directoryReady)return;
 // Fallback when the compact directory has not been initialized.
 try{
  const q=await db.collection('students').where('sid','==',text).limit(3).get();
  if(token!==externalSearchToken)return;
  externalSearchDocs=q.docs.map(d=>({_:d.id,...d.data()}));renderSoon();
 }catch(e){if(token===externalSearchToken){externalSearchState='Exact student-ID search failed: '+e.message;renderSoon()}}
}
function searchAttendanceInput(value){
 S.aq=value;externalSearchDocs=[];externalSearchState='';
 clearTimeout(externalSearchTimer);externalSearchToken++;renderSearch();
 if(!directoryReady&&String(value||'').trim().length>=5)externalSearchTimer=setTimeout(loadGlobalSearch,650);
}
async function searchAllLabsExplicit(){
 if(!S.aq.trim())return;
 if(directoryReady){renderSoon();return}
 externalSearchState='Loading all labs while the compact directory is unavailable…';renderSoon();
 try{const all=await allStudentsOnce();if(!S.aq.trim())return;externalSearchDocs=all;externalSearchState='';renderSoon()}
 catch(e){externalSearchState='Global search failed: '+e.message;renderSoon()}
}
function openTab(tab){
 if(tab==='gr'&&!S.gradeLabInitialized){S.gl=S.lab;S.gradeLabInitialized=true}
 S.tab=tab;watchStudentsForView();render();
}
/* v43.1: "All labs" in Grades means the whole roster. It used to leave the list empty
   until something was typed in the search box, because the all-labs path only ever held
   the students a search had found. Choosing All labs now loads every record again. */
function selectGradeLab(lab){S.gl=lab;S.gradeAllRecords=!lab;S.gq='';detailScrollX=0;watchStudentsForView();render()}
let gcItems,gcGr,gcWeeks,gcHol;function gradeConfigCheck(){const items=S.cfg?.items,gr=S.cfg?.gr,weeks=S.cfg?.weeks,hol=S.cfg?.holidays;if(items!==gcItems||gr!==gcGr||weeks!==gcWeeks||hol!==gcHol){gcItems=items;gcGr=gr;gcWeeks=weeks;gcHol=hol;gradeCalcCache.clear()}}
function gradeMetricValue(s,metric){if(metric==='__total'){
 const inputs=(S.cfg.items||[]).filter(i=>i.t==='in'),scores=s.g||{};
 return Math.round(inputs.reduce((a,i)=>a+(Number.isFinite(+scores[i.k])&&scores[i.k]!==''?+scores[i.k]:0),0)*100)/100;
 }return calc(s)[metric]}
let gradeLookupToken=0,gradeLookupDocs=[],gradeLookupBusy=false,gradeLookupError='';
async function gradeGlobalLookup(){
 const token=++gradeLookupToken,q=String(S.gq||'').trim();gradeLookupDocs=[];gradeLookupError='';
 if(S.gl||S.gradeAllRecords||!q||!directoryReady){gradeLookupBusy=false;renderSoon();return}
 const ids=directorySearch(q).slice(0,40).map(x=>x._);
 if(!ids.length){gradeLookupBusy=false;syncStudentView();return}
 gradeLookupBusy=true;
 try{
  /* v42: read the matching students ten at a time instead of one document read per student.
     Searching used to fire up to 40 separate Firestore reads on every pause in typing. */
  const chunks=[];for(let i=0;i<ids.length;i+=10)chunks.push(ids.slice(i,i+10));
  const snaps=await Promise.all(chunks.map(c=>db.collection('students').where(firebase.firestore.FieldPath.documentId(),'in',c).get()));
  if(token!==gradeLookupToken)return;
  const byId=new Map();for(const snap of snaps)for(const d of snap.docs)byId.set(d.id,d);
  gradeLookupDocs=ids.map(id=>byId.get(id)).filter(d=>d&&d.exists&&!d.data().archived).map(d=>({_:d.id,...d.data()}));syncStudentView();
 }catch(e){if(token===gradeLookupToken)gradeLookupError=e.message}
 finally{if(token===gradeLookupToken){gradeLookupBusy=false;renderSoon()}}
}
let gradeLookupTimer=0;
function gradeSearchInput(v){S.gq=v;clearTimeout(gradeLookupTimer);gradeLookupToken++;gradeLookupDocs=[];
 const lookup=!S.gl&&!S.gradeAllRecords&&!!String(v).trim();
 gradeLookupBusy=lookup;syncStudentView();
 if(lookup)gradeLookupTimer=setTimeout(gradeGlobalLookup,220);
}
function enableAllGradeRecords(){S.gradeAllRecords=true;watchStudentsForView();render()}
function gradeFiltered(){const q=S.gq||'',status=S.gstatus||'',metric=S.gmetric||'',min=String(S.gmin??'').trim(),max=String(S.gmax??'').trim();
 return (S.gl||S.gradeAllRecords?focusList(S.gl):gradeLookupDocs).filter(s=>!s.archived&&studentMatch(s,q)&&(!status||(s.st||SL[0])===status)&&(!(metric||min!==''||max!=='')||(()=>{
  const n=gradeMetricValue(s,metric||'__total');
  if(n===null||n===undefined||!Number.isFinite(+n))return false;
  return (min===''||+n>=+min)&&(max===''||+n<=+max);
 })()));
}

