/* ---------- attendance ---------- */
function vAtt(){const l=S.labs.find(x=>x.id===S.lab),W=S.cfg.weeks,lim=Math.max(0,+S.cfg.altLabLimit||0),thr=Math.max(0,+S.cfg.absenceWarn||0);
 if(!currentSharedWeek())return `<div class=card><h2>Set the shared attendance week</h2><p>The current week has not been configured in Firebase yet. To prevent accidental Week 1 attendance, attendance entry is paused until an administrator selects the correct starting week. Existing student records and grades remain unchanged.</p>${S.admin?sharedWeekSelector():'<p class=m>Please ask the LabTrack administrator to set the shared week.</p>'}</div>`;
 if(!l)return `<div class="card att-h5"><div class=att-h5-head><div class=att-h5-lab><div style="font-size:18px;font-weight:800">No labs yet</div><div class=m style="margin-top:5px">Add your first lab to start attendance.</div></div><button class=att-h5-icon title="Add lab" onclick=addLab()>＋</button></div></div>`;
 const visitors=S.studs.filter(s=>s.lab!==l.id&&(s.att||{})[S.aw]=='X'&&(s.alt||{})[S.aw]===l.id).sort(serialCmp),all=LS(l.id),shown=attStudents(),universal=attendanceUniversalMatches(),foreign=S.aq?universal.filter(s=>s.lab!==l.id):[],flagged=all.filter(s=>absN(s)>thr).length,locked=weekLockedFor(S.aw),weekShut=weekLockBlocksMe(S.aw),canTake=attendanceControlOpen(l.id);
 const visitingFocusSkipped=all.filter(s=>(s.att||{})[S.aw]==='X').length,visible=shown.slice(0,pageLimit('att',S.lab+'|'+S.aq));
 const searchText=!S.aq?`Showing ${all.length}`:shown.length?`Showing ${shown.length} in ${l.name}`:foreign.length?`Found ${foreign.length} in other ${foreign.length===1?'lab':'labs'}`:'No students match';
 return `<div class="card att-h5"><div class=att-h5-head><div class=att-h5-lab><select class=att-h5-labselect onchange="selectAttendanceLab(this.value)">${S.labs.map(x=>`<option value="${x.id}" ${x.id===S.lab?'selected':''}>${esc(x.name)}</option>`).join('')}</select><div class=att-h5-place><span>Place</span><input data-f=lp value="${esc(l.place)}" placeholder="Not set" onchange="db.doc('labs/${l.id}').update({place:this.value})"></div></div><div class=att-h5-labtools><button class=att-h5-icon title="Add lab" onclick=addLab()>＋</button><button class="att-h5-icon danger" title="Remove this lab" onclick=delLab()>×</button></div></div>
 <div class=att-h5-session><div class=att-h5-session-title><span>Attendance session · Shared default: Week ${currentSharedWeek().week}${S.aw!==currentSharedWeek().week?' · Viewing Week '+S.aw:''}</span><span class="badge ${locked?'warn':'blue'}">${locked?(weekShut?'Locked':'Locked · you can edit'):'Unlocked'}</span></div><div class=att-h5-session-body><label>Session week<select onchange="selectAttendanceWeek(this.value)">${rng(W).map(w=>`<option value="${w}" ${w===S.aw?'selected':''}>Week ${w}${isHoliday(w)?' · Holiday':''}</option>`).join('')}</select></label><label>Session date<input type=date data-f=wd value="${esc((l.dates||{})[S.aw]||'')}" onchange="setWeekDate(${S.aw},this.value)"></label>${S.admin?`<button class="g weeklock" onclick="openTab('access')">Access…</button>`:'<span></span>'}</div></div>
 ${!canTake?`<div class="lockbanner attcontrolnote">🔒 ${esc(attendanceControlMessage(l.id))}</div>`:''}${isHoliday(S.aw)?`<div class=holidaybar>Week ${S.aw} is a holiday / exam week. No attendance is taken and it is not counted.</div>`:''}<div class=att-h5-actions><button class="g grow" onclick=startAttendanceFocus() ${weekShut||!canTake||isHoliday(S.aw)?'disabled':''}>Focus mode${S.aq?' · filtered':''}</button><button class=grow onclick=startQrAttendance() ${weekShut||!canTake||isHoliday(S.aw)?'disabled':''}>▣ Scan QR</button><button class=grow onclick=visitorModal() ${weekShut||!canTake||isHoliday(S.aw)?'disabled':''}>+ Visiting student</button>${flagged?`<span class="badge warn">⚠ ${flagged} warning${flagged==1?'':'s'}</span>`:''}</div><div class=att-h5-policy><span class="badge blue">Other-lab allowance: ${lim}</span>${visitingFocusSkipped?`<span class="badge blue">Focus skips ${visitingFocusSkipped} visiting student${visitingFocusSkipped===1?'':'s'} this week</span>`:''}<span class=badge>Warning after &gt; ${thr} absences</span></div>
 <div class="searchbar searchwide"><input data-f=aq value="${esc(S.aq)}" placeholder="Search all labs by serial, ID or name" oninput="searchAttendanceInput(this.value)"><span class=searchcount>${esc(searchText)}</span>${S.aq?'<button class=g onclick="S.aq=\'\';externalSearchDocs=[];render()">Clear</button>':''}${S.aq&&!directoryReady?'<button class=g onclick=searchAllLabsExplicit()>Search all labs (full read)</button>':''}${externalSearchState?'<span class=m>'+esc(externalSearchState)+'</span>':''}${!directoryReady?`<span class=m>${esc(directoryError||'Compact directory initializing; full search is available if needed.')}</span>`:''}</div>
 <details class=att-h5-tools><summary>Lab tools</summary><div class=row><input id=a1 data-f=a1 placeholder=Serial style="width:70px"><input id=a2 data-f=a2 placeholder=ID style="width:110px"><input id=a3 data-f=a3 placeholder=Name><button onclick=addSt()>Add student</button></div><div class=row><button class=g onclick=exLab()>Export this lab (Excel)</button><button class=g onclick=openQrStickers()>QR stickers</button></div><p class=m>Imports, reports and backups are now in the <b>Data</b> tab.</p></details>${visitors.length?`<div class=visitlist><b>Visitors in Week ${S.aw}${(l.dates||{})[S.aw]?' · '+esc(shortDate((l.dates||{})[S.aw])):''}</b>${visitors.map(s=>`<div class=visititem><span>${esc(s.nm)} <span class=m>(${esc(s.sid||'no ID')} · home: ${esc(labName(s.lab))})</span></span><button class=g onclick="clearVisitor('${s._}',${S.aw})" ${weekShut||!canTake?'disabled':''}>Remove</button></div>`).join('')}</div>`:''}</div>
 ${shown.length?`<div class=studenttable><div class=studenthdr><div>Serial</div><div>ID</div><div>Name</div></div>${visible.map(s=>{const a=s.att||{},ac=attN(s),bc=absN(s),xc=altN(s),flag=bc>thr;return `<div class=studentgroup><div class=studentmain><div class=serialcell>${esc(s.sn||'—')}</div><div class=idcell>${esc(s.sid||'—')}</div><div class="namecell ${flag?'flagname':''}"><div class=studentname>${esc(s.nm||'Unnamed student')}</div><div class=rowmeta><span class="badge blue">Att ${ac}</span>${s.st&&s.st!==SL[0]?`<span class="badge warn">${esc(s.st)}</span>`:''}${flag?`<button class=warnbtn onclick="warnStudent('${s._}')">⚠ Abs ${bc}</button>`:`<span class=badge>Abs ${bc}</span>`}<span class="badge ${xc>=lim&&lim>0?'warn':'blue'}">Other ${xc}/${lim}</span><button class=studenttool onclick="studentDetails('${s._}')">${s.note?'📝 Note / Move':'✎ Note / Move'}</button></div></div></div><div class=studentdetail><div class=syncstrip onpointerdown="syncDragStart(event,this)" onpointermove="syncDragMove(event)" onpointerup="syncDragEnd(event)" onpointercancel="syncDragEnd(event)" onwheel="syncWheel(event)"><div class=syncinner>${rng(W).map(w=>{const v=a[w]||'',title=(l.dates||{})[w]?`Week ${w} · ${shortDate((l.dates||{})[w])}`:`Week ${w}`,extra=v=='X'?` · Attended in ${labName((s.alt||{})[w])}`:'';return `<div class=attcell><button title="${esc(title+extra)}" class="attplain ${isHoliday(w)?'H':v}" ${weekLockBlocksMe(w)||!canTake||isHoliday(w)?'disabled':''} onclick="if(syncClickGuard())return;mark('${s._}',${w},'${v}')"><span class=attweek>W${w}${weekLockedFor(w)?' 🔒':''}</span><span class=attmark>${isHoliday(w)?'H':v=='P'?'✓':v=='A'?'✕':v=='X'?'↗':'·'}</span></button></div>`}).join('')}</div></div></div></div>`}).join('')}</div>`:(foreign.length?'':'<div class="card emptyresults">No students match in the selected lab.</div>')}${foreign.length?`<div class=externalresults><div class=externalresults-title>Student${foreign.length===1?'':'s'} found outside ${esc(l.name)}</div>${foreign.slice(0,80).map(s=>`<div class=externalstudent><div><div class=externalstudent-name>${esc(s.nm||'Unnamed student')}</div><div class=externalstudent-meta>Serial ${esc(s.sn||'—')} · ID ${esc(s.sid||'—')}</div></div><div class=externalstudent-action><span class=badge>${esc(labName(s.lab))}</span><button onclick="goToAttendanceLab('${s.lab}')">Go to ${esc(labName(s.lab))}</button></div></div>`).join('')}</div>${foreign.length>80?`<div class=m style="padding:10px">Showing 80 of ${foreign.length} matches. Refine the search to see more.</div>`:''}`:''}${moreStudents('att',shown.length,visible.length)}`}

function setWeekDate(w,v){if(!S.lab)return;if(blockWeekLocked(w)||blockAttendanceControl(S.lab)){renderSoon();return}db.doc('labs/'+S.lab).update({['dates.'+w]:v})}
function goToAttendanceLab(id){if(!S.labs.some(l=>l.id===id))return;const q=S.aq;selectAttendanceLab(id);S.aq=q;renderSoon()}
function attendanceWriteLockMessage(cfg,w,labId){
 const uid=S.user?.uid,key=String(+w||''),weekMap=cfg?.weekLocks&&typeof cfg.weekLocks==='object'&&!Array.isArray(cfg.weekLocks)?cfg.weekLocks:{};
 let wk=weekMap[key];if(!wk&&cfg?.locked?.[key]===true)wk={openTo:[]};
 if(wk&&!lockOpenTo(wk).includes(uid)){
  const day=lockDay(wk),who=wk.byName||'',list=lockOpenTo(wk),when=`Week ${w} is locked${day?' since '+day:''}${who?' by '+who:''}.`;
  return !list.length?`${when} Nobody can take or change attendance in it. Only the admin can unlock it.`
   :S.admin?`${when} Only ${instrNames(list)} can take or change attendance in it. You can change this in the Access tab.`
   :`${when} Only the instructors the admin chose can take or change attendance in it.`;
 }
 const controlMap=cfg?.attControl&&typeof cfg.attControl==='object'&&!Array.isArray(cfg.attControl)?cfg.attControl:{};
 const list=lockOpenTo(controlMap[labId]);
 if(list.length&&!list.includes(uid))return S.admin?`Attendance for ${labName(labId)} is limited to ${instrNames(list)}. You can change this in the Access tab.`
  :`Attendance for ${labName(labId)} is limited to chosen instructors. You can see this lab, but you cannot take or change its attendance.`;
 return '';
}
function restoreAttendanceCell(id,w,live,cfg){
 if(cfg&&typeof cfg==='object')S.cfg={...S.cfg,weekLocks:cfg.weekLocks||{},locked:cfg.locked||{},attControl:cfg.attControl||{}};
 const s=S.studs.find(x=>x._===id);if(!s||!live)return;
 s.att={...(s.att||{})};s.alt={...(s.alt||{})};
 const att=(live.att||{})[w],alt=(live.alt||{})[w];
 if(att===undefined)delete s.att[w];else s.att[w]=att;
 if(alt===undefined)delete s.alt[w];else s.alt[w]=alt;
}
async function mark(id,w,cur){
 if(blockWeekLocked(w))return;
 const who=S.studs.find(s=>s._===id),labId=S.lab;if(who&&blockAttendanceControl(labId))return;
 if(isHoliday(w))return alert('Week '+w+' is a holiday week. No attendance is taken.');
 if(cur==='X'&&!confirm('This student attended another lab this week. Remove that visiting attendance?'))return;
 const n=cur===''?'P':cur==='P'?'A':'';
 try{
  const result=await db.runTransaction(async tx=>{
   const ref=St(id),snap=await tx.get(ref);if(!snap.exists)throw new Error('Student no longer exists.');
   const cfgSnap=await tx.get(Cf()),cfg=cfgSnap.exists?cfgSnap.data():{},live=snap.data(),current=(live.att||{})[w]||'';
   const blocked=attendanceWriteLockMessage(cfg,w,labId);
   if(blocked)return {blocked,live,cfg};
   if(current!==cur)throw new Error('Another instructor changed this attendance mark. Refresh and review the latest status before trying again.');
   tx.update(ref,{['att.'+w]:n===''?FV():n,['alt.'+w]:FV()});return {saved:true};
  });
  if(result?.blocked){restoreAttendanceCell(id,w,result.live,result.cfg);renderSoon();return alert('Attendance was not saved.\n\n'+result.blocked)}
 }catch(e){alert('Attendance was not overwritten: '+e.message)}
}
function addLab(){const n=prompt('Lab name or number');if(n)db.collection('labs').add({name:n.trim(),place:'',dates:{}}).then(r=>{S.lab=r.id})}
async function delLab(){if(!loadedStudents)return alert('Wait for the lab roster to load.');if(!confirm('Remove this lab and all its students?'))return;try{const affected=LS(S.lab),b=db.batch();affected.forEach(s=>b.delete(St(s._)));b.delete(db.doc('labs/'+S.lab));await b.commit();await safelyPublishDirectory(affected.map(x=>({_ :x._,deleted:true})));invalidateRosterCache()}catch(e){alert('Could not remove lab: '+e.message)}}
function nextSerialNumber(roster=S.studs){const used=new Set(roster.map(s=>+s.sn).filter(n=>Number.isInteger(n)&&n>0));let i=1;while(used.has(i))i++;return i}
async function addSt(){
 const nm=$('#a3')?.value.trim()||'',sid=$('#a2')?.value.trim()||'';
 if(!nm&&!sid)return;if(!sid)return alert('A student ID is required to prevent duplicate student records.');
 try{
  const existing=await db.collection('students').where('sid','==',sid).limit(2).get({source:'server'});
  if(!existing.empty)return alert('This student ID already exists. Move the existing student instead of duplicating the record.');
  const ref=db.collection('students').doc(sisNewDocId(sid));
  const created=await db.runTransaction(async tx=>{
   const snap=await tx.get(ref);if(snap.exists)return false;
   tx.set(ref,{lab:S.lab,sn:'',sid,nm,att:{},alt:{},g:{}});return true;
  });
  if(!created)return alert('That student was just added on another device.');
  await safelyPublishDirectory([{_:ref.id,lab:S.lab,sn:'',sid,nm}]);invalidateRosterCache();renderSoon();alert('Student added. Upload their lecture SIS roster to assign the correct course serial.');
 }catch(e){alert('Could not add student: '+e.message)}
}
async function delSt(id){if(!confirm('Remove this student?'))return;try{await St(id).delete();await safelyPublishDirectory([{_:id,deleted:true}]);invalidateRosterCache()}catch(e){alert('Delete failed: '+e.message)}}
let VISITOR={pool:[],query:'',selected:null};
async function visitorModal(){const l=S.labs.find(x=>x.id===S.lab),w=S.aw;if(!l)return;if(blockWeekLocked(w)||blockAttendanceControl(S.lab))return;VISITOR.query='';VISITOR.selected=null;try{const rows=directoryReady?mergedDirectoryPool():await allStudentsOnce();if(S.lab!==l.id||S.aw!==w)return;VISITOR.pool=rows.filter(s=>s.lab!==S.lab).sort(serialCmp);if(!VISITOR.pool.length)return alert('There are no students in other labs.');}catch(e){return alert('Could not search students from other labs: '+e.message)}$('#modal').innerHTML=`<div class=visitorov role=dialog aria-modal=true aria-label="Add visiting student"><div class=visitorpanel><div class=visitorhead><div class=grow><h3>Add visiting student</h3><div class=m>Week ${w}${(l.dates||{})[w]?' · '+esc(shortDate((l.dates||{})[w])):''} · attending ${esc(l.name)}</div></div><button type=button class=g onclick=closeVisitor()>Close</button></div><input id=visitorSearch class=visitorsearch type=search inputmode=search autocomplete=off autocorrect=off autocapitalize=off spellcheck=false placeholder="Search serial, ID, name or home lab"><div class=visitorhint>All labs are searchable. Select a student to check their live attendance before saving.</div><div id=visitorResults class=visitorresults></div></div></div>`;const inp=$('#visitorSearch'),handler=()=>renderVisitorResults(inp?.value||'');if(inp){inp.addEventListener('input',handler,{passive:true});inp.addEventListener('keyup',handler,{passive:true});inp.addEventListener('search',handler,{passive:true})}renderVisitorResults('');setTimeout(()=>{try{inp?.focus({preventScroll:true})}catch(_){try{inp?.focus()}catch(__){}}},80)}
function closeVisitor(){$('#modal').innerHTML=''}
function renderVisitorResults(q){VISITOR.query=String(q??'');const nq=norm(q),box=$('#visitorResults');if(!box)return;const list=VISITOR.pool.filter(s=>{if(!nq)return true;const hay=norm(`${s.sn||''} ${s.sid||''} ${s.nm||''} ${labName(s.lab)}`);return hay.includes(nq)}).slice(0,200);box.innerHTML=list.length?list.map(s=>`<button type=button class="visitorrow ${VISITOR.selected===s._?'visitorselected':''}" onclick="selectVisitor('${s._}')"><span class=visitorserial>${esc(s.sn||'—')}</span><span class=visitormain><b>${esc(s.nm||'Unnamed student')}</b><small>${esc(s.sid||'No ID')}</small></span><span class=visitorlab>${esc(labName(s.lab))}</span></button>`).join(''):`<div class=visitorempty>No student matches this search.</div>`}
function filterVisitor(q){renderVisitorResults(q)}
async function selectVisitor(id){
 VISITOR.selected=id;const box=$('#visitorResults');if(!box)return;
 box.innerHTML='<div class=visitorempty>Checking latest student attendance…</div>';
 try{
  const snap=await St(id).get({source:'server'});
  if(VISITOR.selected!==id||!$('#visitorResults'))return;
  if(!snap.exists)throw new Error('Student record no longer exists.');
  const s={_:snap.id,...snap.data()};if(s.lab===S.lab)throw new Error('Student is now assigned to this lab. Use normal attendance.');
  const used=altN(s),lim=Math.max(0,+S.cfg.altLabLimit||0),w=S.aw,cur=(s.att||{})[w]||'',where=cur==='X'?labName((s.alt||{})[w]):cur==='P'?'Present in home lab':cur==='A'?'Absent in home lab':'Not marked';
  box.innerHTML=`<div class=visitorchoice><h3>${esc(s.nm||'Unnamed student')}</h3><div class=m>${esc(s.sid||'No ID')} · Serial ${esc(s.sn||'—')} · Home: ${esc(labName(s.lab))}</div><div class=row><span class="badge ${used>=lim&&lim>0?'warn':'blue'}">Other-lab attendance ${used}/${lim}</span><span class=badge>${esc(where)}</span></div><div class=row><button type=button onclick="saveVisitor('${s._}')">Mark attended here</button><button type=button class=g onclick="renderVisitorResults(VISITOR.query)">Back to results</button></div></div>`;
 }catch(e){if(VISITOR.selected===id&&$('#visitorResults'))$('#visitorResults').innerHTML=`<div class=visitorempty>${esc(e.message)} <button class=g onclick="renderVisitorResults(VISITOR.query)">Back</button></div>`}
}
async function saveVisitor(id){
 if(blockWeekLocked(S.aw)||blockAttendanceControl(S.lab))return;
 if(isHoliday(S.aw))return alert('Week '+S.aw+' is a holiday week. No attendance is taken.');
 id=id||VISITOR.selected;const chosen=VISITOR.pool.find(x=>x._===id);if(!chosen)return alert('Choose a student.');
 const w=S.aw,lim=Math.max(0,+S.cfg.altLabLimit||0),here=S.lab;
 try{
  // No separate read before transaction, and do not silently replace
  // another instructor's existing visiting attendance.
  const result=await db.runTransaction(async tx=>{
   const ref=St(id),doc=await tx.get(ref);if(!doc.exists)throw new Error('Student no longer exists.');
   const cfgSnap=await tx.get(Cf()),cfg=cfgSnap.exists?cfgSnap.data():{},s=doc.data(),cur=(s.att||{})[w]||'',oldAlt=(s.alt||{})[w],used=rng(S.cfg.weeks).filter(k=>(s.att||{})[k]==='X').length;
   const blocked=attendanceWriteLockMessage(cfg,w,here);if(blocked)return {blocked,live:s,cfg};
   if(s.lab===here)throw new Error('Student is now enrolled in this lab. Mark attendance normally.');
   if(cur==='X'&&oldAlt===here)return 'already';
   if(cur==='X'||cur==='P')throw new Error('Student has already attended another lab. Their record is protected.');
   if(lim<1||used>=lim)throw new Error(`Other-lab allowance reached (${used}/${lim}).`);
   tx.update(ref,{['att.'+w]:'X',['alt.'+w]:here});return 'saved';
  });
  if(result?.blocked){restoreAttendanceCell(id,w,result.live,result.cfg);renderSoon();return alert('Attendance was not saved.\n\n'+result.blocked)}
  invalidateRosterCache();closeVisitor();if(result==='already')alert('This student is already marked as visiting this lab.');
 }catch(e){alert('Visiting attendance not changed: '+e.message)}
}
async function clearVisitor(id,w){
 if(isHoliday(w))return;
 if(blockWeekLocked(w)||blockAttendanceControl(S.lab))return;
 try{
  const result=await db.runTransaction(async tx=>{
   const ref=St(id),d=await tx.get(ref);if(!d.exists)return null;
   const cfgSnap=await tx.get(Cf()),cfg=cfgSnap.exists?cfgSnap.data():{},s=d.data(),blocked=attendanceWriteLockMessage(cfg,w,S.lab);
   if(blocked)return {blocked,live:s,cfg};
   if((s.att||{})[w]!=='X'||(s.alt||{})[w]!==S.lab)throw new Error('Visiting attendance changed elsewhere. No record was deleted.');
   tx.update(ref,{['att.'+w]:FV(),['alt.'+w]:FV()});return {saved:true};
  });
  if(result?.blocked){restoreAttendanceCell(id,w,result.live,result.cfg);renderSoon();return alert('Attendance was not saved.\n\n'+result.blocked)}
 }catch(e){alert(e.message)}
}
async function warnStudent(id){const s=S.studs.find(x=>x._===id);if(!s)return;const n=absN(s),t=Math.max(0,+S.cfg.absenceWarn||0),msg=`Attendance warning: ${s.nm}${s.sid?' ('+s.sid+')':''} has ${n} recorded absences, exceeding the course threshold of ${t}. Please review your attendance record.`;try{if(navigator.share){await navigator.share({title:'Attendance warning',text:msg});return}if(navigator.clipboard){await navigator.clipboard.writeText(msg);alert('Warning copied. You can paste it into WhatsApp, email, or another message.');return}}catch(e){if(e?.name==='AbortError')return}prompt('Copy this warning:',msg)}

