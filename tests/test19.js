/* test19.js — Automatic Installment Calculation System (Admin & Teacher dashboards):
   staff enters fee + initial payment → remaining balance, monthly installment and a
   complete monthly schedule auto-generate; changing fee/initial/duration/first-due
   recalculates live; final installment absorbs rounding; schedule always totals exact. */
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
const rows = () => JSON.stringify(ev("planRowsState.map(r=>r.amount)"));
const rowsSum = () => ev("planRowsState.reduce((a,r)=>a+r.amount,0)");
const due = () => ev("planRowsState.map(r=>r.dueDate)");

setTimeout(() => {
  console.log('== SETUP: ₹1,499 course approved for fasil by rema ==');
  const fasilId = ev("users.find(u=>u.username==='fasil').id");
  login('rema','teach123');
  ev(`(function(){
    enrollRequests.push({id:'reqT19',studentId:'${fasilId}',studentName:'Fasil Muhammed',username:'fasil',courseId:'c1',courseTitle:byId('c1').title,amount:1499,status:'approved',requestedAt:Date.now()-10*86400000,decidedAt:Date.now()-9*86400000,decidedBy:'Rema Teacher',payRef:'RET19001',payStatus:'awaiting',paidAmount:0,paymentPlan:'full',installments:[],payments:[],accessBlocked:false});
    saveRequests();
  })()`);

  console.log('== 1. SPEC EXAMPLE (fee 1499 · initial 200 · 3 months) ==');
  ev("openPlanEditor('reqT19')");
  ok('fee auto-filled & editable (₹1,499)', $id('planFee').value==='1499' && $id('planFee').disabled===false);
  ok('calculator panel present with live readouts', !!$id('calcRemaining') && !!$id('calcMonthly') && !!$id('calcSchedule'));
  ev("$('planInit').value='200'"); ev("$('planCount').value='3'"); ev("$('planFirstDue').value='2026-12-31'"); ev("planEditorRecalc()");
  ok('Remaining Balance = ₹1,299 (auto)', $id('calcRemaining').textContent==='₹1,299');
  ok('Monthly Installment = ₹433 × 3 months (auto)', $id('calcMonthly').textContent==='₹433 × 3 months');
  ok('schedule auto-generated: 433 + 433 + 433', rows()==='[433,433,433]' && rowsSum()===1299);
  ok('schedule is monthly from first due (Dec 31 → Jan 31 → Feb 28)', JSON.stringify(due())===JSON.stringify(['2026-12-31','2027-01-31','2027-02-28']));
  ok('calculator shows exact split note', $id('calcNote').textContent.indexOf('split exactly')>-1 && $id('calcSchedule').textContent.indexOf('₹1,299')>-1 && $id('calcSchedule').textContent.indexOf('exact')>-1);
  ok('plan summary says ✅ balanced', $id('planSummary').innerHTML.indexOf('balanced')>-1);

  console.log('== 2. LIVE RECALC ON DURATION CHANGE ==');
  ev("$('planCount').value='6'"); ev("planEditorRecalc()");
  ok('6 months → 216×5 + 219, total exactly ₹1,299', rows()==='[216,216,216,216,216,219]' && rowsSum()===1299);
  ok('monthly readout ₹216 × 6 months', $id('calcMonthly').textContent==='₹216 × 6 months');
  ok('rounding note shows final ₹219', $id('calcNote').textContent.indexOf('₹219')>-1);
  ev("$('planCount').value='9'"); ev("planEditorRecalc()");
  ok('9 months → 144×8 + 147, total ₹1,299', rows()==='[144,144,144,144,144,144,144,144,147]' && rowsSum()===1299);
  ev("$('planCount').value='12'"); ev("planEditorRecalc()");
  ok('12 months → 108×11 + 111, total ₹1,299', rows()==='[108,108,108,108,108,108,108,108,108,108,108,111]' && rowsSum()===1299);
  ev("$('planCount').value='3'"); ev("planEditorRecalc()");
  ok('back to 3 months restores ₹433 × 3', rows()==='[433,433,433]');

  console.log('== 3. LIVE RECALC ON INITIAL PAYMENT CHANGE ==');
  ev("$('planInit').value='499'"); ev("planEditorRecalc()");
  ok('initial 499 → pool 1,000 → 333,333,334 (final rounded up)', rows()==='[333,333,334]' && rowsSum()===1000);
  ok('remaining readout ₹1,000', $id('calcRemaining').textContent==='₹1,000');
  ok('rounding note shows final ₹334', $id('calcNote').textContent.indexOf('₹334')>-1);
  ok('init 499 + rows 1,000 = fee 1,499 (balanced)', $id('planSummary').innerHTML.indexOf('balanced')>-1);
  ev("$('planInit').value='0'"); ev("planEditorRecalc()");
  ok('initial 0 → pool 1,499 → 499,499,501', rows()==='[499,499,501]' && rowsSum()===1499);
  ev("$('planInit').value='200'"); ev("planEditorRecalc()");
  ok('initial back to ₹200 restores 433×3', rows()==='[433,433,433]');

  console.log('== 4. MONTH-END CLAMPING ==');
  ok('addMonthsISO 2026-01-31 + 1mo → 2026-02-28', ev("addMonthsISO('2026-01-31',1)")==='2026-02-28');
  ok('addMonthsISO 2027-01-31 + 1mo → 2027-02-28', ev("addMonthsISO('2027-01-31',1)")==='2027-02-28');
  ok('addMonthsISO 2026-03-31 + 1mo → 2026-04-30', ev("addMonthsISO('2026-03-31',1)")==='2026-04-30');
  ok('addMonthsISO same day across year boundary', ev("addMonthsISO('2026-12-31',2)")==='2027-02-28');

  console.log('== 5. PRESET BUTTONS ==');
  ev("planEditorPreset(6)");
  ok('preset(6) → 216×5 + 219, total ₹1,299', $id('planCount').value==='6' && rowsSum()===1299);
  ev("planEditorPreset(12)");
  ok('preset(12) → 12 rows, total ₹1,299', ev("planRowsState.length")===12 && rowsSum()===1299);
  ev("planEditorPreset(3)");
  ok('preset(3) → 433×3', rows()==='[433,433,433]');

  console.log('== 6. APPLY → SCHEDULE SAVED (initial due today, installments monthly) ==');
  ev("$('planInit').value='200'"); ev("$('planCount').value='3'"); ev("$('planFirstDue').value='2026-12-31'"); ev("planEditorRecalc()");
  ev("planEditorApply()");
  const inst = ev("enrollRequests.find(r=>r.id==='reqT19').installments.map(i=>({a:i.amount,d:i.dueDate,init:!!i.isInit,st:i.status}))");
  ok('plan committed: initial row ₹200 (isInit)', inst.filter(i=>i.init).length===1 && inst.find(i=>i.init).a===200);
  ok('3 installment rows of ₹433, monthly due dates', JSON.stringify(inst.filter(i=>!i.init).map(i=>i.a))==='[433,433,433]' && JSON.stringify(inst.filter(i=>!i.init).map(i=>i.d))==='["2026-12-31","2027-01-31","2027-02-28"]');
  ok('installments + initial cover fee exactly (1,499)', inst.reduce((a,i)=>a+i.a,0)===1499);
  ok('nothing paid yet → Total Paid ₹0', ev("paymentSummary(enrollRequests.find(r=>r.id==='reqT19')).totalPaid")===0);

  console.log('== 7. CONFIRMED PAYMENT REDUCES AUTO-CALC POOL ==');
  const initId = ev("enrollRequests.find(r=>r.id==='reqT19').installments.find(i=>i.isInit).id");
  ev(`recordInstallmentPayment('reqT19','${initId}',200)`);
  ok('₹200 initial confirmed → Total Paid ₹200, Remaining ₹1,299', ev("(function(){const p=paymentSummary(enrollRequests.find(r=>r.id==='reqT19'));return p.totalPaid===200&&p.remaining===1299})()"));
  ev("openPlanEditor('reqT19')");
  ok('fee locked once payment recorded', $id('planFee').disabled===true);
  ok('editor shows duration = 3 scheduled rows', $id('planCount').value==='3');
  ev("$('planCount').value='6'"); ev("planEditorRecalc()");
  ok('after ₹200 paid, 6-month schedule totals ₹1,299 (not 1,499)', rowsSum()===1299 && rows()==='[216,216,216,216,216,219]');
  ev("planEditorApply()"); /* commits the 6-month schedule */
  ok('6-month schedule committed, total ₹1,299', ev("enrollRequests.find(r=>r.id==='reqT19').installments.filter(i=>!i.isInit).reduce((a,i)=>a+i.amount,0)")===1299);

  console.log('== 8. SPEC FULL FLOW → SETTLEMENT → DASHBOARDS IN SYNC ==');
  ev("enrollRequests.find(r=>r.id==='reqT19').installments.filter(i=>i.status!=='paid').forEach(i=>{})"); /* noop guard */
  const dueIds = ev("enrollRequests.find(r=>r.id==='reqT19').installments.filter(i=>!i.isInit).map(i=>i.id)");
  dueIds.forEach(id=>ev(`recordInstallmentPayment('reqT19','${id}',0)`.replace(',0)',')'))) ; /* full pay each */
  ok('all installments recorded → fee fully collected', ev("(function(){const p=paymentSummary(enrollRequests.find(r=>r.id==='reqT19'));return p.totalPaid===1499&&p.remaining===0&&p.overpaid===0})()"));
  logout(); login('fasil','student123'); ev("showView('my-payments')");
  let t = $id('myPayList').textContent;
  ok('student My Payments shows Total Paid ₹1,499 · Remaining ₹0 (in sync)', t.includes('Total Paid') && t.includes('₹1,499') && t.includes('₹0'));
  logout(); login('rema','teach123'); ev("showView('student-payments')");
  t = $id('pmList').textContent;
  ok('teacher payments view shows Total Paid ₹1,499 · Fee ₹1,499', t.includes('Total Paid') && t.includes('₹1,499'));
  logout(); login('admin','admin123'); ev("showView('student-payments')");
  t = $id('pmList').textContent;
  ok('admin payments view shows the same synced figures', t.includes('Total Paid') && t.includes('₹1,499') && t.includes('Remaining to Collect'));

  console.log('== 9. ZERO-POOL EDGE (initial covers everything) ==');
  logout(); login('rema','teach123');
  ev(`(function(){
    enrollRequests.push({id:'reqT19c',studentId:'${fasilId}',studentName:'Fasil Muhammed',username:'fasil',courseId:'c1',courseTitle:byId('c1').title,amount:1499,status:'approved',requestedAt:Date.now()-6*86400000,decidedAt:Date.now()-5*86400000,decidedBy:'Rema Teacher',payRef:'RET19002',payStatus:'awaiting',paidAmount:0,paymentPlan:'full',installments:[],payments:[],accessBlocked:false});
    saveRequests();
  })()`);
  ev("openPlanEditor('reqT19c')"); ev("$('planInit').value='1499'"); ev("planEditorRecalc()");
  ok('pool ₹0 → no installment rows, calculator shows nothing to schedule', ev("planRowsState.length")===0 && $id('calcRemaining').textContent==='₹0' && $id('calcNote').textContent.indexOf('nothing left')>-1);
  ev("planEditorApply()");
  ok('plan with only the initial ₹1,499 committed', ev("enrollRequests.find(r=>r.id==='reqT19c').installments.length")===1 && ev("enrollRequests.find(r=>r.id==='reqT19c').installments[0].isInit"));

  const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
  console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
  if(realErrors.length) console.log('Unhandled errors:', realErrors);
  process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
}, 600);
