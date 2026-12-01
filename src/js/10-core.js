const APP_VERSION='38.0';
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const rng=n=>Array.from({length:n},(_,i)=>i+1),FV=()=>firebase.firestore.FieldValue.delete();
const DEF=[['att','Attendance','att',10],['pe1','Practical exam 1','in',10],['pe2','Practical exam 2','in',10],['ex1','Exam 1','in',10],['ex2','Exam 2','in',10],['ex3','Exam 3','in',10],['pf','Portfolio','in',10],['fin','Final grade','in',40]].map(([k,n,t,max])=>({k,n,t,max,mode:'ratio',pen:1}));
let S={tab:'att',lab:'',gl:'',aw:1,gfk:'',aq:'',gq:'',admin:false,cfg:null,labs:[],studs:[],user:null,profile:null,instructors:[]},db,auth,started=0,FO=null,unsubs=[],insUnsub=null,profileUnsub=null,signupBusy=false,loadedLabs=false,loadedStudents=false;


