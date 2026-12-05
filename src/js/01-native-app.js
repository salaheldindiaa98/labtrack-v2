/* ---------- v40: helpers for the Android app (does nothing in a normal browser) ----------
   The Android app is a thin shell that opens this same website, so every website update
   reaches the app automatically. Android's web view cannot save "download" links, so they are
   handed to the phone's Share sheet (save to Files, Drive, WhatsApp, ...). */
const NATIVE=!!(window.Capacitor&&typeof window.Capacitor.isNativePlatform==='function'&&window.Capacitor.isNativePlatform());
if(NATIVE)document.documentElement.classList.add('native');
const nativePlug=n=>window.Capacitor?.Plugins?.[n];
const blobToB64=b=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]||'');r.onerror=()=>no(r.error);r.readAsDataURL(b)});
async function nativeDeliver(blob,name){
 const FS=nativePlug('Filesystem'),SH=nativePlug('Share');
 if(!FS||!SH)throw Error('This app version cannot save files. Please install the latest app.');
 const safe=String(name||'file').replace(/[^\w.\- ]+/g,'_'),r=await FS.writeFile({path:safe,data:await blobToB64(blob),directory:'CACHE'});
 await SH.share({title:safe,url:r.uri,dialogTitle:'Save or send '+safe});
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
  fetch(a.href).then(r=>r.blob()).then(b=>nativeDeliver(b,name)).catch(e=>alert('Could not save the file: '+e.message));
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
