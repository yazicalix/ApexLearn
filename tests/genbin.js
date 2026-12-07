const fs = require('fs');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync('/home/user/lms-web-app/index.html','utf8');
const dom = new JSDOM(html, { url:'http://localhost/', runScripts:'dangerously', pretendToBeVisual:true });
const { window } = dom; const { document } = window;
const ev = s => window.eval(s);
function login(u,p){ document.getElementById('loginId').value=u; document.getElementById('loginPass').value=p; ev("handleLogin({preventDefault(){}})"); }
setTimeout(() => {
  login('fasil','student123'); ev("enrollCourse('c1')"); ev("doLogout()");
  login('rema','teach123');
  ev(`(function(){
    const fasilId=users.find(u=>u.username==='fasil').id;
    enrollRequests.push({id:'reqVB1',studentId:fasilId,studentName:'Fasil Muhammed',username:'fasil',courseId:'c1',courseTitle:byId('c1').title,amount:30000,status:'approved',requestedAt:Date.now()-60*86400000,decidedAt:Date.now()-55*86400000,decidedBy:'Rema Teacher',payRef:'REPVB001',payStatus:'awaiting',paidAmount:0,paymentPlan:'installments',installments:[],payments:[],accessBlocked:false});
    saveRequests();
  })()`);
  const plan = {fee:30000, initAmount:10000, rows:[{amount:10000,dueDate:ev("addDaysISO(todayISO(),20)")},{amount:10000,dueDate:ev("addDaysISO(todayISO(),50)")}]};
  ev(`configureInstallmentPlan('reqVB1',${JSON.stringify(plan)})`);
  const initId = ev("enrollRequests.find(r=>r.id==='reqVB1').installments.find(i=>i.isInit).id");
  ev(`recordInstallmentPayment('reqVB1','${initId}',10000)`);
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqVB1');r.payments[0].date=new Date(2026,11,10,12,0,0).getTime();saveRequests();})()`);
  ev("showView('reports')");
  ev("window.__cap=[];triggerDownload=function(bytes,filename,mime){window.__cap.push({bytes:Array.from(bytes),f:filename,m:mime});return true}");
  /* one rich multi-section XLSX (individual dossier) + its PDF */
  ev("repSetType('individual-student')"); ev("repDoExport('xlsx')"); ev("repDoExport('pdf')");
  /* financial report (two tables) */
  ev("repSetType('monthly-financial')"); ev("repDoExport('xlsx')"); ev("repDoExport('pdf')");
  const cap = ev("window.__cap");
  cap.forEach(x => {
    const buf = Buffer.from(x.bytes);
    const out = '/tmp/' + x.f;
    fs.writeFileSync(out, buf);
    console.log('written', out, buf.length, 'bytes', x.m);
  });
  process.exit(0);
}, 700);
