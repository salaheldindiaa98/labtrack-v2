/* ---------- Student note and transfer (keeps existing document ID and all history) ---------- */
let STUDENT_EDIT_BASE=null;
function studentDetails(id){
 const s=S.studs.find(x=>x._===id);if(!s)return alert('Student not found.');
 STUDENT_EDIT_BASE={id,lab:s.lab,st:s.st,note:s.note};
 const box=$('#studentmodal');if(!box)return;
 box.innerHTML=`<div class=studenteditov role=dialog aria-modal=true aria-label="Student details"><div class="card studenteditpanel"><div class=row style="justify-content:space-between;align-items:start"><div><h3>Student details</h3><div class=m>${esc(s.nm||'Unnamed student')} · ID ${esc(s.sid||'—')} · Serial ${esc(s.sn||'—')}${s.lecture?' · Lecture '+esc(s.lecture):''}</div></div><button class=g type=button onclick=closeStudentDetails()>Close</button></div><label>Student note<textarea id=studentNote rows=5 placeholder="Write a note about this student (visible to approved instructors)">${esc(s.note||'')}</textarea></label><label>Assigned lab<select id=studentNewLab>${S.labs.map(l=>`<option value="${esc(l.id)}" ${s.lab===l.id?'selected':''}>${esc(l.name)}</option>`).join('')}</select></label><label>Academic status<select id=studentNewStatus>${SL.map(o=>`<option value="${esc(o)}" ${(s.st||SL[0])===o?'selected':''}>${esc(o)}</option>`).join('')}</select></label><p class=m>Changing the lab sets a manual override that future SIS updates preserve until the official SIS lab matches. All existing grades, weekly attendance and visiting-lab history are retained.</p><div class=row><button type=button onclick="saveStudentDetails('${id}')">Save changes</button><button type=button class=g onclick=closeStudentDetails()>Cancel</button></div>${S.admin?`<div class=dangerzone><p class=m>Student left the university? Removing hides him from every list and from the serial numbers. Attendance and grades are kept, and you can restore him later (Data tab, Removed students).</p><button type=button class=d onclick="removeStudent('${id}')">Remove from course</button></div>`:''}</div></div>`;
}
function closeStudentDetails(){const box=$('#studentmodal');if(box)box.innerHTML=''}
async function saveStudentDetails(id){
 const s=S.studs.find(x=>x._===id);if(!s)return alert('Student no longer exists.');
 const note=$('#studentNote')?.value.trim()||'',lab=$('#studentNewLab')?.value,st=$('#studentNewStatus')?.value||SL[0];
 if(!lab||!S.labs.some(l=>l.id===lab))return alert('Choose a valid lab.');
 if(lab!==s.lab&&!confirm(`Move ${s.nm||s.sid} from ${labName(s.lab)} to ${labName(lab)}?\n\nAll existing attendance, grades and notes are preserved.`))return;
 const btn=$('#studentmodal button[onclick^="saveStudentDetails"]');if(btn)btn.disabled=true;
 try{
  await db.runTransaction(async tx=>{
   const ref=St(id),doc=await tx.get(ref);if(!doc.exists)throw new Error('Student no longer exists.');
   const live=doc.data(),base=STUDENT_EDIT_BASE;
   if(!base||base.id!==id||live.lab!==base.lab||!sameStoredValue(live.st,base.st)||!sameStoredValue(live.note,base.note))
    throw new Error('Another instructor changed this student since you opened the form. Close and reopen to review the latest changes.');
   const update={lab,st,note:note||FV()};
   if(lab!==live.lab){update.manualLabOverride=true;update.manualLabFrom=live.lab;update.manualLabAt=ts();update.manualLabBy=S.user.uid;
    const history=Array.isArray(live.labMoveHistory)?live.labMoveHistory.slice(-29):[];
    update.labMoveHistory=[...history,{from:live.lab,to:lab,at:new Date().toISOString(),by:S.user.uid,source:'manual'}];}
   tx.update(ref,update);
  });
  if(lab!==s.lab)await safelyPublishDirectory([{...s,lab}]);invalidateRosterCache();STUDENT_EDIT_BASE=null;closeStudentDetails();render();if(FO)renderFocus();
 }catch(e){alert('Student details were NOT overwritten: '+e.message);if(btn)btn.disabled=false}
}


/* v37: remove a student from the course (kept as archived + excluded, never deleted) */
async function removeStudent(id){
 if(!S.admin)return;const s=S.studs.find(x=>x._===id);if(!s)return alert('Student not found.');
 if(WQ.pending.size||WQ.flight)return alert('Please wait for pending saves to finish, then try again.');
 if(!confirm('Remove '+(s.nm||s.sid)+' (ID '+(s.sid||'—')+') from the course?\n\nHe disappears from all lists and the serial numbers are renumbered without him. His attendance and grades are kept, and the university roster will not bring him back. You can restore him later.'))return;
 try{
  await St(id).update({archived:true,excluded:true,archivedAt:ts(),archivedBy:S.user.uid,sn:''});
  await safelyPublishDirectory([{_:id,deleted:true}]);invalidateRosterCache();closeStudentDetails();
  let n=0;try{n=await renumberSerialsQuiet()}catch(e){alert('He was removed, but renumbering stopped: '+e.message+'\nUse Data > Repair serial numbers to finish.')}
  render();alert('Removed. Serial numbers updated for '+n+' students.');
 }catch(e){alert('Not removed: '+e.message)}
}
async function openRemovedStudents(){
 if(!S.admin)return;let all;try{all=(await allStudentsOnce({fresh:true})).filter(x=>x.archived)}catch(e){return alert('Could not read: '+e.message)}
 all.sort((a,b)=>String(a.sid).localeCompare(String(b.sid),undefined,{numeric:true}));
 $('#modal').innerHTML=`<div class=ov><div class="card roster-dialog"><div class=row><h3 style="flex:1;margin:0">Removed students</h3><button class=g onclick="$('#modal').innerHTML=''">Close</button></div><p class=m>${all.length} removed or archived. Restoring puts the student back in his lab and renumbers the serials.</p>${all.map(s=>`<div class=trrow><div class=trname><b>${esc(s.nm||'Unnamed student')}</b><span class=m>ID ${esc(s.sid||'—')} · ${esc(labName(s.lab))}${s.excluded?' · removed by you':' · archived by SIS check'}</span></div><button class=g onclick="restoreStudent('${esc(s._)}')">Restore</button></div>`).join('')||'<p class=m>Nobody has been removed.</p>'}</div></div>`;
}
async function restoreStudent(id){
 if(!S.admin||!confirm('Restore this student to his lab?'))return;
 try{
  const d=await St(id).get();if(!d.exists)return alert('Student not found.');
  await St(id).update({archived:false,excluded:FV(),archivedAt:FV(),archivedBy:FV()});
  await safelyPublishDirectory([{_:id,...d.data(),archived:false}]);invalidateRosterCache();
  let n=0;try{n=await renumberSerialsQuiet()}catch(e){alert('Restored, but renumbering stopped: '+e.message)}
  $('#modal').innerHTML='';render();alert('Restored. Serial numbers updated for '+n+' students.');
 }catch(e){alert('Not restored: '+e.message)}
}
