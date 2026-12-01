/* ---------- v38: one place to update the whole student list ----------
   Upload every lecture file and every lab file together. Files are matched by name
   ("Mon S1" = that lab, "Lec 2" = Lecture 2). Anything not recognised is marked and you choose.
   Then a review shows new students, possible withdrawals (you tick who to archive) and lab changes. */
const UL={files:[],pick:new Set(),busy:false};
const ulNorm=s=>String(s||'').toLowerCase().replace(/\.[a-z0-9]+$/,'').replace(/\s*\(\d+\)\s*$/,'').replace(/\s*-\s*copy\s*$/,'').replace(/[^a-z0-9؀-ۿ]+/g,'');
function ulGuess(fileName){
 const fn=ulNorm(fileName);let best=null,tie=false;
 for(const l of S.labs){const ln=ulNorm(l.name);if(!ln)continue;let hit=false,from=0,i;
  while((i=fn.indexOf(ln,from))>=0){if(!/\d/.test(fn[i+ln.length]||'')&&!(/\d/.test(ln[0])&&/\d/.test(fn[i-1]||''))){hit=true;break}from=i+1}
  if(!hit)continue;if(!best||ln.length>best.len){best={id:l.id,len:ln.length};tie=false}else if(ln.length===best.len)tie=true}
 const m=String(fileName||'').toLowerCase().match(/lec(?:ture|t)?s?[\s_\-.]*0*(\d+)/);
 if(best&&!tie&&!m)return 'lab:'+best.id;
 if(m&&!best)return 'lec:'+(+m[1]);
 return '';
}
function openUpdateList(){
 if(!S.admin)return alert('Only the admin can update the student list.');
 UL.files=[];UL.pick=new Set();ulRender();
}
function ulRender(msg){
 const need=UL.files.filter(f=>f.ok&&!f.target).length,maxL=Math.max(12,...UL.files.map(f=>f.target&&f.target.startsWith('lec:')?+f.target.slice(4):0));
 const opts=cur=>`<option value="">Choose…</option><optgroup label="Labs">${S.labs.map(l=>`<option value="lab:${esc(l.id)}" ${cur==='lab:'+l.id?'selected':''}>${esc(l.name)}</option>`).join('')}</optgroup><optgroup label="Lectures">${rng(maxL).map(n=>`<option value="lec:${n}" ${cur==='lec:'+n?'selected':''}>Lecture ${n}</option>`).join('')}</optgroup><option value="skip" ${cur==='skip'?'selected':''}>Do not use this file</option>`;
 $('#modal').innerHTML=`<div class=ov><div class="card roster-dialog"><div class=row><h2 style="flex:1;margin:0">Update student list</h2><button class=g onclick="$('#modal').innerHTML=''">Close</button></div>
 <p class=m>Choose <b>all</b> lecture files and <b>all</b> lab files together (.xls). Name them like <b>Mon S1</b> (a lab) or <b>Lec 2</b> (a lecture) and they are matched for you. Nothing is saved until you review it.</p>
 <input type=file id=ulPick multiple accept=".xls,.xlsx" hidden onchange="ulAddFiles(this.files)"><button onclick="document.getElementById('ulPick').click()">Choose files…</button>
 ${msg?`<p class=e>${esc(msg)}</p>`:''}
 <div class=ullist>${UL.files.map((f,i)=>`<div class="ulrow ${f.ok&&!f.target?'ulneed':''}"><div class=trname><b>${esc(f.name)}</b><span class=m>${f.ok?f.rows.length+' students':esc(f.err)}</span></div>${f.ok?`<select onchange="ulSet(${i},this.value)">${opts(f.target)}</select>`:''}<button class=d onclick="ulDrop(${i})">&#10005;</button></div>`).join('')||'<p class=m>No files chosen yet.</p>'}</div>
 ${need?`<div class=roster-warning>${need} file${need===1?'':'s'} could not be matched by name. Choose what each one is.</div>`:''}
 <div class=roster-buttons><button ${UL.files.some(f=>f.ok&&f.target&&f.target!=='skip')&&!need&&!UL.busy?'':'disabled'} onclick=ulReview()>Review changes</button></div></div></div>`;
}
async function ulAddFiles(list){
 const files=[...list||[]];if(!files.length)return;UL.busy=true;ulRender('Reading '+files.length+' file(s)…');
 for(const f of files){
  if(UL.files.some(x=>x.name===f.name&&x.size===f.size))continue;
  try{const rows=await parseLectureFile(f);if(!rows.length)throw Error('No students found in this file');
   if(rows.invalid?.length||rows.duplicates?.length)throw Error('Repeated or missing IDs inside this file. Fix the source file.');
   UL.files.push({name:f.name,size:f.size,rows,ok:true,target:ulGuess(f.name)})}
  catch(e){UL.files.push({name:f.name,size:f.size,ok:false,err:e.message,target:''})}
 }
 UL.busy=false;ulRender();
}
function ulSet(i,v){UL.files[i].target=v;ulRender()}
function ulDrop(i){UL.files.splice(i,1);ulRender()}
async function ulReview(){
 const used=UL.files.filter(f=>f.ok&&f.target&&f.target!=='skip'),seen=new Map();
 for(const f of used){if(seen.has(f.target))return ulRender('Two files are set to the same '+(f.target.startsWith('lab:')?'lab ('+labName(f.target.slice(4))+')':'lecture (Lecture '+f.target.slice(4)+')')+': '+seen.get(f.target)+' and '+f.name+'. Change one of them.');seen.set(f.target,f.name)}
 if(!used.some(f=>f.target.startsWith('lec:')))return ulRender('Add at least one lecture file. Lecture files decide who is enrolled.');
 SIS_STAGE.lectures.clear();SIS_STAGE.labs.clear();
 for(const f of used){if(f.target.startsWith('lec:'))SIS_STAGE.lectures.set(+f.target.slice(4),{rows:f.rows,name:f.name});else SIS_STAGE.labs.set(f.target.slice(4),{rows:f.rows,name:f.name})}
 try{const all=await allStudentsOnce({fresh:true}),plan=makeSISStagePlan(all);
  SIS_REVIEW={plan,signature:JSON.stringify(plan.actions.map(a=>[a.kind,a.sid||a.old?.sid,a.old?._,a.old?.lab,a.old?.manualLabOverride,a.old?.archived])),lectureCount:SIS_STAGE.lectures.size};
  UL.pick=new Set();ulRenderReview()}catch(e){ulRender('Review failed: '+e.message)}
}
function ulRenderReview(){
 const p=SIS_REVIEW.plan,adds=p.actions.filter(a=>a.kind==='add'),arch=p.actions.filter(a=>a.kind==='archive').map(a=>a.old).sort((a,b)=>String(a.sid).localeCompare(String(b.sid),undefined,{numeric:true})),
  moves=p.actions.filter(a=>a.kind==='update'&&a.nextLab!==a.old.lab),noLab=adds.filter(a=>!a.sisLab),labsWithout=S.labs.filter(l=>!SIS_STAGE.labs.has(l.id));
 const grp=(title,n,body,open)=>n?`<details class=roster-group ${open?'open':''}><summary>${title} (${n})</summary><div class=roster-list>${body}</div></details>`:'';
 $('#modal').innerHTML=`<div class=ov><div class="card roster-dialog"><h2>Review the changes</h2>
 <div class=roster-stats>${[['Enrolled (lectures)',p.total],['New students',p.added],['Not in any file',arch.length],['Lab changes',moves.length],['Moved by hand (kept)',p.protectedCount],['Restored',p.restored]].map(([a,b])=>`<div class=roster-stat><b>${b}</b><span>${a}</span></div>`).join('')}</div>
 ${p.issues.length?`<div class=roster-warning><b>Fix these before saving:</b><div class=roster-list>${p.issues.slice(0,60).map(x=>`<p>${esc(x)}</p>`).join('')}</div></div>`:''}
 ${noLab.length?`<div class=roster-warning>${noLab.length} new student${noLab.length===1?' has':'s have'} no lab because no lab file lists them. They are added without a lab. Add their lab file, or move them later.</div>`:''}
 ${labsWithout.length?`<p class=m>No file for: ${labsWithout.map(l=>esc(l.name)).join(', ')}. Students in those labs keep their current lab.</p>`:''}
 ${grp('New students',adds.length,adds.map(a=>`<div class=roster-person>${esc(a.sid)} · ${esc(a.name)} → ${esc(a.sisLab?labName(a.sisLab):'no lab')}</div>`).join(''),true)}
 ${grp('Lab changes (follow the files)',moves.length,moves.map(a=>`<div class=roster-person>${esc(a.old.nm||a.sid)} · ${esc(labName(a.old.lab))} → ${esc(labName(a.nextLab))}</div>`).join(''),true)}
 ${arch.length?`<details class=roster-group open><summary>Not in any file: tick the ones to remove (${arch.length})</summary><div class=row><button class=g onclick="ulPickAll(true)">Tick all</button><button class=g onclick="ulPickAll(false)">Untick all</button></div><div class=roster-list>${arch.map(s=>`<label class=ck><input type=checkbox data-ul="${esc(s._)}" ${UL.pick.has(s._)?'checked':''} onchange="ulTick('${esc(s._)}',this.checked)"> ${esc(s.sid||'—')} · ${esc(s.nm||'Unnamed')} · ${esc(labName(s.lab))}</label>`).join('')}</div><p class=m>Unticked students stay in the course. Ticked students are removed from every list and the serials. Attendance and grades are kept, and you can restore them later.</p></details>`:''}
 <p class=m>Students you moved by hand are not moved back. Serial numbers are renumbered at the end by lecture and ID.</p>
 <label class=ck><input id=sisComplete type=checkbox> I included ALL lecture files and ALL lab files.</label>
 <div id=sisProgress class=m></div><div class=roster-buttons><button class=g onclick=ulRender()>Back</button><button ${p.issues.length?'disabled':''} onclick=ulApply()>Apply update</button></div></div></div>`;
}
function ulTick(id,on){on?UL.pick.add(id):UL.pick.delete(id)}
function ulPickAll(on){document.querySelectorAll('[data-ul]').forEach(c=>{c.checked=on;ulTick(c.dataset.ul,on)})}
async function ulApply(){
 const n=UL.pick.size;
 if(!confirm('Apply the update?\n\n'+(n?n+' student(s) will be removed from the course.':'Nobody will be removed.')))return;
 SIS_ARCHIVE_PICK=new Set(UL.pick);await applySISStage();SIS_ARCHIVE_PICK=null;
}
