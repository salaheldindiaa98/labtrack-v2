/* v29: scoped Firestore listeners; the ordinary attendance screen never downloads every student. */
let studentUnsub=null,visitorUnsub=null,studentScope='',visitorScope='',primaryDocs=[],visitorDocs=[],primaryFromServer=false,
    rosterCache=null,rosterCacheAt=0,rosterPromise=null,scopeError='',visitorError='',cacheWarning='';
const GLOBAL_TTL=3*60*1000;
function syncStudentView(){
 const byId=new Map(primaryDocs.map(s=>[s._,s]));
 for(const s of visitorDocs)if(!byId.has(s._))byId.set(s._,s);for(const s of gradeLookupDocs)if(!byId.has(s._))byId.set(s._,s);
 S.studs=[...byId.values()];mergeWQOverlay();renderSoon();
}
function onStudentSnapshot(q){
 if(!loadedStudents)gradeCalcCache.clear();else for(const ch of q.docChanges())gradeCalcCache.delete(ch.doc.id);
 primaryDocs=q.docs.map(d=>({_:d.id,...d.data()})).filter(x=>!x.archived);primaryFromServer=q.metadata?.fromCache!==true;loadedStudents=true;scopeError='';syncStudentView();
}
function resetStudentListeners(){
 if(studentUnsub){studentUnsub();studentUnsub=null}
 if(visitorUnsub){visitorUnsub();visitorUnsub=null}
 studentScope='';visitorScope='';primaryDocs=[];visitorDocs=[];primaryFromServer=false;loadedStudents=false;S.studs=[];
 rosterCache=null;rosterPromise=null;gradeCalcCache.clear();
}

function watchStudentsForView(){if(GR_DEMO)return;
 if(!started||!S.user||!S.cfg||!weekSessionLoaded||!loadedLabs||!S.labs.length)return;
 const all=(S.tab==='gr'&&!S.gl&&S.gradeAllRecords===true),target=S.tab==='gr'?(S.gl||''):S.lab;
 if(!all&&!target){
  /* v42: reset only when the scope actually changes. This used to run on every call and
     syncStudentView() schedules a render, so render() -> watchStudentsForView() -> render
     looped forever (the grading screen rebuilt itself ~14 times a second). */
  if(studentScope!=='directory'){if(studentUnsub){studentUnsub();studentUnsub=null}studentScope='directory';primaryDocs=[];loadedStudents=true;syncStudentView();}
  return;
 }
 const key=all?'all':`lab:${target}`;
 if(studentScope!==key){
  if(studentUnsub){studentUnsub();studentUnsub=null}
  studentScope=key;primaryDocs=[];primaryFromServer=false;loadedStudents=false;scopeError='';syncStudentView();
  const q=all?db.collection('students'):db.collection('students').where('lab','==',target);
  studentUnsub=q.onSnapshot(onStudentSnapshot,e=>{
   scopeError='Student roster could not load: '+e.message;
   console.error(e);renderSoon();
  });
 }
 // Live visitors are a separate small equality query, not a full-roster listener.
 const visitKey=S.tab==='att'&&S.lab&&currentSharedWeek()?`${S.lab}|${S.aw}`:'';
 if(visitKey!==visitorScope){
  if(visitorUnsub){visitorUnsub();visitorUnsub=null}
  visitorScope=visitKey;visitorDocs=[];visitorError='';syncStudentView();
  if(visitKey){
   const lab=S.lab,w=S.aw;
   visitorUnsub=db.collection('students').where(new firebase.firestore.FieldPath('alt',String(w)),'==',lab).onSnapshot(q=>{
    for(const ch of q.docChanges())gradeCalcCache.delete(ch.doc.id);visitorDocs=q.docs.map(d=>({_:d.id,...d.data()}));visitorError='';syncStudentView();
   },e=>{visitorError='Visiting-student list could not load: '+e.message;console.error(e);renderSoon()});
  }
 }
}
// A global roster fetch is deliberately on demand. A short in-memory cache allows
// repeated searches/visitor pickers without another full collection read.
async function allStudentsOnce({fresh=false}={}){
 if(studentScope==='all'&&loadedStudents&&!scopeError&&(!fresh||primaryFromServer))return [...primaryDocs];
 if(!fresh&&rosterCache&&Date.now()-rosterCacheAt<GLOBAL_TTL)return rosterCache;
 if(!fresh&&rosterPromise)return rosterPromise;
 const task=db.collection('students').get({source:'server'}).then(q=>{
  const rows=q.docs.map(d=>({_:d.id,...d.data()}));
  if(!fresh){rosterCache=rows;rosterCacheAt=Date.now()}
  return rows;
 });
 if(fresh)return task;
 rosterPromise=task;
 try{return await task}finally{if(rosterPromise===task)rosterPromise=null}
}
function invalidateRosterCache(){rosterCache=null;rosterCacheAt=0}
