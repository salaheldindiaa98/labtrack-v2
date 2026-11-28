/* ---------- v34: Attendance warning Excel report (load on demand) ---------- */
const WARN_KEY='attendanceWarnings';
function openAttendanceWarningExport(){
 if(!S.user||!S.cfg||!loadedLabs)return alert('Wait for course settings and labs to load.');
 if(typeof XLSX==='undefined')return alert('Excel export library is unavailable. Please reconnect and reload LabTrack.');
 const thr=Math.max(0,Number(S.cfg.absenceWarn)||0);
 $('#modal').innerHTML=`<div class=ov><div class="card" role=dialog aria-modal=true aria-label="Export attendance warnings" style="width:min(540px,100%);max-height:90dvh;overflow:auto">
 <h2>Export attendance warnings</h2><p class=m>The report includes students with <b>more than ${thr} recorded absence${thr===1?'':'s'}</b>, matching LabTrack's existing warning rule. Visiting attendance is not counted as an absence.</p>
 <label>Which labs?<select id=warn_scope><option value=all>All labs</option>${S.lab?'<option value=current>Current lab only ('+esc(labName(S.lab))+')</option>':''}</select></label>
 <label class=ck style="margin:12px 0"><input id=warn_weeks type=checkbox checked> Include Week 1–${Number(S.cfg.weeks)||12} attendance columns</label>
 <p class=m>Excel contains a <b>Warnings</b> sheet and a <b>Summary by lab</b> sheet. Student ID and serial number are saved as text so leading zeros are preserved. Full data is fetched from Firebase only when exporting all labs.</p>
 <p id=warn_status class=m role=status aria-live=polite></p>
 <div class=row><button class=g id=warn_cancel onclick="$('#modal').innerHTML=''">Cancel</button><button id=warn_download onclick=downloadAttendanceWarnings()>Download Excel</button></div></div></div>`;
}
function warningReportRows(students,threshold,includeWeeks){
 const maxWeeks=Math.max(1,Math.min(999,Number(S.cfg.weeks)||12));
 const extraWeeks=includeWeeks?rng(maxWeeks).map(w=>'Week '+w):[];
 const header=['Lab','Serial','Student ID','Student name','Academic status','Absences','Above threshold','Absent weeks','Absent dates','Attended (incl. visits)','Visiting sessions',...extraWeeks];
 const labTitle=id=>S.labs.find(l=>l.id===id)?.name||'Unassigned';
 const datesByLab=new Map(S.labs.map(l=>[l.id,l.dates||{}]));
 const ordered=[...students].sort((a,b)=>labTitle(a.lab).localeCompare(labTitle(b.lab),undefined,{numeric:true})||serialCmp(a,b));
 const warn=ordered.filter(s=>absN(s)>threshold);
 const entries=warn.map(s=>{
  const absenceWeeks=rng(maxWeeks).filter(w=>(s.att||{})[w]==='A');
  const dateObj=datesByLab.get(s.lab)||{};
  const dates=absenceWeeks.map(w=>dateObj[w]||'').filter(Boolean);
  return [labTitle(s.lab),String(s.sn??''),String(s.sid??''),String(s.nm??''),String(s.st??''),absenceWeeks.length,absenceWeeks.length-threshold,absenceWeeks.map(w=>'W'+w).join(', '),dates.join(', '),attN(s),altN(s),...(includeWeeks?rng(maxWeeks).map(w=>({P:'Present',A:'Absent',X:'Visiting'}[(s.att||{})[w]]||'')):[])];
 });
 const report=[['LabTrack · Attendance Warning Report'],['Warning threshold',threshold,'Included when absences exceed threshold'],['Generated (Cairo)',cairoYmd(),'Scope: '+(document.getElementById('warn_scope')?.value==='current'?labTitle(S.lab):'All labs')],['Warned students',warn.length],header,...entries];
 const labs=[...S.labs.map(l=>({id:l.id,name:l.name})),...(!ordered.some(s=>!S.labs.some(l=>l.id===s.lab))?[]:[{id:null,name:'Unassigned'}])];
 const summary=[['LabTrack · Attendance Warnings by Lab'],['Warning threshold',threshold],['Generated (Cairo)',cairoYmd()],[],['Lab','Students','Warnings','Warning rate']];
 for(const l of labs){const group=ordered.filter(s=>l.id===null?!S.labs.some(x=>x.id===s.lab):s.lab===l.id),n=group.filter(s=>absN(s)>threshold).length;summary.push([l.name,group.length,n,group.length?n/group.length:0]);}
 summary.push(['TOTAL',ordered.length,warn.length,ordered.length?warn.length/ordered.length:0]);
 return {header,report,summary,warningCount:warn.length,labCount:labs.length};
}
async function downloadAttendanceWarnings(){await ensureLib('xlsx');
 const btn=document.getElementById('warn_download'),cancel=document.getElementById('warn_cancel'),status=document.getElementById('warn_status');
 if(!btn||btn.disabled||!status)return;
 if(typeof XLSX==='undefined')return alert('Excel library is unavailable. Reload the page and try again.');
 if(!S.cfg||!loadedLabs)return alert('LabTrack is still loading settings.');
 const all=document.getElementById('warn_scope')?.value!=='current';
 const includeWeeks=!!document.getElementById('warn_weeks')?.checked;
 const threshold=Math.max(0,Number(S.cfg.absenceWarn)||0);
 btn.disabled=true;if(cancel)cancel.disabled=true;
 status.textContent=all?'Loading student records across all labs from Firebase…':'Preparing selected lab report…';
 try{
  // Current-lab scope uses the live roster with no extra reads. The all-labs
  // scope intentionally reads the complete student collection once on demand.
  if(!all&&!loadedStudents)throw new Error('The selected lab has not finished loading.');
  const students=all?await allStudentsOnce({fresh:true}):LS(S.lab);
  status.textContent='Building Excel report…';
  const result=warningReportRows(students,threshold,includeWeeks);
  const wb=XLSX.utils.book_new();
  const ws=XLSX.utils.aoa_to_sheet(result.report);
  ws['!cols']=[{wch:23},{wch:13},{wch:23},{wch:39},{wch:19},{wch:13},{wch:18},{wch:23},{wch:35},{wch:21},{wch:19},...Array(includeWeeks?Math.max(1,Math.min(999,+S.cfg.weeks||12)):0).fill({wch:12})];
  ws['!autofilter']={ref:XLSX.utils.encode_range({s:{r:4,c:0},e:{r:Math.max(4,result.report.length-1),c:result.header.length-1}})};
  // Explicitly retain text identifiers, including leading zeros.
  for(let r=5;r<result.report.length;r++)for(const col of ['B','C']){const c=ws[col+(r+1)];if(c){c.t='s';c.v=String(c.v??'');c.z='@'}}
  XLSX.utils.book_append_sheet(wb,ws,'Warnings');
  const summary=XLSX.utils.aoa_to_sheet(result.summary);
  summary['!cols']=[{wch:31},{wch:16},{wch:16},{wch:19}];
  summary['!autofilter']={ref:`A5:D${Math.max(5,result.summary.length)}`};
  for(let r=5;r<result.summary.length;r++){const key='D'+(r+1);if(summary[key])summary[key].z='0.0%'}
  XLSX.utils.book_append_sheet(wb,summary,'Summary by lab');
  const safe=x=>String(x).trim().replace(/[^a-z0-9_-]+/gi,'_').slice(0,35);
  const name='LabTrack_Attendance_Warnings_'+(all?'All_Labs':safe(labName(S.lab)))+'_'+cairoYmd()+'.xlsx';
  XLSX.writeFile(wb,name);
  if(document.getElementById('warn_download'))$('#modal').innerHTML='';
 }catch(e){console.error('Attendance warning export:',e);status.textContent='Export failed; no file was produced.';alert('Could not export attendance warnings: '+e.message)}
 finally{if(document.getElementById('warn_download')){btn.disabled=false;if(cancel)cancel.disabled=false}}
}

