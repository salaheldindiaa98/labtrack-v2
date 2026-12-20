/* LabTrack service worker (build __BUILD__).
   - App files: network first, so a new version arrives as soon as you are online;
     the saved copy is used when you are offline.
   - v44.1: "network first" used to mean "ask the phone's cache first", because a plain
     fetch is answered from the saved copy for up to ten minutes (GitHub Pages allows that).
     That is why the Android app could keep showing an older build right after a release.
     Every app file is now revalidated (cache: no-cache): the server answers 304 and nothing
     is downloaded again unless the file really changed.
   - Library files from the CDNs (Firebase, Excel, QR): saved on first use.
   - Firebase data/login traffic is never touched here; Firestore handles its own offline cache. */
const BUILD='__BUILD__',APP_CACHE='labtrack-app-'+BUILD,LIB_CACHE='labtrack-libs-v1';
const CDN=['www.gstatic.com','cdnjs.cloudflare.com','unpkg.com'];
const PRECACHE=['./','./index.html','./app.css?v='+BUILD,'./app.js?v='+BUILD,'./config.js?v='+BUILD,'./manifest.webmanifest','./icons/icon-192.png','./templates/exam-attendance.js?v='+BUILD,'./templates/official-grades.js?v='+BUILD];
/* A navigation cannot be re-sent with a RequestInit, so it gets a fresh Request instead. */
const fresh=req=>req.mode==='navigate'?fetch(new Request(req.url,{cache:'no-cache',credentials:'same-origin'})):fetch(req,{cache:'no-cache'});
self.addEventListener('install',e=>{e.waitUntil(caches.open(APP_CACHE).then(c=>Promise.all(PRECACHE.map(u=>c.add(u).catch(()=>{})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('labtrack-app-')&&k!==APP_CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin===location.origin){
    e.respondWith(fresh(req).then(res=>{if(res&&res.ok&&!/\/version\.json$/.test(url.pathname)){const copy=res.clone();caches.open(APP_CACHE).then(c=>c.put(req,copy))}return res})
      .catch(()=>caches.match(req,{ignoreSearch:false}).then(r=>r||caches.match(req,{ignoreSearch:true})).then(r=>r||(req.mode==='navigate'?caches.match('./index.html'):Response.error()))));
    return;
  }
  if(CDN.includes(url.hostname)){
    e.respondWith(caches.open(LIB_CACHE).then(c=>c.match(req).then(hit=>hit||fetch(req).then(res=>{if(res&&(res.ok||res.type==='opaque'))c.put(req,res.clone());return res}))));
  }
});
