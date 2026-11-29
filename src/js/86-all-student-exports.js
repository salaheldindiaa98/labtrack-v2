/* ---------- All-student Excel and lossless JSON exports ---------- */
async function exAllStudentsExcel(){await ensureLib('xlsx');
 if(WQ.pending.size||WQ.flight)return alert('Please finish saving pending grades before exporting.');
 if(!S.cfg||!loadedLabs)return alert('Course configuration is still loading.');if(typeof XLSX==='undefined')return alert('The Excel library could not load. Check your internet connection.');
 let full;try{full=await allStudentsOnce({fresh:true})}catch(e){return alert('Could not retrieve the full roster for Excel export: '+e.message)}
 const items=S.cfg.items||[],configured=new Set(items.map(i=>i.k));
 const seenWeeks=new Set(rng(S.cfg.weeks)),archivedGrades=new Set();
 for(const student of full){
  for(const key of [...Object.keys(student.att||{}),...Object.keys(student.alt||{})]){const w=Number(key);if(Number.isSafeInteger(w)&&w>0&&w<=999)seenWeeks.add(w)}
  for(const key of Object.keys(student.g||{}))if(!configured.has(key))archivedGrades.add(key)
 }
 const weeks=[...seenWeeks].sort((a,b)=>a-b),extraGrades=[...archivedGrades].sort();
 const cols=['Lab','Serial','Student ID','Student name','Lecture','Status','Student note',
  ...weeks.flatMap(w=>[`Week ${w} attendance`,`Week ${w} visiting lab`,`Week ${w} date`]),
  'Present (incl. visits)','Absent','Visiting sessions',
  ...items.map(i=>i.n+(i.max?' / '+i.max:'')),...extraGrades.map(k=>'Archived grade · '+k)];
 const rows=[cols];
 [...full].sort(serialCmp).forEach(s=>{
  const l=S.labs.find(l=>l.id===s.lab),marks=s.att||{},alt=s.alt||{},calcGrades=calc(s),raw=s.g||{};
  const values=weeks.flatMap(w=>[marks[w]==='P'?'Present':marks[w]==='A'?'Absent':marks[w]==='X'?'Present (visiting)':'',marks[w]==='X'?labName(alt[w]):'',(l?.dates||{})[w]||'']);
  const grades=items.map(i=>i.t==='in'?(raw[i.k]??''):(calcGrades[i.k]??''));
  rows.push([l?.name||'',String(s.sn??''),String(s.sid??''),s.nm||'',s.lecture||'',s.st||'',s.note||'',...values,attN(s),absN(s),altN(s),...grades,...extraGrades.map(k=>raw[k]??'')]);
 });
 const wb=XLSX.utils.book_new(),sheet=XLSX.utils.aoa_to_sheet(rows);
 sheet['!cols']=cols.map((x,i)=>({wch:i===3?35:i===6?40:/Week/.test(x)?20:18}));
 sheet['!autofilter']={ref:XLSX.utils.encode_range({s:{r:0,c:0},e:{r:Math.max(0,rows.length-1),c:cols.length-1}})};
 XLSX.utils.book_append_sheet(wb,sheet,'All students');
 XLSX.writeFile(wb,'LabTrack_All_Students_'+cairoYmd()+'.xlsx');
}
async function exAllStudentsJson(){
 if(WQ.pending.size||WQ.flight)return alert('Please finish saving pending grades before exporting.');
 if(!S.cfg||!loadedLabs)return alert('Course configuration is still loading.');
 let full;try{full=await allStudentsOnce({fresh:true})}catch(e){return alert('Could not retrieve the full roster for backup: '+e.message)}
 const snapshot={format:'LabTrack full student backup',schemaVersion:1,appVersion:APP_VERSION,exportedAt:new Date().toISOString(),
  config:JSON.parse(JSON.stringify(S.cfg)),extras:JSON.parse(JSON.stringify(S.extras||{})),
  labs:S.labs.map(({id,...data})=>({id,...JSON.parse(JSON.stringify(data))})),
  students:full.map(({_,...data})=>({id:_,...JSON.parse(JSON.stringify(data))}))};
 const blob=new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='LabTrack_Backup_'+cairoYmd()+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}


