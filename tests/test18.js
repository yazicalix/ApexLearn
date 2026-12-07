/* test18.js — Payment calculation fix (spec):
   Fee ₹1,499, initial payment ₹200 ⇒ Initial ₹200, Installments ₹0, Total Paid ₹200,
   Remaining to Collect ₹1,299, Overpaid ₹0 — identical on Admin / Teacher / Student surfaces.
   Only staff-confirmed (verified !== false) payments count toward Total Paid. */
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

setTimeout(() => {
  console.log('== SETUP: fasil enrolled in ₹1,499 course; rema approves; initial ₹200 confirmed ==');
  const fasilId = ev("users.find(u=>u.username==='fasil').id");
  login('rema','teach123');
  ev(`(function(){
    enrollRequests.push({id:'reqT18',studentId:'${fasilId}',studentName:'Fasil Muhammed',username:'fasil',courseId:'c1',courseTitle:byId('c1').title,amount:1499,status:'approved',requestedAt:Date.now()-10*86400000,decidedAt:Date.now()-9*86400000,decidedBy:'Rema Teacher',payRef:'RET18001',payStatus:'awaiting',paidAmount:0,paymentPlan:'installments',installments:[],payments:[],accessBlocked:false});
    saveRequests();
  })()`);
  ev(`configureInstallmentPlan('reqT18',{fee:1499,initAmount:200,rows:[{amount:1299,dueDate:addDaysISO(todayISO(),30)}]})`);
  const initId = ev("enrollRequests.find(r=>r.id==='reqT18').installments.find(i=>i.isInit).id");
  ev(`recordInstallmentPayment('reqT18','${initId}',200)`); /* staff confirms the ₹200 initial payment */

  console.log('== 1. SPEC MATH (fee 1499 · initial 200) ==');
  ok('Total Course Fee = ₹1,499', ev("paymentSummary(enrollRequests.find(r=>r.id==='reqT18')).fee")===1499);
  ok('Initial Payment = ₹200', ev("paymentSummary(enrollRequests.find(r=>r.id==='reqT18')).initial")===200);
  ok('Installment Payments = ₹0', ev("paymentSummary(enrollRequests.find(r=>r.id==='reqT18')).installment")===0);
  ok('Total Paid = ₹200', ev("paymentSummary(enrollRequests.find(r=>r.id==='reqT18')).totalPaid")===200);
  ok('Remaining to Collect = ₹1,299', ev("paymentSummary(enrollRequests.find(r=>r.id==='reqT18')).remaining")===1299);
  ok('Overpaid Amount = ₹0', ev("paymentSummary(enrollRequests.find(r=>r.id==='reqT18')).overpaid")===0);
  ok('paidOf = 200 / remainingOf = 1299 (helpers share the math)', ev("paidOf(enrollRequests.find(r=>r.id==='reqT18'))")===200 && ev("remainingOf(enrollRequests.find(r=>r.id==='reqT18'))")===1299);
  ok('initialPaidOf = 200, installmentPaidOf = 0, overpaidOf = 0', ev("initialPaidOf(enrollRequests.find(r=>r.id==='reqT18'))")===200 && ev("installmentPaidOf(enrollRequests.find(r=>r.id==='reqT18'))")===0 && ev("overpaidOf(enrollRequests.find(r=>r.id==='reqT18'))")===0);
  ok('Total Paid = Initial + Installments (no double count)', ev("(function(){const p=paymentSummary(enrollRequests.find(r=>r.id==='reqT18'));return p.totalPaid===p.initial+p.installment})()"));
  ok('initial payment counted exactly once', ev("enrollRequests.find(r=>r.id==='reqT18').payments.length")===1);
  ok('paymentStatusText = Partially Paid (not Fully Paid)', ev("paymentStatusText(enrollRequests.find(r=>r.id==='reqT18'))").indexOf('Partially Paid')>-1);
  ok('fee locked once payment recorded (1499)', ev("configureInstallmentPlan('reqT18',{fee:999,initAmount:0,rows:[{amount:799,dueDate:addDaysISO(todayISO(),30)}]})")===false);

  console.log('== 2. STUDENT DASHBOARD + MY PAYMENTS (student surface) ==');
  logout(); login('fasil','student123'); ev("showView('dashboard')");
  let t = $id('studentPaymentSummary').textContent;
  ok('dashboard card shows all six spec figures', ['Total Course Fee','Initial Payment','Installment Payments','Total Paid','Remaining to Collect','Overpaid Amount'].every(x=>t.includes(x)));
  ok('dashboard card values ₹1,499 / ₹200 / ₹0 / ₹1,299', t.includes('₹1,499') && t.includes('₹200') && t.includes('₹0') && t.includes('₹1,299'));
  ev("showView('my-payments')");
  t = $id('myPaySummary').textContent;
  ok('My Payments pills: fees/initial/installments/total/remaining/overpaid', ['Total Course Fees','Initial Payment','Installment Payments','Total Paid','Remaining to Collect','Overpaid'].every(x=>t.includes(x)));
  t = $id('myPayList').textContent;
  ok('My Payments card shows six figures + values', ['Total Course Fee','Initial Payment','Installment Payments','Total Paid','Remaining to Collect','Overpaid Amount'].every(x=>t.includes(x)) && t.includes('₹1,299'));

  console.log('== 3. TEACHER DASHBOARD (staff payments view, assigned scope) ==');
  logout(); login('rema','teach123'); ev("showView('student-payments')");
  t = $id('pmSummary').textContent;
  ok('teacher pills: Total Course Fees ₹1,499 / Total Paid ₹200 / Remaining ₹1,299', t.includes('Total Paid') && t.includes('Remaining to Collect') && t.includes('₹200') && t.includes('₹1,299') && t.includes('₹1,499'));
  ok('teacher pills include Initial + Installment + Overpaid', t.includes('Initial') && t.includes('Installments') && t.includes('Overpaid'));
  t = $id('pmList').textContent;
  ok('teacher row shows all six spec figures', ['Total Course Fee','Initial Payment','Installment Payments','Total Paid','Remaining to Collect','Overpaid Amount'].every(x=>t.includes(x)));
  ok('teacher row values: ₹1,499 fee, ₹200 initial, ₹200 total paid, ₹1,299 remaining', t.includes('₹1,499') && t.includes('₹200') && t.includes('₹1,299'));

  console.log('== 4. ADMIN DASHBOARD (staff payments view, full scope) ==');
  logout(); login('admin','admin123'); ev("showView('student-payments')");
  t = $id('pmList').textContent;
  ok('admin row shows the same six figures + values', ['Total Course Fee','Initial Payment','Installment Payments','Total Paid','Remaining to Collect','Overpaid Amount'].every(x=>t.includes(x)) && t.includes('₹1,299'));
  t = $id('pmSummary').textContent;
  ok('admin summary matches teacher (₹1,499 / ₹200 / ₹1,299)', t.includes('₹1,499') && t.includes('₹200') && t.includes('₹1,299'));

  console.log('== 5. STAFF STUDENT-PROGRESS OVERLAY (admin + teacher scope) ==');
  ev("openStudentProgressDetail('"+fasilId+"')");
  t = $id('spTab-overview').textContent;
  ok('overview Payment Snapshot: six figures + values', ['Total Course Fee','Initial Payment','Installment Payments','Total Paid','Remaining to Collect','Overpaid Amount'].every(x=>t.includes(x)) && t.includes('₹1,499') && t.includes('₹1,299'));
  t = $id('spTab-payments').textContent;
  ok('payments tab stat grid: six figures + values', ['Total Course Fee','Initial Payment','Installment Payments','Total Paid','Remaining to Collect','Overpaid Amount'].every(x=>t.includes(x)) && t.includes('₹200') && t.includes('₹1,299'));
  ev("(function(){const b=document.querySelector('#spTab-payments [data-action=\"sp-close\"]');if(b)b.click()})()");

  console.log('== 6. INSTALLMENT PAYMENT SCENARIO (₹299 of ₹1,299) ==');
  const instId = ev("enrollRequests.find(r=>r.id==='reqT18').installments.find(i=>!i.isInit).id");
  ev(`recordInstallmentPayment('reqT18','${instId}',299)`);
  ok('Total Paid = ₹499, Installments = ₹299, Initial = ₹200', ev("(function(){const p=paymentSummary(enrollRequests.find(r=>r.id==='reqT18'));return p.totalPaid===499&&p.installment===299&&p.initial===200})()"));
  ok('Remaining to Collect = ₹1,000', ev("remainingOf(enrollRequests.find(r=>r.id==='reqT18'))")===1000);

  console.log('== 7. FULL SETTLEMENT ==');
  ev(`recordInstallmentPayment('reqT18','${instId}',1000)`);
  ok('fee fully collected: Total Paid ₹1,499, Remaining ₹0, Overpaid ₹0', ev("(function(){const p=paymentSummary(enrollRequests.find(r=>r.id==='reqT18'));return p.totalPaid===1499&&p.remaining===0&&p.overpaid===0})()"));
  ok('status = Fully Paid', ev("paymentStatusText(enrollRequests.find(r=>r.id==='reqT18'))").indexOf('Fully Paid')>-1);

  console.log('== 8. OVERPAID AMOUNT SURFACED (excess confirmed payment) ==');
  ev(`enrollRequests.find(r=>r.id==='reqT18').payments.push({id:'payT18x',amount:100,date:Date.now(),installmentId:null,recordedBy:'Rema Teacher',note:'Excess offline payment recorded',kind:'full',verified:true,verifiedBy:'Rema Teacher',verifiedAt:Date.now()})`);
  ok('overpaid = ₹100, remaining still ₹0', ev("overpaidOf(enrollRequests.find(r=>r.id==='reqT18'))")===100 && ev("remainingOf(enrollRequests.find(r=>r.id==='reqT18'))")===0);
  ok('Total Paid = ₹1,599 (initial 200 + installment 1299 + excess 100)', ev("paidOf(enrollRequests.find(r=>r.id==='reqT18'))")===1599);
  ok('status text surfaces overpayment', ev("paymentStatusText(enrollRequests.find(r=>r.id==='reqT18'))").indexOf('overpaid')>-1);
  logout(); login('fasil','student123'); ev("showView('my-payments')");
  t = $id('myPayList').textContent;
  ok('student card shows Overpaid Amount ₹100 (not clamped away)', t.includes('Overpaid Amount') && t.includes('₹100'));

  console.log('== 9. UNCONFIRMED PAYMENTS NEVER COUNT (verified:false) ==');
  logout(); login('rema','teach123');
  ev(`(function(){
    enrollRequests.push({id:'reqT18b',studentId:'${fasilId}',studentName:'Fasil Muhammed',username:'fasil',courseId:'c1',courseTitle:byId('c1').title,amount:1499,status:'approved',requestedAt:Date.now()-5*86400000,decidedAt:Date.now()-4*86400000,decidedBy:'Rema Teacher',payRef:'RET18002',payStatus:'awaiting',paidAmount:1499,paymentPlan:'full',installments:[],payments:[{id:'payUnv1',amount:1499,date:Date.now(),installmentId:null,recordedBy:'fasil',note:'Student-claimed payment, awaiting staff verification',kind:'full',verified:false}],accessBlocked:false});
    enrollRequests.find(r=>r.id==='reqT18').payments.push({id:'payUnv2',amount:500,date:Date.now(),installmentId:null,recordedBy:'fasil',note:'Student-claimed payment, awaiting staff verification',kind:'installment',verified:false});
    saveRequests();
  })()`);
  ok('unverified-only request: Total Paid ₹0, Remaining ₹1,499', ev("(function(){const p=paymentSummary(enrollRequests.find(r=>r.id==='reqT18b'));return p.totalPaid===0&&p.remaining===1499&&p.overpaid===0})()"));
  ok('paidOf/remainingOf ignore verified:false (₹0 / ₹1,499)', ev("paidOf(enrollRequests.find(r=>r.id==='reqT18b'))")===0 && ev("remainingOf(enrollRequests.find(r=>r.id==='reqT18b'))")===1499);
  ok('reqT18 still Total Paid ₹1,599 — unverified ₹500 not counted', ev("paidOf(enrollRequests.find(r=>r.id==='reqT18'))")===1599);
  ok('reqT18 underpaid list logic unaffected (remaining 0)', ev("remainingOf(enrollRequests.find(r=>r.id==='reqT18'))")===0);

  console.log('== 10. LEGACY LUMP-SUM ROW (payStatus paid, no itemized payments) ==');
  ev(`(function(){
    enrollRequests.push({id:'reqT18c',studentId:'${fasilId}',studentName:'Fasil Muhammed',username:'fasil',courseId:'c1',courseTitle:byId('c1').title,amount:1499,status:'approved',requestedAt:Date.now()-20*86400000,decidedAt:Date.now()-19*86400000,decidedBy:'Rema Teacher',payRef:'RET18003',payStatus:'paid',paidAmount:1499,paymentPlan:'full',installments:[],payments:[],accessBlocked:false});
    saveRequests();
  })()`);
  ok('legacy paid row: Total Paid ₹1,499, Remaining ₹0, Overpaid ₹0', ev("(function(){const p=paymentSummary(enrollRequests.find(r=>r.id==='reqT18c'));return p.totalPaid===1499&&p.remaining===0&&p.overpaid===0})()"));

  console.log('== 11. AGGREGATE CONSISTENCY (paymentSummaryFor across dashboards) ==');
  const agg = ev(`(function(){const u=users.find(u=>u.username==='fasil');const p=paymentSummaryFor(u);return {total:p.total,paid:p.paid,initial:p.initial,installment:p.installment,overpaid:p.overpaid,balance:p.balance}})()`);
  ok('aggregate fee = 1499+1499+1499 = 4,497', agg.total===4497);
  ok('aggregate Total Paid = 1599+0+1499 = 3,098', agg.paid===3098);
  ok('aggregate Initial = 200', agg.initial===200);
  ok('aggregate Installment = 1599-200 + 1499 = 2,898', agg.installment===2898);
  ok('aggregate Overpaid = 100', agg.overpaid===100);
  ok('aggregate Balance = max(4497-3098, 0) = 1,399', agg.balance===1399);

  const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
  console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
  if(realErrors.length) console.log('Unhandled errors:', realErrors);
  process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
}, 600);
