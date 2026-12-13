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
   Documents is the phone's own Documents folder, which every file manager shows. If this app
   cannot write there (Android 11 and newer block it for apps not built for it), the file goes
   to the app's own folder and the message says where to find it. */
async function nativeSave(blob,name){
 const FS=nativePlug('Filesystem');
 if(!FS)throw Error('This app version cannot save files. Please install the latest app.');
 const safe=String(name||'file').replace(/[^\w.\- ]+/g,'_'),data=await blobToB64(blob);
 const tries=[['DOCUMENTS','Saved to Documents/'],['EXTERNAL','Saved in the app folder (Android/data), open it from a file manager: ']];
 let lastErr=null;
 for(const [directory,label] of tries){
  try{await FS.writeFile({path:safe,data,directory,recursive:true});nativeToast(label+safe);return}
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
