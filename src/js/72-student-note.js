/* ---------- Student note and transfer (keeps existing document ID and all history) ---------- */
let STUDENT_EDIT_BASE=null;
function studentDetails(id){
 const s=S.studs.find(x=>x._===id);if(!s)return alert('Student not found.');
 STUDENT_EDIT_BASE={id,lab:s.lab,st:s.st,note:s.note};
 const box=$('#studentmodal');if(!box)return;
 box.innerHTML=`<div class=studenteditov role=dialog aria-modal=true aria-label="Student details"><div class="card studenteditpanel"><div class=row style="justify-content:space-between;align-items:start"><div><h3>Student details</h3><div class=m>${esc(s.nm||'Unnamed student')} · ID ${esc(s.sid||'—')} · Serial ${esc(s.sn||'—')}${s.lecture?' · Lecture '+esc(s.lecture):''}</div></div><button class=g type=button onclick=closeStudentDetails()>Close</button></div><label>Student note<textarea id=studentNote rows=5 placeholder="Write a note about this student (visible to approved instructors)">${esc(s.note||'')}</textarea></label><label>Assigned lab<select id=studentNewLab>${S.labs.map(l=>`<option value="${esc(l.id)}" ${s.lab===l.id?'selected':''}>${esc(l.name)}</option>`).join('')}</select></label><label>Academic status<select id=studentNewStatus>${SL.map(o=>`<option value="${esc(o)}" ${(s.st||SL[0])===o?'selected':''}>${esc(o)}</option>`).join('')}</select></label><p class=m>Changing the lab sets a manual override that future SIS updates preserve until the official SIS lab matches. All existing grades, weekly attendance and visiting-lab history are retained.</p><div class=row><button type=button onclick="saveStudentDetails('${id}')">Save changes</button><button type=button class=g onclick=closeStudentDetails()>Cancel</button></div></div></div>`;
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

