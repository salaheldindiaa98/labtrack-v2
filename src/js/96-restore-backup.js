/* ---------- v36: restore from a LabTrack full-backup JSON (admin only) ----------
   Reads the file made by the "full student backup" export and writes settings, labs and
   students back with their ORIGINAL IDs. Same-ID records are overwritten; nothing is deleted.
   The current admins and the shared attendance week are never replaced, so you cannot lock yourself out. */
let restoreBusy=false,restoreMsg='',restoreFileObj=null;
function restorePicked(inp){restoreFileObj=inp.files&&inp.files[0]||null;restoreSay(restoreFileObj?'Selected file: '+restoreFileObj.name+' ('+Math.max(1,Math.round(restoreFileObj.size/1024))+' KB). Now tap Restore backup.':'')}
function restoreSay(t){restoreMsg=t;const e=document.getElementById('restoreStatus');if(e)e.textContent=t}
function restoreCard(){return S.admin?`<div class=card><h3>Restore from backup <span class="badge warn">Admin</span></h3><p class=m>Choose a <b>LabTrack_Backup_….json</b> file (made by the full backup export). It restores the settings, labs and students with their original IDs. Records with the same ID are overwritten; nothing else is deleted. Current admins and the shared week are kept.</p><input type=file id=restoreFile onchange="restorePicked(this)"><p id=restoreStatus class=m>${esc(restoreMsg)}</p><button class=g onclick=restoreBackup()>Restore backup</button></div>`:''}
function restoreRevive(v){
 if(Array.isArray(v))return v.map(restoreRevive);
 if(v&&typeof v==='object'){const k=Object.keys(v);
  if(k.length===2&&k.includes('seconds')&&k.includes('nanoseconds')&&typeof v.seconds==='number')return new firebase.firestore.Timestamp(v.seconds,v.nanoseconds);
  const o={};k.forEach(x=>{o[x]=restoreRevive(v[x])});return o}
 return v}
async function restoreBackup(){
 if(!S.admin||restoreBusy)return;
 const f=restoreFileObj||document.getElementById('restoreFile')?.files?.[0];if(!f)return alert('Choose the backup .json file first.');
 if(WQ.pending.size||WQ.flight)return alert('Please wait until pending saves finish, then try again.');
 let data;try{data=JSON.parse(await f.text())}catch(e){return alert('This file could not be read as a backup (it is not valid JSON).')}
 if(!data||data.format!=='LabTrack full student backup'||!Array.isArray(data.students)||!Array.isArray(data.labs))return alert('This is not a LabTrack full backup file. Nothing was changed.');
 const bad=[...data.labs,...data.students].filter(x=>!x||typeof x.id!=='string'||!x.id||x.id.includes('/'));
 if(bad.length)return alert('The backup has '+bad.length+' record(s) without a valid ID. Nothing was changed.');
 if(!confirm('Restore this backup into THIS Firebase project?\n\nBackup date: '+(data.exportedAt||'unknown')+'\nLabs: '+data.labs.length+'\nStudents: '+data.students.length+'\nSettings: '+(data.config?'yes':'no')+'\n\nRecords with the same ID will be overwritten. Nothing else is deleted.'))return;
 restoreBusy=true;
 try{
  const ops=[];
  if(data.config&&typeof data.config==='object'){const c={...data.config};delete c.admins;delete c.attendanceWeek;ops.push([db.doc('cfg/main'),restoreRevive(c),true])}
  if(data.extras&&typeof data.extras==='object'&&Object.keys(data.extras).length)ops.push([db.doc('cfg/extras'),restoreRevive(data.extras),true]);
  data.labs.forEach(({id,...d})=>ops.push([db.collection('labs').doc(id),restoreRevive(d),false]));
  data.students.forEach(({id,...d})=>ops.push([db.collection('students').doc(id),restoreRevive(d),false]));
  for(let i=0;i<ops.length;i+=400){
   const b=db.batch();ops.slice(i,i+400).forEach(([r,d,merge])=>merge?b.set(r,d,{merge:true}):b.set(r,d));
   await b.commit();restoreSay('Restoring… '+Math.min(ops.length,i+400)+' of '+ops.length);
  }
  restoreSay('Rebuilding the student directory…');
  try{await buildStudentDirectory(true)}catch(e){console.warn('Directory rebuild:',e)}
  restoreSay('Done. Restored '+data.labs.length+' labs and '+data.students.length+' students.');
  alert('Backup restored: '+data.labs.length+' labs and '+data.students.length+' students.');
 }catch(e){
  restoreSay('Stopped: '+e.message);
  alert('The restore stopped: '+e.message+'\n\nSome records may already be restored. It is safe to run the same file again.');
 }finally{restoreBusy=false}
}
