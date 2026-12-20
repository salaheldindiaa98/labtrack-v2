/* ---------- focus modes ---------- */
function focusList(scope){return (scope?S.studs.filter(s=>s.lab===scope):[...S.studs]).sort(serialCmp)}
function startAttendanceFocus(){if(!S.lab)return alert('Choose a lab first.');if(blockWeekLocked(S.aw)||blockAttendanceControl(S.lab))return;const matched=attStudents(),xs=matched.filter(s=>(s.att||{})[S.aw]!=='X');if(!xs.length)return alert(matched.length?'All matching students already attended another lab this week, so Focus Mode excludes them.':S.aq?'No students match your search.':'There are no students in this lab.');FO={type:'att',ids:xs.map(s=>s._),i:0,w:S.aw,lab:S.lab};renderFocus()}
function startGradeFocus(){const item=S.cfg.items.find(i=>i.k===S.gfk&&i.t==='in');if(!item)return alert('Choose a score first.');if(blockGradeLocked(item.k))return;const xs=gradeStudents();if(!xs.length)return alert(S.gq?'No students match your search.':'There are no students in this selection.');FO={type:'gr',ids:xs.map(s=>s._),i:0,k:item.k,scope:S.gl};renderFocus()}
function closeFocus(){FO=null;$('#modal').innerHTML='';if(focusDirty){focusDirty=false;renderSoon()}}
const studIdx={src:null,map:new Map()};
function studentById(id){if(studIdx.src!==S.studs){studIdx.src=S.studs;studIdx.map=new Map(S.studs.map(x=>[x._,x]))}return studIdx.map.get(id)}
function focusStudent(){if(!FO)return null;for(let j=FO.i;j<FO.ids.length;j++){const s=studentById(FO.ids[j]);if(s&&(FO.type!=='att'||(s.lab===FO.lab&&(s.att||{})[FO.w]!=='X'))){FO.i=j;return s}}return null}
function focusStep(d){if(!FO)return;FO.i+=d;if(FO.i<0)FO.i=0;if(FO.i>=FO.ids.length)return renderFocusDone();renderFocus()}
function focusPct(){return !FO||!FO.ids.length?0:Math.round(((FO.i+1)/FO.ids.length)*100)}
function focusBase(s,subtitle,body){const total=FO.ids.length,n=Math.min(FO.i+1,total);$('#modal').innerHTML=`<div class=focusov><div class=focuspanel><div class=focushead><div class=grow><h2>Focus mode</h2><span class=m>${esc(subtitle)}</span></div><span class="lab-save"></span><button class="g lab-retry" style="display:none" onclick="flushStudentWrites()">Retry save</button><span class=badge>${n} / ${total}</span><button class=g onclick=closeFocus()>Exit</button></div><div class=focusprogress><span style="width:${focusPct()}%"></span></div>${body}</div></div>`}
function renderFocus(){
 if(!FO)return;const s=focusStudent();if(!s)return renderFocusDone();
 if(!FO.shell?.isConnected){if(FO.type==='att')renderAttendanceFocus(s);else renderGradeFocus(s);FO.shell=$('#modal .focusov');paintSaveState();return}
 const root=FO.shell,set=(sel,v)=>{const el=root.querySelector(sel);if(el)el.textContent=v};
 set('.focushead .badge',`${Math.min(FO.i+1,FO.ids.length)} / ${FO.ids.length}`);
 const bar=root.querySelector('.focusprogress>span');if(bar)bar.style.width=focusPct()+'%';
 const prev=root.querySelector('.focusnav button:first-child, .focusgradeutility button:first-child');if(prev)prev.disabled=FO.i===0;
 set('.focusid',s.sid||'No ID');set('.focusname',s.nm||'Unnamed student');
 if(FO.type==='att'){
  const w=FO.w,v=(s.att||{})[w]||'',status=v==='P'?'Attended':v==='A'?'Absent':v==='X'?'Attended in '+labName((s.alt||{})[w]):'Not marked';
  set('.focusserial','Serial '+(s.sn||'—'));
  const meta=root.querySelector('.focusmeta');if(meta)meta.innerHTML=`<span class=badge>${esc(labName(s.lab))}</span><span class="badge ${v==='A'?'warn':v==='P'||v==='X'?'blue':''}">${esc(status)}</span><span class=badge>Other lab ${altN(s)}/${Math.max(0,+S.cfg.altLabLimit||0)}</span>${s.note?'<span class=badge>📝 Note saved</span>':''}`;
 }else{
  const item=S.cfg.items.find(i=>i.k===FO.k),g=(s.g||{})[FO.k],isAbs=g==='Abs',val=isAbs?'':(g??'');
  FO.entry=val===''?'':String(val);FO.entryFresh=true;
  set('.focusserial','Serial '+(s.sn||'—')+' · '+labName(s.lab));
  const meta=root.querySelector('.focusmeta');if(meta)meta.innerHTML=isAbs?'<span class="badge warn">Current: ABS</span>':val!==''?`<span class="badge blue">Current: ${esc(focusGradePretty(val))} / ${esc(item?.max??'')}</span>`:'<span class=badge>Not graded</span>';
  focusGradeDisplay();
 }
 const noteButton=root.querySelector('.studenttool');if(noteButton)noteButton.onclick=()=>studentDetails(s._);
 paintSaveState();
}
function renderAttendanceFocus(s){const l=S.labs.find(x=>x.id===FO.lab),w=FO.w,v=(s.att||{})[w]||'',status=v==='P'?'Attended':v==='A'?'Absent':v==='X'?'Attended in '+labName((s.alt||{})[w]):'Not marked';const cls=v==='P'?'blue':v==='A'?'warn':v==='X'?'blue':'';focusBase(s,`${l?.name||'Lab'} · Week ${w}${(l?.dates||{})[w]?' · '+shortDate((l.dates||{})[w]):''}`,`<div class=focuscard><div class=focusserial>Serial ${esc(s.sn||'—')}</div><div class=focusid>${esc(s.sid||'No ID')}</div><div class=focusname>${esc(s.nm||'Unnamed student')}</div><div class=focusmeta><span class=badge>${esc(labName(s.lab))}</span><span class="badge ${cls}">${esc(status)}</span><span class=badge>Other lab ${altN(s)}/${Math.max(0,+S.cfg.altLabLimit||0)}</span>${s.note?'<span class=badge>📝 Note saved</span>':''}</div><div class=row style="justify-content:center"><button class=studenttool onclick="studentDetails('${s._}')">Student note / move lab</button></div><div class=focusactions><button class=present onclick="focusAttendanceSave('P')">✓ Attended</button><button class=absent onclick="focusAttendanceSave('A')">✕ Absent</button></div><div class=focusnav><button class=g onclick="focusStep(-1)" ${FO.i===0?'disabled':''}>Previous</button><button class=g onclick="focusStep(1)">Skip / Next</button></div></div>`)}
let focusSaveBusy=0;
async function focusAttendanceSave(v){
 if(!FO||FO.type!=='att')return;
 if(isHoliday(FO.w))return alert('This week is a holiday week. No attendance is taken.');
 if(blockWeekLocked(FO.w)||blockAttendanceControl(FO.lab))return;
 const current=studentById(FO.ids[FO.i]);
 if(!current)return renderFocus();
 if(current.lab!==FO.lab||(current.att||{})[FO.w]==='X'){
  alert('This student was moved or attended another lab. No attendance was changed.');return renderFocus();
 }
 const s=current,w=FO.w,lab=FO.lab,index=FO.i,focus=FO,ref=St(s._),name=s.nm||s.sid||'student',before=(s.att||{})[w]||'';
 // v36: move to the next student immediately; the protected transaction finishes in the background.
 focusSaveBusy++;noteSave('saving');focusStep(1);
 try{
  const result=await db.runTransaction(async transaction=>{
   const snap=await transaction.get(ref);
   if(!snap.exists)throw new Error('Student no longer exists.');
   const cfgSnap=await transaction.get(Cf()),cfg=cfgSnap.exists?cfgSnap.data():{},live=snap.data(),mark=(live.att||{})[w];
   const blocked=attendanceWriteLockMessage(cfg,w,lab);if(blocked)return {blocked,live,cfg};
   if(live.lab!==lab||mark==='X'||(mark||'')!==before)throw Object.assign(new Error('Attendance for '+name+' changed on another device, the student moved labs, or visiting attendance already exists. Existing record protected.'),{code:'focus/skip-visiting'});
   transaction.update(ref,{['att.'+w]:v,['alt.'+w]:FV()});return {saved:true};
  });
  if(result?.blocked){
   restoreAttendanceCell(s._,w,result.live,result.cfg);focusSaveBusy--;noteSave('unsaved',result.blocked);
   if(FO===focus&&FO.i===index+1){FO.i=index;renderFocus()}
   alert('Attendance was not saved.\n\n'+result.blocked);return;
  }
  focusSaveBusy--;if(!focusSaveBusy&&!WQ.pending.size&&!WQ.flight)noteSave('saved');
 }catch(e){
  focusSaveBusy--;
  if(e.code==='focus/skip-visiting'){noteSave('unsaved',e.message);alert(e.message)}
  else{noteSave('unsaved','Attendance for '+name+' was not saved: '+e.message);alert('Attendance for '+name+' was NOT saved: '+e.message)}
 }
}
function renderGradeFocus(s){const item=S.cfg.items.find(i=>i.k===FO.k),g=(s.g||{})[FO.k],isAbs=g==='Abs',val=isAbs?'':(g??'');const lk=gradeLockBlocksMe(FO.k);FO.entry=val===''?'':String(val);FO.entryFresh=true;const total=FO.ids.length,n=Math.min(FO.i+1,total);$('#modal').innerHTML=`<div class=focusov><div class="focuspanel gradefocus"><div class=focushead><div class=grow><h2>Focus grading</h2><span class=m>${esc(item?.n||'Score')} · ${esc(FO.scope?labName(FO.scope):'All students')}</span></div><span class="lab-save"></span><button class="g lab-retry" style="display:none" onclick="flushStudentWrites()">Retry save</button><span class=badge>${n} / ${total}</span><button class=g onclick=closeFocus()>Exit</button></div><div class=focusprogress><span style="width:${focusPct()}%"></span></div><div class="focuscard gradeidentity"><div class=focusserial>Serial ${esc(s.sn||'—')} · ${esc(labName(s.lab))}</div><div class=focusid>${esc(s.sid||'No ID')}</div><div class=focusname>${esc(s.nm||'Unnamed student')}</div><div class=focusmeta>${isAbs?'<span class="badge warn">Current: ABS</span>':val!==''?`<span class="badge blue">Current: ${esc(focusGradePretty(val))} / ${esc(item?.max??'')}</span>`:'<span class=badge>Not graded</span>'}</div><div class=row style="justify-content:center"><button class=studenttool onclick="studentDetails('${s._}')">${s.note?'📝 Read student note':'✎ Student note / move lab'}</button></div></div>${lk?'<div class=focuslocked>🔒 '+esc(gradeLockMessage(FO.k))+'</div>':''}<div class=focusgradeconsole><div class=focusgradedisplayrow><div class=focusgradedisplaywrap><div class=focusgradedisplaylabel>Score</div><div id=fgdisplay class=focusgradedisplay>${esc(focusGradePretty(FO.entry)||'—')}</div></div><div class=focusgrademax>${item?.max?`/ ${esc(item.max)}`:'Score'}</div></div><div class=focusgradework><div class=focuskeypad><button onclick="focusGradeKey('1')">1</button><button onclick="focusGradeKey('2')">2</button><button onclick="focusGradeKey('3')">3</button><button class=fraction aria-label="Add one quarter" onclick="focusGradeFraction(.25)">¼</button><button onclick="focusGradeKey('4')">4</button><button onclick="focusGradeKey('5')">5</button><button onclick="focusGradeKey('6')">6</button><button class=fraction aria-label="Add one half" onclick="focusGradeFraction(.5)">½</button><button onclick="focusGradeKey('7')">7</button><button onclick="focusGradeKey('8')">8</button><button onclick="focusGradeKey('9')">9</button><button class=fraction aria-label="Add three quarters" onclick="focusGradeFraction(.75)">¾</button><button class=softkey onclick="focusGradeKey('.')">.</button><button onclick="focusGradeKey('0')">0</button><button class=softkey aria-label="Backspace" onclick=focusGradeBack()>⌫</button><button class=entryclear aria-label="Clear current entry" onclick=focusGradeEntryClear()>C</button></div><div class=focusgradeprimary><button class=absent onclick=focusGradeAbs() ${lk?'disabled':''}>ABS & Next</button><button onclick=focusGradeSave() ${lk?'disabled':''}>Save & Next</button></div><div class=focusgradeutility><button onclick="focusStep(-1)" ${FO.i===0?'disabled':''}>Previous</button><button onclick="focusStep(1)">Skip / Next</button><button class=clear onclick=focusGradeClear()>Clear score</button></div></div><div class=focusgradehint>¼, ½ and ¾ add to the current score. C clears only the typed entry; Clear score removes the saved grade.</div></div></div></div>`}
function focusGradePretty(v){if(v===null||v===undefined||v==='')return '';const raw=String(v);if(raw.endsWith('.'))return raw;const n=Number(raw);if(!Number.isFinite(n))return raw;const q=Math.round(n*4);if(Math.abs(n*4-q)>1e-8)return raw;const whole=Math.trunc(q/4),rem=Math.abs(q%4),f=rem===1?'¼':rem===2?'½':rem===3?'¾':'';if(!f)return String(whole);return whole===0?f:String(whole)+f}
function focusGradeDisplay(){const e=$('#fgdisplay');if(e)e.textContent=focusGradePretty(FO?.entry)||'—'}
function focusGradeFraction(add){if(!FO||FO.type!=='gr')return;let raw=String(FO.entry??'').trim(),base=raw===''?0:Number(raw);if(!Number.isFinite(base))base=parseFloat(raw)||0;const n=Math.round((base+Number(add))*100)/100;FO.entry=String(n);FO.entryFresh=false;focusGradeDisplay()}
function focusGradeEntryClear(){if(!FO||FO.type!=='gr')return;FO.entry='';FO.entryFresh=false;focusGradeDisplay()}
function focusGradeKey(k){if(!FO||FO.type!=='gr')return;let v=String(FO.entry??'');if(FO.entryFresh){if(k==='.')v=v&&!v.includes('.')?v+'.':'0.';else v=k;FO.entryFresh=false}else if(k==='.') {if(v.includes('.'))return;v=v?v+'.':'0.'}else{if(v==='0')v=k;else v+=k}if(v.length>8)return;FO.entry=v;focusGradeDisplay()}
function focusGradeBack(){if(!FO||FO.type!=='gr')return;const v=String(FO.entry??'');FO.entryFresh=false;FO.entry=v.slice(0,-1);focusGradeDisplay()}
async function focusGradeSave(){if(!FO)return;const s=focusStudent(),item=S.cfg.items.find(i=>i.k===FO.k),raw=String(FO.entry??'').trim();if(!s||!item)return;if(blockGradeLocked(FO.k))return renderFocus();if(raw==='')return alert('Enter a grade, choose ABS, or use Skip / Next.');const n=+raw;if(Number.isNaN(n))return alert('Enter a numeric grade.');if(n<0)return alert('Grade cannot be below 0.');if(item.max>0&&n>+item.max)return alert(`Grade cannot exceed ${item.max}.`);queueStudentWrite(s._,{['g.'+FO.k]:n});focusStep(1)}
async function focusGradeAbs(){if(!FO)return;const s=focusStudent();if(!s)return;if(blockGradeLocked(FO.k))return renderFocus();queueStudentWrite(s._,{['g.'+FO.k]:'Abs'});focusStep(1)}
async function focusGradeClear(){if(!FO)return;const s=focusStudent();if(!s)return;if(blockGradeLocked(FO.k))return renderFocus();queueStudentWrite(s._,{['g.'+FO.k]:DEL});FO.entry='';FO.entryFresh=true;renderFocus()}
function renderFocusDone(){if(!FO)return;FO.shell=null;const t=FO.type==='att'?'Attendance focus complete':'Grading focus complete';$('#modal').innerHTML=`<div class=focusov><div class=focuspanel><div class=focusdone><div class=big>✓</div><h2>${t}</h2><p class=m>You reached the end of this student list.</p><div class=row style="justify-content:center"><button onclick="FO.i=0;renderFocus()">Start again</button><button class=g onclick=closeFocus()>Close</button></div></div></div></div>`}


