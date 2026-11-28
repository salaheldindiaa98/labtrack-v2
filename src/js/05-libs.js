/* Heavy helper libraries load only when needed, so the first screen opens faster.
   Excel + ZIP tools preload quietly a few seconds after start; QR tools and the two
   Excel templates load on first use. Everything here is cached by the service worker. */
const FBC_KEY='labtrack-v2-firebase-config';
const LIB_URLS={
 xlsx:'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
 jszip:'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
 qrscan:'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js',
 qr:'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js',
 tplExam:'./templates/exam-attendance.js?v=__BUILD__',
 tplOfficial:'./templates/official-grades.js?v=__BUILD__'};
const LIB_GLOBAL={xlsx:'XLSX',jszip:'JSZip',qrscan:'Html5Qrcode',qr:'QRCode',tplExam:'EXAM_ATTENDANCE_TEMPLATE_B64',tplOfficial:'OFFICIAL_GRADE_TEMPLATE_B64'};
const libPromises={};
function loadLib(name){
 if(window[LIB_GLOBAL[name]])return Promise.resolve();
 return libPromises[name]||(libPromises[name]=new Promise((ok,bad)=>{
  const s=document.createElement('script');s.src=LIB_URLS[name];s.onload=()=>ok();
  s.onerror=()=>{delete libPromises[name];s.remove();bad(new Error('Could not load "'+name+'". Check your internet connection and try again.'))};
  document.head.appendChild(s)}))}
async function ensureLib(...names){await Promise.all(names.map(loadLib))}
function libsReady(...names){
 const missing=names.filter(n=>!window[LIB_GLOBAL[n]]);if(!missing.length)return true;
 missing.forEach(n=>loadLib(n).catch(()=>{}));
 alert('The Excel tools are still loading. Please try again in a few seconds.');return false}
window.addEventListener('load',()=>setTimeout(()=>['xlsx','jszip'].forEach(n=>loadLib(n).catch(()=>{})),4000));
