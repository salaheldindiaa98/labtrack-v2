/* ---------- instructor management ---------- */
const fmtWhen=t=>{try{return t?.toDate?t.toDate().toLocaleDateString():''}catch(_){return''}};
function vIns(){if(!S.admin)return '<div class=card>Admin access required.</div>';const xs=S.instructors.slice().sort((a,b)=>{const o={pending:0,approved:1,rejected:2};return (o[a.status]??9)-(o[b.status]??9)||String(a.name||'').localeCompare(String(b.name||''))}),n=s=>xs.filter(x=>x.status===s).length;
 return `<div class=card><h2>Instructor accounts</h2><p class=m>New instructors create their own LabTrack account. They cannot access attendance, grades, labs, or students until you approve them here.</p><div class=insgrid><div class=statbox><b>${n('pending')}</b>Pending</div><div class=statbox><b>${n('approved')}</b>Approved</div><div class=statbox><b>${n('rejected')}</b>Rejected</div></div></div>
<div class=card style="padding:0"><div class=instructorrow style="font-size:12px;font-weight:700;background:#e8ecf3"><div>Instructor</div><div>Email</div><div>Status</div><div>Action</div></div>${xs.map(p=>{const self=p.id===S.user.uid,st=p.status||'pending';return `<div class=instructorrow><div class=who><b>${esc(p.name||'Unnamed instructor')}</b><span class=m>${p.role==='admin'?'Administrator':'Instructor'}${fmtWhen(p.createdAt)?' · joined '+esc(fmtWhen(p.createdAt)):''}</span></div><div>${esc(p.email||'')}</div><div><span class="badge status ${esc(st)}">${esc(st)}</span></div><div>${self?'<span class=m>This is you</span>':st==='pending'?`<button onclick="approveInstructor('${p.id}')">Approve</button> <button class=d onclick="rejectInstructor('${p.id}')">Reject</button>`:st==='approved'?`<button class=d onclick="rejectInstructor('${p.id}')">Revoke access</button>`:`<button onclick="approveInstructor('${p.id}')">Approve</button> <button class=g onclick="pendingInstructor('${p.id}')">Set pending</button>`}</div></div>`}).join('')||'<div style="padding:16px" class=m>No instructor profiles yet.</div>'}</div>`}
async function approveInstructor(uid){if(!S.admin)return;try{await db.collection('instructors').doc(uid).set({approved:true,status:'approved',role:'instructor',approvedAt:ts(),approvedBy:S.user.uid},{merge:true})}catch(e){alert(e.message)}}
async function rejectInstructor(uid){if(!S.admin||uid===S.user.uid)return;if(!confirm('Remove this instructor\'s LabTrack access? Their account will remain stored and can be approved again later.'))return;try{await db.collection('instructors').doc(uid).set({approved:false,status:'rejected',rejectedAt:ts(),rejectedBy:S.user.uid},{merge:true})}catch(e){alert(e.message)}}
async function pendingInstructor(uid){if(!S.admin||uid===S.user.uid)return;try{await db.collection('instructors').doc(uid).set({approved:false,status:'pending'},{merge:true})}catch(e){alert(e.message)}}
function securityCard(){return S.admin?`<div class=card><h3>Firebase security rules <span class="badge blue">Required once</span></h3><p class=m>These rules make Pending and Rejected accounts unable to read student data even if someone bypasses the LabTrack interface. The v33 compact directory requires the /studentDirectory rules in addition to /weekSessions and attendanceWeek. Update Firebase Console → Firestore Database → Rules before deploying v33. Preserve any custom rules you already use.</p><pre class=rulesbox>${esc(SEC_RULES)}</pre><button class=g onclick=copyRules()>Copy secure rules</button></div>`:''}

/* ---------- settings ---------- */
function sharedWeekSelector(){
 const w=currentSharedWeek()?.week||1,max=Math.max(1,+S.cfg?.weeks||12);
 return `<div class=row><select id=sharedWeekChoice aria-label="Current attendance week">${rng(max).map(i=>`<option value="${i}" ${i===w?'selected':''}>Week ${i}</option>`).join('')}</select><button onclick=setSharedAttendanceWeek()>Set shared week</button></div>`;
}
function changeDeviceCache(enable){if(enable&&!confirm('Only enable stored offline student data on your own trusted, locked device. The browser will retain student records after you close LabTrack. Continue?')){render();return}localStorage.setItem('labtrack-device-cache',enable?'1':'0');if(!enable)localStorage.setItem('labtrack-clear-cache','1');location.reload()}
function vSet(){const c=S.cfg,T={in:'Typed mark',att:'Attendance',grp:'Best-of / average',sum:'Total'},nm=k=>c.items.find(i=>i.k===k)?.n;
 const desc=i=>i.t=='att'?(i.mode==='none'?'Attendance does not add a grade':i.mode==='bands'?`Attendance bands (${(i.bandRules||[]).length} rules)` :i.mode=='pen'?`max minus ${i.pen} per absence`:'attended / weeks x max'):i.t=='grp'?`${i.agg=='avg'?'average':'sum'} of ${i.top?'highest '+i.top+' of ':''}${(i.src||[]).map(nm).join(', ')}${i.mul!=1?' x '+i.mul:''}`:i.t=='sum'?(i.src||[]).map(nm).join(' + '):'';
 const weeks=`<div class=card><h3>Course settings</h3>${S.admin?'':'<p class=m>Only the admin can change the grading structure. Closing gradings and weeks is in the Access tab.</p>'}
<label>Number of weeks<input type=number min=1 max=30 ${S.admin?'':'disabled'} value="${c.weeks}" onchange="Cf().update({weeks:+this.value||12})"></label></div>
<div class=card><h3>Holiday &amp; exam weeks</h3><p class=m>${S.admin?'Tap a week to mark it as a holiday. ':''}Holiday weeks take no attendance and are ignored in absences, warnings and the attendance grade.</p><div class=chips>${rng(+c.weeks||12).map(w=>`<button class="chip ${isHoliday(w)?'on':''}" ${S.admin?'':'disabled'} onclick="toggleHoliday(${w})">${w}</button>`).join('')}</div></div>
<div class=card><h3>Shared attendance week (Firebase)</h3><p class=m>${currentSharedWeek()?`Current default: <b>Week ${currentSharedWeek().week}</b>. Every approved instructor receives this same default. On Friday (Cairo time), the shared default advances by one week, never past Week ${c.weeks}.`:'Not configured yet. An administrator must choose the actual current week before attendance entry is enabled.'} An instructor can visit an earlier week without changing everyone else's default; their choice is saved to their own Firebase session, and the next shared-week advance restores the new default.</p>${S.admin?sharedWeekSelector():'<span class=badge>Only the administrator can reset the default</span>'}</div>
<div class=card><h3>Attendance policy</h3><p class=m>These two values can be adjusted by any signed-in instructor.</p>
<label>Other-lab attendance allowance per student<input type=number min=0 max=30 value="${c.altLabLimit??2}" onchange="Cf().set({altLabLimit:Math.max(0,+this.value||0)},{merge:true})"></label>
<label>Absence warning threshold <span class=m>(warning appears after the student exceeds this number)</span><input type=number min=0 max=30 value="${c.absenceWarn??3}" onchange="Cf().set({absenceWarn:Math.max(0,+this.value||0)},{merge:true})"></label></div>`;
 const grading=GR_V2?grSettingsCard()+grAdvancedItemsCard():`<div class=card><h3>Grading items</h3>${S.admin?'':'<p class=m>Only the admin can change the grading items.</p>'}${c.items.map(i=>`<div class=row><div style="flex:1"><b>${esc(i.n)}</b> <span class=m>${T[i.t]}, max ${i.max}<br>${esc(desc(i))}</span></div>${S.admin?`<button class=g onclick="editItem('${i.k}')">Edit</button><button class=d onclick="delItem('${i.k}')">&#10005;</button>`:''}</div>`).join('')}</div>
${S.admin?`<div class=card><h3>Add a grading item</h3><p class=itemhint>Tip: add the <b>typed marks</b> first (quizzes, exams). Then combine them with a <b>best-of / average</b> or a <b>total</b>.</p>
<div class=guide-row><b>Typed mark</b><span>A mark you type for each student. Example: Exam 1, out of 20.</span><button onclick="editItem('','in')">+ Add typed mark</button></div>
<div class=guide-row><b>Attendance</b><span>Turns weekly attendance into a mark. Example: out of 5, where 0 sessions attended = 0, one session = 2.5, two or more = 5.</span><button onclick="editItem('','att')">+ Add attendance item</button></div>
<div class=guide-row><b>Best-of / average</b><span>Takes several marks and picks the best ones or averages them. Example: Quizzes = best 2 of Quiz 1, Quiz 2, Quiz 3.</span><button onclick="editItem('','grp')">+ Add best-of / average</button></div>
<div class=guide-row><b>Total</b><span>Adds items together. Example: Coursework = Quizzes + Project + Practical.</span><button onclick="editItem('','sum')">+ Add total</button></div></div>`:''}`;
 const device=`<div class=card><h3>Offline copy on this device</h3><label class=ck><input type=checkbox ${localStorage.getItem('labtrack-device-cache')==='1'?'checked':''} onchange="changeDeviceCache(this.checked)">Keep an offline copy of student data on this phone</label><p class=m>Turn this on only on your own locked phone. It lets LabTrack open faster and work without internet. Turning it off clears the saved copy.${cacheWarning?' '+esc(cacheWarning):''}</p></div>`;
 return sect('set','weeks','Weeks & attendance','Number of weeks, shared week, absence warning',weeks,true)
  +sect('set','grading','Grading items','Class work, Practical and the attendance rule',grading)
  +sect('set','template','University Excel template','Used by "Export university Excel"',tplCards(c))
  +sect('set','device','This device','Offline copy on this phone',device)
  +(S.admin?sect('set','admin','Admin & security','Firebase security rules',securityCard()):'');
}
function bandRow(r={},idx=0){return `<div class="row band-row" style="border-top:1px solid var(--b);padding-top:6px"><label>Condition<select class=band-op><option value="&lt;=" ${r.op==='<='?'selected':''}>≤</option><option value="=" ${r.op==='='?'selected':''}>=</option><option value="&gt;=" ${r.op==='>='?'selected':''}>≥</option></select></label><label>Count<input class=band-n type=number min=0 value="${esc(r.n??0)}" style="width:90px"></label><label>Grade<input class=band-grade type=number min=0 step=.25 value="${esc(r.grade??0)}" style="width:90px"></label><button type=button class=d onclick="this.closest('.band-row').remove()">Remove</button></div>`}
function addBandRow(){const div=document.createElement('div');div.innerHTML=bandRow({op:'<=',n:0,grade:0});$('#bandRows')?.appendChild(div.firstElementChild)}
function attRuleFields(){const m=$('#m_mode')?.value,p=$('#attPenFields'),b=$('#attBandFields');if(p)p.style.display=m==='pen'?'':'none';if(b)b.style.display=m==='bands'?'':'none'}
function attTierPreset(){const max=+($('#m_max')?.value||0),half=Math.round(max/2*100)/100,mode=$('#m_mode'),basis=$('#m_bandBasis'),rows=$('#bandRows');if(!rows)return;if(mode)mode.value='bands';if(basis)basis.value='attended';attRuleFields();rows.innerHTML=[{op:'<=',n:0,grade:0},{op:'=',n:1,grade:half},{op:'>=',n:2,grade:max}].map((r,idx)=>bandRow(r,idx)).join('')}

function editItem(k,t){const i=k?{...S.cfg.items.find(x=>x.k===k)}:{k:'c'+Date.now(),t,n:'',max:10,src:[],top:0,agg:'avg',mul:1,mode:'ratio',pen:1},o=S.cfg.items.filter(x=>x.k!==i.k),sel=(a,b)=>a==b?'selected':'';
 $('#modal').innerHTML=`<div class=ov><div class=card><h3>${k?'Edit':'New'} ${({in:'typed mark',att:'attendance item',grp:'best-of / average',sum:'total'})[i.t]}</h3><p class=itemhint>${({in:'A mark you type for each student. Example: Exam 1, out of 20.',att:'Turns attendance into marks.',grp:'Combines several marks into one. Example: the best 2 of 3 quizzes.',sum:'Adds items together. Example: Quizzes + Project.'})[i.t]}</p>
<label>Name<input id=m_n value="${esc(i.n)}"></label><label>Maximum mark<input id=m_max type=number step=any value="${i.max}"></label>
${i.t=='att'?`<label>Rule<select id=m_mode onchange="attRuleFields()"><option value=ratio ${sel(i.mode,'ratio')}>Attended / weeks x max</option><option value=pen ${sel(i.mode,'pen')}>Max minus marks per absence</option><option value=bands ${sel(i.mode,'bands')}>Grade bands (rules)</option><option value=none ${sel(i.mode,'none')}>No attendance grade</option></select></label><div id=attPenFields style="display:${i.mode==='pen'?'':'none'}"><label>Marks lost per absence<input id=m_pen type=number step=any value="${i.pen}"></label></div><div id=attBandFields style="display:${i.mode==='bands'?'':'none'}"><p class=m>Rules are checked from top to bottom and the first match decides the grade. If none matches, it is 0.</p><label>Grade bands based on<select id=m_bandBasis><option value=absent ${sel(i.bandBasis||'absent','absent')}>Absences</option><option value=attended ${sel(i.bandBasis||'absent','attended')}>Attended sessions</option></select></label><div id=bandRows>${(i.bandRules||[]).map((r,idx)=>bandRow(r,idx)).join('')}</div><div class=row><button type=button class=g onclick="addBandRow()">+ Add grade band</button><button type=button class=g onclick="attTierPreset()">Preset: 0 / once / 2+</button></div><p class=m>The preset fills three rules from the maximum mark above: 0 sessions attended = 0, one session = half the maximum, two or more = the full maximum.</p></div>`:''}
${i.t=='grp'||i.t=='sum'?`<p class=m>${i.t=='grp'?'Tick the marks to combine:':'Tick the items to add up:'}</p>${o.map(x=>`<label class=ck><input type=checkbox value="${x.k}" ${(i.src||[]).includes(x.k)?'checked':''}>${esc(x.n)}</label>`).join('')}`:''}
${i.t=='grp'?`<label>How to calculate<select id=m_preset onchange="document.getElementById('m_custom').style.display=this.value==='custom'?'':'none'"><option value=custom ${sel(i.preset||'custom','custom')}>Custom (choose below)</option>${[['highest','Highest score'],['highest_half','Highest score ÷ 2'],['avg_all','Average of all'],['avg_high2','Average of highest two'],['sum_high2','Sum of highest two'],['sum_all','Sum of all']].map(([key,name])=>`<option value="${key}" ${sel(i.preset,key)}>${name}</option>`).join('')}</select></label><div id=m_custom style="display:${(i.preset||'custom')==='custom'?'':'none'}"><label>Use only the best … marks (0 = use all)<input id=m_top type=number value="${i.top}"></label><label>Then take the<select id=m_agg><option value=avg ${sel(i.agg,'avg')}>Average</option><option value=sum ${sel(i.agg,'sum')}>Sum</option></select></label><label>Multiply the result by<input id=m_mul type=number step=any value="${i.mul}"></label></div>`:''}
<div class=row><button onclick="saveItem('${i.k}','${i.t}')">Save item</button><button class=g onclick="$('#modal').innerHTML=''">Cancel</button></div></div></div>`}

function gradeItemDependencyCycle(items){const by=new Map(items.map(i=>[i.k,i])),state=new Map();function visit(key){const st=state.get(key);if(st===1)return true;if(st===2)return false;state.set(key,1);for(const dep of by.get(key)?.src||[])if(by.has(dep)&&visit(dep))return true;state.set(key,2);return false}return items.some(i=>!state.get(i.k)&&visit(i.k))}

function saveItem(k,t){const g=x=>$('#m_'+x)?.value,i={k,t,n:g('n')||'Item',max:+g('max')||0};
 if(t=='att'){i.mode=g('mode');i.pen=+g('pen')||0;i.bandBasis=g('bandBasis')||'absent';i.bandRules=[...document.querySelectorAll('#bandRows .band-row')].map(row=>({op:row.querySelector('.band-op').value,n:+row.querySelector('.band-n').value||0,grade:+row.querySelector('.band-grade').value||0}));}
 if(t==='grp')i.preset=g('preset')||'custom';
 if(t=='grp'||t=='sum')i.src=[...document.querySelectorAll('#modal input[type=checkbox]:checked')].map(x=>x.value);
 if(t=='grp'){i.top=+g('top')||0;i.agg=g('agg');i.mul=g('mul')===''?1:+g('mul')}
 const it=S.cfg.items.slice(),x=it.findIndex(y=>y.k===k);x<0?it.push(i):it[x]=i;
 if(gradeItemDependencyCycle(it))return alert('These calculated grade sources create a circular dependency. Change the selected items.');
 if(i.t==='att'&&i.mode==='bands'&&!i.bandRules.length)return alert('Add at least one grade band, otherwise every student gets 0.');
 if(i.t==='att'&&i.mode==='bands'&&i.bandRules.some(r=>r.grade<0||r.grade>i.max))return alert('Each attendance band grade must be between 0 and the maximum mark.');
 Cf().update({items:it}).then(()=>{$('#modal').innerHTML=''}).catch(e=>alert(e.message))}
function delItem(k){if(!confirm('Remove this item?'))return;const upd={items:S.cfg.items.filter(i=>i.k!==k).map(i=>i.src?{...i,src:i.src.filter(x=>x!==k)}:i)};
 /* v43: a removed item cannot stay locked. v45: one lock per item, plus any per-lab key an older build left. */
 if(gradeLockedFor(k))upd['gradeLocks.'+k]=FV();
 for(const lab of legacyGradeLockKeys())upd['gradeLocks.'+lab+'.'+k]=FV();
 Cf().update(upd)}
/* Official university workbook borrowed from CourseTrack; preserves original formatting/formulas. */

const CRS0={univ:'Galala University',prog:'PharmD-Clinical Pharmacy Program',sem:'FALL 2025-2026',code:'PPC101',name:'MEDICINAL PLANTS',ch:'3',inst:'Assoc. Prof. Dr. Reda Foad Abdelhameed'};
const SL=['Regular Student','Midterm Excuse','Final Exam Excuse','Withdraw','Incomplete Approved','Incomplete','Active','Repeat Course_Failed','Repeat Course_Improve','Cheating','Other'];
const CL=[['univ','University'],['prog','Program'],['sem','Semester'],['code','Course code'],['name','Course name'],['ch','Credit hours'],['inst','Instructor name']];
const TC=[['mid','Midterm'],['cw','Class work (Quizzes + Project)'],['pr','Practical exam'],['fin','Final']];

function templateKeySources(key){const raw=(S.cfg.map||{})[key],list=Array.isArray(raw)?raw.filter(Boolean):raw?[raw]:[];if(list.length)return list;if(GR_V2&&['mid','cw','pr','fin'].includes(key)){const m=grModel(),k={mid:m.mid.k,cw:m.cw.k,pr:m.pr.k,fin:m.fin.k}[key];return k?[k]:[]}return []}
function templateSourceName(k){return S.cfg.items.find(x=>x.k===k)?.n||k}
function editTemplateMapping(key){if(!S.admin)return;const selected=new Set(templateKeySources(key));$('#modal').innerHTML=`<div class=ov><div class=card><h3>Official template · ${esc(TC.find(x=>x[0]===key)?.[1]||key)}</h3><p class=m>Choose one or more grades; they will be added together into this template column.</p>${S.cfg.items.map(i=>`<label class=ck><input type=checkbox value="${esc(i.k)}" ${selected.has(i.k)?'checked':''}>${esc(i.n)} /${esc(i.max)}</label>`).join('')}<div class=row><button onclick="saveTemplateMapping('${key}')">Save mapping</button><button class=g onclick="$('#modal').innerHTML=''">Cancel</button></div></div></div>`}
function saveTemplateMapping(key){if(!S.admin)return;const a=[...document.querySelectorAll('#modal input[type=checkbox]:checked')].map(x=>x.value);Cf().set({map:{[key]:a}},{merge:true}).then(()=>{$('#modal').innerHTML=''}).catch(e=>alert(e.message))}

function tplCards(c){const ro=S.admin?'':'disabled';return `<div class=card><h3>Excel template</h3>
<p class=m>The official university workbook is included (formulas and formatting preserved). You may upload your own instead. Choose which grading item fills each official column.</p><p class=m>Selected template: <b>${c.templateMode==='custom'?'Custom uploaded workbook':c.templateMode==='official'?'Included official university workbook':'Previously uploaded template (if available), otherwise official workbook'}</b></p><button class=g ${ro} onclick=useOfficialTemplate()>Use included official template</button>
<div class=row><input type=file id=tf hidden accept=".xlsx" onchange="upTpl(this)"><button class=g ${ro} onclick="$('#tf').click()">Upload template (.xlsx)</button><button class=g ${ro} onclick=useTpl()>Use template items</button></div>
${TC.map(([k,n])=>`<div class=row><div style="flex:1"><b>${n}</b><div class=m>${templateKeySources(k).length?esc(templateKeySources(k).map(templateSourceName).join(' + ')):'Not mapped'}</div></div><button class=g ${ro} onclick="editTemplateMapping('${k}')">Map grades</button></div>`).join('')}
${CL.map(([k,n])=>`<label>${n}<input ${ro} value="${esc((c.course||{})[k]??CRS0[k])}" onchange="setCrs('${k}',this.value)"></label>`).join('')}</div>`}
function setSt(id,v){queueStudentWrite(id,{st:v})}
function setCrs(k,v){Cf().set({course:{[k]:v}},{merge:true})}
function setMap(k,v){Cf().set({map:{[k]:v}},{merge:true})}
function useTpl(){if(!confirm('Replace the grading items with Midterm, Class work, Practical exam and Final?'))return;
 Cf().update({items:[{k:'mid',n:'Midterm',t:'in',max:10},{k:'cw',n:'Class work (Quizzes + Project)',t:'in',max:20},{k:'pr',n:'Practical exam',t:'in',max:30},{k:'fin',n:'Final',t:'in',max:40}],map:{mid:'mid',cw:'cw',pr:'pr',fin:'fin'}})}
function useOfficialTemplate(){if(!S.admin)return;Cf().set({templateMode:'official'},{merge:true}).catch(e=>alert(e.message))}
function upTpl(inp){const f=inp.files[0];if(!f)return;const r=new FileReader();
 r.onload=e=>{const b=e.target.result.split(',')[1];if(b.length>900000)return alert('This file is too big.');
  db.doc('cfg/template').set({b64:b,name:f.name}).then(()=>Cf().set({templateMode:'custom'},{merge:true})).then(()=>alert('Custom university template saved.')).catch(x=>alert(x.message));inp.value=''};r.readAsDataURL(f)}
async function exTpl(){await ensureLib('xlsx','jszip','tplOfficial');const c=S.cfg,m=Object.fromEntries(TC.map(([k])=>[k,templateKeySources(k)])),it=k=>c.items.find(i=>i.k==k),cr={...CRS0,...c.course};
 if(!TC.every(([k])=>m[k].length&&m[k].every(it)))return alert('Open Settings → Excel template and map at least one grading item to each official column.');
 const targets={mid:10,cw:20,pr:30,fin:40},diff=TC.filter(([k])=>Math.abs(m[k].reduce((n,id)=>n+(+it(id).max||0),0)-targets[k])>.001).map(([k,n])=>n);
 if(diff.length&&!confirm('Mapped maximum differs from the university template for: '+diff.join(', ')+'. Continue anyway?'))return;
 const ss=(S.gl?((studentScope==='lab:'+S.gl&&loadedStudents)?LS(S.gl):await db.collection('students').where('lab','==',S.gl).get({source:'server'}).then(q=>q.docs.map(d=>({_:d.id,...d.data()})))):await allStudentsOnce({fresh:true})).sort(serialCmp);if(ss.length>709)return alert('The template holds 709 students at most.');
 let templateB64=OFFICIAL_GRADE_TEMPLATE_B64;
 if(c.templateMode!=='official'){const t=await db.doc('cfg/template').get();if(t.exists&&t.data().b64)templateB64=t.data().b64;else if(c.templateMode==='custom')return alert('The custom template is missing. Choose the included official template in Settings.')}
 try{
  const zip=await JSZip.loadAsync(templateB64,{base64:true}),P='xl/worksheets/sheet',rd=f=>{const z=zip.file(f);if(!z)throw new Error('Template is missing '+f);return z.async('string')};
  let xml=await rd(P+'1.xml');
  const formulaCountBefore=(xml.match(/<f\b/g)||[]).length,rowCountBefore=(xml.match(/<row\b/g)||[]).length;

  const xr=s=>String(s).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const xe=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const cleanAttrs=a=>(' '+String(a||'').trim()).replace(/\s+t="[^"]*"/g,'').replace(/^\s*/,' ');

  // Microsoft Excel is much stricter than Google Sheets about the Shared String Table.
  // Earlier LabTrack builds changed many template cells from shared strings to inlineStr
  // while leaving the template's sharedStrings metadata unchanged. Google Sheets repairs
  // that silently, but Excel can reject the package. V10 keeps Excel-style shared strings.
  const sstPath='xl/sharedStrings.xml',sstFile=zip.file(sstPath);
  if(!sstFile)throw new Error('Template is missing xl/sharedStrings.xml');
  let sstXml=await sstFile.async('string');
  const sstDoc=new DOMParser().parseFromString(sstXml,'application/xml');
  if(sstDoc.getElementsByTagName('parsererror').length)throw new Error('Template sharedStrings.xml is invalid.');
  const sis=[...sstDoc.getElementsByTagName('si')],sharedMap=new Map();
  sis.forEach((si,i)=>{const txt=[...si.getElementsByTagName('t')].map(x=>x.textContent||'').join('');if(!sharedMap.has(txt))sharedMap.set(txt,i)});
  const addedStrings=[];
  const sharedIndex=v=>{v=String(v??'');if(sharedMap.has(v))return sharedMap.get(v);const i=sis.length+addedStrings.length;sharedMap.set(v,i);addedStrings.push(v);return i};

  const make=(ref,attrs,v,kind='auto')=>{attrs=cleanAttrs(attrs||('r="'+ref+'"'));if(!/\br="[^"]+"/.test(attrs))attrs+=' r="'+ref+'"';
   if(v===''||v==null)return '<c'+attrs+'></c>';
   if(kind==='text'){const i=sharedIndex(v);return '<c'+attrs+' t="s"><v>'+i+'</v></c>'}
   const n=typeof v==='number'?v:(typeof v==='string'&&/^-?\d+(?:\.\d+)?$/.test(v.trim())?+v:NaN);
   if(kind==='number'||!Number.isNaN(n))return '<c'+attrs+'><v>'+String(kind==='number'?+v:n)+'</v></c>';
   const i=sharedIndex(v);return '<c'+attrs+' t="s"><v>'+i+'</v></c>'};
  /* v47: the official sheet's Total Coursework and Total are formulas. Keep the formula and
   refresh its cached number too, so a viewer that does not recalculate still shows what
   LabTrack shows (the Total with the sheet's own ROUNDUP). */
const patchFormulaValue=(row,ref,v)=>{if(v==null||v===''||!Number.isFinite(+v))return row;const re=new RegExp('<c\\b([^>]*\\br="'+xr(ref)+'"[^>]*)>([\\s\\S]*?)<\\/c>');const hit=row.match(re);if(!hit)return row;const body=/<v>[\s\S]*?<\/v>/.test(hit[2])?hit[2].replace(/<v>[\s\S]*?<\/v>/,'<v>'+ +v +'</v>'):hit[2]+'<v>'+ +v +'</v>';return row.replace(re,'<c'+hit[1]+'>'+body+'</c>')};
const patchCell=(row,ref,v,kind='auto')=>{
   const re=new RegExp('<c\\b([^>]*\\br="'+xr(ref)+'"[^>]*)\\s*\\/>|<c\\b([^>]*\\br="'+xr(ref)+'"[^>]*)>([\\s\\S]*?)<\\/c>');
   const hit=row.match(re);if(!hit)throw new Error('Template cell '+ref+' is missing.');
   return row.replace(re,make(ref,hit[1]||hit[2],v,kind));
  };

  const mx=k=>m[k].reduce((a,id)=>a+(+it(id).max||0),0),G=mx('mid')+mx('cw')+mx('pr'),mc=ss.map(calc);
  const val=(s,key,x)=>{const keys=m[key]||[];if(keys.length===1){const k=keys[0],g=(s.g||{})[k],i=it(k);return i.t==='in'&&typeof g==='string'&&g!==''?g:(x[k]??'')}
  let total=0,hasValue=false;for(const k of keys){const v=it(k).t==='in'?(s.g||{})[k]:x[k];if(v==='Abs'){hasValue=true;continue}if(v===null||v===undefined||v==='')continue;const n=+v;if(Number.isFinite(n)){total+=n;hasValue=true}}
  return hasValue?Math.round(total*100)/100:''};
  const heads={
   1:[['B1',cr.univ,'text'],['D1',cr.prog,'text'],['O1',cr.sem,'text']],
   2:[['E2',cr.code,'text'],['H2',cr.name,'text'],['M2',cr.ch,'auto'],['O2',cr.inst,'text']],
   4:[['D4',mx('mid'),'number'],['E4',mx('cw'),'number'],['F4',mx('pr'),'number'],['G4',G,'number'],['H4',mx('fin'),'number'],['I4',G+mx('fin'),'number']]
  };
  const unyellow={65:47,66:61,67:89,68:48,69:24,70:25,71:26,72:51,73:31,74:34,75:46,76:33,77:28,78:29,79:32,80:0,81:0};
  const clearManualYellow=row=>row.replace(/(<c\b[^>]*\bs=")(\d+)("[^>]*>)/g,(a,p,n,q)=>unyellow[n]!==undefined?p+unyellow[n]+q:a);

  xml=xml.replace(/<row\b[^>]*\br="(\d+)"[^>]*>[\s\S]*?<\/row>/g,(row,rn)=>{
   const n=+rn;if(heads[n]){for(const [ref,v,k] of heads[n])row=patchCell(row,ref,v,k);return row}
   if(n<5||n>713)return row;row=clearManualYellow(row);
   const i=n-5,s=ss[i],x=mc[i];
   if(s){
    const ch=[['A'+n,s.sn===''||isNaN(+s.sn)?i+1:+s.sn,'auto'],['B'+n,s.sid??'','text'],['C'+n,s.nm??'','text'],
     ['D'+n,val(s,'mid',x),'auto'],['E'+n,val(s,'cw',x),'auto'],['F'+n,val(s,'pr',x),'auto'],['H'+n,val(s,'fin',x),'auto'],
     ['M'+n,s.st&&s.st!=SL[0]?s.st:'','text']];
    for(const [ref,v,k] of ch)row=patchCell(row,ref,v,k);row=patchFormulaValue(row,'G'+n,x['cwk']);row=patchFormulaValue(row,'I'+n,x['tot']);
   }else for(const col of ['A','B','C','D','E','F','H','M'])row=patchCell(row,col+n,'');
   return row;
  });

  const lastDataRow=Math.max(5,4+ss.length);
  const dynamicCountifRanges=(sheetXml,allowLocal)=>sheetXml.replace(/<f\b([^>]*)>([\s\S]*?)<\/f>/g,(whole,attrs,formula)=>{
   if(!/\bCOUNTIFS?\s*\(/i.test(formula))return whole;
   const changed=formula.replace(/((?:'Program_Course Code'!)?)(\$?)([A-Z]{1,3})(\$?)\d+:(\$?)([A-Z]{1,3})(\$?)\d+/g,(ref,prefix,a1,c1,r1,a2,c2,r2)=>{
    if(c1!==c2)return ref;if(!prefix&&!allowLocal)return ref;
    return prefix+a1+c1+r1+'5:'+a2+c2+r2+lastDataRow;
   });
   return '<f'+attrs+'>'+changed+'</f>';
  });
  xml=dynamicCountifRanges(xml,true);

  const formulaCountAfter=(xml.match(/<f\b/g)||[]).length,rowCountAfter=(xml.match(/<row\b/g)||[]).length;
  if(formulaCountAfter!==formulaCountBefore)throw new Error('Formula integrity check failed. No Excel file was created.');
  if(rowCountAfter!==rowCountBefore)throw new Error('Worksheet row integrity check failed. No Excel file was created.');
  const chk=new DOMParser().parseFromString(xml,'application/xml');
  if(chk.getElementsByTagName('parsererror').length)throw new Error('Generated worksheet XML is invalid. No Excel file was created.');
  zip.file(P+'1.xml',xml);

  // Update only the COUNTIF/COUNTIFS ranges in the statistic sheets. V10 deliberately
  // keeps Excel's cached formula results and calcChain intact; the formula cells are
  // the same cells as in the template and Excel can recalculate them on open.
  for(let k=2;k<=5;k++){
   const path=P+k+'.xml',sx=dynamicCountifRanges(await rd(path),false);
   const parsed=new DOMParser().parseFromString(sx,'application/xml');
   if(parsed.getElementsByTagName('parsererror').length)throw new Error('Statistics sheet '+k+' became invalid. No Excel file was created.');
   zip.file(path,sx);
  }

  // Append any new strings to the template's Shared String Table. count/uniqueCount are
  // optional OOXML attributes, so remove them instead of leaving stale values after the
  // roster was shortened/changed. This is the key Excel-compatibility repair in V10.
  if(addedStrings.length){
   const extra=addedStrings.map(v=>'<si><t xml:space="preserve">'+xe(v)+'</t></si>').join('');
   sstXml=sstXml.replace(/<\/sst>\s*$/,extra+'</sst>');
  }
  sstXml=sstXml.replace(/(<sst\b[^>]*?)\s+count="[^"]*"/,'$1').replace(/(<sst\b[^>]*?)\s+uniqueCount="[^"]*"/,'$1');
  const sstCheck=new DOMParser().parseFromString(sstXml,'application/xml');
  if(sstCheck.getElementsByTagName('parsererror').length)throw new Error('Generated sharedStrings.xml is invalid. No Excel file was created.');
  zip.file(sstPath,sstXml);

  // Keep the original calcChain and package relationships. We only request a fresh
  // calculation; we do not delete Excel package parts or cached results.
  const wbPath='xl/workbook.xml',wbFile=zip.file(wbPath);if(wbFile){let wx=await wbFile.async('string');if(/<calcPr\b[^>]*\/>/.test(wx))wx=wx.replace(/<calcPr\b([^>]*)\/>/,(a,x)=>'<calcPr'+x.replace(/\s+(calcMode|fullCalcOnLoad|forceFullCalc|calcOnSave)="[^"]*"/g,'')+' calcMode="auto" fullCalcOnLoad="1" forceFullCalc="1" calcOnSave="1"/>');else wx=wx.replace('</workbook>','<calcPr calcMode="auto" fullCalcOnLoad="1" forceFullCalc="1" calcOnSave="1"/></workbook>');zip.file(wbPath,wx)}

  const out=await zip.generateAsync({type:'uint8array',compression:'DEFLATE',compressionOptions:{level:6},platform:'DOS'}),b=new Blob([out],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),a=document.createElement('a'),url=URL.createObjectURL(b);
  a.href=url;a.download=(cr.code||'Course')+'_Course_Grading.xlsx';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }catch(e){console.error(e);alert('LabTrack v28 — Excel export failed safely: '+e.message)}
}
boot();


async function toggleHoliday(w){
 if(!S.admin)return;const set=new Set(holidayList());const on=!set.has(w);
 if(on&&!confirm('Mark Week '+w+' as a holiday / exam week?\n\nNo attendance will be taken, and any attendance already saved for this week will be ignored in counts (it is kept, not deleted).'))return;
 on?set.add(w):set.delete(w);
 try{await Cf().update({holidays:[...set].sort((a,b)=>a-b)})}catch(e){alert('Not saved: '+e.message)}
}
