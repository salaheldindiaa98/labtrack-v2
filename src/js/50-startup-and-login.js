/* ---------- start-up, setup, account access ---------- */
const CFG=window.LABTRACK_FIREBASE_CONFIG||{};
const SEC_RULES=`rules_version = '2';
service cloud.firestore {
 match /databases/{database}/documents {
  function signedIn() { return request.auth != null; }
  function admin() {
   return signedIn()
    && exists(/databases/$(database)/documents/cfg/main)
    && request.auth.uid in get(/databases/$(database)/documents/cfg/main).data.admins;
  }
  function approved() {
   return signedIn()
    && exists(/databases/$(database)/documents/instructors/$(request.auth.uid))
    && get(/databases/$(database)/documents/instructors/$(request.auth.uid)).data.approved == true
    && get(/databases/$(database)/documents/instructors/$(request.auth.uid)).data.status == 'approved';
  }

  match /instructors/{uid} {
   allow get: if signedIn() && (request.auth.uid == uid || admin());
   allow list: if admin();
   allow create: if admin() || (signedIn() && request.auth.uid == uid
    && request.resource.data.approved == false
    && request.resource.data.status == 'pending'
    && request.resource.data.role == 'instructor'
    && request.resource.data.email == request.auth.token.email);
   allow update, delete: if admin();
  }

  match /cfg/main {
   allow get: if signedIn() && (!exists(/databases/$(database)/documents/cfg/main) || approved() || admin());
   allow create: if signedIn() && !exists(/databases/$(database)/documents/cfg/main)
    && request.resource.data.admins.size() == 1
    && request.resource.data.admins[0] == request.auth.uid;
   allow update: if admin() || (approved()
    && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['altLabLimit','absenceWarn','attendanceWeek'])
    && (!('attendanceWeek' in request.resource.data) || (
     request.resource.data.attendanceWeek.keys().hasOnly(['week','checkedOn','revision'])
     && request.resource.data.attendanceWeek.week is int
     && request.resource.data.attendanceWeek.week >= 1
     && request.resource.data.attendanceWeek.week <= resource.data.weeks
     && request.resource.data.attendanceWeek.checkedOn is string
    )));
  }
  // Personal selections are private to each instructor, never the shared week.
  match /weekSessions/{uid} {
   allow read, write: if signedIn() && request.auth.uid == uid && (approved() || admin());
  }
  match /cfg/template {
   allow read: if approved() || admin();
   allow write: if admin();
  }
  // Compact directory: instructors may edit shards when adding/moving students.
  // Only admins can initialize or rebuild the directory metadata.
  match /studentDirectory/{id} {
   allow read: if approved() || admin();
   allow write: if admin() || (approved() && id != 'meta');
  }
  // v37: tracking columns and group sets. Everyone approved reads; only admin changes.
  match /cfg/extras {
   allow read: if approved() || admin();
   allow write: if admin();
  }
  // v37: announcements. Any approved instructor posts; admin pins; author or admin deletes.
  match /announcements/{id} {
   allow read: if approved() || admin();
   allow create: if (approved() || admin()) && request.resource.data.by == request.auth.uid
    && request.resource.data.text is string && request.resource.data.text.size() > 0 && request.resource.data.text.size() <= 2000;
   allow update: if admin();
   allow delete: if admin() || (approved() && resource.data.by == request.auth.uid);
  }
  match /labs/{id} { allow read, write: if approved() || admin(); }
  match /students/{id} { allow read, write: if approved() || admin(); }
 }
}`;
const defaultCfg=uid=>({weeks:12,locked:{},gradeLocks:{},weekLocks:{},attControl:{},items:DEF,admins:[uid],altLabLimit:2,absenceWarn:3});
const ts=()=>firebase.firestore.FieldValue.serverTimestamp();
let extrasStarted=false;
function stopLive(){extrasStarted=false;S.extras=null;ANN.items=[];stopDirectory();resetStudentListeners();clearTimeout(WQ.timer);clearTimeout(WQ.retryTimer);WQ.pending.clear();WQ.flight=null;WQ.state='idle';unsubs.splice(0).forEach(u=>{try{u()}catch(_){}});if(insUnsub){try{insUnsub()}catch(_){ }insUnsub=null}started=0;weekSessionError='';weekAdvanceError='';if(weekSessionUnsub){try{weekSessionUnsub()}catch(_){}weekSessionUnsub=null}weekSessionLoaded=false;weekSession=null;weekCycle='';weekManual=false;loadedLabs=false;loadedStudents=false;gradeCalcCache.clear();S.cfg=null;S.labs=[];S.studs=[];S.instructors=[]}
function stopProfileWatch(){if(profileUnsub){try{profileUnsub()}catch(_){ }profileUnsub=null}}
async function boot(){if(GR_DEMO){setTimeout(demoBoot,0);return;}const c=localStorage.getItem(FBC_KEY)||(CFG.apiKey&&CFG.projectId?JSON.stringify(CFG):'');
  if(!c)return setup('No Firebase project is set yet. Paste the config of your TEST Firebase project below (or edit config.js).');
  try{firebase.initializeApp(JSON.parse(c));auth=firebase.auth();db=firebase.firestore()}catch(e){return setup('Config problem: '+e.message)}
  if(localStorage.getItem('labtrack-clear-cache')==='1'){try{await db.clearPersistence()}catch(e){console.warn('Could not clear stored offline cache',e)}localStorage.removeItem('labtrack-clear-cache')}
  if(localStorage.getItem('labtrack-device-cache')==='1'){try{await db.enablePersistence({synchronizeTabs:true})}catch(e){cacheWarning='Offline cache unavailable on this device: '+e.message;console.warn(cacheWarning)}}
  auth.onAuthStateChanged(async u=>{S.user=u||null;if(signupBusy)return;if(!u){stopLive();stopProfileWatch();S.profile=null;return login()}await gateUser(u)})}
function setup(err=''){$('#app').innerHTML=`<main><div class=card><h2>LabTrack setup</h2>
<p class=m>1. In Firebase create a Web app and copy its firebaseConfig.<br>2. Authentication → Sign-in method: enable <b>Email/Password</b>. You do not need to add instructors under Firebase Users.<br>3. Firestore Database → Rules: paste the secure rules below and Publish. The first LabTrack account created in a new database becomes the admin; later accounts wait for admin approval.</p>
<pre class=rulesbox>${esc(SEC_RULES)}</pre><button class=g onclick=copyRules()>Copy security rules</button>
<label>Paste your firebaseConfig here<textarea id=cfgt rows=7 style="width:100%"></textarea></label>
<p class=e>${esc(err)}</p><button onclick=saveCfg()>Save and continue</button></div></main>`}
function saveCfg(){const o={};for(const m of $('#cfgt').value.matchAll(/(\w+)\s*:\s*["']([^"']+)["']/g))o[m[1]]=m[2];
 if(!o.apiKey||!o.projectId)return setup('apiKey or projectId not found. Paste the whole config.');localStorage.setItem(FBC_KEY,JSON.stringify(o));location.reload()}
async function copyRules(){try{await navigator.clipboard.writeText(SEC_RULES);alert('Security rules copied. Paste them in Firebase → Firestore Database → Rules and press Publish.')}catch(_){alert('Copy failed. Select the rules text and copy it manually.')}}
function login(err='',mode='signin',note=''){$('#app').innerHTML=`<div class=authwrap><div class="card authcard"><div class=authbrand><h1>LabTrack</h1><p>Instructor access · v${APP_VERSION}</p></div>
<div class=authseg><button class="${mode==='signin'?'on':''}" onclick="login('','signin')">Sign in</button><button class="${mode==='signup'?'on':''}" onclick="login('','signup')">Create account</button></div>
${mode==='signup'?`<label>Full name<input id=nm autocomplete=name placeholder="Instructor name"></label><label>Email<input id=em type=email autocomplete=email></label><label>Password<input id=pw type=password autocomplete=new-password minlength=6></label><label>Confirm password<input id=pw2 type=password autocomplete=new-password minlength=6></label><button class=wide onclick=signUp()>Create LabTrack account</button><p class=m>Your account will remain pending until a LabTrack admin approves it.</p>`:mode==='forgot'?`<h3>Reset password</h3><label>Email<input id=em type=email autocomplete=email></label><button class=wide onclick=sendReset()>Send reset email</button><button class="authlink wide" onclick="login('','signin')">Back to sign in</button>`:`<label>Email<input id=em type=email autocomplete=email></label><label>Password<input id=pw type=password autocomplete=current-password onkeydown="if(event.key==='Enter')signIn()"></label><button class=wide onclick=signIn()>Sign in</button><button class="authlink wide" onclick="login('','forgot')">Forgot password?</button>`}
${note?`<p class=m>${esc(note)}</p>`:''}${err?`<p class=e>${esc(err)}</p>`:''}<div style="margin-top:14px;text-align:center"><button class=g onclick="localStorage.removeItem(FBC_KEY);location.reload()">Change Firebase setup</button></div></div></div>`}
function friendlyAuth(e){const c=e?.code||'',m={
 'auth/email-already-in-use':'An account already exists with this email. Use Sign in instead.',
 'auth/invalid-email':'Enter a valid email address.','auth/weak-password':'Use a password of at least 6 characters.',
 'auth/invalid-credential':'Incorrect email or password.','auth/user-not-found':'Incorrect email or password.',
 'auth/wrong-password':'Incorrect email or password.','auth/too-many-requests':'Too many attempts. Please wait and try again.'};return m[c]||e?.message||'Something went wrong.'}
function signIn(){const em=$('#em')?.value.trim(),pw=$('#pw')?.value||'';if(!em||!pw)return login('Enter your email and password.','signin');auth.signInWithEmailAndPassword(em,pw).catch(e=>login(friendlyAuth(e),'signin'))}
async function signUp(){const name=$('#nm')?.value.trim(),email=$('#em')?.value.trim().toLowerCase(),pw=$('#pw')?.value||'',pw2=$('#pw2')?.value||'';
 if(name.length<2)return login('Enter your full name.','signup');if(!email)return login('Enter your email address.','signup');if(pw.length<6)return login('Password must be at least 6 characters.','signup');if(pw!==pw2)return login('The two passwords do not match.','signup');
 signupBusy=true;let cred=null;try{cred=await auth.createUserWithEmailAndPassword(email,pw);try{await cred.user.updateProfile({displayName:name})}catch(_){}
  const p={name,email,role:'instructor',approved:false,status:'pending',createdAt:ts()};await db.collection('instructors').doc(cred.user.uid).set(p);signupBusy=false;S.user=cred.user;await gateUser(cred.user)
 }catch(e){signupBusy=false;if(cred){try{await auth.signOut()}catch(_){}}login(friendlyAuth(e),'signup')}}
async function sendReset(){const email=$('#em')?.value.trim();if(!email)return login('Enter your email address.','forgot');try{await auth.sendPasswordResetEmail(email);login('','signin','Password reset email sent.')}catch(e){login(friendlyAuth(e),'forgot')}}
function loadingAccount(){$('#app').innerHTML=`<div class=authwrap><div class="card authcard accountstate"><div class=ico>⋯</div><h2>Checking your LabTrack account</h2><p class=m>Please wait.</p></div></div>`}
function pendingScreen(){stopLive();const p=S.profile||{};$('#app').innerHTML=`<div class=authwrap><div class="card authcard accountstate"><div class=ico>⏳</div><h2>Awaiting approval</h2><p><b>${esc(p.name||S.user?.displayName||'Instructor')}</b></p><p class=m>${esc(p.email||S.user?.email||'')}</p><p>Your LabTrack account was created successfully. An administrator must approve it before you can access student data.</p><div class=row style="justify-content:center"><button onclick=refreshAccess()>Check again</button><button class=g onclick="auth.signOut()">Sign out</button></div></div></div>`}
function rejectedScreen(){stopLive();const p=S.profile||{};$('#app').innerHTML=`<div class=authwrap><div class="card authcard accountstate"><div class=ico>⛔</div><h2>Account not approved</h2><p><b>${esc(p.name||S.user?.displayName||'Instructor')}</b></p><p class=m>${esc(p.email||S.user?.email||'')}</p><p>This LabTrack account is currently rejected. Contact the LabTrack administrator if access should be restored.</p><button class=g onclick="auth.signOut()">Sign out</button></div></div>`}
async function refreshAccess(){if(S.user)await gateUser(S.user)}
async function gateUser(u){loadingAccount();const ref=db.collection('instructors').doc(u.uid);try{
 let d=await ref.get(),p=d.exists?d.data():null;
 if(!p){let cfg=null;try{cfg=await db.doc('cfg/main').get()}catch(_){}
  const legacyAdmin=cfg?.exists&&(cfg.data().admins||[]).includes(u.uid);
  p={name:u.displayName||u.email?.split('@')[0]||'Instructor',email:u.email||'',role:legacyAdmin?'admin':'instructor',approved:!!legacyAdmin,status:legacyAdmin?'approved':'pending',createdAt:ts()};await ref.set(p,{merge:true});d=await ref.get();p=d.data()
 }
 // Brand-new database only: the first LabTrack registrant becomes administrator.
 if(!p.approved&&p.status!=='rejected')try{const c=await db.doc('cfg/main').get();if(!c.exists){await db.doc('cfg/main').set(defaultCfg(u.uid));await ref.set({approved:true,status:'approved',role:'admin',approvedAt:ts(),approvedBy:u.uid},{merge:true});d=await ref.get();p=d.data()}}catch(_){}
 S.profile={id:u.uid,...p};watchOwnProfile(ref);
 if(S.profile.approved===true&&S.profile.status==='approved')return start();
 return S.profile.status==='rejected'?rejectedScreen():pendingScreen()
 }catch(e){console.error(e);$('#app').innerHTML=`<div class=authwrap><div class="card authcard accountstate"><div class=ico>⚠</div><h2>Account check failed</h2><p class=e>${esc(friendlyAuth(e))}</p><p class=m>If you just upgraded LabTrack, publish the current Firestore security rules from the admin Settings page.</p><button class=g onclick="auth.signOut()">Sign out</button></div></div>`}}
function watchOwnProfile(ref){stopProfileWatch();profileUnsub=ref.onSnapshot(d=>{if(!d.exists)return;const p={id:d.id,...d.data()},wasApproved=S.profile?.approved===true;S.profile=p;if(p.approved!==true||p.status!=='approved'){if(started)stopLive();return p.status==='rejected'?rejectedScreen():pendingScreen()}if(!started)start();else if(!wasApproved)render()},()=>{})}
/* v44: the admin keeps the instructor list live on every tab, because the Access tab and
   the lock notices on Attendance and Grades name the people a lock is open to. Other
   instructors never read it (the database rules only allow the admin to list it). */
function watchInstructors(){if(GR_DEMO)return;
 if(S.admin&&!insUnsub){insUnsub=db.collection('instructors').onSnapshot(q=>{S.instructors=q.docs.map(d=>({id:d.id,...d.data()}));if(['ins','access','att','gr'].includes(S.tab))render()},e=>console.error(e))}
 else if(!S.admin&&insUnsub){try{insUnsub()}catch(_){}insUnsub=null;S.instructors=[];if(S.tab==='ins'||S.tab==='access')S.tab='att'}
}
function start(){if(started)return;started=1;watchWeekSession();watchDirectory();
 unsubs.push(db.doc('cfg/main').onSnapshot(d=>{if(!d.exists)return d.ref.set(defaultCfg(S.user.uid));S.cfg=d.data();S.admin=(S.cfg.admins||[]).includes(S.user.uid);
  /* v36: self-repair. A settings document made by an older version may lack basic fields
     (weeks, items...). Use safe defaults at once so no screen crashes, and save them if admin. */
  const p={};if(!(+S.cfg.weeks>0))p.weeks=12;if(!Array.isArray(S.cfg.items)||!S.cfg.items.length)p.items=DEF.map(x=>({...x}));
  if(!S.cfg.locked||typeof S.cfg.locked!=='object'||Array.isArray(S.cfg.locked))p.locked={};
  if(!S.cfg.gradeLocks||typeof S.cfg.gradeLocks!=='object'||Array.isArray(S.cfg.gradeLocks))p.gradeLocks={};
  if(!S.cfg.weekLocks||typeof S.cfg.weekLocks!=='object'||Array.isArray(S.cfg.weekLocks))p.weekLocks={};
  if(!S.cfg.attControl||typeof S.cfg.attControl!=='object'||Array.isArray(S.cfg.attControl))p.attControl={};
  if(S.cfg.altLabLimit==null)p.altLabLimit=2;if(S.cfg.absenceWarn==null)p.absenceWarn=3;
  if(Object.keys(p).length){Object.assign(S.cfg,p);if(S.admin)d.ref.set(p,{merge:true}).catch(e=>console.warn('Could not save default settings',e))}
  if(!extrasStarted){extrasStarted=true;unsubs.push(db.doc('cfg/extras').onSnapshot(x=>{S.extras=x.exists?x.data():{};if(S.tab==='track'||S.tab==='set')renderSoon()},e=>console.warn('extras',e.message)));watchAnnouncements()}
  gradeConfigCheck();migrateGradeLocks();applyWeekPreferences();watchInstructors();watchStudentsForView();if(directoryStatus==='missing'&&S.admin&&!directoryBootAttempted){directoryBootAttempted=true;setTimeout(()=>buildStudentDirectory(true),250)}render();checkFridayAdvance()},e=>{console.error(e);alert(e.message)}));
 unsubs.push(db.collection('labs').onSnapshot(q=>{S.labs=q.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>String(a.name).localeCompare(String(b.name),undefined,{numeric:true}));loadedLabs=true;if(!S.labs.find(l=>l.id===S.lab)){S.lab=S.labs[0]?.id||''}watchStudentsForView();render()}));
 watchStudentsForView()}

