/* ---------- helpers ---------- */
const serialCmp=(a,b)=>{const A=String(a.sn??'').trim(),B=String(b.sn??'').trim();if(!A&&!B){}else if(!A)return 1;else if(!B)return -1;else{const an=/^[+-]?\d+(?:\.\d+)?$/.test(A)?+A:null,bn=/^[+-]?\d+(?:\.\d+)?$/.test(B)?+B:null;if(an!==null&&bn!==null&&an!==bn)return an-bn;const c=A.localeCompare(B,undefined,{numeric:true,sensitivity:'base'});if(c)return c}const id=String(a.sid??'').localeCompare(String(b.sid??''),undefined,{numeric:true,sensitivity:'base'});return id||String(a.nm??'').localeCompare(String(b.nm??''),undefined,{numeric:true,sensitivity:'base'})};
const LS=l=>S.studs.filter(s=>!l||s.lab===l).sort(serialCmp);
const allBySerial=()=>[...S.studs].sort(serialCmp);
const St=id=>db.collection('students').doc(id),Cf=()=>db.doc('cfg/main');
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
function calc(s){gradeConfigCheck();if(gradeCalcCache.has(s._))return gradeCalcCache.get(s._);const m={},it=S.cfg.items,g=s.g||{};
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


/* ---------- v43: grading item locks ----------
   A lock closes one grading item for one lab (for example Practical exam 1 in Lab A).
   While it is locked nobody can add or change a score in that item, and the grades that
   were already saved stay exactly as they are. Only the admin can lock or unlock.
   Stored in cfg/main.gradeLocks[labId][itemKey] = {at, by, byName}. */
const gradeLockMap=()=>{const m=S.cfg?.gradeLocks;return m&&typeof m==='object'&&!Array.isArray(m)?m:{}};
function gradeLockInfo(labId,itemKey){if(!labId||!itemKey)return null;const m=gradeLockMap()[labId];if(!m||typeof m!=='object')return null;const v=m[itemKey];if(!v)return null;return typeof v==='object'?v:{}}
function gradeLockedFor(labId,itemKey){return !!gradeLockInfo(labId,itemKey)}
function lockedItemsInLab(labId){const m=gradeLockMap()[labId];return m&&typeof m==='object'?Object.keys(m).filter(k=>m[k]):[]}
function gradeLockDay(lk){try{const t=lk?.at?.toDate?lk.at.toDate():(lk?.at?new Date(lk.at):null);return t&&!isNaN(t)?t.toLocaleDateString():''}catch(_){return''}}
function gradeLockMessage(labId,itemKey){const lk=gradeLockInfo(labId,itemKey),n=S.cfg?.items?.find(x=>x.k===itemKey)?.n||'This item',day=gradeLockDay(lk),who=lk?.byName||'';
 return `${n} is locked for ${labName(labId)}${day?' since '+day:''}${who?' by '+who:''}. Nobody can add or change a grade in it. Only the admin can unlock it.`}
function blockGradeLocked(labId,itemKey){if(!labId||!gradeLockedFor(labId,itemKey))return false;alert(gradeLockMessage(labId,itemKey));return true}
async function toggleGradeLock(labId,itemKey){
 const item=S.cfg?.items?.find(x=>x.k===itemKey);if(!item||!labId)return;
 if(!S.admin)return alert('Only the admin can lock or unlock a grading item.');
 if(gradeLockedFor(labId,itemKey)){
  if(!confirm(`Unlock ${item.n} for ${labName(labId)}?\n\nInstructors will be able to add and change grades in ${item.n} again.`))return;
  const rest={...gradeLockMap()[labId]};delete rest[itemKey];
  const upd={['gradeLocks.'+labId+'.'+itemKey]:FV()};
  if(!Object.keys(rest).length)upd['gradeLocks.'+labId]=FV();
  try{await Cf().update(upd);noteSave('saved','Unlocked '+item.n)}catch(e){alert('Could not unlock '+item.n+': '+e.message)}
 }else{
  if(!confirm(`Lock ${item.n} for ${labName(labId)}?\n\nAfter this, nobody can add or change a grade in ${item.n} for this lab. The grades already saved stay exactly as they are. Only you can unlock it again.`))return;
  try{await Cf().update({['gradeLocks.'+labId+'.'+itemKey]:{at:ts(),by:S.user.uid,byName:S.profile?.name||S.user?.email||''}});noteSave('saved','Locked '+item.n)}catch(e){alert('Could not lock '+item.n+': '+e.message)}
 }
}
