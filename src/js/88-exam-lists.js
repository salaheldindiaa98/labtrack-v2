/* ---------- v30: printable exam-attendance lists in one tab per lab ---------- */
// Original reference: SUMMER 2026 EXAM ATTENDANCE PRACTICAL 2.xlsx.
// Retain the uploaded worksheet's grey title, bordered rows, typography, merged title,
// widths and styles by editing its OOXML with JSZip (SheetJS CE discards these styles).
const EXAM_COLUMNS_MAX=12;
let EXAM_COLS=[];
const exEl=id=>document.getElementById('exam_'+id);
const exVal=id=>String(exEl(id)?.value||'').trim();
function openExamAttendanceExport(){
 if(!S.user||!S.cfg||!loadedLabs)return alert('Lab and course information is still loading.');
 if(!S.labs.length)return alert('Add at least one lab before exporting.');
 EXAM_COLS=[];
 const c={...CRS0,...(S.cfg.course||{})},scores=(S.cfg.items||[]).filter(i=>i.t==='in');
 $('#modal').innerHTML=`<div class=ov><div class="card exam-dialog" role=dialog aria-modal=true aria-label="Exam attendance sheets">
 <h3>Exam attendance sheets · All labs</h3>
 <p class=m style="margin:0 0 12px">One Excel workbook, with <b>one tab for each lab</b>, matching your uploaded exam list. The fields below are printed at the top of every tab. Student ID, name and serial are included automatically.</p>
 <div class=exam-fields>
 <label>Course name<input id=exam_course value="${esc(c.name||'MEDICINAL PLANTS')}" oninput=examHeaderPreview() placeholder="MEDICINAL PLANTS"></label>
 <label>Course code<input id=exam_code value="${esc(c.code||'PPC101')}" oninput=examHeaderPreview() placeholder="PPC101"></label>
 <label class=exam-wide>Department<input id=exam_department value="DEPARTMENT OF PHARMACOGNOSY" oninput=examHeaderPreview() placeholder="DEPARTMENT OF PHARMACOGNOSY"></label>
 <label>Exam name<input id=exam_name value="" oninput=examHeaderPreview() placeholder="Practical Exam II"></label>
 <label>Semester / academic term<input id=exam_term value="${esc(c.sem||'')}" oninput=examHeaderPreview() placeholder="SUMMER 2026"></label>
 <label class=exam-wide>Exam date (optional)<input type=date id=exam_date oninput=examHeaderPreview()></label>
 </div>
 <div style="margin-top:10px"><b>Columns</b><div class=exam-options>
 <label class=ck><input id=exam_grade type=checkbox checked onchange=examGradeToggle()> Grade column</label>
 <label class=ck><input id=exam_signature type=checkbox checked> Signature column</label>
 </div><label id=exam_grade_wrap>Fill Grade column with<select id=exam_grade_source><option value="">Leave empty for marking during the exam</option>${scores.map(i=>`<option value="${esc(i.k)}">${esc(i.n)} / ${esc(i.max)}</option>`).join('')}</select></label>
 <div class=row style="margin-top:10px"><input id=exam_newcol placeholder="Another column (e.g. Seat number)" style="flex:1;min-width:150px" onkeydown="if(event.key==='Enter'){event.preventDefault();examAddColumn()}"><button class=g onclick=examAddColumn()>+ Add column</button></div>
 <div id=exam_cols class=exam-chips></div>
 </div>
 <p class=m style="margin-top:12px;margin-bottom:6px"><b>Header preview</b> (each tab ends with its own lab name)</p>
 <div id=exam_header_preview class=exam-preview></div>
 <p class=m>All ${S.labs.length} lab tabs are included, even empty labs. The exporter retrieves the full roster once from Firebase when you download. No records are modified.</p>
 <div class=row style="justify-content:flex-end"><span id=exam_status class=exam-status style="flex:1"></span><button class=g id=exam_cancel onclick=examClose()>Cancel</button><button id=exam_download onclick=downloadExamAttendance()>Download Excel</button></div>
 </div></div>`;
 examRenderColumns();examHeaderPreview();
}
function examClose(){if(exEl('download')?.disabled)return;$('#modal').innerHTML=''}
function examGradeToggle(){if(exEl('grade_wrap'))exEl('grade_wrap').style.display=exEl('grade')?.checked?'':'none'}
function examAddColumn(){
 const name=exVal('newcol');if(!name)return;
 if(EXAM_COLS.length>=EXAM_COLUMNS_MAX)return alert(`You can add up to ${EXAM_COLUMNS_MAX} extra columns.`);
 if(name.length>48)return alert('Column name must have at most 48 characters.');
 if(['ID','NAME','GRADE','SERIAL','SIGNATURE',...EXAM_COLS].some(n=>n.toLowerCase()===name.toLowerCase()))return alert('This column already exists.');
 EXAM_COLS.push(name);exEl('newcol').value='';examRenderColumns();exEl('newcol').focus();
}
function examRemoveColumn(i){EXAM_COLS.splice(i,1);examRenderColumns()}
function examRenderColumns(){const box=exEl('cols');if(box)box.innerHTML=EXAM_COLS.map((x,i)=>`<span class=exam-chip>${esc(x)} <button title="Remove ${esc(x)}" onclick="examRemoveColumn(${i})" aria-label="Remove ${esc(x)}">×</button></span>`).join('')}
function examHeaderValues(){
 return [exVal('course'),exVal('code'),exVal('department'),exVal('name'),exVal('term'),exVal('date')].filter(Boolean);
}
function examHeaderPreview(){const box=exEl('header_preview');if(box)box.textContent=[...examHeaderValues(),S.labs[0]?.name||'LAB 1'].join('\n')}
function exXml(doc,name){return doc.getElementsByTagNameNS('http://schemas.openxmlformats.org/spreadsheetml/2006/main',name)[0]}
function exParseXml(xml){const d=new DOMParser().parseFromString(xml,'application/xml');if(d.getElementsByTagName('parsererror').length)throw new Error('Invalid Excel template XML.');return d}
function exColumnLetter(index){let t='';for(let n=index+1;n>0;n=Math.floor((n-1)/26))t=String.fromCharCode(65+(n-1)%26)+t;return t}
function exMakeSheet(templateXml,lab,students,columns,options){
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',doc=exParseXml(templateXml),make=(tag)=>doc.createElementNS(ns,tag);
 const colCount=columns.length,lastCol=exColumnLetter(colCount-1),body=exXml(doc,'sheetData');body.replaceChildren();
 function cell(ref,value,style){const c=make('c');c.setAttribute('r',ref);c.setAttribute('s',String(style));
  if(value!==null&&value!==undefined&&value!==''){
   if(typeof value==='number'&&Number.isFinite(value)){const v=make('v');v.textContent=String(value);c.appendChild(v)}
   else{c.setAttribute('t','inlineStr');const is=make('is'),t=make('t');t.setAttribute('xml:space','preserve');t.textContent=String(value);is.appendChild(t);c.appendChild(is)}
  }
  return c;
 }
 const header=[...options.head,lab.name].join('\n');const r1=make('row');r1.setAttribute('r','1');r1.setAttribute('ht',String(Math.max(81.75,(options.head.length+1)*15.5)));r1.setAttribute('customHeight','1');r1.setAttribute('spans',`1:${colCount}`);
 for(let i=0;i<colCount;i++)r1.appendChild(cell(exColumnLetter(i)+'1',i===0?header:'',i===0?5:6));body.appendChild(r1);
 const r2=make('row');r2.setAttribute('r','2');r2.setAttribute('spans',`1:${colCount}`);
 columns.forEach((c,i)=>r2.appendChild(cell(exColumnLetter(i)+'2',c,i===2&&c==='Grade'?4:3)));body.appendChild(r2);
 for(let i=0;i<students.length;i++){
  const s=students[i],num=i+3,r=make('row');r.setAttribute('r',String(num));r.setAttribute('spans',`1:${colCount}`);
  columns.forEach((c,j)=>{
   let v='';
   if(c==='ID')v=String(s.sid??'');
   else if(c==='NAME')v=s.nm||'';
   else if(c==='Serial')v=String(s.sn??'');
   else if(c==='Grade'&&options.source){const raw=(s.g||{})[options.source];v=raw===undefined||raw===null?'':raw}
   r.appendChild(cell(exColumnLetter(j)+num,v,c==='Signature'?1:(c==='ID'||c==='Serial')?7:2));
  });body.appendChild(r);
 }
 const dim=exXml(doc,'dimension');if(dim)dim.setAttribute('ref',`A1:${lastCol}${Math.max(2,students.length+2)}`);
 const merge=exXml(doc,'mergeCells');if(merge){merge.replaceChildren();const mc=make('mergeCell');mc.setAttribute('ref',`A1:${lastCol}1`);merge.setAttribute('count','1');merge.appendChild(mc)}
 const cols=exXml(doc,'cols');if(cols){cols.replaceChildren();columns.forEach((c,i)=>{const el=make('col');el.setAttribute('min',String(i+1));el.setAttribute('max',String(i+1));el.setAttribute('width',String(c==='NAME'?43:c==='ID'?15:c==='Signature'?24:c==='Serial'?10:c==='Grade'?11:20));el.setAttribute('customWidth','1');cols.appendChild(el)})}
 return new XMLSerializer().serializeToString(doc);
}
function exSafeSheetName(raw,seen){let name=String(raw||'Lab').replace(/[\\/\[\]:*?]/g,' ').replace(/[\x00-\x1f]/g,'').trim().replace(/^'+|'+$/g,'').slice(0,31)||'Lab';const base=name;let i=2;
 while(seen.has(name.toLowerCase())){const suffix=' ('+(i++)+')';name=base.slice(0,31-suffix.length)+suffix}seen.add(name.toLowerCase());return name;
}
async function downloadExamAttendance(){await ensureLib('xlsx','jszip','tplExam');
 const status=exEl('status'),button=exEl('download');if(!button||button.disabled)return;
 if(WQ.pending.size||WQ.flight)return alert('Some student grades are still saving. Finish saving before exporting a current exam list.');
 if(typeof JSZip==='undefined')return alert('Excel export library failed to load. Connect to the internet and reopen LabTrack.');
 if(!exVal('course')||!exVal('code')||!exVal('name')||!exVal('term'))return alert('Enter course name, code, exam name, and term in the header.');
 if(!S.labs.length)return alert('There are no labs to export.');
 const head=examHeaderValues(),grade=exEl('grade').checked,signature=exEl('signature').checked,source=grade?exVal('grade_source'):'';
 const columns=['ID','NAME',...(grade?['Grade']:[]),'Serial',...(signature?['Signature']:[]),...EXAM_COLS];
 button.disabled=true;exEl('cancel').disabled=true;status.textContent='Fetching all labs from Firebase…';
 try{
  const all=await allStudentsOnce({fresh:true}),groups=S.labs.map(l=>({lab:l,students:all.filter(s=>s.lab===l.id).sort(serialCmp)}));
  const orphan=all.filter(s=>!S.labs.some(l=>l.id===s.lab));if(orphan.length)groups.push({lab:{name:'Unassigned'},students:orphan.sort(serialCmp)});
  status.textContent=`Preparing ${groups.length} worksheets…`;
  const zip=await JSZip.loadAsync(EXAM_ATTENDANCE_TEMPLATE_B64,{base64:true});
  const tpl=await zip.file('xl/worksheets/sheet1.xml').async('string'),names=[],seen=new Set();
  // Format identifier cells explicitly as TEXT: retains leading zeros in student IDs.
  const styleDoc=exParseXml(await zip.file('xl/styles.xml').async('string'));
  const styleXfs=exXml(styleDoc,'cellXfs'),textXf=styleXfs.children[2].cloneNode(true);
  textXf.setAttribute('numFmtId','49');textXf.setAttribute('applyNumberFormat','1');
  styleXfs.appendChild(textXf);styleXfs.setAttribute('count',String(styleXfs.children.length));
  zip.file('xl/styles.xml',new XMLSerializer().serializeToString(styleDoc));
  for(let i=0;i<groups.length;i++){
   const g=groups[i],name=exSafeSheetName(g.lab.name,seen);names.push(name);
   zip.file(`xl/worksheets/sheet${i+1}.xml`,exMakeSheet(tpl,g.lab,g.students,columns,{head,source}));
  }
  const wb=exParseXml(await zip.file('xl/workbook.xml').async('string')),main='http://schemas.openxmlformats.org/spreadsheetml/2006/main',relNs='http://schemas.openxmlformats.org/officeDocument/2006/relationships',sheets=exXml(wb,'sheets');sheets.replaceChildren();
  names.forEach((n,i)=>{const sh=wb.createElementNS(main,'sheet');sh.setAttribute('name',n);sh.setAttribute('sheetId',String(i+1));sh.setAttributeNS(relNs,'r:id','rId'+(100+i));sheets.appendChild(sh)});zip.file('xl/workbook.xml',new XMLSerializer().serializeToString(wb));
  const rdoc=exParseXml(await zip.file('xl/_rels/workbook.xml.rels').async('string')),rns='http://schemas.openxmlformats.org/package/2006/relationships';
  [...rdoc.getElementsByTagNameNS(rns,'Relationship')].filter(x=>(x.getAttribute('Type')||'').endsWith('/worksheet')).forEach(x=>x.remove());
  names.forEach((n,i)=>{const re=rdoc.createElementNS(rns,'Relationship');re.setAttribute('Id','rId'+(100+i));re.setAttribute('Type','http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet');re.setAttribute('Target',`worksheets/sheet${i+1}.xml`);rdoc.documentElement.appendChild(re)});
  zip.file('xl/_rels/workbook.xml.rels',new XMLSerializer().serializeToString(rdoc));
  const cd=exParseXml(await zip.file('[Content_Types].xml').async('string')),cns='http://schemas.openxmlformats.org/package/2006/content-types';
  [...cd.getElementsByTagNameNS(cns,'Override')].filter(x=>/^\/xl\/worksheets\/sheet\d+\.xml$/.test(x.getAttribute('PartName')||'')).forEach(x=>x.remove());
  names.forEach((n,i)=>{const over=cd.createElementNS(cns,'Override');over.setAttribute('PartName',`/xl/worksheets/sheet${i+1}.xml`);over.setAttribute('ContentType','application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml');cd.documentElement.appendChild(over)});
  zip.file('[Content_Types].xml',new XMLSerializer().serializeToString(cd));
  // Extended workbook properties must list each worksheet to remain Excel-compatible.
  const appFile=zip.file('docProps/app.xml');if(appFile){const app=exParseXml(await appFile.async('string')),vt='http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes';
   const hp=app.getElementsByTagName('HeadingPairs')[0],tv=app.getElementsByTagName('TitlesOfParts')[0];
   if(hp){const i4=hp.getElementsByTagNameNS(vt,'i4')[0];if(i4)i4.textContent=String(names.length)}
   if(tv){const vec=tv.getElementsByTagNameNS(vt,'vector')[0];if(vec){vec.replaceChildren();vec.setAttribute('size',String(names.length));names.forEach(n=>{const p=app.createElementNS(vt,'vt:lpstr');p.textContent=n;vec.appendChild(p)})}}
   zip.file('docProps/app.xml',new XMLSerializer().serializeToString(app));
  }
  const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:5}}),a=document.createElement('a'),url=URL.createObjectURL(blob);
  const part=x=>String(x).trim().replace(/[^a-z0-9_-]+/gi,'_').replace(/^_+|_+$/g,'').slice(0,50);
  a.href=url;a.download=`Exam_Attendance_${part(exVal('code'))}_${part(exVal('name'))}_${cairoYmd()}.xlsx`;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  $('#modal').innerHTML='';
 }catch(e){console.error('Exam attendance export:',e);status.textContent='Export failed — no file downloaded.';alert('Could not prepare the exam attendance workbook: '+e.message)}
 finally{if(exEl('download')){exEl('download').disabled=false;exEl('cancel').disabled=false}}
}

