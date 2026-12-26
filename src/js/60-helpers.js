/* ---------- helpers ---------- */
const serialCmp=(a,b)=>{const A=String(a.sn??'').trim(),B=String(b.sn??'').trim();if(!A&&!B){}else if(!A)return 1;else if(!B)return -1;else{const an=/^[+-]?\d+(?:\.\d+)?$/.test(A)?+A:null,bn=/^[+-]?\d+(?:\.\d+)?$/.test(B)?+B:null;if(an!==null&&bn!==null&&an!==bn)return an-bn;const c=A.localeCompare(B,undefined,{numeric:true,sensitivity:'base'});if(c)return c}const id=String(a.sid??'').localeCompare(String(b.sid??''),undefined,{numeric:true,sensitivity:'base'});return id||String(a.nm??'').localeCompare(String(b.nm??''),undefined,{numeric:true,sensitivity:'base'})};
const LS=l=>S.studs.filter(s=>!l||s.lab===l).sort(serialCmp);
const allBySerial=()=>[...S.studs].sort(serialCmp);
const St=id=>db.collection('students').doc(id),Cf=()=>GR_DEMO?demoDoc():db.doc('cfg/main');
const norm=x=>String(x??'').trim().toLowerCase(),labName=id=>S.labs.find(l=>l.id===id)?.name||'another lab';
/* v37: holiday weeks (cfg/main.holidays = [week numbers]) are ignored in every count */
const holidayList=()=>Array.isArray(S.cfg?.holidays)?S.cfg.holidays.map(Number).filter(n=>n>0):[];
const isHoliday=w=>holidayList().includes(+w);
const teachWeeks=()=>rng(S.cfg?.weeks||0).filter(w=>!isHoliday(w));
const attN=s=>teachWeeks().filter(w=>['P','X'].includes((s.att||{})[w])).length;
const absN=s=>teachWeeks().filter(w=>(s.att||{})[w]=='A').length;
const altN=s=>teachWeeks().filter(w=>(s.att||{})[w]=='X').length;
const shortDate=d=>{if(!d)return'';const x=new Date(d+'T00:00:00');return isNaN(x)?d:x.toLocaleDateString(undefined,{month:'short',day:'numeric'})};
const studentMatch=(s,q)=>{q=norm(q);return !q||norm(s.sn).includes(q)||norm(s.sid).includes(q)||norm(s.nm).includes(q)};
const attStudents=()=>LS(S.lab).filter(s=>studentMatch(s,S.aq));
const attendanceUniversalMatches=()=>S.aq?[...new Map([...(directoryReady?directoryRows:rosterCache||[]),...externalSearchDocs,...S.studs].filter(s=>studentMatch(s,S.aq)).map(s=>[s._,s])).values()].sort(serialCmp):[];
const gradeStudents=()=>gradeFiltered();
function calc(s){if(GR_V2)return grCalc(s).vals;gradeConfigCheck();if(gradeCalcCache.has(s._))return gradeCalcCache.get(s._);const m={},it=S.cfg.items,g=s.g||{};
 const v=k=>{if(k in m)return m[k];const i=it.find(x=>x.k===k);m[k]=null;if(!i)return null;let r=null;
  if(i.t=='in'){const q=g[k];r=q==='Abs'?0:q===undefined||q===''||isNaN(+q)?null:+q}
  else if(i.t=='att'){const p=attN(s),b=absN(s),mode=i.mode||'ratio';
    if(mode==='none')r=null;
    else if(mode==='pen')r=Math.max(0,(+i.max||0)-b*(+i.pen||0));
    else if(mode==='bands'){const n=i.bandBasis==='attended'?p:b;r=0;for(const rule of i.bandRules||[]){if((rule.op==='<='&&n<=+rule.n)||(rule.op==='='&&n===+rule.n)||(rule.op==='>='&&n>=+rule.n)){r=+rule.grade||0;break}}}
    else r=p/Math.max(1,teachWeeks().length)*(+i.max||0)}
  else if(i.t=='grp'){let xs=(i.src||[]).map(v).filter(x=>x!==null).sort((a,b)=>b-a);
    if(xs.length){const pr=i.preset||'custom';if(pr==='highest')r=xs[0];else if(pr==='highest_half')r=xs[0]/2;
    else if(pr==='avg_all')r=xs.reduce((a,b)=>a+b,0)/xs.length;
    else if(pr==='avg_high2')r=xs.slice(0,2).reduce((a,b)=>a+b,0)/Math.min(2,xs.length);
    else if(pr==='sum_high2')r=xs.slice(0,2).reduce((a,b)=>a+b,0);
    else if(pr==='sum_all')r=xs.reduce((a,b)=>a+b,0);
    else{if(i.top>0)xs=xs.slice(0,i.top);r=xs.reduce((a,b)=>a+b,0);if(i.agg==='avg')r/=xs.length}
    r*=Number.isFinite(+i.mul)?+i.mul:1}}
  else if(i.t=='sum')r=(i.src||[]).reduce((a,k)=>a+(v(k)||0),0);
  return m[k]=r===null?null:Math.round(r*100)/100};
 it.forEach(i=>v(i.k));if(s._)gradeCalcCache.set(s._,m);return m}


/* ---------- v45: access and permissions ----------
   Three things can be closed. All of them live in cfg/main, which only the admin can write:
     gradeLocks[itemKey]        = {at, by, byName, openTo:[uid,...]}  one grading item, every lab
     weekLocks[week]            = {at, by, byName, openTo:[uid,...]}  one attendance week, every lab
     attControl[labId]          = {at, by, byName, openTo:[uid,...]}  who takes attendance in a lab
   For a lock, openTo lists the instructors who may still change it; an empty or missing
   list means nobody can, and every mark already saved stays exactly as it is. For
   attControl the list works the other way round: empty means every instructor, a list
   means only those people. Locks never touch saved data, they only refuse new writes. */
const cfgMap=k=>{const m=S.cfg?.[k];return m&&typeof m==='object'&&!Array.isArray(m)?m:{}};
const weekLockMap=()=>cfgMap('weekLocks'),attControlMap=()=>cfgMap('attControl');
const lockOpenTo=lk=>Array.isArray(lk?.openTo)?lk.openTo.filter(Boolean):[];
const lockAllows=(lk,uid)=>{uid=uid||S.user?.uid;return !!lk&&!!uid&&lockOpenTo(lk).includes(uid)};
/* v45: one lock covers a grading item in every lab. Builds before v45 saved one lock per lab
   (gradeLocks[labId][itemKey]). Both shapes are read here, so a lock he made earlier still
   closes the item everywhere: closed wins over open, and the chosen people are joined. */
const isLockRec=v=>!!v&&typeof v==='object'&&!Array.isArray(v)&&('openTo'in v||'at'in v||'by'in v||'byName'in v);
function gradeLocksFrom(raw){
 const out={};let legacy=false;
 for(const [k,v] of Object.entries(raw||{})){
  if(!v||typeof v!=='object'||Array.isArray(v))continue;
  if(isLockRec(v)){if(!out[k])out[k]=v;continue}
  const subs=Object.entries(v).filter(([,x])=>isLockRec(x));
  if(!subs.length)continue;
  legacy=true;
  for(const [ik,lk] of subs){
   const cur=out[ik];
   if(!cur){out[ik]=lk;continue}
   const a=lockOpenTo(cur),b=lockOpenTo(lk);
   out[ik]={at:cur.at||lk.at,by:cur.by||lk.by,byName:cur.byName||lk.byName,openTo:a.length&&b.length?[...new Set([...a,...b])]:[]};
  }
 }
 return {map:out,legacy};
}
const gradeLockFlat=()=>gradeLocksFrom(cfgMap('gradeLocks')).map;
/* the per-lab keys an older build wrote, so a save can remove them in the same write */
const legacyGradeLockKeys=()=>Object.entries(cfgMap('gradeLocks')).filter(([,v])=>v&&typeof v==='object'&&!Array.isArray(v)&&!isLockRec(v)&&Object.values(v).some(isLockRec)).map(([k])=>k);
function gradeLockInfo(itemKey){if(!itemKey)return null;const v=gradeLockFlat()[itemKey];if(!v)return null;return typeof v==='object'?v:{}}
const gradeLockedFor=itemKey=>!!gradeLockInfo(itemKey);
const gradeLockBlocksMe=itemKey=>{const lk=gradeLockInfo(itemKey);return !!lk&&!lockAllows(lk)};
/* v45: once, for the admin, rewrite locks saved per lab as one course-wide setting. */
let glMigrated=false;
function migrateGradeLocks(){
 if(glMigrated||!S.admin||!db||!S.cfg)return;
 const {map,legacy}=gradeLocksFrom(cfgMap('gradeLocks'));
 glMigrated=true;if(!legacy)return;
 db.doc('cfg/main').update({gradeLocks:map}).catch(e=>{glMigrated=false;console.warn('Could not move the grading locks to the course-wide setting',e.message)});
}
function weekLockInfo(w){const k=String(+w||'');if(!k)return null;const m=weekLockMap();if(m[k])return typeof m[k]==='object'?m[k]:{};if(S.cfg?.locked?.[k]===true)return {openTo:[]};return null}
const weekLockedFor=w=>!!weekLockInfo(w);
const weekLockBlocksMe=w=>{const lk=weekLockInfo(w);return !!lk&&!lockAllows(lk)};
function attControlInfo(labId){if(!labId)return null;const v=attControlMap()[labId];if(!v)return null;return typeof v==='object'?v:{}}
const attendanceControllers=labId=>lockOpenTo(attControlInfo(labId));
const attendanceControlOpen=labId=>{const list=attendanceControllers(labId);return !list.length||list.includes(S.user?.uid)};
const attendanceControlBlocksMe=labId=>!attendanceControlOpen(labId);
const lockDay=lk=>{try{const t=lk?.at?.toDate?lk.at.toDate():(lk?.at?new Date(lk.at):null);return t&&!isNaN(t)?t.toLocaleDateString():''}catch(_){return''}};
const gradeLockDay=lockDay;
const instrName=uid=>{const p=(S.instructors||[]).find(x=>x.id===uid);return p?(p.name||p.email||''):''};
const instrNames=list=>list.map(u=>instrName(u)||'a removed account').join(', ');
function gradeLockMessage(itemKey){
 const lk=gradeLockInfo(itemKey),n=S.cfg?.items?.find(x=>x.k===itemKey)?.n||'This item',day=lockDay(lk),who=lk?.byName||'',list=lockOpenTo(lk);
 const when=`${n} is locked for every lab${day?' since '+day:''}${who?' by '+who:''}.`;
 if(!list.length)return `${when} Nobody can add or change a grade in it. Only the admin can unlock it.`;
 return S.admin?`${when} Only ${instrNames(list)} can add or change a grade in it. You can change this in the Access tab.`
  :`${when} Only the instructors the admin chose can add or change a grade in it.`;
}
function weekLockMessage(w){const lk=weekLockInfo(w),day=lockDay(lk),who=lk?.byName||'',list=lockOpenTo(lk);
 const when=`Week ${w} is locked${day?' since '+day:''}${who?' by '+who:''}.`;
 if(!list.length)return `${when} Nobody can take or change attendance in it. Only the admin can unlock it.`;
 return S.admin?`${when} Only ${instrNames(list)} can take or change attendance in it. You can change this in the Access tab.`
  :`${when} Only the instructors the admin chose can take or change attendance in it.`;
}
function attendanceControlMessage(labId){
 const list=attendanceControllers(labId);
 return S.admin?`Attendance for ${labName(labId)} is limited to ${instrNames(list)}. You can change this in the Access tab.`
  :`Attendance for ${labName(labId)} is limited to chosen instructors. You can see this lab, but you cannot take or change its attendance.`;
}
function blockGradeLocked(itemKey){if(!itemKey||!gradeLockBlocksMe(itemKey))return false;alert(gradeLockMessage(itemKey));return true}
function blockWeekLocked(w){if(!weekLockBlocksMe(w))return false;alert(weekLockMessage(w));return true}
function blockAttendanceControl(labId){if(!attendanceControlBlocksMe(labId))return false;alert(attendanceControlMessage(labId));return true}
