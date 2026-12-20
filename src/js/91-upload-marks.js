/* ---------- v39: upload marks from Excel / XLS / CSV ----------
   File needs an ID column and a mark column (a name column is optional).
   "abs" / "absent" becomes Absent (counts as 0). Nothing is saved before the preview. */
const UM={item:'',rows:[],h:-1,idCol:0,gradeCol:1,nameCol:-1,students:[],plan:null,pick:new Set(),fileName:'',busy:false};
const umCell=v=>String(v??'').replace(/ /g,' ').replace(/\s+/g,' ').trim();
const umIsAbs=v=>/^(abs|absent|ab|غائب|غياب|غ)\.?$/i.test(String(v).trim());
const umColName=i=>{let s='',n=i;do{s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26)-1}while(n>=0);return s};
async function umReadFile(file){
 const buf=await file.arrayBuffer(),bytes=new Uint8Array(buf),head=new TextDecoder('utf-8').decode(bytes.slice(0,Math.min(bytes.length,2048)));
 if(/<\s*(html|table|tr|!doctype)/i.test(head)){
  const d=new DOMParser().parseFromString(new TextDecoder('utf-8').decode(bytes),'text/html');
  return [...d.querySelectorAll('tr')].map(tr=>[...tr.children].filter(x=>/^(TD|TH)$/i.test(x.tagName)).map(x=>umCell(x.textContent))).filter(r=>r.some(Boolean));
 }
 await ensureLib('xlsx');if(typeof XLSX==='undefined')throw new Error('Excel reader did not load. Check internet access.');
 const wb=XLSX.read(buf,{type:'array',raw:true});if(!wb.SheetNames.length)throw new Error('Workbook is empty.');
 return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:'',raw:false}).map(r=>r.map(umCell)).filter(r=>r.some(Boolean));
}
function openUploadMarks(){
 if(!S.cfg?.items?.some(i=>i.t==='in'))return alert('There are no gradable items yet. Add one in Settings first.');
 if(WQ.pending.size||WQ.flight)return alert('Please wait for pending saves to finish, then try again.');
 UM.item=S.gfk||S.cfg.items.find(i=>i.t==='in').k;UM.rows=[];UM.plan=null;UM.pick=new Set();umRenderStart();
}
function umRenderStart(msg){
 const items=S.cfg.items.filter(i=>i.t==='in');
 $('#modal').innerHTML=`<div class=ov><div class="card roster-dialog"><div class=row><h2 style="flex:1;margin:0">Upload marks</h2><button class=g onclick="$('#modal').innerHTML=''">Close</button></div>
 <p class=m>Upload an Excel (.xls / .xlsx / .csv) file with a column of <b>student IDs</b> and a column of <b>marks</b>. A name column is optional. Write <b>abs</b> or <b>absent</b> for an absent student. Nothing is saved before you review it.</p>
 <label>Which grade item?<select onchange="UM.item=this.value">${items.map(i=>`<option value="${esc(i.k)}" ${i.k===UM.item?'selected':''}>${esc(i.n)}${i.max?' (out of '+i.max+')':''}</option>`).join('')}</select></label>
 <input type=file id=umFile accept=".xls,.xlsx,.csv" hidden onchange="umPicked(this.files[0])"><button onclick="document.getElementById('umFile').click()">Choose marks file…</button>
 ${msg?`<p class=e>${esc(msg)}</p>`:''}</div></div>`;
}
async function umPicked(f){
 if(!f)return;umRenderStart('Reading the file…');
 try{
  const rows=await umReadFile(f);if(rows.length<1)throw Error('The file is empty.');
  const students=(await allStudentsOnce({fresh:true})).filter(s=>!s.archived),known=new Set(students.map(s=>norm(s.sid)).filter(Boolean));
  UM.rows=rows;UM.students=students;UM.fileName=f.name;
  const cols=Math.max(...rows.slice(0,50).map(r=>r.length));
  let h=-1;const hdrRe={id:/(^|\b)(student\s*)?(id|code|no\.?|number)(\b|$)|رقم|كود/i,gr:/grade|mark|score|degree|result|total|درجة|الدرجة/i,nm:/name|اسم/i};
  for(let r=0;r<Math.min(5,rows.length);r++)if(rows[r].some(c=>hdrRe.id.test(c)&&c.length<25)||rows[r].some(c=>hdrRe.gr.test(c)&&c.length<25)){h=r;break}
  UM.h=h;const body=rows.slice(h+1);
  const idMatches=c=>body.filter(r=>known.has(norm(r[c]))).length;
  let idCol=-1;
  if(h>=0)idCol=rows[h].findIndex(c=>hdrRe.id.test(c)&&!hdrRe.nm.test(c)&&c.length<25);
  if(idCol<0||idMatches(idCol)===0){let best=-1,bc=0;for(let c=0;c<cols;c++){const m=idMatches(c);if(m>best){best=m;bc=c}}idCol=best>0?bc:(idCol>=0?idCol:0)}
  let nameCol=h>=0?rows[h].findIndex((c,i)=>i!==idCol&&hdrRe.nm.test(c)):-1;
  let gradeCol=h>=0?rows[h].findIndex((c,i)=>i!==idCol&&i!==nameCol&&hdrRe.gr.test(c)):-1;
  if(gradeCol<0){let best=-1,bc=-1;for(let c=cols-1;c>=0;c--){if(c===idCol||c===nameCol)continue;const m=body.filter(r=>r[c]!==undefined&&r[c]!==''&&(!isNaN(+String(r[c]).replace(',','.'))||umIsAbs(r[c]))).length;if(m>best){best=m;bc=c}}gradeCol=bc}
  if(gradeCol<0)throw Error('Could not find a marks column. The file needs at least two columns: ID and mark.');
  UM.idCol=idCol;UM.gradeCol=gradeCol;UM.nameCol=nameCol;umRenderMap();
 }catch(e){umRenderStart(e.message)}
}
function umRenderMap(){
 const r0=UM.rows,cols=Math.max(...r0.slice(0,50).map(r=>r.length)),first=r0[UM.h+1]||[];
 const opts=sel=>rng(cols).map(n=>n-1).map(c=>`<option value="${c}" ${c===sel?'selected':''}>${esc((UM.h>=0&&r0[UM.h][c])||'Column '+umColName(c))} — e.g. ${esc(first[c]??'')}</option>`).join('');
 const item=S.cfg.items.find(i=>i.k===UM.item);
 $('#modal').innerHTML=`<div class=ov><div class="card roster-dialog"><h2>Check the columns</h2>
 <p class=m>File: ${esc(UM.fileName)} · ${r0.length-(UM.h+1)} rows · Item: <b>${esc(item?.n||UM.item)}</b>${item?.max?' (out of '+item.max+')':''}</p>
 <label>Student ID column<select onchange="UM.idCol=+this.value">${opts(UM.idCol)}</select></label>
 <label>Mark column<select onchange="UM.gradeCol=+this.value">${opts(UM.gradeCol)}</select></label>
 <label>Name column (optional)<select onchange="UM.nameCol=+this.value"><option value="-1" ${UM.nameCol<0?'selected':''}>None</option>${opts(UM.nameCol)}</select></label>
 <div class=roster-buttons><button class=g onclick=umRenderStart()>Back</button><button onclick=umPreview()>Preview</button></div></div></div>`;
}
function umBuildPlan(students){
 const item=S.cfg.items.find(i=>i.k===UM.item),k=UM.item,max=+item?.max||0,byId=new Map();
 for(const s of students){const key=norm(s.sid);if(!key)continue;(byId.get(key)||byId.set(key,[]).get(key)).push(s)}
 const out={rows:[],seen:new Map()},fmt=v=>v==='Abs'?'Absent':String(v);
 UM.rows.slice(UM.h+1).forEach((r,i)=>{
  const sid=umCell(r[UM.idCol]),raw=umCell(r[UM.gradeCol]),nm=UM.nameCol>=0?umCell(r[UM.nameCol]):'';
  if(!sid&&!raw)return;if(raw==='')return; /* blank mark: leave as is */
  const row={line:UM.h+2+i,sid,raw,fileName:nm};
  let val;
  if(umIsAbs(raw))val='Abs';else{const n=+raw.replace(',','.');if(raw===''||!Number.isFinite(n))row.kind='invalid',row.why='not a number';else if(n<0)row.kind='invalid',row.why='negative';else if(max>0&&n>max)row.kind='invalid',row.why='above the maximum '+max;else val=n}
  if(!row.kind){
   const hits=byId.get(norm(sid))||[];
   if(!sid)row.kind='invalid',row.why='no ID';
   else if(!hits.length)row.kind='notfound';
   else if(hits.length>1)row.kind='invalid',row.why='ID found twice in LabTrack';
   else{const s=hits[0],prev=out.seen.get(norm(sid));
    if(prev!==undefined&&prev!==val)row.kind='invalid',row.why='ID repeated in the file with a different mark';
    else if(prev!==undefined)return;
    else if(gradeLockBlocksMe(s.lab,k)){out.seen.set(norm(sid),val);row.kind='locked';row.student=s;row.val=val;row.why=labName(s.lab)}
    else{out.seen.set(norm(sid),val);const old=(s.g||{})[k];row.student=s;row.val=val;row.old=old;
     row.kind=(old===undefined||old===''||old===null)?'new':String(old)===String(val)?'same':'change'}}
  }
  out.rows.push(row);
 });
 out.fmt=fmt;return out;
}
async function umPreview(){
 UM.plan=umBuildPlan(UM.students);UM.pick=new Set();umRenderPreview();
}
function umRenderPreview(){
 const p=UM.plan,by=k=>p.rows.filter(r=>r.kind===k),news=by('new'),chg=by('change'),same=by('same'),nf=by('notfound'),bad=by('invalid'),lkd=by('locked'),f=p.fmt;
 const item=S.cfg.items.find(i=>i.k===UM.item),absN=[...news,...chg].filter(r=>r.val==='Abs').length;
 const grp=(t,n,body,open)=>n?`<details class=roster-group ${open?'open':''}><summary>${t} (${n})</summary><div class=roster-list>${body}</div></details>`:'';
 const who=r=>`${esc(r.student.sn||'—')} · ${esc(r.student.sid)} · ${esc(r.student.nm||'')}`;
 $('#modal').innerHTML=`<div class=ov><div class="card roster-dialog"><h2>Review marks · ${esc(item?.n||UM.item)}</h2>
 <div class=roster-stats>${[['New marks',news.length],['Different from saved',chg.length],['Already the same',same.length],['Absent',absN],['Locked item (skipped)',lkd.length],['ID not found',nf.length],['Problem rows',bad.length]].map(([a,b])=>`<div class=roster-stat><b>${b}</b><span>${a}</span></div>`).join('')}</div>
 ${grp('Marks that will change an old mark: tick the ones to overwrite',chg.length,`<div class=row><button class=g onclick="umPickAll(true)">Tick all</button><button class=g onclick="umPickAll(false)">Untick all</button></div>`+chg.map((r,i)=>`<label class=ck><input type=checkbox data-um="${esc(r.student._)}" ${UM.pick.has(r.student._)?'checked':''} onchange="umTick('${esc(r.student._)}',this.checked)"> ${who(r)} : ${esc(f(r.old))} → <b>${esc(f(r.val))}</b></label>`).join(''),true)}
 ${grp('New marks (nothing saved yet for these)',news.length,news.map(r=>`<div class=roster-person>${who(r)} : <b>${esc(f(r.val))}</b></div>`).join(''),news.length<=15)}
 ${grp('Locked grading item (skipped)',lkd.length,lkd.map(r=>`<div class=roster-person>${who(r)} : ${esc(f(r.val))} · ${esc(r.why)} is locked for this item</div>`).join(''),true)}
 ${grp('ID not found in LabTrack (skipped)',nf.length,nf.map(r=>`<div class=roster-person>Row ${r.line} · ${esc(r.sid)} ${esc(r.fileName)} : ${esc(r.raw)}</div>`).join(''),true)}
 ${grp('Problem rows (skipped)',bad.length,bad.map(r=>`<div class=roster-person>Row ${r.line} · ${esc(r.sid||'—')} : "${esc(r.raw)}" · ${esc(r.why)}</div>`).join(''),true)}
 <p class=m>Blank marks are ignored. Students who are not in the file are not changed.</p>
 <div id=umProgress class=m></div><div class=roster-buttons><button class=g onclick=umRenderMap()>Back</button><button id=umApply onclick=umApply()></button></div></div></div>`;
 umApplyLabel();
}
const umCount=()=>UM.plan.rows.filter(r=>r.kind==='new').length+UM.plan.rows.filter(r=>r.kind==='change'&&UM.pick.has(r.student._)).length;
function umApplyLabel(){const b=document.getElementById('umApply');if(!b)return;const n=umCount();b.textContent=n?'Save '+n+' mark'+(n===1?'':'s'):'Nothing to save';b.disabled=!n}
function umTick(id,on){on?UM.pick.add(id):UM.pick.delete(id);umApplyLabel()}
function umPickAll(on){document.querySelectorAll('[data-um]').forEach(c=>{c.checked=on;umTick(c.dataset.um,on)})}
async function umApply(){
 if(UM.busy)return;if(WQ.pending.size||WQ.flight)return alert('Please wait for pending saves to finish, then try again.');
 const n=umCount();if(!n||!confirm('Save '+n+' mark(s) for '+(S.cfg.items.find(i=>i.k===UM.item)?.n||UM.item)+'?'))return;
 UM.busy=true;const el=document.getElementById('umProgress');if(el)el.textContent='Saving…';
 try{
  const k=UM.item,fresh=new Map((await allStudentsOnce({fresh:true})).map(s=>[s._,s])),ops=[];let skipped=0;
  for(const r of UM.plan.rows){
   const todo=r.kind==='new'||(r.kind==='change'&&UM.pick.has(r.student._));if(!todo)continue;
   const fs=fresh.get(r.student._);
   /* v43: skip anything whose grading item was locked after the preview. */
   if(gradeLockBlocksMe(fs?.lab||r.student.lab,k)){skipped++;continue}
   const cur=(fs?.g||{})[k];
   /* skip if someone else changed this mark after the preview */
   if(String(cur??'')!==String(r.old??'')){skipped++;continue}
   ops.push({t:'update',ref:St(r.student._),data:{['g.'+k]:r.val}});
  }
  await commitOps(ops);invalidateRosterCache();
  $('#modal').innerHTML='';render();
  alert('Saved '+ops.length+' mark(s).'+(skipped?'\n'+skipped+' were skipped because someone changed them after the preview. Upload again to review them.':''));
 }catch(e){alert('Not saved: '+e.message);if(el)el.textContent=e.message}
 finally{UM.busy=false}
}
