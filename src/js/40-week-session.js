/* ---------- Firebase-backed shared week and independent instructor session ---------- */
let weekSessionLoaded=false,weekSession=null,weekSessionUnsub=null,weekSessionError='',weekCycle='',weekManual=false,weekAdvanceInFlight=false,weekAdvanceError='';
function cairoYmd(){
 try{const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));return p.year+'-'+p.month+'-'+p.day}
 catch(_){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
}
function fridaysElapsed(after,on){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(after||'')||!/^\d{4}-\d{2}-\d{2}$/.test(on||''))return 0;
 const start=Date.parse(after+'T00:00:00Z'),end=Date.parse(on+'T00:00:00Z'),day=86400000;
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return 0;
 const next=start+day,first=next+((5-new Date(next).getUTCDay()+7)%7)*day;
 return first>end?0:1+Math.floor((end-first)/(7*day))
}
function latestFridayYmd(date){
 const d=new Date(date+'T00:00:00Z'),offset=(d.getUTCDay()-5+7)%7;
 d.setUTCDate(d.getUTCDate()-offset);return d.toISOString().slice(0,10)
}
function sharedWeekNow(raw,max,today=cairoYmd()){
 if(!raw||!Number.isInteger(+raw.week)||!/^\d{4}-\d{2}-\d{2}$/.test(raw.checkedOn||''))return null;
 const previous=Math.max(1,Math.min(max,Math.trunc(+raw.week)));
 const due=fridaysElapsed(raw.checkedOn,today);
 // The revision changes whenever an admin explicitly sets the shared week.
 return {week:Math.min(max,previous+due),checkedOn:due?latestFridayYmd(today):raw.checkedOn,revision:raw.revision||0};
}
function weekKey(rec){return rec?`${rec.week}|${rec.checkedOn}|${rec.revision||0}`:''}
function currentSharedWeek(){return sharedWeekNow(S.cfg?.attendanceWeek,Math.max(1,+S.cfg?.weeks||12))}
function applyWeekPreferences(){
 if(!S.cfg||!weekSessionLoaded)return;
 const effective=currentSharedWeek(),key=weekKey(effective),max=Math.max(1,+S.cfg.weeks||12);
 if(weekCycle!==key){
  weekCycle=key;weekManual=false;
  const pref=weekSession||{};
  S.aw=effective?(pref.globalKey===key&&Number.isInteger(+pref.week)?Math.max(1,Math.min(max,+pref.week)):effective.week):1;
  if(pref.lab)S.lab=String(pref.lab);
 }else if(!weekManual&&weekSession?.globalKey===key&&Number.isInteger(+weekSession.week)){
  S.aw=Math.max(1,Math.min(max,+weekSession.week));
  if(weekSession.lab)S.lab=String(weekSession.lab);
 }
}
function saveWeekSession(){
 if(!S.user?.uid||!weekSessionLoaded||!currentSharedWeek())return;
 const record={week:S.aw,lab:S.lab,globalKey:weekCycle,updatedAt:ts()};
 db.collection('weekSessions').doc(S.user.uid).set(record,{merge:true}).catch(e=>{weekSessionError='Could not save your selected week to Firebase: '+e.message;render()});
}
function selectAttendanceWeek(w){
 if(!currentSharedWeek())return alert('Ask an administrator to set the shared attendance week first.');
 const max=Math.max(1,+S.cfg?.weeks||12);S.aw=Math.max(1,Math.min(max,Math.trunc(+w||1)));weekManual=true;saveWeekSession();watchStudentsForView();render()
}
function selectAttendanceLab(lab){S.lab=lab;S.aq='';scopeError='';detailScrollX=0;if(currentSharedWeek())saveWeekSession();watchStudentsForView();render()}
// Every signed-in client can perform the Friday update, but a transaction ensures
// that simultaneous devices cannot increment the shared week more than once.
async function checkFridayAdvance(){if(GR_DEMO)return;
 if(!started||!S.user||!S.cfg||weekAdvanceInFlight||!currentSharedWeek())return;
 const raw=S.cfg.attendanceWeek,today=cairoYmd();
 if(!fridaysElapsed(raw.checkedOn,today))return;
 weekAdvanceInFlight=true;
 try{
  await db.runTransaction(async tx=>{
   const ref=db.doc('cfg/main'),snap=await tx.get(ref);
   if(!snap.exists)return;
   const data=snap.data(),before=data.attendanceWeek,after=sharedWeekNow(before,Math.max(1,+data.weeks||12),today);
   if(!after||!fridaysElapsed(before.checkedOn,today))return;
   tx.update(ref,{attendanceWeek:after});
  });
  weekAdvanceError='';
 }catch(e){
  weekAdvanceError='Friday rollover could not be saved to Firebase: '+e.message;
  console.error(weekAdvanceError);render();
 }finally{weekAdvanceInFlight=false}
}
async function setSharedAttendanceWeek(){
 if(!S.admin)return alert('Only an administrator can set the shared default week.');
 const input=$('#sharedWeekChoice'),week=Number(input?.value),max=Math.max(1,+S.cfg?.weeks||12);
 if(!Number.isInteger(week)||week<1||week>max)return alert('Select a valid attendance week.');
 if(S.cfg?.attendanceWeek&&!confirm(`Set Week ${week} as the default for every instructor? This will reset individual week selections on their devices, but it will not change any attendance records.`))return;
 const value={week,checkedOn:cairoYmd(),revision:Date.now()};
 try{await db.doc('cfg/main').update({attendanceWeek:value});weekAdvanceError=''}
 catch(e){alert('The shared week could not be saved to Firebase: '+e.message)}
}
function watchWeekSession(){if(GR_DEMO)return;
 if(weekSessionUnsub){try{weekSessionUnsub()}catch(_){}weekSessionUnsub=null}
 if(!S.user?.uid)return;
 weekSessionLoaded=false;weekSessionError='';weekSession=null;weekCycle='';weekManual=false;
 weekSessionUnsub=db.collection('weekSessions').doc(S.user.uid).onSnapshot(d=>{
  weekSession=d.exists?d.data():null;weekSessionLoaded=true;weekSessionError='';applyWeekPreferences();watchStudentsForView();render();
 },e=>{
  weekSessionError='Could not access your Firebase week preferences. Update Firestore security rules for /weekSessions/{uid}: '+e.message;
  weekSessionLoaded=false;console.error(e);render();
 });
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){applyWeekPreferences();watchStudentsForView();render();checkFridayAdvance()}});
window.addEventListener('focus',()=>{applyWeekPreferences();checkFridayAdvance()});

