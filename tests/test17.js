const fs = require('fs');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync('/home/user/lms-web-app/index.html','utf8');
const errors = [];
const dom = new JSDOM(html, { url:'http://localhost/', runScripts:'dangerously', pretendToBeVisual:true });
const { window } = dom; const { document } = window;
window.addEventListener('error', e => errors.push(e.message));
const ev = s => window.eval(s);
let pass=0, fail=0;
const ok = (name, cond) => { if(cond){pass++; console.log('  PASS', name)} else {fail++; console.log('  FAIL', name)} };
function login(u,p){ document.getElementById('loginId').value=u; document.getElementById('loginPass').value=p; ev("handleLogin({preventDefault(){}})"); }
function logout(){ ev('doLogout()'); }
const $id = id => document.getElementById(id);
const committed = id => ev(`enrollRequests.find(r=>r.id==='${id}').installments.reduce((a,i)=>a+Math.max(0,Number(i.amount||0)-Number(i.paidAmount||0)),0)`);

setTimeout(() => {
  console.log('== SETUP: fasil enrolls c1; rema approves ₹30,000 (initial ₹10,000 + 2×₹10,000) ==');
  login('fasil','student123'); ev("enrollCourse('c1')"); logout();
  login('rema','teach123');
  ev(`(function(){
    const fasilId=users.find(u=>u.username==='fasil').id;
    enrollRequests.push({id:'reqT171',studentId:fasilId,studentName:'Fasil Muhammed',username:'fasil',courseId:'c1',courseTitle:byId('c1').title,amount:30000,status:'approved',requestedAt:Date.now()-60*86400000,decidedAt:Date.now()-55*86400000,decidedBy:'Rema Teacher',payRef:'RET17001',payStatus:'awaiting',paidAmount:0,paymentPlan:'installments',installments:[],payments:[],accessBlocked:false});
    saveRequests();
  })()`);
  ev(`configureInstallmentPlan('reqT171',{fee:30000,initAmount:10000,rows:[{amount:10000,dueDate:addDaysISO(todayISO(),20)},{amount:10000,dueDate:addDaysISO(todayISO(),50)}]})`);
  const initId = ev("enrollRequests.find(r=>r.id==='reqT171').installments.find(i=>i.isInit).id");
  ev(`recordInstallmentPayment('reqT171','${initId}',5000)`); /* PARTIAL initial: 5,000 of 10,000 */

  console.log('== 1. LOCKED MATH (partial initial row) ==');
  ok('partial initial keeps status partial, paid 5,000 of 10,000', ev(`(function(){const i=enrollRequests.find(r=>r.id==='reqT171').installments.find(x=>x.isInit);return i.status==='partial'&&i.paidAmount===5000})()`));
  ok('remainingOf (true balance) = 25,000', ev("remainingOf(enrollRequests.find(r=>r.id==='reqT171'))")===25000);
  ok('keptPartialUnpaid = 5,000', ev("keptPartialUnpaid(enrollRequests.find(r=>r.id==='reqT171'))")===5000);
  ok('planDebtOf = 20,000 (balance minus locked)', ev("planDebtOf(enrollRequests.find(r=>r.id==='reqT171'))")===20000);

  console.log('== 2. EDITOR SUBTITLE & SUMMARY ==');
  ev("openPlanEditor('reqT171')");
  ok('subtitle shows locked ₹5,000 + ₹20,000 to cover', /locked in part-paid/.test($id('planEditorSub').innerHTML) && /20,000/.test($id('planEditorSub').innerHTML));
  ok('initial field is 0 (paid initial is locked)', $id('planInit').value==='0');
  ev("$('planCount').value='2'"); ev("planEditorAutoSplit()");
  ok('auto-split rows total 20,000 (10,000 + 10,000)', JSON.stringify(ev("planRowsState.map(r=>r.amount)"))==='[10000,10000]');
  ok('summary: plan must total 20,000 · balanced', /must total <b>₹20,000<\/b>/.test($id('planSummary').innerHTML) && /balanced/.test($id('planSummary').innerHTML));
  ok('locked partial row still rendered with paid/left split', /part paid/.test($id('planRows').innerHTML) && /5,000 left/.test($id('planRows').innerHTML));

  console.log('== 3. APPLY — no more double-counting ==');
  ev("planEditorApply()");
  ok('committed across ALL rows = remainingOf (25,000)', committed('reqT171')===25000);
  ok('locked partial row preserved unpaid 5,000', ev(`(function(){const i=enrollRequests.find(r=>r.id==='reqT171').installments.find(x=>x.isInit);return i.status==='partial'&&Math.max(0,i.amount-i.paidAmount)===5000})()`));
  ok('new rows scheduled 10,000 + 10,000', JSON.stringify(ev(`enrollRequests.find(r=>r.id==='reqT171').installments.filter(i=>!i.isInit).map(i=>i.amount)`))==='[10000,10000]');

  console.log('== 4. VALIDATION — old (wrong) plan rejected, correct one accepted ==');
  ev(`configureInstallmentPlan('reqT171',{fee:30000,initAmount:0,rows:[{amount:12500,dueDate:'2027-01-05'},{amount:12500,dueDate:'2027-02-04'}]})`);
  ok('plan totalling 25,000 (old bug) is REJECTED', !ev(`(function(){const i=enrollRequests.find(r=>r.id==='reqT171').installments.filter(x=>!x.isInit);return i.length===2&&i[0].amount===12500})()`));
  const okPlan = ev(`configureInstallmentPlan('reqT171',{fee:30000,initAmount:0,rows:[{amount:12000,dueDate:'2027-01-05'},{amount:8000,dueDate:'2027-02-04'}]})`);
  ok('correct 12,000 + 8,000 plan accepted', okPlan===true && committed('reqT171')===25000);

  console.log('== 5. FULLY-PAID ROWS ARE NOT "locked" (deducted from paid already) ==');
  ev(`(function(){
    const fasilId=users.find(u=>u.username==='fasil').id;
    enrollRequests.push({id:'reqT172',studentId:fasilId,studentName:'Fasil Muhammed',username:'fasil',courseId:'c1',courseTitle:byId('c1').title,amount:12000,status:'approved',requestedAt:Date.now()-40*86400000,decidedAt:Date.now()-38*86400000,decidedBy:'Rema Teacher',payRef:'RET17002',payStatus:'awaiting',paidAmount:0,paymentPlan:'full',installments:[],payments:[],accessBlocked:false});
    saveRequests();
  })()`);
  ev(`configureInstallmentPlan('reqT172',{fee:12000,initAmount:4000,rows:[{amount:8000,dueDate:addDaysISO(todayISO(),30)}]})`);
  const init2 = ev("enrollRequests.find(r=>r.id==='reqT172').installments.find(i=>i.isInit).id");
  ev(`recordInstallmentPayment('reqT172','${init2}',4000)`); /* full initial payment */
  ok('fully paid initial → locked = 0', ev("keptPartialUnpaid(enrollRequests.find(r=>r.id==='reqT172'))")===0);
  ok('planDebtOf = full remainder 8,000', ev("planDebtOf(enrollRequests.find(r=>r.id==='reqT172'))")===8000);
  ev("openPlanEditor('reqT172')"); ev("$('planCount').value='2'"); ev("planEditorAutoSplit()");
  ok('auto-split covers 8,000 → 4,000 + 4,000', JSON.stringify(ev("planRowsState.map(r=>r.amount)"))==='[4000,4000]');
  ev("planEditorApply()");
  ok('committed = 8,000 = remainingOf', committed('reqT172')===8000);

  console.log('== 6. LEGACY setInstallmentPlan respects locked rows ==');
  const lockedRes = ev(`setInstallmentPlan('reqT171',2,addDaysISO(todayISO(),10),30)`);
  ok('legacy setPlan applies with correct debt', lockedRes===true && committed('reqT171')===25000);

  console.log('== 7. AUTO-SPLIT WITH INITIAL ON FRESH PLAN (no partials) ==');
  ev("openPlanEditor('reqT172')");
  ev("$('planInit').value='0'"); ev("$('planCount').value='2'"); ev("planEditorAutoSplit()");
  ok('fresh auto-split: 8,000 → 4,000 + 4,000', JSON.stringify(ev("planRowsState.map(r=>r.amount)"))==='[4000,4000]');
  ev("planEditorRemoveRow(1)");
  ok('remove row works', ev("planRowsState.length")===1);
  ev("planEditorAddRow()");
  ok('add row suggests remaining debt (4,000)', ev("planRowsState.length")===2 && ev("planRowsState[1].amount")===4000);

  console.log('== 8. PRESET BUTTONS ==');
  ev("openPlanEditor('reqT172')"); ev("$('planInit').value='0'"); ev("planEditorPreset(2)");
  ok('preset(2) splits debt 8,000 into 2 rows', ev("planRowsState.length")===2 && ev("planRowsState.reduce((a,r)=>a+r.amount,0)")===8000);

  console.log('== 9. EDGE: EVERYTHING REMAINING IS LOCKED ==');
  ev(`(function(){
    const fasilId=users.find(u=>u.username==='fasil').id;
    enrollRequests.push({id:'reqT173',studentId:fasilId,studentName:'Fasil Muhammed',username:'fasil',courseId:'c1',courseTitle:byId('c1').title,amount:5000,status:'approved',requestedAt:Date.now()-30*86400000,decidedAt:Date.now()-28*86400000,decidedBy:'Rema Teacher',payRef:'RET17003',payStatus:'awaiting',paidAmount:0,paymentPlan:'installments',installments:[{id:'i170a',amount:5000,dueDate:addDaysISO(todayISO(),10),status:'due',paidAmount:0,paidAt:null,isInit:true}],payments:[],accessBlocked:false});
    saveRequests();
  })()`);
  ev(`recordInstallmentPayment('reqT173','i170a',2000)`); /* 2,000 of 5,000 initial paid — locked 3,000 */
  ok('locked = 3,000 (initial part-paid)', ev("keptPartialUnpaid(enrollRequests.find(r=>r.id==='reqT173'))")===3000);
  ok('legacy setPlan refused: all debt locked', ev(`setInstallmentPlan('reqT173',2,addDaysISO(todayISO(),10),30)`)===false);

  const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
  console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
  if(realErrors.length) console.log('Unhandled errors:', realErrors);
  process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
}, 700);
