/* test20.js — Fully-collected fee UX in the Installment Calculator:
   opening the editor on a ₹0-balance record must never prefill an initial payment,
   the Apply button must stay disabled until the plan is exactly balanced, and a
   force-applied over-allocation must not commit anything. */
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
const $id = id => document.getElementById(id);

setTimeout(() => {
  console.log('== SETUP: fully collected ₹1,499 record (payments = 1,499 confirmed) ==');
  const fasilId = ev("users.find(u=>u.username==='fasil').id");
  login('rema','teach123');
  ev(`(function(){
    enrollRequests.push({id:'reqT20',studentId:'${fasilId}',studentName:'Fasil Muhammed',username:'fasil',courseId:'c1',courseTitle:byId('c1').title,amount:1499,status:'approved',requestedAt:Date.now()-30*86400000,decidedAt:Date.now()-29*86400000,decidedBy:'Rema Teacher',payRef:'REQ843591',payStatus:'paid',paidAmount:1499,paymentPlan:'full',installments:[],payments:[{id:'payFT20',amount:1499,date:Date.now()-25*86400000,installmentId:null,recordedBy:'Rema Teacher',note:'Full offline payment',kind:'full',verified:true,verifiedBy:'Rema Teacher',verifiedAt:Date.now()-25*86400000}],accessBlocked:false});
    saveRequests();
  })()`);

  console.log('== 1. EDITOR ON A FULLY COLLECTED FEE (the REQ843591 case) ==');
  ev("openPlanEditor('reqT20')");
  ok('fee locked (disabled)', $id('planFee').disabled === true);
  ok('initial payment prefilled with 0 (never 200 on a ₹0 balance)', $id('planInit').value === '0');
  ok('subtitle shows ✅ Fully collected', $id('planEditorSub').innerHTML.indexOf('Fully collected') > -1);
  ok('calculator: Remaining ₹0, schedule —, note "nothing left"', $id('calcRemaining').textContent === '₹0' && $id('calcSchedule').textContent === '—' && $id('calcNote').textContent.indexOf('nothing left') > -1);
  ok('Apply Plan disabled with explanatory title', $id('planApplyBtn').disabled === true && /fully collected/i.test($id('planApplyBtn').title));
  ok('summary has no amounts to schedule', $id('planSummary').innerHTML.indexOf('₹0') > -1);

  console.log('== 2. USER TYPES 200 ANYWAY → OVER-ALLOCATION IS BLOCKED ==');
  ev("$('planInit').value='200'"); ev("planEditorRecalc()");
  ok('summary flags the over-allocation ("over by")', $id('planSummary').innerHTML.indexOf('over by') > -1);
  ok('schedule stays empty', ev("planRowsState.length") === 0);
  ok('Apply stays disabled', $id('planApplyBtn').disabled === true);
  ev("planEditorApply()"); /* forced programmatic call */
  ok('force-apply closes cleanly, nothing committed', !$id('planEditorOverlay').classList.contains('open') && ev("enrollRequests.find(r=>r.id==='reqT20').installments.length") === 0);

  console.log('== 3. BACK TO 0 → FRIENDLY NO-OP, NO ERROR TOAST SPAM ==');
  ev("$('planInit').value='0'"); ev("planEditorRecalc()");
  ok('Apply disabled (nothing to schedule)', $id('planApplyBtn').disabled === true);
  ev("planEditorApply()"); /* must close cleanly, not error */
  ok('no plan committed, editor closed cleanly', ev("enrollRequests.find(r=>r.id==='reqT20').installments.length") === 0 && !$id('planEditorOverlay').classList.contains('open'));

  console.log('== 4. UNPAID RECORD: APPLY ENABLED ONLY WHEN EXACTLY BALANCED ==');
  ev(`(function(){
    enrollRequests.push({id:'reqT21',studentId:'${fasilId}',studentName:'Fasil Muhammed',username:'fasil',courseId:'c1',courseTitle:byId('c1').title,amount:1499,status:'approved',requestedAt:Date.now()-3*86400000,decidedAt:Date.now()-2*86400000,decidedBy:'Rema Teacher',payRef:'REQ843592',payStatus:'awaiting',paidAmount:0,paymentPlan:'full',installments:[],payments:[],accessBlocked:false});
    saveRequests();
  })()`);
  ev("openPlanEditor('reqT21')");
  ok('unpaid record: Apply disabled until plan balances (diff > 1)', $id('planApplyBtn').disabled === true);
  ev("$('planInit').value='200'"); ev("$('planCount').value='3'"); ev("planEditorRecalc()");
  ok('fee 1499 · initial 200 · 3 × 433 → exactly balanced → Apply ENABLED', ev("planRowsState.map(r=>r.amount)") && JSON.stringify(ev("planRowsState.map(r=>r.amount)")) === '[433,433,433]' && $id('planApplyBtn').disabled === false);
  ev("planEditorApply()");
  ok('plan committed and editor closed', !$id('planEditorOverlay').classList.contains('open') && ev("enrollRequests.find(r=>r.id==='reqT21').installments.length") === 4);

  console.log('== 5. HAND-BREAK A ROW → APPLY REFUSES, RECALCULATE RESTORES ==');
  ev("openPlanEditor('reqT21')");
  ev("planRowsState[0].amount=5000"); ev("planEditorSummary()");
  ok('over-allocated row → Apply disabled', $id('planApplyBtn').disabled === true);
  ev("planEditorApply()");
  ok('force-apply rejected, editor stays open', $id('planEditorOverlay').classList.contains('open'));
  ev("planEditorRecalc()");
  ok('recalculate restores the exact schedule and re-enables Apply', JSON.stringify(ev("planRowsState.map(r=>r.amount)")) === '[433,433,433]' && $id('planApplyBtn').disabled === false);
  ev("closePlanEditor()");

  console.log('== 6. CONFIGURE GUARD (direct call, zero remaining) ==');
  ok('configureInstallmentPlan refuses over-allocation at ₹0 remaining', ev("configureInstallmentPlan('reqT20',{fee:1499,initAmount:100,rows:[]})") === false);

  const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
  console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
  if(realErrors.length) console.log('Unhandled errors:', realErrors);
  process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
}, 600);
