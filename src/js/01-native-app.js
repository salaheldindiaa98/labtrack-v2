/* ---------- v40: helpers for the Android app (does nothing in a normal browser) ----------
   The Android app is a thin shell that opens this same website, so every website update
   reaches the app automatically. Android's web view cannot save a "download" link by itself,
   so the file is written straight into the phone's storage (v41) instead of being handed to
   the Share sheet. The Share sheet is only used when the app cannot write the file. */
const NATIVE=!!(window.Capacitor&&typeof window.Capacitor.isNativePlatform==='function'&&window.Capacitor.isNativePlatform());
if(NATIVE)document.documentElement.classList.add('native');
const nativePlug=n=>window.Capacitor?.Plugins?.[n];
const blobToB64=b=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]||'');r.onerror=()=>no(r.error);r.readAsDataURL(b)});
/* v41: a short message that hides itself, so saving a file needs no alert box. */
function nativeToast(text,ms=4500){
 try{
  let el=document.getElementById('nativeToast');
  if(!el){el=document.createElement('div');el.id='nativeToast';document.body.appendChild(el)}
  el.textContent=text;el.className='on';
  clearTimeout(nativeToast.timer);nativeToast.timer=setTimeout(()=>{el.className=''},ms);
 }catch(_){}
}
/* v41: save the file on the phone, no Share sheet.
   The phone's own Downloads folder is asked for first, because that is where a download
   belongs. If this app cannot write there, the file goes to Documents instead and the
   message says so. Either way the message names the folder the app really wrote to, taken
   from the path the app returns, not from the folder that was requested. */
const savedPath=(r,fallback)=>{try{
 const raw=decodeURIComponent(String(r&&r.uri||'').replace(/^file:\/\//,''));
 const shared=raw.match(/\/storage\/emulated\/\d+\/(.+)$/);
 return shared?shared[1]:(raw?raw.split('/').slice(-3).join('/'):fallback);
}catch(_){return fallback}};
async function nativeSave(blob,name){
 const FS=nativePlug('Filesystem');
 if(!FS)throw Error('This app version cannot save files. Please install the latest app.');
 const safe=String(name||'file').replace(/[^\w.\- ]+/g,'_'),data=await blobToB64(blob);
 const tries=[{directory:'EXTERNAL_STORAGE',path:'Download/'+safe,fallback:'Downloads/'+safe},
  {directory:'DOCUMENTS',path:safe,fallback:'Documents/'+safe}];
 let lastErr=null;
 for(const t of tries){
  try{const r=await FS.writeFile({path:t.path,data,directory:t.directory,recursive:true});nativeToast('Saved to '+savedPath(r,t.fallback));return}
  catch(e){lastErr=e}
 }
 throw lastErr||Error('Could not save the file.');
}
/* One hook for every download in the app. It also ignores a second tap on the same download within
   2.5 seconds, which stops Chrome from blocking the site for "downloading multiple files". */
(function(){
 const recent=new Map();
 const handle=a=>{
  if(!(a instanceof HTMLAnchorElement)||!a.hasAttribute('download')||!/^blob:/.test(a.href))return false;
  const name=a.getAttribute('download')||'file',now=Date.now();
  if(now-(recent.get(name)||0)<2500)return true;recent.set(name,now);
  if(!NATIVE)return false;
  fetch(a.href).then(r=>r.blob()).then(b=>nativeSave(b,name)).catch(e=>{
   const SH=nativePlug('Share');
   if(SH){fetch(a.href).then(r=>r.blob()).then(async b=>{const safe=String(name).replace(/[^\w.\- ]+/g,'_'),r=await nativePlug('Filesystem').writeFile({path:safe,data:await blobToB64(b),directory:'CACHE'});await SH.share({title:safe,url:r.uri,dialogTitle:'Save or send '+safe})}).catch(x=>alert('Could not save the file: '+x.message))}
   else alert('Could not save the file: '+e.message);
  });
  return true;
 };
 const click=HTMLAnchorElement.prototype.click,disp=EventTarget.prototype.dispatchEvent;
 HTMLAnchorElement.prototype.click=function(){return handle(this)?undefined:click.apply(this,arguments)};
 EventTarget.prototype.dispatchEvent=function(e){return e&&e.type==='click'&&handle(this)?true:disp.apply(this,arguments)};
})();
if(NATIVE)window.addEventListener('load',()=>{
 try{const E=nativePlug('EdgeToEdge');if(E){E.enable?.();E.setBackgroundColor?.({color:(getComputedStyle(document.documentElement).getPropertyValue('--t')||'#0b1b3a').trim()||'#0b1b3a'})}}catch(_){}
 try{nativePlug('App')?.addListener('backButton',()=>{
  const m=document.getElementById('modal');
  if(m&&m.innerHTML.trim()){m.innerHTML='';return}
  if(typeof S!=='undefined'&&S.tab&&S.tab!=='att'&&typeof openTab==='function'){openTab('att');return}
  nativePlug('App').minimizeApp?.();
 })}catch(_){}
});

/* ---------- v44.1: a new version reaches the app by itself ----------
   The Android app is a shell around this site, so every release is live the moment it is
   published and no new APK is needed. What delayed it was the phone: a browser may keep a
   page for ten minutes, so the app could open the build it had saved minutes earlier. The
   service worker now revalidates every app file (sw.js), and this check reads version.json,
   which is never cached, so the app can see a newer build and move to it.
   On a cold start it reloads straight away. If something is in progress - a dialog open,
   typing, marks waiting to save - it shows a small bar to tap instead of losing the work. */
const UPDATE_MAX_RELOADS=2,UPDATE_MIN_GAP=60000;
let updateChecking=false,updateLastCheck=0;
function updateReload(build){
 let n=0;try{n=Number(sessionStorage.getItem('labtrack-update-reloads')||0)}catch(_){}
 if(n>=UPDATE_MAX_RELOADS)return false;
 try{sessionStorage.setItem('labtrack-update-reloads',String(n+1))}catch(_){}
 try{const u=new URL(location.href);u.searchParams.set('v',String(build||Date.now()));location.replace(u.toString())}catch(_){location.reload()}
 return true;
}
function updateBusy(){
 try{
  const open=id=>{const el=document.getElementById(id);return !!(el&&el.innerHTML.trim())};
  if(open('modal')||open('studentmodal'))return true;
  if(document.querySelector('.authwrap'))return true;
  const a=document.activeElement;
  if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))return true;
  if(typeof WQ!=='undefined'&&WQ&&WQ.pending&&WQ.pending.size)return true;
 }catch(_){}
 return false;
}
function updateBar(build){
 if(document.getElementById('updateBar'))return;
 try{
  const el=document.createElement('div');el.id='updateBar';
  el.innerHTML='<span>New version available</span><button type="button">Update</button>';
  el.querySelector('button').addEventListener('click',()=>updateReload(build));
  document.body.appendChild(el);
 }catch(_){}
}
async function checkForUpdate(force){
 if(updateChecking)return;
 if(!force&&Date.now()-updateLastCheck<UPDATE_MIN_GAP)return;
 if(typeof navigator!=='undefined'&&navigator.onLine===false)return;
 updateChecking=true;updateLastCheck=Date.now();
 try{
  const r=await fetch('./version.json?t='+Date.now(),{cache:'no-store'});
  if(!r||!r.ok)return;
  const info=await r.json();
  if(!info||!info.version||info.version===APP_VERSION)return;
  if(updateBusy())updateBar(info.build);else updateReload(info.build);
 }catch(_){}
 finally{updateChecking=false}
}
function updateCheckSoon(ms,force){
 clearTimeout(updateCheckSoon.t);
 updateCheckSoon.t=setTimeout(()=>checkForUpdate(force),ms);
}
addEventListener('load',()=>updateCheckSoon(3000,true));
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='visible')updateCheckSoon(1500,false);
});
try{window.Capacitor?.Plugins?.App?.addListener?.('resume',()=>updateCheckSoon(1500,false))}catch(_){}
