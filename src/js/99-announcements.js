/* ---------- v37: announcements (read-only for most, one small live query) ----------
   One query of the 20 newest posts: about 20 reads when the app opens, then 1 read per new post. */
const ANN={items:[],error:''};
const annKey=()=>'labtrack-ann-seen-'+(S.user?.uid||'');
const annMs=a=>{const t=a&&a.at;return t&&typeof t.toMillis==='function'?t.toMillis():typeof t==='number'?t:Date.now()};
function annSeen(){try{return +localStorage.getItem(annKey())||0}catch(_){return 0}}
function annUnread(){const seen=annSeen();return ANN.items.filter(a=>a.by!==S.user?.uid&&annMs(a)>seen).length}
const annBadgeHtml=()=>{const n=annUnread();return `<span id=annBadge class=annbadge ${n?'':'style="display:none"'}>${n>9?'9+':n}</span>`};
function annPaintBadge(){const e=document.getElementById('annBadge');if(!e)return;const n=annUnread();e.textContent=n>9?'9+':n;e.style.display=n?'':'none'}
function watchAnnouncements(){if(GR_DEMO)return;
 unsubs.push(db.collection('announcements').orderBy('at','desc').limit(20).onSnapshot(q=>{
  ANN.error='';ANN.items=q.docs.map(d=>({id:d.id,...d.data()}));annPaintBadge();
  if(document.getElementById('annPanel'))renderAnnouncements();
 },e=>{ANN.error=e.code==='permission-denied'?'Announcements are not available yet. The admin must publish the updated security rules (Settings, then Admin & security).':e.message;if(document.getElementById('annPanel'))renderAnnouncements()}));
}
function openAnnouncements(){
 renderAnnouncements();
 const newest=Math.max(0,...ANN.items.map(annMs));try{localStorage.setItem(annKey(),String(newest))}catch(_){}
 annPaintBadge();
}
function renderAnnouncements(){
 const keep=document.getElementById('annText')?.value||'';
 const items=[...ANN.items].sort((a,b)=>(b.pinned?1:0)-(a.pinned?1:0)||annMs(b)-annMs(a));
 const when=a=>new Date(annMs(a)).toLocaleString([],{dateStyle:'medium',timeStyle:'short'});
 $('#modal').innerHTML=`<div class=ov><div class="card annpanel" id=annPanel><div class=row><h3 style="flex:1;margin:0">Announcements</h3><button class=g onclick="$('#modal').innerHTML=''">Close</button></div>
 ${ANN.error?`<p class=e>${esc(ANN.error)}</p>`:`<textarea id=annText maxlength=2000 rows=3 placeholder="Write an announcement for all instructors…"></textarea><div class=row><span class=m>Everyone sees a badge until they open this page.</span><span style="flex:1"></span><button onclick=postAnnouncement()>Post</button></div>`}
 <div class=annlist>${items.length?items.map(a=>`<div class="annitem ${a.pinned?'pinned':''}"><div class=annhead><b>${esc(a.byName||'Instructor')}</b>${a.pinned?'<span class="badge warn">Pinned</span>':''}<span class=m>${esc(when(a))}</span></div><div class=anntext>${esc(a.text||'')}</div><div class=row>${S.admin?`<button class=g onclick="pinAnnouncement('${esc(a.id)}',${a.pinned?'false':'true'})">${a.pinned?'Unpin':'Pin'}</button>`:''}${S.admin||a.by===S.user?.uid?`<button class=d onclick="delAnnouncement('${esc(a.id)}')">Delete</button>`:''}</div></div>`).join(''):(ANN.error?'':'<p class=m>No announcements yet.</p>')}</div></div></div>`;
 const t=document.getElementById('annText');if(t&&keep)t.value=keep;
}
async function postAnnouncement(){
 const t=document.getElementById('annText'),text=(t?.value||'').trim();
 if(!text)return alert('Please write the announcement first.');
 if(text.length>2000)return alert('Please keep it under 2000 characters.');
 try{await db.collection('announcements').add({text,by:S.user.uid,byName:S.profile?.name||S.user.email||'Instructor',at:ts(),pinned:false});t.value=''}catch(e){alert('Not posted: '+e.message)}
}
async function pinAnnouncement(id,pin){if(!S.admin)return;try{await db.collection('announcements').doc(id).update({pinned:pin})}catch(e){alert(e.message)}}
async function delAnnouncement(id){if(!confirm('Delete this announcement for everyone?'))return;try{await db.collection('announcements').doc(id).delete()}catch(e){alert('Not deleted: '+e.message)}}
