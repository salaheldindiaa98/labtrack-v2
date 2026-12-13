/* ---------- v37: Tracking marks + project groups (the "Tracking" tab) ----------
   Tracking marks are NEVER graded. Definitions live in cfg/extras (admin writes);
   values live on each student record as  tr.<columnId>  (once)  or  tr.<columnId>.<week>  (weekly).
   Group sets also live in cfg/extras; each student's group number is  grp.<setId>. */
const EX=()=>({columns:[],groupSets:[],...(S.extras||{})});
const TR={col:'',week:0,filter:'all',q:'',view:'marks',set:''};
const COLTYPES={check:'Checkbox (yes / no)',num:'Number (not graded)',text:'Short note / text',choice:'Dropdown choices'};
const trVal=(s,c,w)=>{const v=(s.tr||{})[c.id];return c.freq==='week'?(v&&typeof v==='object'?v[w]:undefined):v};
const trDone=v=>v!==undefined&&v!==null&&v!==''&&v!==false;
/* v41: a group can be renamed, so its name is set.labels[number] when one is set. */
const grpName=(set,n)=>n?(((set.labels||{})[n])||`${set.prefix||'Group'} ${n}`):'';
const grpTitle=(set,n)=>String(((set.titles||{})[n])||'');

function vTrack(){
 if(!S.labs.length)return '<div class=card>Create a lab first on the Attendance tab.</div>';
 const labSel=`<label>Lab<select onchange="S.lab=this.value;watchStudentsForView();render()">${S.labs.map(l=>`<option value="${esc(l.id)}" ${l.id===S.lab?'selected':''}>${esc(l.name)}</option>`).join('')}</select></label>`;
 const seg=`<div class=seg><button class="${TR.view==='marks'?'on':''}" onclick="TR.view='marks';render()">Marks</button><button class="${TR.view==='groups'?'on':''}" onclick="TR.view='groups';render()">Groups</button></div>`;
 return `<div class=card>${labSel}${seg}</div>`+(TR.view==='groups'?vGroups():vMarks());
}

/* ---------- marks ---------- */
function vMarks(){
 const cols=EX().columns;
 if(!cols.length)return `<div class=card><h3>Tracking marks</h3><p class=m>Mark anything that is not a grade: homework uploaded, portfolio handed in, a topic chosen. ${S.admin?'Create your first column to start.':'Ask the admin to create a column.'}</p>${S.admin?'<button onclick="trackColsModal()">+ Add column</button>':''}</div>`;
 if(!cols.some(c=>c.id===TR.col))TR.col=cols[0].id;
 const c=cols.find(x=>x.id===TR.col),weeks=teachWeeks();
 if(c.freq==='week'&&!weeks.includes(TR.week))TR.week=weeks.includes(S.aw)?S.aw:(weeks[0]||0);
 const yes=c.type==='check'?'Done':'Filled',no=c.type==='check'?'Not done':'Empty';
 return `<div class=card><label>Column<select onchange="TR.col=this.value;render()">${cols.map(x=>`<option value="${esc(x.id)}" ${x.id===c.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>
 ${c.freq==='week'?`<label>Week<select onchange="TR.week=+this.value;render()">${weeks.map(w=>`<option value="${w}" ${w===TR.week?'selected':''}>Week ${w}</option>`).join('')}</select></label>`:''}
 <input class=trsearch data-f=tq placeholder="Search this lab by serial, ID or name" value="${esc(TR.q)}" oninput="TR.q=this.value;document.getElementById('trList').innerHTML=trListHtml()">
 <div class=chips>${[['all','All'],['done',yes],['not',no]].map(([k,n])=>`<button class="chip ${TR.filter===k?'on':''}" onclick="TR.filter='${k}';render()">${n}</button>`).join('')}</div>
 <div class=row><span id=trSum class=m>${trSummary(c)}</span><span style="flex:1"></span><button class=g onclick=exTrack()>Export (Excel)</button>${S.admin?'<button class=g onclick="trackColsModal()">Manage columns</button>':''}</div></div>
 <div class="card trlist" id=trList>${trListHtml(c)}</div>`;
}
function trStudents(){return LS(S.lab).filter(s=>!s.archived)}
function trSummary(c){const all=trStudents(),n=all.filter(s=>trDone(trVal(s,c,TR.week))).length;return `${n} of ${all.length} ${c.type==='check'?'done':'filled'}`}
function trListHtml(c){
 c=c||EX().columns.find(x=>x.id===TR.col);if(!c)return '';
 const f=TR.filter,vis=trStudents().filter(s=>studentMatch(s,TR.q)).filter(s=>f==='all'||(f==='done')===trDone(trVal(s,c,TR.week)));
 return vis.length?vis.map(s=>trRow(s,c)).join(''):'<p class=m style="padding:12px">No students to show.</p>';
}
function trRow(s,c){
 const v=trVal(s,c,TR.week),id=esc(s._),done=trDone(v);
 const who=`<div class=trname><b>${esc(s.nm||'Unnamed student')}</b><span class=m>${esc(s.sn||'—')} · ${esc(s.sid||'—')}</span></div>`;
 if(c.type==='check')return `<div class="trrow tap" onclick="trSet('${id}',${done?'false':'true'})">${who}<span class="trchk ${done?'on':''}">${done?'✓':''}</span></div>`;
 let ctl;
 if(c.type==='num')ctl=`<input class=trin type=number inputmode=decimal step=any value="${esc(v??'')}" onchange="trSet('${id}',this.value)">`;
 else if(c.type==='text')ctl=`<input class=trin type=text maxlength=120 value="${esc(v??'')}" onchange="trSet('${id}',this.value)">`;
 else ctl=`<select class=trin onchange="trSet('${id}',this.value)"><option value="">—</option>${(c.choices||[]).map(o=>`<option ${o===v?'selected':''}>${esc(o)}</option>`).join('')}</select>`;
 return `<div class=trrow>${who}${ctl}</div>`;
}
async function trSet(id,raw){
 const c=EX().columns.find(x=>x.id===TR.col);if(!c)return;
 if(c.freq==='week'&&isHoliday(TR.week))return alert('Week '+TR.week+' is a holiday week.');
 let v;
 if(c.type==='check')v=(raw===true||raw==='true')?true:'';
 else if(c.type==='num'){v=String(raw).trim();if(v!==''){v=+v;if(!Number.isFinite(v))return alert('Please type a number.')}}
 else v=String(raw??'').trim().slice(0,120);
 const path=c.freq==='week'?`tr.${c.id}.${TR.week}`:`tr.${c.id}`;
 try{await St(id).update({[path]:v===''?FV():v})}catch(e){alert('Not saved: '+e.message)}
}
async function exTrack(){
 const l=S.labs.find(x=>x.id===S.lab);if(!l)return;await ensureLib('xlsx');
 const ex=EX(),cols=ex.columns,sets=ex.groupSets,weeks=teachWeeks();
 const out=(c,v)=>c.type==='check'?(trDone(v)?'Yes':''):(v??'');
 const head=['Serial','ID','Name',...sets.map(s=>s.name),...cols.flatMap(c=>c.freq==='week'?weeks.map(w=>c.name+' · Week '+w):[c.name])];
 const rows=[['Lab',l.name],[],head];
 trStudents().forEach(s=>rows.push([s.sn,s.sid,s.nm,...sets.map(g=>grpName(g,(s.grp||{})[g.id])),...cols.flatMap(c=>c.freq==='week'?weeks.map(w=>out(c,trVal(s,c,w))):[out(c,trVal(s,c))])]));
 save(rows,'Tracking_'+l.name);
}

/* ---------- column manager (admin) ---------- */
function trackColsModal(){
 const cols=EX().columns;
 $('#modal').innerHTML=`<div class=ov><div class=card><h3>Tracking columns</h3>${cols.map(c=>`<div class=row><div style="flex:1"><b>${esc(c.name)}</b><br><span class=m>${COLTYPES[c.type]} · ${c.freq==='week'?'every week':'once per student'}</span></div><button class=g onclick="editTrackCol('${esc(c.id)}')">Edit</button><button class=d onclick="delTrackCol('${esc(c.id)}')">&#10005;</button></div>`).join('')||'<p class=m>No columns yet.</p>'}<div class=row><button onclick="editTrackCol()">+ Add column</button><button class=g onclick="$('#modal').innerHTML=''">Close</button></div></div></div>`;
}
function editTrackCol(id){
 const c=id?{...EX().columns.find(x=>x.id===id)}:{id:'t'+Date.now().toString(36),name:'',type:'check',freq:'once',choices:[]},isNew=!id;
 const hint={check:'Example: "Portfolio handed in".',num:'A number that is not graded. Example: pages written.',text:'A short note. Example: chosen topic.',choice:'Pick one answer. Example: Submitted / Late / Missing.'};
 $('#modal').innerHTML=`<div class=ov><div class=card><h3>${isNew?'New':'Edit'} tracking column</h3>
 <label>Name<input id=tc_n maxlength=40 value="${esc(c.name)}" placeholder="Homework uploaded"></label>
 <label>Type<select id=tc_t ${isNew?'':'disabled'} onchange="document.getElementById('tc_c').style.display=this.value==='choice'?'':'none';document.getElementById('tc_h').textContent=({check:'${hint.check}',num:'${hint.num}',text:'${hint.text}',choice:'${hint.choice}'})[this.value]">${Object.entries(COLTYPES).map(([k,n])=>`<option value="${k}" ${k===c.type?'selected':''}>${n}</option>`).join('')}</select></label>
 <p class=itemhint id=tc_h>${hint[c.type]}</p>
 <label>How often<select id=tc_f ${isNew?'':'disabled'}><option value=once ${c.freq==='once'?'selected':''}>Once per student</option><option value=week ${c.freq==='week'?'selected':''}>Every week (one value per week)</option></select></label>
 <label id=tc_c style="display:${c.type==='choice'?'':'none'}">Choices (separate with commas)<input id=tc_o value="${esc((c.choices||[]).join(', '))}" placeholder="Submitted, Late, Missing"></label>
 <div class=row><button onclick="saveTrackCol('${esc(c.id)}',${isNew})">Save column</button><button class=g onclick="trackColsModal()">Cancel</button></div></div></div>`;
}
async function saveTrackCol(id,isNew){
 if(!S.admin)return;
 const name=$('#tc_n').value.trim().slice(0,40),type=$('#tc_t').value,freq=$('#tc_f').value;
 if(!name)return alert('Please type a name for the column.');
 let choices=[];
 if(type==='choice'){choices=[...new Set($('#tc_o').value.split(/[,\n]/).map(x=>x.trim()).filter(Boolean))].slice(0,12);if(choices.length<2)return alert('Type at least two choices, separated by commas.')}
 const cols=EX().columns.map(x=>({...x})),i=cols.findIndex(x=>x.id===id),col={id,name,type,freq,choices};
 if(i>=0)cols[i]=col;else cols.push(col);
 try{await db.doc('cfg/extras').set({columns:cols},{merge:true});if(isNew)TR.col=id;trackColsModal()}catch(e){alert('Not saved: '+e.message)}
}
async function delTrackCol(id){
 if(!S.admin)return;const c=EX().columns.find(x=>x.id===id);if(!c)return;
 if(!confirm('Remove the column "'+c.name+'"?\n\nMarks already saved on students are kept, but this column will no longer be shown.'))return;
 try{await db.doc('cfg/extras').set({columns:EX().columns.filter(x=>x.id!==id)},{merge:true});trackColsModal()}catch(e){alert('Not removed: '+e.message)}
}

/* ---------- groups ----------
   v41: a set is one project ("Project 1 groups", "Project 2 groups"). Every set keeps its own
   numbers on each student as grp.<setId>, so a new set never touches an older one. */
function vGroups(){
 const sets=EX().groupSets;
 if(!sets.length)return `<div class=card><h3>Project groups</h3><p class=m>Split students into groups for a project. LabTrack distributes them for you, by lab or by serial number, and you can move any student afterwards.</p>${S.admin?'<button onclick="groupSetModal()">+ New group set</button>':'<p class=m>Ask the admin to create a group set.</p>'}</div>`;
 if(!sets.some(s=>s.id===TR.set))TR.set=sets[0].id;
 const set=sets.find(s=>s.id===TR.set);
 return `<div class=card><label>Group set<select onchange="TR.set=this.value;TR.gq='';render()">${sets.map(x=>`<option value="${esc(x.id)}" ${x.id===set.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>
 <input class=trsearch data-f=gq placeholder="Find a student by name, ID or serial to see their group" value="${esc(TR.gq)}" oninput="TR.gq=this.value;document.getElementById('grpBody').innerHTML=grpBodyHtml()">
 <p class=m>${set.mode==='lab'?'Each lab is split into its own groups.':'Groups follow serial numbers across labs.'} Up to ${set.size} students per group, ${set.count||0} groups in total. Change a student's group with the menu beside the name.</p>
 <div class=row><button class=g onclick="exGroups()">Download Excel (all labs)</button></div>
 ${S.admin?`<div class=row><button class=g onclick="groupTitlesModal('${esc(set.id)}')">Group titles</button><button class=g onclick="groupSetModal()">+ New group set</button><button class=g onclick="groupSetModal('${esc(set.id)}')">Redistribute</button><button class=g onclick="addEmptyGroup('${esc(set.id)}')">+ Empty group</button><button class=d onclick="delGroupSet('${esc(set.id)}')">Delete set</button></div>`:''}</div>
 <div id=grpBody>${grpBodyHtml()}</div>`;
}
function grpBodyHtml(){
 const set=EX().groupSets.find(s=>s.id===TR.set);if(!set)return '';
 const studs=trStudents(),q=String(TR.gq||'').trim(),by=new Map();
 studs.forEach(s=>{const n=Math.trunc(+(s.grp||{})[set.id])||0;if(!by.has(n))by.set(n,[]);by.get(n).push(s)});
 const maxN=Math.max(+set.count||0,...by.keys(),0),opts=sel=>`<option value="0" ${sel===0?'selected':''}>Unassigned</option>`+rng(maxN).map(n=>`<option value="${n}" ${sel===n?'selected':''}>${esc(grpName(set,n))}</option>`).join('');
 const card=(n,list)=>`<div class="card grpcard"><h3>${n?esc(grpName(set,n)):'Unassigned'} <span class=m>· ${list.length} in this lab</span></h3>${n&&grpTitle(set,n)?`<div class=grptitle>${esc(grpTitle(set,n))}</div>`:''}${n&&S.admin?`<div class=row style="margin:0 0 8px"><button class=g onclick="groupEditModal('${esc(set.id)}',${n})">Rename or renumber</button></div>`:''}${list.map(s=>`<div class=trrow><div class=trname><b>${esc(s.nm||'Unnamed student')}</b><span class=m>${esc(s.sn||'—')} · ${esc(s.sid||'—')}</span></div><select class=trin onchange="moveGroup('${esc(s._)}',this.value)">${opts(n)}</select></div>`).join('')}</div>`;
 if(q){
  const hits=studs.filter(s=>studentMatch(s,q)).sort(serialCmp);
  const row=s=>{const n=Math.trunc(+(s.grp||{})[set.id])||0;return `<div class=trrow><div class=trname><b>${esc(s.nm||'Unnamed student')}</b><span class=m>${esc(s.sn||'—')} · ${esc(s.sid||'—')}</span></div><b style="white-space:nowrap">${n?esc(grpName(set,n)):'Unassigned'}</b></div>`};
  return `<div class="card grpcard"><h3>Search result <span class=m>· ${hits.length} in this lab</span></h3>${hits.length?hits.map(row).join(''):'<p class=m style="padding:12px">No student in this lab matches.</p>'}<div class=row><button class=g onclick="grpSearchAllLabs()">Search every lab</button></div><div id=grpSearchAll></div></div>`;
 }
 const nums=[...by.keys()].filter(n=>n>0).sort((a,b)=>a-b);
 return (by.has(0)?card(0,by.get(0)):'')+nums.map(n=>card(n,by.get(n))).join('')+(studs.length?'':'<div class=card>No students in this lab.</div>');
}
async function grpSearchAllLabs(){
 const set=EX().groupSets.find(s=>s.id===TR.set),box=document.getElementById('grpSearchAll'),q=String(TR.gq||'').trim();
 if(!set||!box||!q)return;
 box.innerHTML='<p class=m style="padding:12px">Reading every lab…</p>';
 let all;try{all=(await allStudentsOnce({fresh:true})).filter(s=>!s.archived)}catch(e){box.innerHTML='<p class=e style="padding:12px">Could not read the students: '+esc(e.message)+'</p>';return}
 const hits=all.filter(s=>studentMatch(s,q)).sort(serialCmp);
 box.innerHTML=hits.length?hits.map(s=>{const n=Math.trunc(+(s.grp||{})[set.id])||0;return `<div class=trrow><div class=trname><b>${esc(s.nm||'Unnamed student')}</b><span class=m>${esc(s.sn||'—')} · ${esc(s.sid||'—')} · ${esc(labName(s.lab))}</span></div><b style="white-space:nowrap">${n?esc(grpName(set,n)):'Unassigned'}</b></div>`}).join(''):'<p class=m style="padding:12px">No student matches in any lab.</p>';
}
/* v41: rename a group and/or move it to another number. */
function groupEditModal(id,n){
 if(!S.admin)return;const set=EX().groupSets.find(x=>x.id===id);if(!set)return;
 $('#modal').innerHTML=`<div class=ov><div class=card><h3>Rename or renumber a group</h3>
 <label>Group name<input id=ge_name maxlength=40 value="${esc(grpName(set,n))}" placeholder="${esc((set.prefix||'Group')+' '+n)}"></label>
 <label>Group number<input id=ge_num type=number min=1 max=999 inputmode=numeric value="${n}"></label>
 <p class=itemhint>Changing the number moves every student in this group to the new number. If that number is already used, the two groups become one.</p>
 <div class=row><button onclick="saveGroupEdit('${esc(set.id)}',${n})">Save</button><button class=g onclick="$('#modal').innerHTML=''">Cancel</button></div></div></div>`;
}
async function saveGroupEdit(id,n){
 if(!S.admin)return;const set=EX().groupSets.find(x=>x.id===id);if(!set)return;
 const name=$('#ge_name').value.trim().slice(0,40),num=Math.trunc(+$('#ge_num').value)||0;
 if(!(num>=1&&num<=999))return alert('Choose a group number between 1 and 999.');
 if(WQ.pending.size||WQ.flight)return alert('Please wait for pending saves to finish, then try again.');
 let all;try{all=(await allStudentsOnce({fresh:true})).filter(s=>!s.archived)}catch(e){return alert('Could not read the students: '+e.message)}
 const moving=all.filter(s=>(Math.trunc(+(s.grp||{})[id])||0)===n),taken=all.some(s=>(Math.trunc(+(s.grp||{})[id])||0)===num);
 if(num!==n&&!confirm('Move the '+moving.length+' student'+(moving.length===1?'':'s')+' in '+grpName(set,n)+' to number '+num+'?'+(taken?'\n\nNumber '+num+' is already used: the two groups become one.':'')))return;
 try{
  for(let i=0;i<moving.length;i+=400){const b=db.batch();moving.slice(i,i+400).forEach(s=>b.update(St(s._),{['grp.'+id]:num}));await b.commit()}
  const base=(set.prefix||'Group')+' '+num,labels={...(set.labels||{})};
  delete labels[n];delete labels[num];
  if(name&&name!==base)labels[num]=name;
  const sets=EX().groupSets.map(x=>x.id===id?{...x,labels,count:Math.max(+x.count||0,num)}:x);
  await db.doc('cfg/extras').set({groupSets:sets},{merge:true});
  $('#modal').innerHTML='';render();
 }catch(e){alert('Stopped: '+e.message+'\n\nSome students may already be moved. It is safe to try again.')}
}
async function moveGroup(id,val){
 const set=EX().groupSets.find(x=>x.id===TR.set);if(!set)return;const n=Math.trunc(+val)||0;
 try{await St(id).update({['grp.'+set.id]:n?n:FV()})}catch(e){alert('Not moved: '+e.message)}
}
function distributeGroups(studs,mode,size){
 const map=new Map();let next=1;
 const fill=arr=>{const n=arr.length;if(!n)return;const g=Math.ceil(n/size),base=Math.floor(n/g),extra=n%g;let i=0;for(let k=0;k<g;k++){const sz=base+(k<extra?1:0);for(let j=0;j<sz;j++)map.set(arr[i++]._,next);next++}};
 if(mode==='lab'){
  const known=new Set(S.labs.map(l=>l.id));
  S.labs.forEach(l=>fill(studs.filter(s=>s.lab===l.id).sort(serialCmp)));
  fill(studs.filter(s=>!known.has(s.lab)).sort(serialCmp));
 }else fill([...studs].sort(serialCmp));
 return {map,count:next-1};
}
function groupSetModal(editId){
 if(!S.admin)return;const set=editId?EX().groupSets.find(x=>x.id===editId):null;
 $('#modal').innerHTML=`<div class=ov><div class=card><h3>${set?'Redistribute':'New'} group set</h3>
 <label>Name<input id=gs_n maxlength=40 value="${esc(set?set.name:'Project groups')}" placeholder="Project 2 groups" ${set?'disabled':''}></label>
 <label>Group label<input id=gs_p maxlength=20 value="${esc(set?set.prefix||'Group':'Group')}" ${set?'disabled':''}></label>
 <p class=m style="margin:8px 0 4px">How should students be distributed?</p>
 <label class=ck><input type=radio name=gs_m value=lab ${!set||set.mode==='lab'?'checked':''}> Keep each lab together: every lab is split into its own groups</label>
 <label class=ck><input type=radio name=gs_m value=serial ${set&&set.mode==='serial'?'checked':''}> By serial number: consecutive serials form a group, labs are ignored</label>
 <label>Students per group (maximum)<input id=gs_s type=number min=1 max=50 value="${set?set.size:4}"></label>
 <p class=itemhint>Groups are balanced, so you never get one lonely student. You can move students between groups afterwards.${set?' <b>Redistributing replaces the current groups of this set, including hand moves.</b>':' A new set is a separate project with its own group numbers: the groups in your other sets stay exactly as they are.'}</p>
 <div class=row><button onclick="saveGroupSet('${set?esc(set.id):''}')">${set?'Redistribute':'Create and distribute'}</button><button class=g onclick="$('#modal').innerHTML=''">Cancel</button></div></div></div>`;
}
async function saveGroupSet(editId){
 if(!S.admin)return;
 const old=editId?EX().groupSets.find(x=>x.id===editId):null;
 const name=old?old.name:($('#gs_n').value.trim()||'Project groups'),prefix=old?old.prefix:(($('#gs_p').value.trim()||'Group').slice(0,20));
 const mode=document.querySelector('input[name=gs_m]:checked').value,size=Math.trunc(+$('#gs_s').value)||0;
 if(size<1||size>50)return alert('Choose between 1 and 50 students per group.');
 if(WQ.pending.size||WQ.flight)return alert('Please wait for pending saves to finish, then try again.');
 let all;try{all=(await allStudentsOnce({fresh:true})).filter(s=>!s.archived)}catch(e){return alert('Could not read the students: '+e.message)}
 const {map,count}=distributeGroups(all,mode,size);
 if(!confirm((editId?'Redistribute':'Create')+' "'+name+'"?\n\n'+all.length+' students will be placed in '+count+' groups ('+(mode==='lab'?'each lab kept together':'by serial number')+'), up to '+size+' per group.'+(editId?'\n\nThis replaces the current group numbers of this set, including students you moved by hand.':'')))return;
 const id=editId||'g'+Date.now().toString(36);
 try{
  const ids=[...map.keys()];
  for(let i=0;i<ids.length;i+=400){const b=db.batch();ids.slice(i,i+400).forEach(k=>b.update(St(k),{['grp.'+id]:map.get(k)}));await b.commit()}
  const sets=EX().groupSets.map(x=>({...x})),def={id,name,prefix,mode,size,count},i=sets.findIndex(x=>x.id===id);
  if(i>=0)sets[i]=def;else sets.push(def);
  await db.doc('cfg/extras').set({groupSets:sets},{merge:true});
  TR.set=id;TR.view='groups';$('#modal').innerHTML='';render();
  alert('Done: '+all.length+' students placed in '+count+' groups.');
 }catch(e){alert('Stopped: '+e.message+'\n\nSome students may already have a group. It is safe to run it again.')}
}
async function addEmptyGroup(id){
 if(!S.admin)return;const sets=EX().groupSets.map(x=>x.id===id?{...x,count:(+x.count||0)+1}:x);
 try{await db.doc('cfg/extras').set({groupSets:sets},{merge:true})}catch(e){alert('Not saved: '+e.message)}
}
async function delGroupSet(id){
 if(!S.admin)return;const set=EX().groupSets.find(x=>x.id===id);if(!set)return;
 if(!confirm('Delete the group set "'+set.name+'"?\n\nStudents keep their saved group numbers, but the set will no longer be shown.'))return;
 try{await db.doc('cfg/extras').set({groupSets:EX().groupSets.filter(x=>x.id!==id)},{merge:true})}catch(e){alert('Not deleted: '+e.message)}
}

/* ---------- v40: group titles + Excel in the university template ---------- */
function groupTitlesModal(id){
 if(!S.admin)return;const set=EX().groupSets.find(x=>x.id===id);if(!set)return;
 const maxN=Math.max(+set.count||0,...Object.keys(set.titles||{}).map(Number),0);
 $('#modal').innerHTML=`<div class=ov><div class="card roster-dialog"><h3>Titles for "${esc(set.name)}"</h3><p class=m>Give each group a title, for example its project topic. Leave a box empty for no title.</p>
 ${rng(maxN).map(n=>`<label>${esc(grpName(set,n))}<input data-gt="${n}" maxlength=80 value="${esc(grpTitle(set,n))}" placeholder="Title"></label>`).join('')||'<p class=m>This set has no groups yet.</p>'}
 <div class=row><button onclick="saveGroupTitles('${esc(set.id)}')">Save titles</button><button class=g onclick="$('#modal').innerHTML=''">Cancel</button></div></div></div>`;
}
async function saveGroupTitles(id){
 if(!S.admin)return;const titles={};
 document.querySelectorAll('[data-gt]').forEach(i=>{const t=i.value.trim().slice(0,80);if(t)titles[i.dataset.gt]=t});
 const sets=EX().groupSets.map(x=>x.id===id?{...x,titles}:x);
 try{await db.doc('cfg/extras').set({groupSets:sets},{merge:true});$('#modal').innerHTML='';render()}catch(e){alert('Not saved: '+e.message)}
}
async function exGroups(){
 const set=EX().groupSets.find(x=>x.id===TR.set);if(!set)return alert('Choose a group set first.');
 await ensureLib('xlsx');let all;try{all=(await allStudentsOnce({fresh:true})).filter(s=>!s.archived)}catch(e){return alert('Could not read the students: '+e.message)}
 const hasTitles=Object.values(set.titles||{}).some(Boolean),wb=XLSX.utils.book_new(),used=new Set();
 const sheetName=n=>{let b=String(n||'Lab').replace(/[\\\/?*\[\]:]/g,' ').trim().slice(0,31)||'Lab',x=b,i=2;while(used.has(x.toLowerCase())){x=b.slice(0,28)+' '+i++}used.add(x.toLowerCase());return x};
 S.labs.forEach(l=>{
  const list=all.filter(s=>s.lab===l.id).sort(serialCmp);if(!list.length)return;
  const rows=[['ID','NAME','Serial','Group',...(hasTitles?['Title']:[])],...list.map(s=>{const n=Math.trunc(+(s.grp||{})[set.id])||0;return [String(s.sid||''),s.nm||'',String(s.sn||''),grpName(set,n),...(hasTitles?[n?grpTitle(set,n):'']:[])]})];
  const ws=XLSX.utils.aoa_to_sheet(rows);ws['!cols']=[{wch:15},{wch:43},{wch:10},{wch:14},...(hasTitles?[{wch:36}]:[])];
  XLSX.utils.book_append_sheet(wb,ws,sheetName(l.name));
 });
 if(!wb.SheetNames.length)return alert('There are no students to export.');
 XLSX.writeFile(wb,'Groups_'+String(set.name).replace(/[^\w-]+/g,'_')+'.xlsx');
}
