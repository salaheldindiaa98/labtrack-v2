/* ---------- v45: Access and permissions ----------
   One screen for who may change what. A grading item and an attendance week are closed for
   the whole course: one setting, every lab. Only who takes attendance is chosen per lab.
   Everything here writes cfg/main, which only the admin can change. */
const ACC={lab:'',dlg:null};

function accLab(){if(!S.labs.some(l=>l.id===ACC.lab))ACC.lab=(S.labs.some(l=>l.id===S.lab)?S.lab:S.labs[0]?.id)||'';return ACC.lab}
function accessPeople(){
 return (S.instructors||[]).filter(p=>p.approved===true&&p.status==='approved')
  .sort((a,b)=>(b.id===S.user.uid)-(a.id===S.user.uid)||String(a.name||a.email||'').localeCompare(String(b.name||b.email||'')));
}
function accState(lk){
 if(!lk)return '<span class="badge blue">Open</span> Every instructor can change it.';
 const list=lockOpenTo(lk),day=lockDay(lk),who=[day?'since '+day:'',lk.byName?'by '+esc(lk.byName):''].filter(Boolean).join(' ');
 if(!list.length)return `<span class="badge warn">Closed</span> Nobody can change it${who?' · '+who:''}. Saved marks are kept.`;
 return `<span class="badge warn">${list.length} ${list.length===1?'person':'people'}</span> ${esc(instrNames(list))}${who?' · '+who:''}`;
}

function vAccess(){
 if(!S.admin)return '<div class=card><h2>Access and permissions</h2><p class=m>Only the admin can change who may grade and take attendance.</p></div>';
 if(!S.labs.length)return '<div class=card><h2>Access and permissions</h2><p class=m>Add a lab on the Attendance tab first.</p></div>';
 const lab=accLab(),items=S.cfg.items.filter(i=>i.t==='in'),weeks=rng(Math.max(1,+S.cfg.weeks||12));
 const closedItems=items.filter(i=>gradeLockedFor(i.k)).length;
 const ctrl=attendanceControllers(lab),closedWeeks=weeks.filter(w=>weekLockedFor(w)).length;
 const dates=S.labs.find(l=>l.id===lab)?.dates||{};
 const itemRows=items.length?items.map(i=>{const lk=gradeLockInfo(i.k);
  return `<div class=lockrow><div class=grow><b>${esc(i.n)}</b><div class=accstate>${accState(lk)}</div></div><button class="g accbtn" onclick="openAccessDialog('item','${esc(i.k)}')">${lk?'Change':'Close'}</button></div>`}).join(''):'<p class=m>There are no typed grading items yet. Add them in Settings → Grading items.</p>';
 const weekRows=weeks.map(w=>{const lk=weekLockInfo(w),hol=isHoliday(w),d=dates[w];
  return `<div class=lockrow><div class=grow><b>Week ${w}${d?' · '+esc(shortDate(d)):''}</b><div class=accstate>${hol?'<span class="badge">Holiday</span> No attendance is taken.':accState(lk)}</div></div>${hol?'':`<button class="g accbtn" onclick="openAccessDialog('week','${w}')">${lk?'Change':'Lock'}</button>`}</div>`}).join('');
 return `<div class="card accintro"><h2>Access and permissions</h2>
  <p class=m>A grading item and an attendance week are closed for the whole course, so one change covers every lab. Only who takes attendance is chosen for one lab at a time. Only you can change these, and every instructor sees them at once.</p></div>
 <div class="card accsect"><div class=acchead><h3>Gradings</h3><span class="badge ${closedItems?'warn':'blue'}">${closedItems?closedItems+' closed':'all open'}</span></div>
  <p class=m>Close an item when its work is finished, or keep it open only to the people still working on it. This covers every lab. A lock never changes a grade that is already saved.</p>${itemRows}</div>
 <div class="card accsect"><div class=acchead><h3>Attendance</h3><span class="badge ${closedWeeks||ctrl.length?'warn':'blue'}">${closedWeeks?closedWeeks+' week'+(closedWeeks===1?'':'s')+' closed':'no week closed'}</span></div>
  <p class=m>A locked week is closed in every lab. Who takes attendance is chosen for the lab below.</p>
  <label>Lab<select onchange="ACC.lab=this.value;render()">${S.labs.map(l=>`<option value="${esc(l.id)}" ${l.id===lab?'selected':''}>${esc(l.name)}</option>`).join('')}</select></label>
  <div class=accsub>Who takes attendance in ${esc(labName(lab))}</div>
  <div class=lockrow><div class=grow><b>${ctrl.length?'Only '+esc(instrNames(ctrl)):'Every instructor'}</b><div class=accstate>${ctrl.length?'Everyone else can see this lab but cannot take or change its attendance.':'Any approved instructor can take and change attendance in this lab.'}</div></div><button class="g accbtn" onclick="openAccessDialog('lab')">Change</button></div>
  <div class=accsub>Locked weeks · every lab</div>${weekRows}</div>`;
}

function openAccessDialog(kind,key){
 if(!S.admin)return;
 const lab=accLab();let mode='all',people=new Set(),title='',sub='';
 if(kind==='item'){const lk=gradeLockInfo(key);title=S.cfg.items.find(i=>i.k===key)?.n||'Grading item';sub='Who can add or change grades in this item? The answer covers every lab.';
  if(lk){const list=lockOpenTo(lk);mode=list.length?'some':'none';list.forEach(u=>people.add(u))}}
 else if(kind==='week'){const lk=weekLockInfo(key);title='Week '+key;sub='Who can take or change attendance in this week? The answer covers every lab.';
  if(lk){const list=lockOpenTo(lk);mode=list.length?'some':'none';list.forEach(u=>people.add(u))}}
 else{kind='lab';const c=attControlInfo(lab);title='Attendance in '+labName(lab);sub='Who can take attendance for this lab?';
  const list=lockOpenTo(c);if(list.length){mode='some';list.forEach(u=>people.add(u))}}
 ACC.dlg={kind,key:key==null?'':String(key),lab,mode,people,title,sub};renderAccessDialog();
}
function renderAccessDialog(){
 const d=ACC.dlg;if(!d)return;
 const opts=d.kind==='lab'?[['all','Every instructor'],['some','Only the people I pick']]:[['all','Everyone'],['some','Only the people I pick'],['none','Nobody']];
 const known=new Set(accessPeople().map(p=>p.id)),extra=[...d.people].filter(u=>!known.has(u));
 const note=d.mode==='all'?(d.kind==='lab'?"Every instructor keeps full access to this lab's attendance.":'Nothing is blocked, in any lab. Any lock on this is removed.'):d.mode==='none'?'Nobody can change it in any lab. Everything already saved is kept, and only you can change this again.':'Only the people you tick can change it. Everyone else sees it closed, in every lab.';
 $('#modal').innerHTML=`<div class=ov><div class="card accessdialog">
  <h3>${esc(d.title)}</h3><p class=m>${esc(d.sub)}</p>
  ${opts.map(([v,t])=>`<label class="ck accopt ${d.mode===v?'on':''}"><input type=radio name=accmode value="${v}" ${d.mode===v?'checked':''} onchange="setAccessMode('${v}')"> ${esc(t)}</label>`).join('')}
  ${d.mode==='some'?`<div class=accpeople>${accessPeople().map(p=>`<label class="ck accperson"><input type=checkbox data-accperson="${esc(p.id)}" ${d.people.has(p.id)?'checked':''} onchange="setAccessPerson('${esc(p.id)}',this.checked)"> <span><b>${esc(p.name||p.email||'Instructor')}${p.id===S.user.uid?' (you)':''}</b><small>${esc(p.email||'')}</small></span></label>`).join('')||'<p class=m>No approved instructors yet.</p>'}${extra.map(u=>`<label class="ck accperson"><input type=checkbox data-accperson="${esc(u)}" ${d.people.has(u)?'checked':''} onchange="setAccessPerson('${esc(u)}',this.checked)"> <span><b>${esc(instrName(u)||u)}</b><small>No longer an instructor</small></span></label>`).join('')}</div>`:''}
  <p class=m>${esc(note)}</p>
  <div class=row><button onclick=saveAccessDialog()>Save</button><button class=g onclick=closeAccessDialog()>Cancel</button></div></div></div>`;
}
function setAccessMode(v){if(!ACC.dlg)return;ACC.dlg.mode=v;renderAccessDialog()}
function setAccessPerson(uid,on){if(!ACC.dlg)return;on?ACC.dlg.people.add(uid):ACC.dlg.people.delete(uid)}
function closeAccessDialog(){ACC.dlg=null;$('#modal').innerHTML=''}
async function saveAccessDialog(){
 const d=ACC.dlg;if(!d||!S.admin)return;
 const people=[...d.people];
 if(d.mode==='some'&&!people.length)return alert('Tick at least one person, or choose Nobody.');
 const rec=()=>({at:ts(),by:S.user.uid,byName:S.profile?.name||S.user?.email||'',openTo:d.mode==='some'?people:[]});
 const upd={};let msg='';
 try{
  if(d.kind==='item'){
   const name=S.cfg.items.find(i=>i.k===d.key)?.n||'item';
   /* v45: the item is one setting for every lab. Remove this item's entry from the per-lab
      nodes an older build left, in the same write, so an old lock cannot come back; the
      other items in those nodes keep their entries until the start-up migration moves them. */
   for(const labKey of legacyGradeLockKeys())upd['gradeLocks.'+labKey+'.'+d.key]=FV();
   if(d.mode==='all'){upd['gradeLocks.'+d.key]=FV();msg='Opened '+name+' in every lab'}
   else{upd['gradeLocks.'+d.key]=rec();msg=(d.mode==='none'?'Closed ':'Opened to '+people.length+(people.length===1?' person: ':' people: '))+name+' in every lab'}
  }else if(d.kind==='week'){
   if(d.mode==='all'){upd['weekLocks.'+d.key]=FV();upd['locked.'+d.key]=FV();msg='Unlocked Week '+d.key+' in every lab'}
   else{upd['weekLocks.'+d.key]=rec();upd['locked.'+d.key]=FV();msg=(d.mode==='none'?'Locked ':'Opened to '+people.length+(people.length===1?' person: ':' people: '))+'Week '+d.key+' in every lab'}
  }else{
   if(d.mode==='all'){upd['attControl.'+d.lab]=FV();msg='Attendance for '+labName(d.lab)+' is open to every instructor'}
   else{upd['attControl.'+d.lab]=rec();msg='Attendance for '+labName(d.lab)+' is limited to '+people.length+(people.length===1?' person':' people')}
  }
  await Cf().update(upd);noteSave('saved',msg);closeAccessDialog();render();
 }catch(e){alert('Not saved: '+e.message)}
}
