/* ---------- Excel import / export ---------- */

/* Global serial coordination is locked in cfg/main, which already allows admin writes.
   Lock lives on the same shared Firebase document across all devices. */
function lectureComparator(a,b){
 const x=Number(a.lecture),y=Number(b.lecture),lx=Number.isInteger(x)&&x>0?x:1e9,ly=Number.isInteger(y)&&y>0?y:1e9;
 if(lx!==ly)return lx-ly;
 const id=String(a.sid||'').localeCompare(String(b.sid||''),undefined,{numeric:true,sensitivity:'base'});
 return id||String(a.nm||'').localeCompare(String(b.nm||''),undefined,{numeric:true,sensitivity:'base'});
}
async function withSerialLock(work){
 if(!S.admin)throw new Error('Only a LabTrack administrator can change course serial numbers.');
 const ref=Cf(),token=`${S.user.uid}_${Date.now()}_${Math.random().toString(36).slice(2)}`;
 const now=Date.now();
 await db.runTransaction(async tx=>{
  const d=await tx.get(ref);if(!d.exists)throw new Error('Course configuration is missing.');
  const lock=d.data().serialImportLock;
  if(lock&&Number(lock.expiresAt)>now)throw new Error('Another instructor is assigning course serials. Try again after they finish.');
  tx.update(ref,{serialImportLock:{token,owner:S.user.uid,expiresAt:now+30*60*1000}});
 });
 try{return await work()}
 finally{
  try{await db.runTransaction(async tx=>{
   const d=await tx.get(ref);if(d.exists&&d.data().serialImportLock?.token===token)tx.update(ref,{serialImportLock:FV()});
  })}catch(e){console.warn('Serial lock release failed, will expire automatically',e)}
 }
}
/* v37: renumber without asking (used after removing a student). Archived students are left out. */
async function renumberSerialsQuiet(){
 return withSerialLock(async()=>{
  const all=(await allStudentsOnce({fresh:true})).filter(x=>!x.archived),sorted=[...all].sort(lectureComparator),ops=[];
  sorted.forEach((s,i)=>{if(String(s.sn||'')!==String(i+1))ops.push({t:'update',ref:St(s._),data:{sn:String(i+1)}})});
  await commitOps(ops);const byId=new Map(all.map(x=>[x._,x]));await safelyPublishDirectory(ops.map(o=>({...byId.get(o.ref.id),...o.data})));invalidateRosterCache();return ops.length;
 });
}
async function generateSerials(mode='all'){
 if(!S.admin)return alert('Only an administrator can assign course serials.');
 if(!confirm('Renumber students globally by Lecture 1, then Lecture 2, and so on, with Student IDs ascending inside each lecture? Students without a lecture are placed last. Student grades and lab assignments will not change.'))return;
 try{const changed=await withSerialLock(async()=>{
  const all=(await allStudentsOnce({fresh:true})).filter(x=>!x.archived),sorted=[...all].sort(lectureComparator),ops=[];
  sorted.forEach((s,i)=>{if(String(s.sn||'')!==String(i+1))ops.push({t:'update',ref:St(s._),data:{sn:String(i+1)}})});
  await commitOps(ops);const sourceById=new Map(all.map(x=>[x._,x]));await safelyPublishDirectory(ops.map(o=>({...sourceById.get(o.ref.id),...o.data})));invalidateRosterCache();return ops.length;
 });alert(`Updated ${changed} serial numbers in lecture order.`)}catch(e){alert('Serial numbering stopped: '+e.message)}
}
function parse(rows){if(!rows.length)return[];const h=rows[0].map(x=>String(x).toLowerCase().trim()),f=r=>h.findIndex(x=>r.test(x));
 let c={sn:f(/serial|^sn$|^no\.?$|^#$/),sid:f(/\bid\b|code/),nm:f(/name/)},st=1;if(c.sid<0&&c.nm<0){st=0;c=rows[0].length>2?{sn:0,sid:1,nm:2}:{sn:-1,sid:0,nm:1}}
 return rows.slice(st).filter(r=>r.some(x=>x!=='')).map(r=>({sn:c.sn<0?'':String(r[c.sn]??'').trim(),sid:c.sid<0?'':String(r[c.sid]??'').trim(),nm:c.nm<0?'':String(r[c.nm]??'').trim()}))}
/* Course serial files exported for this course may contain only ID + Name.
   In that format, the student's serial is the 1-based order of the data rows. */
function parseCourseSerials(rawRows){
 if(!rawRows.length)return {rows:[],source:'none'};
 const h=rawRows[0].map(x=>String(x??'').toLowerCase().trim());
 const hasSerial=h.some(x=>/serial|^sn$|^no\.?$|^#$/.test(x));
 const rows=parse(rawRows);
 if(hasSerial)return {rows,source:'column'};
 return {rows:rows.map((q,i)=>({...q,sn:String(i+1)})),source:'row-order'}
}
function parseSisRoster(text){
 const clean=v=>String(v??'').replace(/\u00a0/g,' ').replace(/\s+/g,' ').trim(),out=[],seen=new Set();
 const add=(cells)=>{if(cells.length<3)return;const sid=clean(cells[1]),nm=clean(cells[2]);if(/^id$/i.test(sid)||/^name$/i.test(nm)||(!sid&&!nm))return;if(!sid||!nm){(out.invalid||(out.invalid=[])).push({sn:'',sid,nm});return}const k=norm(sid);if(!k)return;if(seen.has(k)){(out.duplicates||(out.duplicates=[])).push({sn:'',sid,nm});return}seen.add(k);out.push({sn:'',sid,nm})};
 try{const d=new DOMParser().parseFromString(String(text||''),'text/html');for(const tr of d.querySelectorAll('table tr'))add([...tr.children].filter(x=>/^(TD|TH)$/i.test(x.tagName)).map(x=>x.textContent||''))}catch(e){}
 if(out.length)return out;
 /* Oracle SIS exports an HTML table with an .xls extension and may omit closing </tr> tags. */
 const decode=x=>{const d=new DOMParser().parseFromString('<body>'+x+'</body>','text/html');return d.body.textContent||''};
 for(const part of String(text||'').split(/<tr\b[^>]*>/i).slice(1)){const cells=[...part.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(m=>decode(m[1]));add(cells)}
 return out
}
async function commitOps(ops){for(let i=0;i<ops.length;i+=400){const b=db.batch();for(const o of ops.slice(i,i+400)){if(o.t=='delete')b.delete(o.ref);else if(o.t=='set')b.set(o.ref,o.data);else b.update(o.ref,o.data)}await b.commit()}}

/* v35: staged SIS reconciliation. Lecture files alone define enrollment. Lab files
   only provide placement; no destructive action is taken during staging. */
const SIS_STAGE={lectures:new Map(),labs:new Map(),busy:false};
function openSISWorkspace(){
 if(!S.admin)return alert('Only administrators can reconcile SIS enrollment.');
 const lectures=[...SIS_STAGE.lectures].sort((a,b)=>a[0]-b[0]),labs=[...SIS_STAGE.labs];
 $('#modal').innerHTML=`<div class=ov><div class="card roster-dialog"><h2>SIS enrollment reconciliation</h2>
 <p class=m>Stage the COMPLETE set of lecture rosters first. Only lecture rosters decide whether a student is enrolled. Lab files determine official placement and never create or remove enrollment.</p>
 <label>Lecture number<input id=stageLectureNum type=number min=1 value="${lectures.length+1}"></label>
 <label>Lecture SIS file (.xls / .xlsx)<input id=stageLectureFile type=file accept=".xls,.xlsx"></label>
 <button onclick=stageLectureFile()>Stage lecture file</button>
 <p class=m>Staged lectures: ${lectures.map(([n,v])=>`Lecture ${n} (${v.rows.length})`).join(', ')||'none'}</p>
 <label>Lab<select id=stageLabId>${S.labs.map(l=>`<option value="${esc(l.id)}">${esc(l.name)}</option>`).join('')}</select></label>
 <label>Lab SIS file (.xls / .xlsx)<input id=stageLabFile type=file accept=".xls,.xlsx"></label>
 <button class=g onclick=stageLabFile()>Stage lab file</button>
 <p class=m>Staged labs: ${labs.map(([id,v])=>`${esc(labName(id))} (${v.rows.length})`).join(', ')||'none'}</p>
 <div class=roster-warning>Only click Review after every lecture roster for the course has been staged. A missing lecture file could incorrectly classify enrolled students as withdrawn. Students are archived, never deleted.</div>
 <div class=roster-buttons><button class=g onclick=clearSISStage()>Clear staged files</button><button class=g onclick="$('#modal').innerHTML=''">Close</button><button ${!lectures.length?'disabled':''} onclick=reviewSISStage()>Review complete SIS snapshot</button></div></div></div>`;
}
async function stageLectureFile(){const n=Number($('#stageLectureNum')?.value),f=$('#stageLectureFile')?.files?.[0];if(!Number.isInteger(n)||n<1||!f)return alert('Choose a lecture number and SIS file.');try{const rows=await parseLectureFile(f);if(!rows.length)throw Error('No valid students');if(rows.invalid?.length||rows.duplicates?.length)throw Error('Invalid or repeated IDs in lecture file. Fix the source before staging.');SIS_STAGE.lectures.set(n,{rows,name:f.name});openSISWorkspace()}catch(e){alert(e.message)}}
async function stageLabFile(){const id=$('#stageLabId')?.value,f=$('#stageLabFile')?.files?.[0];if(!id||!f)return alert('Choose a lab and file.');try{const rows=await parseLectureFile(f);if(!rows.length)throw Error('No valid students');if(rows.invalid?.length||rows.duplicates?.length)throw Error('Invalid or repeated IDs in lab file.');await stageLabRoster(rows,id,f.name)}catch(e){alert(e.message)}}
async function stageLabRoster(rows,id,name){if(!S.admin)return alert('Only administrators may stage SIS lab rosters.');SIS_STAGE.labs.set(id,{rows,name});openSISWorkspace()}
function clearSISStage(){if(confirm('Discard all staged SIS files?')){SIS_STAGE.lectures.clear();SIS_STAGE.labs.clear();openSISWorkspace()}}
function makeSISStagePlan(all){
 const byId=new Map(),lectureById=new Map(),labById=new Map(),issues=[];
 for(const s of all){const k=norm(s.sid);if(!k)continue;const a=byId.get(k)||[];a.push(s);byId.set(k,a)}
 for(const [num,v] of [...SIS_STAGE.lectures].sort((a,b)=>a[0]-b[0]))for(const row of v.rows){const k=norm(row.sid);if(lectureById.has(k))issues.push(`Student ${row.sid} occurs in more than one lecture`);else lectureById.set(k,{...row,lecture:num})}
 for(const [lab,v] of SIS_STAGE.labs)for(const row of v.rows){const k=norm(row.sid);if(labById.has(k))issues.push(`Student ${row.sid} occurs in multiple lab rosters`);else labById.set(k,lab)}
 const actions=[],used=new Set();let added=0,archived=0,restored=0,moved=0,protectedCount=0,cleared=0,unassigned=0;
 for(const [k,q] of lectureById){const matches=byId.get(k)||[];if(matches.length>1){issues.push(`Duplicate LabTrack ID ${q.sid}`);continue}
  const old=matches[0];if(old&&old.excluded){used.add(old._);continue}
  const sisLab=labById.get(k)||'';if(!sisLab)unassigned++;
  if(!old){added++;actions.push({kind:'add',sid:q.sid,name:q.nm,lecture:q.lecture,sisLab});continue}
  used.add(old._);const manual=!!old.manualLabOverride,agree=manual&&sisLab&&sisLab===old.lab;
  if(agree)cleared++;if(manual&&!agree)protectedCount++;
  const nextLab=manual&&!agree?old.lab:(sisLab||old.lab);
  if(nextLab!==old.lab)moved++;if(old.archived)restored++;
  actions.push({kind:'update',old,sid:q.sid,name:q.nm,lecture:q.lecture,sisLab,nextLab,manual:manual&&!agree});
 }
 for(const s of all)if(!used.has(s._)&&!s.archived&&norm(s.sid)&&!lectureById.has(norm(s.sid))){archived++;actions.push({kind:'archive',old:s})}
 return {actions,issues,added,archived,restored,moved,protectedCount,cleared,unassigned,total:lectureById.size};
}
let SIS_REVIEW=null,SIS_ARCHIVE_PICK=null;
async function reviewSISStage(){if(!S.admin||SIS_STAGE.busy||!SIS_STAGE.lectures.size)return;try{const all=await allStudentsOnce({fresh:true}),plan=makeSISStagePlan(all);SIS_REVIEW={plan,signature:JSON.stringify(plan.actions.map(a=>[a.kind,a.sid||a.old?.sid,a.old?._,a.old?.lab,a.old?.manualLabOverride,a.old?.archived])),lectureCount:SIS_STAGE.lectures.size};renderSISStageReview()}catch(e){alert('Review failed: '+e.message)}}
function renderSISStageReview(){const p=SIS_REVIEW.plan;$('#modal').innerHTML=`<div class=ov><div class="card roster-dialog"><h2>Review complete SIS update</h2>
 <div class=roster-stats>${[['Enrolled in lectures',p.total],['New students',p.added],['Archive (not delete)',p.archived],['SIS lab moves',p.moved],['Manual moves protected',p.protectedCount],['Manual flags cleared',p.cleared],['Restored',p.restored],['No SIS lab',p.unassigned]].map(([a,b])=>`<div class=roster-stat><b>${b}</b><span>${a}</span></div>`).join('')}</div>
 ${p.issues.length?`<div class=roster-warning><b>Resolve conflicts before saving:</b><div class=roster-list>${p.issues.slice(0,60).map(x=>`<p>${esc(x)}</p>`).join('')}</div></div>`:''}
 <p class=m>All ${SIS_STAGE.lectures.size} staged lecture files must represent the COMPLETE current course enrollment. Missing IDs will be archived with attendance and grades retained. Manual overrides are cleared only when the new official lab matches the current LabTrack lab.</p>
 <label class=ck><input id=sisComplete type=checkbox> I confirm ALL current lecture SIS rosters are included.</label>
 <div id=sisProgress class=m></div><div class=roster-buttons><button class=g onclick=openSISWorkspace()>Back</button><button ${p.issues.length?'disabled':''} onclick=applySISStage()>Apply reconciliation</button></div></div></div>`}
async function applySISStage(){if(!SIS_REVIEW||SIS_STAGE.busy||!S.admin)return;if(!$('#sisComplete')?.checked)return alert('Confirm that ALL lecture rosters are included.');if(SIS_REVIEW.plan.issues.length)return;
 SIS_STAGE.busy=true;const el=$('#sisProgress');try{
  const latest=await allStudentsOnce({fresh:true}),p=makeSISStagePlan(latest);
  const sig=JSON.stringify(p.actions.map(a=>[a.kind,a.sid||a.old?.sid,a.old?._,a.old?.lab,a.old?.manualLabOverride,a.old?.archived]));
  if(sig!==SIS_REVIEW.signature||p.issues.length)throw Error('Student records changed after preview. Review again.');
  const ops=[],changes=[],timestamp=new Date().toISOString();
  const ordered=p.actions.filter(a=>a.kind!=='archive').sort((a,b)=>a.lecture-b.lecture||String(a.sid).localeCompare(String(b.sid),undefined,{numeric:true}));
  for(let i=0;i<ordered.length;i++){const a=ordered[i],sn=String(i+1);
   if(a.kind==='add'){const ref=St(sisNewDocId(a.sid));const data={sid:a.sid,nm:a.name,sn,lab:a.sisLab,lecture:a.lecture,sisLab:a.sisLab,archived:false,manualLabOverride:false,att:{},alt:{},g:{}};ops.push({t:'set',ref,data});changes.push({_:ref.id,...data})}
   else {const old=a.old,data={sn,lecture:a.lecture,sisLab:a.sisLab,lab:a.nextLab,archived:false,manualLabOverride:a.manual};
    if(!a.manual){data.manualLabFrom=FV();data.manualLabAt=FV();data.manualLabBy=FV()}
    if(a.nextLab!==old.lab){data.labMoveHistory=[...(old.labMoveHistory||[]).slice(-29),{from:old.lab,to:a.nextLab,at:timestamp,source:'SIS'}]}
    ops.push({t:'update',ref:St(old._),data});changes.push({...old,...data,_:old._})}
  }
  const pick=SIS_ARCHIVE_PICK,arch=p.actions.filter(x=>x.kind==='archive'),doArch=arch.filter(x=>!pick||pick.has(x.old._)),keepOn=arch.filter(x=>pick&&!pick.has(x.old._));
  for(const a of doArch){ops.push({t:'update',ref:St(a.old._),data:{archived:true,archivedAt:timestamp,sn:''}});changes.push({_:a.old._,deleted:true})}
  /* students the admin chose to keep are numbered after everyone else */
  keepOn.forEach((a,j)=>{const sn=String(ordered.length+j+1);ops.push({t:'update',ref:St(a.old._),data:{sn}});changes.push({...a.old,sn,_:a.old._})});
  if(el)el.textContent=`Saving ${ops.length} records. Do not close this window…`;
  await commitOps(ops);await safelyPublishDirectory(changes);invalidateRosterCache();SIS_STAGE.lectures.clear();SIS_STAGE.labs.clear();SIS_REVIEW=null;$('#modal').innerHTML='';alert(`SIS reconciliation applied. Enrolled: ${p.total}; new: ${p.added}; archived: ${doArch.length}; SIS moves: ${p.moved}; protected manual overrides: ${p.protectedCount}; cleared flags: ${p.cleared}.`);
 }catch(e){alert('Reconciliation did not complete: '+e.message+' If any batch saved before a failure, restore from backup or review the latest Firebase state before retrying.');if(el)el.textContent=e.message}
 finally{SIS_STAGE.busy=false}}
/* v31: A SIS spreadsheet is evidence of enrollment, not authority to undo manually
   changed lab assignments. Reconcile IDs against ALL labs before adding anything. */
let SIS_IMPORT=null;
function planSisRoster(rows,all,lab){
 const byId=new Map(),fileSeen=new Set();
 for(const s of all){const k=norm(s.sid);if(!k)continue;const xs=byId.get(k)||[];xs.push(s);byId.set(k,xs)}
 const plan={same:[],other:[],newStudents:[],ambiguous:[],missing:[],repeated:[...(rows.duplicates||[])],invalid:[...(rows.invalid||[])]};
 for(const q of rows){
  const k=norm(q.sid);
  if(!k){plan.invalid.push(q);continue}
  if(fileSeen.has(k)){plan.repeated.push(q);continue}
  fileSeen.add(k);
  const matches=byId.get(k)||[];
  if(matches.length>1)plan.ambiguous.push({file:q,matches});
  else if(matches.length===1){
   const result={file:q,existing:matches[0]};
   (matches[0].lab===lab?plan.same:plan.other).push(result);
  }else plan.newStudents.push(q);
 }
 plan.missing=all.filter(s=>s.lab===lab&&!fileSeen.has(norm(s.sid)));
 return plan;
}
function sisPlanSignature(p){
 const sort=x=>x.slice().sort().join('|');
 return JSON.stringify([
  sort(p.same.map(x=>x.file.sid+'@'+x.existing._+'@'+x.existing.lab)),
  sort(p.other.map(x=>x.file.sid+'@'+x.existing._+'@'+x.existing.lab)),
  sort(p.newStudents.map(x=>norm(x.sid))),
  sort(p.ambiguous.map(x=>norm(x.file.sid))),
  sort(p.missing.map(x=>x._+'@'+x.lab))
 ]);
}
function rosterItemText(q){return `${q.sid||'No ID'} · ${q.nm||'Unnamed student'}`}
function renderSisPreview(){
 const si=SIS_IMPORT,box=$('#modal');if(!si||!box)return;
 const p=si.plan;
 const section=(name,items,show,open=false)=>`<details class=roster-group ${open?'open':''}><summary>${esc(name)} (${items.length})</summary><div class=roster-list>${items.length?items.map(x=>`<div class=roster-person>${esc(show(x))}</div>`).join(''):'<p class=m>None</p>'}</div></details>`;
 box.innerHTML=`<div class=ov role=presentation><div class="card roster-dialog" role=dialog aria-modal=true aria-label="Safe SIS roster update"><h2>Review SIS roster update</h2><p class=m><b>Selected lab:</b> ${esc(labName(si.lab))} · ${esc(si.fileName)} · ${si.rows.length} students in SIS</p>
 <div class=roster-safe><b>Protected:</b> Existing student IDs are never duplicated, never moved back to their old lab, and never deleted. Attendance, grades, notes, and academic status remain untouched.</div>
 <div class=roster-stats>
 <div class=roster-stat><b>${p.same.length}</b><span>Already in this lab — unchanged</span></div>
 <div class=roster-stat><b>${p.other.length}</b><span>Found in another lab — remain there</span></div>
 <div class=roster-stat><b>${p.newStudents.length}</b><span>Genuinely new IDs — can add</span></div>
 <div class=roster-stat><b>${p.missing.length}</b><span>In this lab but absent from file — retained</span></div></div>
 ${(p.ambiguous.length||p.repeated.length||p.invalid.length)?`<div class=roster-warning>Some IDs need review: ${p.ambiguous.length} duplicate IDs already in LabTrack, ${p.repeated.length} repeated IDs in the SIS file, ${p.invalid.length} missing IDs. These entries will not create records.</div>`:''}
 ${section('Already in this lab',p.same,x=>rosterItemText(x.file))}
 ${section('Previously moved / currently in another lab',p.other,x=>rosterItemText(x.file)+' — current: '+labName(x.existing.lab),p.other.length>0)}
 ${section('New students to add',p.newStudents,rosterItemText,p.newStudents.length>0)}
 ${section('Current lab students missing from SIS (kept)',p.missing,x=>rosterItemText(x),p.missing.length>0)}
 ${section('Duplicate IDs in LabTrack (skipped)',p.ambiguous,x=>rosterItemText(x.file)+' — matches '+x.matches.length+' records',p.ambiguous.length>0)}
 ${section('Repeated or invalid SIS rows (skipped)',[...p.repeated,...p.invalid],rosterItemText)}
 <p class=m>Students missing from the SIS file are <b>not</b> removed or marked absent. You may review and transfer or deactivate them separately if appropriate. Imported names and serial numbers do not overwrite existing records.</p>
 <div class=roster-buttons><button class=g onclick=downloadSisReconciliation()>Download review Excel</button><button class=g onclick=closeSisPreview()>Cancel</button><button onclick=confirmSisRosterUpdate() id=sisApply ${!p.newStudents.length?'disabled':''}>Add ${p.newStudents.length} new student${p.newStudents.length===1?'':'s'}</button></div>
 <p class=m id=sisStatus></p></div></div>`;
}
function closeSisPreview(){if(SIS_IMPORT?.busy)return;SIS_IMPORT=null;$('#modal').innerHTML=''}
function downloadSisReconciliation(){if(!libsReady('xlsx'))return;
 if(!SIS_IMPORT)return;
 if(typeof XLSX==='undefined')return alert('Excel library is unavailable.');
 const si=SIS_IMPORT,p=si.plan,rows=[['Result','Student ID','SIS name','Current Lab','Saved Student Name','Action']];
 p.same.forEach(x=>rows.push(['Already in this lab',x.file.sid,x.file.nm,labName(x.existing.lab),x.existing.nm,'Keep unchanged']));
 p.other.forEach(x=>rows.push(['Found in another lab',x.file.sid,x.file.nm,labName(x.existing.lab),x.existing.nm,'Keep existing lab assignment']));
 p.newStudents.forEach(x=>rows.push(['New student',x.sid,x.nm,labName(si.lab),'','Add on approval']));
 p.missing.forEach(x=>rows.push(['Missing from SIS',x.sid,x.nm,labName(x.lab),x.nm,'Keep; review manually']));
 p.ambiguous.forEach(x=>rows.push(['Duplicate ID in LabTrack',x.file.sid,x.file.nm,x.matches.map(s=>labName(s.lab)).join('; '),'','Skip; review duplicate records']));
 p.repeated.forEach(x=>rows.push(['Repeated SIS ID',x.sid,x.nm,'','','Skip repeated row']));
 p.invalid.forEach(x=>rows.push(['Missing SIS ID',x.sid,x.nm,'','','Skip invalid row']));
 const wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet(rows);
 ws['!cols']=[{wch:26},{wch:19},{wch:38},{wch:24},{wch:38},{wch:36}];
 XLSX.utils.book_append_sheet(wb,ws,'SIS reconciliation');
 XLSX.writeFile(wb,`LabTrack_SIS_Review_${String(labName(si.lab)).replace(/[^a-z0-9_-]/gi,'_')}.xlsx`);
}
async function legacySyncSisRoster(rows,inp){
 if(!S.lab||!S.labs.some(l=>l.id===S.lab))throw new Error('Select a valid lab before importing.');
 if(!rows.length)throw new Error('The SIS roster contains no valid student rows.');
 // Fresh full-roster read is intentional: matching only the selected lab caused
 // duplicate records and deletion of transferred students in older versions.
 const lab=S.lab,all=await allStudentsOnce({fresh:true});
 SIS_IMPORT={lab,rows,fileName:inp?.files?.[0]?.name||'SIS roster',plan:planSisRoster(rows,all,lab),busy:false};
 renderSisPreview();
}
function sisNewDocId(sid){const id='sis_'+encodeURIComponent(norm(sid));if(new TextEncoder().encode(id).length>1400)throw new Error('A student ID is too long. Please review the file.');return id}
async function confirmSisRosterUpdate(){
 const si=SIS_IMPORT;if(!si||si.busy)return;
 const status=$('#sisStatus');si.busy=true;const btn=$('#sisApply');if(btn)btn.disabled=true;
 if(status)status.textContent='Checking only new student IDs before saving…';
 try{
  if(si.lab!==S.lab)throw new Error('The selected lab changed. Re-import the file.');
  if(!si.plan.newStudents.length){si.busy=false;renderSisPreview();return}
  let created=0,skipped=0;const directoryNew=[];
  for(const q of si.plan.newStudents){
   // Only new IDs are rechecked, instead of fetching all students a second time.
   const existing=await db.collection('students').where('sid','==',q.sid).limit(2).get({source:'server'});
   if(!existing.empty){skipped++;continue}
   const ref=db.collection('students').doc(sisNewDocId(q.sid));
   const inserted=await db.runTransaction(async tx=>{
    const snap=await tx.get(ref);if(snap.exists)return false;
    // A new student's serial is assigned later using the ordered lecture SIS workflow.
    tx.set(ref,{lab:si.lab,sn:'',sid:q.sid,nm:q.nm,att:{},alt:{},g:{}});return true;
   });
   if(inserted){created++;directoryNew.push({_:ref.id,lab:si.lab,sn:'',sid:q.sid,nm:q.nm})}else skipped++;
  }
  await safelyPublishDirectory(directoryNew);invalidateRosterCache();si.busy=false;closeSisPreview();
  alert(`Safe SIS update complete for ${labName(si.lab)}.\nNew students added: ${created}\nAlready existing: ${si.plan.same.length+si.plan.other.length} (unchanged)\nMissing from SIS: ${si.plan.missing.length} (retained)\nConflicts/repeated IDs: ${skipped+si.plan.ambiguous.length+si.plan.repeated.length} (skipped)\nNew students are unnumbered until Lecture SIS serial numbering is applied.\nAttendance, grades, notes and manually moved lab assignments were not changed.`);
 }catch(e){si.busy=false;if(status)status.textContent='Update stopped: '+e.message+' Review the next import preview before retrying.';if(btn)btn.disabled=false;console.error(e)}
}

/* v32: sequential Lecture 1 → Lecture 2 → Lecture 3 SIS imports.
   Only lecture membership and serial number fields are written; lab stays unchanged. */
let LECTURE_IMPORT=null;
function openLectureSerialImport(){
 if(!S.admin)return alert('Only administrators can import lecture serial rosters.');
 $('#modal').innerHTML=`<div class=ov><div class="card roster-dialog"><h2>Lecture SIS → Course serials</h2>
 <p class=m>Upload Lecture 1, then Lecture 2, Lecture 3, etc. Students are sorted by <b>Student ID ascending</b> within each lecture. Their course serials become consecutive: Lecture 1 first, then Lecture 2, etc. Lab transfers and all scores remain unchanged.</p>
 <label>Lecture number<select id=lectureNum>${rng(30).map(n=>`<option value="${n}">Lecture ${n}</option>`).join('')}</select></label>
 <label>SIS roster file (.xls or .xlsx)<input id=lectureFile type=file accept=".xls,.xlsx"></label>
 <p class=m>Oracle SIS files containing an HTML table with .xls extension and standard Excel workbooks are accepted. The student ID must be in column B and name in column C, or be identified by column headers.</p>
 <p class=m>New/missing IDs and students already assigned to another lecture are reported and <b>never moved to another lab</b>. Missing students must first be added through the safe lab roster importer.</p>
 <div class=row><button onclick=previewLectureImport()>Preview this lecture</button><button class=g onclick="$('#modal').innerHTML=''">Cancel</button></div></div></div>`;
}
function parseLectureRows(raw){
 const clean=x=>String(x??'').replace(/\u00a0/g,' ').replace(/\s+/g,' ').trim();
 const scan=raw.slice(0,20).map((row,i)=>({i,row:row.map(v=>clean(v).toLowerCase())}));
 let header=scan.find(o=>o.row.some(v=>/^(student\s*)?(id|student id|student number|student code|university id)$/.test(v))&&o.row.some(v=>/name|student name/.test(v)));
 let start=0,sidCol=1,nameCol=2;
 if(header){start=header.i+1;sidCol=header.row.findIndex(v=>/^(student\s*)?(id|student id|student number|student code|university id)$/.test(v));nameCol=header.row.findIndex(v=>/name/.test(v))}
 const out=[],seen=new Set();out.invalid=[];out.duplicates=[];
 for(const row of raw.slice(start)){
  const sid=clean(row[sidCol]),nm=clean(row[nameCol]);if(!sid&&!nm)continue;
  if(!sid||!nm||/^(id|student id)$/i.test(sid)){out.invalid.push({sid,nm});continue}
  const key=norm(sid);if(seen.has(key)){out.duplicates.push({sid,nm});continue}
  seen.add(key);out.push({sid,nm});
 }
 return out;
}
async function parseLectureFile(file){await ensureLib('xlsx');
 const buf=await file.arrayBuffer(),bytes=new Uint8Array(buf);
 const txt=new TextDecoder('utf-8').decode(bytes.slice(0,Math.min(bytes.length,2048)));
 if(/<\s*(html|table|tr|!doctype)/i.test(txt))return parseSisRoster(new TextDecoder('utf-8').decode(bytes));
 if(typeof XLSX==='undefined')throw new Error('Excel reader did not load. Check internet access.');
 const wb=XLSX.read(buf,{type:'array',raw:true});
 if(!wb.SheetNames.length)throw new Error('Workbook is empty.');
 return parseLectureRows(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:'',raw:false}));
}
async function previewLectureImport(){
 const num=Number($('#lectureNum')?.value),f=$('#lectureFile')?.files?.[0];
 if(!Number.isInteger(num)||num<1)return alert('Choose a valid lecture number.');
 if(!f||!/\.xlsx?$/i.test(f.name))return alert('Choose the original SIS .xls or an Excel .xlsx file.');
 try{
  const rows=await parseLectureFile(f);if(!rows.length)throw new Error('No valid IDs/names. Expected student ID in column B and name in column C (or named headers).');
  rows.sort((a,b)=>String(a.sid).localeCompare(String(b.sid),undefined,{numeric:true,sensitivity:'base'})||a.nm.localeCompare(b.nm));
  LECTURE_IMPORT={num,rows,duplicates:rows.duplicates||[],invalid:rows.invalid||[],name:f.name};
  // Load only ONCE to prepare the preview; confirmation gets the same set after an exclusive lock.
  const all=await allStudentsOnce({fresh:true});LECTURE_IMPORT.plan=makeLecturePlan(LECTURE_IMPORT,all);
  renderLecturePreview();
 }catch(e){alert('Lecture SIS preview failed: '+e.message)}
}
function makeLecturePlan(job,students){
 const ids=new Map();for(const s of students){const k=norm(s.sid);if(!k)continue;const matches=ids.get(k)||[];matches.push(s);ids.set(k,matches)}
 const matched=[],unknown=[],duplicate=[],otherLecture=[];
 for(const row of job.rows){const hits=ids.get(norm(row.sid))||[];
  if(hits.length===0)unknown.push(row);
  else if(hits.length>1)duplicate.push({row,count:hits.length});
  else if(Number(hits[0].lecture)>0&&Number(hits[0].lecture)!==job.num)otherLecture.push({row,student:hits[0]});
  else matched.push({row,student:hits[0]});
 }
 return {matched,unknown,duplicate,otherLecture,total:students.length};
}
function renderLecturePreview(){
 const job=LECTURE_IMPORT;if(!job)return;const p=job.plan;
 const sample=p.matched.slice(0,25).map((x,i)=>`<div class=roster-person>${esc(x.row.sid)} · ${esc(x.row.nm)} ${x.student.lecture?'(already Lecture '+x.student.lecture+')':''}</div>`).join('');
 $('#modal').innerHTML=`<div class=ov><div class="card roster-dialog"><h2>Preview Lecture ${job.num} SIS</h2><p class=m>${esc(job.name)} · sorted by Student ID ascending. Upload Lecture 1 first, then Lecture 2 and so on. This preview does not save anything.</p>
 <div class=roster-stats><div class=roster-stat><b>${p.matched.length}</b><span>Matched, eligible IDs</span></div><div class=roster-stat><b>${p.unknown.length}</b><span>Not in LabTrack — skipped</span></div><div class=roster-stat><b>${p.otherLecture.length}</b><span>Assigned to another lecture — skipped</span></div><div class=roster-stat><b>${p.duplicate.length+(job.duplicates?.length||0)+(job.invalid?.length||0)}</b><span>Duplicate / invalid — skipped</span></div></div>
 <details class=roster-group open><summary>First matched students (ascending ID)</summary><div class=roster-list>${sample||'No matched students'}</div></details>
 ${p.unknown.length?`<details class=roster-group><summary>Unknown IDs (${p.unknown.length}) — import via safe lab roster first</summary><div class=roster-list>${p.unknown.map(x=>`<div class=roster-person>${esc(x.sid)} · ${esc(x.nm)}</div>`).join('')}</div></details>`:''}
 ${p.otherLecture.length?`<details class=roster-group><summary>Already in another lecture (${p.otherLecture.length}) — skipped</summary><div class=roster-list>${p.otherLecture.map(x=>`<div class=roster-person>${esc(x.row.sid)} — Lecture ${x.student.lecture}</div>`).join('')}</div></details>`:''}
 <p class=roster-safe><b>Safe changes:</b> Only matched students' lecture and global serial fields will change. Their lab, notes, attendance and grades are never touched. Students without an uploaded lecture are numbered after the assigned lectures (provisionally).</p>
 <div id=lectureProgress class=m></div><div class=roster-buttons><button class=g onclick=openLectureSerialImport()>Back</button><button id=lectureApply ${p.matched.length?'':'disabled'} onclick=applyLectureSerials()>Apply Lecture ${job.num} and renumber</button></div></div></div>`;
}
async function applyLectureSerials(){
 const job=LECTURE_IMPORT;if(!job||!S.admin)return;
 const btn=$('#lectureApply');if(btn)btn.disabled=true;
 const progress=$('#lectureProgress');if(progress)progress.textContent='Locking global serial assignment…';
 try{
  const result=await withSerialLock(async()=>{
   const latest=(await allStudentsOnce({fresh:true})).filter(x=>!x.archived),plan=makeLecturePlan(job,latest);
   const signature=p=>JSON.stringify([
    p.matched.map(x=>`${norm(x.row.sid)}:${x.student._}:${x.student.lecture||''}`).sort(),
    p.unknown.map(x=>norm(x.sid)).sort(),
    p.duplicate.map(x=>norm(x.row.sid)).sort(),
    p.otherLecture.map(x=>`${norm(x.row.sid)}:${x.student._}:${x.student.lecture}`).sort()
   ]);
   if(signature(plan)!==signature(job.plan))
    throw new Error('Student roster/lecture membership changed after preview. Reopen the file and review the new preview.');
   // Assign lecture metadata only for confirmed matched records, then compute
   // a single global order; IDs are unique across labs and lecture membership.
   const byDoc=new Map(latest.map(x=>[x._,{...x}]));
   for(const x of plan.matched)byDoc.get(x.student._).lecture=job.num;
   const ordered=[...byDoc.values()].sort(lectureComparator),ops=[],oldById=new Map(latest.map(x=>[x._,x]));
   for(let i=0;i<ordered.length;i++){
    const item=ordered[i],old=oldById.get(item._),data={};
    if(String(old.sn||'')!==String(i+1))data.sn=String(i+1);
    if(old.lecture!==item.lecture&&item.lecture===job.num)data.lecture=job.num;
    if(Object.keys(data).length)ops.push({t:'update',ref:St(item._),data});
   }
   if(progress)progress.textContent=`Saving ${ops.length} student serial/lecture records…`;
   await commitOps(ops);await safelyPublishDirectory(ops.map(o=>({...byDoc.get(o.ref.id),...o.data})));invalidateRosterCache();return {matched:plan.matched.length,updated:ops.length,missing:plan.unknown.length,other:plan.otherLecture.length,total:ordered.length};
  });
  LECTURE_IMPORT=null;$('#modal').innerHTML='';
  alert(`Lecture ${job.num} applied.\nMatched students: ${result.matched}\nStudents globally renumbered/updated: ${result.updated}\nUnknown IDs skipped: ${result.missing}\nStudents belonging to another lecture skipped: ${result.other}\nCourse serials now run from 1 to ${result.total}, with Lecture 1, Lecture 2, Lecture 3… first; unassigned students at the end.\nNo labs, attendance or grades were changed.`);
 }catch(e){if(progress)progress.textContent='Not completed: '+e.message;if(btn)btn.disabled=false;alert('Lecture import stopped: '+e.message+' If the connection stopped during the numbering stage, use Rebuild by lecture after connectivity returns to repair a partially completed numbering job.')}
}

function imp(inp,kind){if(!libsReady('xlsx'))return;const f=inp.files[0];if(!f)return;
 if(kind==0){
  if(!S.admin){alert('Only an administrator can add students from a SIS file.');inp.value='';return}
  if(!/\.xls$/i.test(f.name)){alert('Please upload the original SIS .xls roster file. No conversion to .xlsx is needed.');inp.value='';return}
  const r=new FileReader();r.onload=async e=>{try{const rows=parseSisRoster(e.target.result);if(!rows.length)throw new Error('No SIS students were found. Expected Student ID in column 2 and Name in column 3.');await legacySyncSisRoster(rows,inp)}catch(x){alert('SIS roster import failed: '+x.message)}finally{inp.value=''}};r.onerror=()=>{alert('Could not read the SIS .xls file.');inp.value=''};r.readAsText(f,'utf-8');return
 }
 const r=new FileReader();r.onload=async e=>{try{const wb=XLSX.read(e.target.result,{type:'array'}),rawRows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:''}),parsed=parseCourseSerials(rawRows),rows=parsed.rows,col=db.collection('students');
  if(!rows.length)throw new Error('No students were found in the serial file.');
  const sourceNote=parsed.source==='row-order'?`No Serial column was found. LabTrack will use the file order as the course serial: 1 to ${rows.length}.`:'LabTrack found an explicit Serial column and will use it.';
  if(!confirm(`Import serial numbers for ALL labs?\n\n${sourceNote}\n\nMatching students will have their current serial number overwritten regardless of which lab they attend.`)){inp.value='';return}let upd=0,miss=0,amb=0;const ops=[],byId=new Map(),byName=new Map(),src=await allStudentsOnce({fresh:true});for(const s of src){const ik=norm(s.sid),nk=norm(s.nm);if(ik){const a=byId.get(ik)||[];a.push(s);byId.set(ik,a)}if(nk){const a=byName.get(nk)||[];a.push(s);byName.set(nk,a)}}for(const q of rows){let matches=[];if(q.sid)matches=byId.get(norm(q.sid))||[];else if(q.nm)matches=byName.get(norm(q.nm))||[];if(matches.length===1){ops.push({t:'update',ref:col.doc(matches[0]._),data:{sn:String(q.sn??'').trim()}});upd++}else if(matches.length>1)amb++;else miss++}await commitOps(ops);const sourceById=new Map(src.map(x=>[x._,x]));await safelyPublishDirectory(ops.map(o=>({...sourceById.get(o.ref.id),...o.data})));invalidateRosterCache();const used=parsed.source==='row-order'?`Row order used as serial: 1–${rows.length}`:'Explicit Serial column used';alert(`Course serial import complete across all labs.\n${used}\nUpdated: ${upd}\nNot found: ${miss}\nAmbiguous (not changed): ${amb}`)
 }catch(x){alert('Serial import failed: '+x.message)}finally{inp.value=''}};r.readAsArrayBuffer(f)
}
function save(rows,name){if(!libsReady('xlsx'))return;const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Sheet1');XLSX.writeFile(wb,name.replace(/[^\w-]+/g,'_')+'.xlsx')}
function exLab(){const l=S.labs.find(x=>x.id===S.lab),W=S.cfg.weeks,rows=[['Lab',l.name],['Place',l.place||''],[],['Serial','ID','Name',...rng(W).map(w=>'Week '+w+((l.dates||{})[w]?' - '+(l.dates||{})[w]:'')),'Attended sessions','Absent sessions','Other-lab sessions']];
 LS(l.id).forEach(s=>{const a=s.att||{};rows.push([s.sn,s.sid,s.nm,...rng(W).map(w=>isHoliday(w)?'Holiday':a[w]=='P'?'Attended':a[w]=='A'?'Absent':a[w]=='X'?'Attended in '+labName((s.alt||{})[w]):''),attN(s),absN(s),altN(s)])});save(rows,'Lab_'+l.name)}
async function exGr(){const full=S.gl?(studentScope==='lab:'+S.gl?LS(S.gl):await db.collection('students').where('lab','==',S.gl).get({source:'server'}).then(q=>q.docs.map(d=>({_:d.id,...d.data()})))):await allStudentsOnce({fresh:true});const it=GR_V2?grOfficialItems():S.cfg.items,rows=[['Serial','ID','Name','Lab',...it.map(i=>i.n+(i.max?' /'+i.max:''))]];[...full].sort(serialCmp).forEach(s=>{const m=calc(s),g=s.g||{};rows.push([s.sn,s.sid,s.nm,S.labs.find(l=>l.id===s.lab)?.name||'',...it.map(i=>i.t=='in'&&g[i.k]==='Abs'?'Abs':m[i.k]??'')])});save(rows,'Grades')}

