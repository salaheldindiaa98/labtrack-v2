/* ---------- v36: Data tab + shared collapsible sections ----------
   Every import, report and backup lives here, once. Attendance and Grades keep only daily work. */
const UI_OPEN={};
function secToggle(tab,id,el){if(el.open)UI_OPEN[tab]=id;else if(UI_OPEN[tab]===id)UI_OPEN[tab]=''}
function sect(tab,id,title,sub,body,def=false){
 const cur=UI_OPEN[tab],open=cur===undefined?def:cur===id;
 return `<details class=sect name="sec-${tab}" ${open?'open':''} ontoggle="secToggle('${tab}','${id}',this)"><summary><span>${esc(title)}</span><small>${esc(sub)}</small></summary><div class=sectbody>${body}</div></details>`}
const toolRow=(title,desc,btn)=>`<div class=tool><div class=toolt><b>${title}</b><span class=m>${desc}</span></div>${btn}</div>`;
function vData(){
 const admin=!!S.admin;if(!S.lab&&S.labs[0])S.lab=S.labs[0].id;
 const labOpts=S.labs.map(l=>`<option value="${esc(l.id)}" ${l.id===S.lab?'selected':''}>${esc(l.name)}</option>`).join('');
 const students=admin?`<p class=m style="margin:10px 0 0">Everything here is <b>safe</b>: nobody is deleted and nobody you moved by hand is moved back.</p>
  <div class=step style="border:0;padding-top:4px"><div><b>Update the whole student list</b>
   <p class=m>Choose <b>all</b> lecture and lab files at once. LabTrack matches them by name (<b>Mon S1</b>, <b>Lec 2</b>), adds late students, lets you choose who to remove, follows the labs in the files and renumbers the serials. You review everything before it is saved.</p>
   <button onclick=openUpdateList()>Update student list…</button></div></div>
  <details class=adv><summary>Manual steps (one file at a time)</summary>
  <div class=step><span class=num>1</span><div><b>Add students to a lab</b>
   <p class=m>Choose the lab, then its SIS roster file (.xls). Only students who are <b>new</b> are added. A student you moved to another lab stays in the new lab. Students missing from the file are kept. You review everything before anything is saved.</p>
   ${S.labs.length?`<label>Lab<select onchange="S.lab=this.value">${labOpts}</select></label><input type=file id=f1 hidden accept=".xls" onchange="imp(this,0)"><button onclick="$('#f1').click()">Choose SIS file (.xls)…</button>`:'<p class=m>Create a lab first on the Attendance tab.</p>'}</div></div>
  <div class=step><span class=num>2</span><div><b>Update serial numbers from lecture files</b>
   <p class=m>Upload Lecture 1, then Lecture 2, and so on. Serial numbers follow the lecture order, and Student ID order inside each lecture. Labs, grades and attendance never change. Students added in step 1 get their serial number here.</p>
   <button onclick=openLectureSerialImport()>Upload lecture files…</button></div></div>
  </details>
  <details class=adv><summary>Advanced tools (rarely needed)</summary>
   ${toolRow('Check enrollment with the university','Use only when the university list changed. You must upload ALL lecture files first. Students who left are archived, never deleted.','<button class=g onclick=openSISWorkspace()>Open…</button>')}
   ${toolRow('Removed students','Students you removed from the course, or that the university check archived. You can restore them here.','<button class=g onclick=openRemovedStudents()>Open…</button>')}
   ${toolRow('Repair serial numbers','Numbers everyone again from the lecture numbers already saved. Use only if numbers look wrong or a numbering job stopped halfway.',`<button class=g onclick="generateSerials('all')">Renumber…</button>`)}
  </details>`:'<p class=m style="margin:10px 0">Only the administrator can add students or change serial numbers.</p>';
 const reports=toolRow('Attendance warnings','Students who passed the absence limit. One Excel file.','<button class=g onclick=openAttendanceWarningExport()>Export</button>')
  +toolRow('Exam attendance sheets','Printable exam attendance sheets, lab by lab.','<button class=g onclick=openExamAttendanceExport()>Export</button>')
  +toolRow('All students','Every student from every lab with attendance, scores and notes. Excel.','<button class=g onclick=exAllStudentsExcel()>Export</button>')
  +toolRow('Attendance only','One row per student, one column per week. Attendance only: no grades, no visiting, no status. Excel.','<button class=g onclick=exAttendanceOnly()>Export</button>')
  +toolRow('Compact roster','Only serial, ID, name and lab. Excel.','<button class=g onclick=downloadCompactDirectory()>Export</button>')
  +`<p class=m style="margin:6px 0 0">Per-lab files: use <b>Export lab</b> on the Attendance tab and the export buttons on the Grades tab.</p>`;
 const backup=toolRow('JSON backup','A complete copy of settings, labs and students. Keep it safe. You can restore it below.','<button class=g onclick=exAllStudentsJson()>Download</button>')+restoreCard();
 const maint=`<p class=m style="margin:10px 0">Search across all labs uses a small student directory (serial, ID, name, lab) so it does not read every student each time.</p>
  <p class=m><b>Directory status:</b> ${esc(directoryReady?'Ready · '+directoryRows.length+' students':directoryStatus+(directoryError?' · '+directoryError:''))}</p>
  ${toolRow('Rebuild the student directory','Use after big imports or if a warning says the directory is out of date.','<button onclick=buildStudentDirectory()>Rebuild</button>')}`;
 const first=admin?'students':'reports';
 return sect('data','students','Students & serial numbers','Add students to a lab, update serial numbers',students,first==='students')
  +sect('data','reports','Reports (Excel)','Warnings, exam sheets, all students',reports,first==='reports')
  +sect('data','backup','Backup & restore','Save a copy of everything, or restore one',backup)
  +(admin?sect('data','maint','Speed & maintenance','Student directory',maint):'');
}
