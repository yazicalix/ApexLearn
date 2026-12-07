/* test24.js — Combined AUTOMATIC + MANUAL course access control (Admin & Teacher dashboards).
   Requirements:
     1. Automatic payment restriction (overdue + grace) blocks; verification clears it.
     2. Manual Block / Approve-Restore buttons dedicated on both dashboards; any time, any state.
     3. Payment status and access status fully independent:
        - manual block never edits payment records;  manual restore never marks dues paid;
        - payment confirmation must NOT clear a manual block;
        - manual restore must NOT clear a payment restriction.
     4. Restriction reasons kept separately (Automatic payment / Manual Admin / Manual Teacher);
        access opens only when ALL restrictions clear.
     5. Every action logged (automatic + manual) with student, course, reason, time, responsible staff. */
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
const acctReq = id => "enrollRequests.find(r=>r.id==='"+id+"')";

setTimeout(() => {
  console.log('== SETUP: fasil enrolled c1+c4; rema approves reqMAN1 (₹10,000: one overdue ₹5,000 installment) ==');
  login('fasil','student123');
  ev("enrollCourse('c1')"); ev("enrollCourse('c4')");
  ev(`toggleCompleteById('c1','${ev("flatLessons(byId('c1'))[0].id")}')`);
  const fasilId = ev("users.find(u=>u.username==='fasil').id");
  logout(); login('rema','teach123');
  ev(`(function(){
    enrollRequests.push({id:'reqMAN1',studentId:'${fasilId}',studentName:'Fasil Muhammed',username:'fasil',courseId:'c1',courseTitle:byId('c1').title,amount:10000,status:'approved',requestedAt:Date.now()-20*86400000,decidedAt:Date.now()-15*86400000,decidedBy:'Rema Teacher',payRef:'MAN001',payStatus:'awaiting',paidAmount:0,paymentPlan:'installments',
      installments:[{id:'am1',amount:5000,paidAmount:0,dueDate:addDaysISO(todayISO(),-6),status:'due'},{id:'am2',amount:5000,paidAmount:0,dueDate:addDaysISO(todayISO(),30),status:'due'}],
      payments:[],accessBlocked:false});
    saveRequests();runAutoAccessSweep('test');
  })()`);
  ok('fixture: payment restriction applied automatically', ev("reqAccessBlocked("+acctReq('reqMAN1')+")")===true && ev(acctReq('reqMAN1')+".autoBlocked")===true);

  console.log('== 1. ENROLLMENT REQUESTS: Course Access Control panel (moved from dashboards) ==');
  logout(); login('admin','admin123');
  ev("showView('enroll-requests')");
  const acA = $id('accCtrl');
  ok('admin panel renders with approved enrollment', !!acA && acA.textContent.includes('Fasil') && acA.textContent.includes('Class 10 Mathematics'));
  ok('panel shows per-restriction reason (Automatic payment restriction)', acA.textContent.includes('Automatic payment restriction'));
  ok('Block Access button enabled; Approve/Restore disabled (no manual restriction yet)', !!acA.querySelector('[data-action="access-block"][data-req="reqMAN1"]:not([disabled])') && !!acA.querySelector('[data-action="access-restore"][data-req="reqMAN1"][disabled]'));
  ok('NO pay-block/pay-restore style buttons in panel', !acA.innerHTML.includes('pay-block') && !acA.innerHTML.includes('pay-restore'));
  ok('summary pills show blocked/manual/approved counts', acA.textContent.includes('blocked') && acA.textContent.includes('manual') && acA.textContent.includes('approved'));

  console.log('== 2. MANUAL BLOCK (Admin) — payment records untouched ==');
  acA.querySelector('[data-action="access-block"][data-req="reqMAN1"]').click();
  ok('reason modal opens', $id('manualAccessOverlay').classList.contains('open') && $id('macTitle').textContent.includes('Block course access'));
  ok('modal warns payment records are not affected', $id('macInfo').textContent.includes('Payment records are not affected'));
  $id('macReason').value='Conduct issue — December 2026';
  $id('macConfirmBtn').click();
  ok('manual restriction stored (by Institute Admin, role admin)', ev(acctReq('reqMAN1')+".manualBlock && enrollRequests.find(r=>r.id==='reqMAN1').manualBlock.role")==='admin' && ev(acctReq('reqMAN1')+".manualBlock.reason")==='Conduct issue — December 2026' && !!ev(acctReq('reqMAN1')+".manualBlock.by"));
  ok('payment records preserved (nothing paid, no payments array entries)', ev("paidOf("+acctReq('reqMAN1')+")")===0 && ev("("+acctReq('reqMAN1')+").payments.length")===0 && ev("("+acctReq('reqMAN1')+").installments.every(i=>i.status==='due')")===true);
  ok('course blocked under BOTH restrictions', ev("restrictionReasons("+acctReq('reqMAN1')+").length")===2 && ev("reqAccessBlocked("+acctReq('reqMAN1')+")")===true);
  ok('accessStatusText lists both reasons', ev("accessStatusText("+acctReq('reqMAN1')+")").includes('Admin restriction') && ev("accessStatusText("+acctReq('reqMAN1')+")").includes('overdue payment'));
  ok('manual_blocked activity logged with staff + reason', ev("getActivity('"+fasilId+"').some(a=>a.type==='manual_blocked' && a.by==='Institute Admin' && a.label.indexOf('Conduct issue')>-1)")===true);
  ok('manual_blocked notification pushed to student', ev("notifsOf('"+fasilId+"').some(n=>n.type==='manual_blocked' && n.body.indexOf('Conduct issue')>-1)")===true);
  ok('Approve/Restore now enabled (manual restriction present)', !$id('accCtrl').querySelector('[data-action="access-restore"][data-req="reqMAN1"]').disabled);
  ok('Block Access disabled while manual restriction active', $id('accCtrl').querySelector('[data-action="access-block"][data-req="reqMAN1"]').disabled);

  console.log('== 3. PAYMENT CONFIRMATION MUST NOT OVERRIDE THE MANUAL BLOCK ==');
  $id('dashPayConfirmA').querySelector('[data-action="mon-confirm"][data-req="reqMAN1"][data-inst="am1"]').click();
  ok('installment am1 verified & paid (payment side updated)', ev("("+acctReq('reqMAN1')+").installments[0].status")==='paid' && ev("paidOf("+acctReq('reqMAN1')+")")===5000);
  ok('payment restriction cleared automatically', ev("overdueInstallmentsOf("+acctReq('reqMAN1')+").length")===0);
  ok('course STILL blocked — manual restriction independent', ev("reqAccessBlocked("+acctReq('reqMAN1')+")")===true);
  ok('payment_cleared activity logged (manual restriction kept)', ev("getActivity('"+fasilId+"').some(a=>a.type==='payment_cleared')")===true);
  ok('NO access_restored notification yet', ev("notifsOf('"+fasilId+"').filter(n=>n.type==='access_restored').length")===0);
  logout(); login('fasil','student123');
  ev("openPlayer('c1',0,'courses')");
  ok('student still cannot open the player', !$id('view-player').classList.contains('active'));

  console.log('== 4. APPROVE / RESTORE (Admin) — lifts ONLY the manual restriction ==');
  logout(); login('admin','admin123');
  ev("showView('enroll-requests')");
  $id('accCtrl').querySelector('[data-action="access-restore"][data-req="reqMAN1"]').click();
  ok('restore modal opens with manual-only explanation (dues NOT marked paid)', $id('manualAccessOverlay').classList.contains('open') && $id('macInfo').textContent.includes('not') && $id('macTitle').textContent.includes('Approve'));
  $id('macReason').value='Reviewed — behavior acceptable now';
  $id('macConfirmBtn').click();
  ok('manual restriction lifted', ev("manualRestriction("+acctReq('reqMAN1')+")")===null);
  ok('course restored automatically (payment restriction was already clear)', ev("reqAccessBlocked("+acctReq('reqMAN1')+")")===false);
  ok('installment am2 still UNPAID (restore never marks paid)', ev("("+acctReq('reqMAN1')+").installments[1].status")==='due' && ev("remainingOf("+acctReq('reqMAN1')+")")===5000);
  ok('manual_restored activity logged with staff + reason', ev("getActivity('"+fasilId+"').some(a=>a.type==='manual_restored' && a.by==='Institute Admin' && a.label.indexOf('Reviewed')>-1)")===true);
  ok('access_restored notification pushed to student (manual lift noted)', ev("notifsOf('"+fasilId+"').some(n=>n.type==='access_restored' && n.body.indexOf('Manual restriction lifted')>-1)")===true);
  logout(); login('fasil','student123');
  ev("openPlayer('c1',0,'courses')");
  ok('student can open the player; progress intact (lesson 0 done)', $id('view-player').classList.contains('active') && ev("state.completed.filter(k=>k.indexOf('c1:')===0).length")===1);

  console.log('== 5. MANUAL BLOCK WORKS ON A FULLY-PAID, ON-TRACK COURSE (any time) ==');
  logout(); login('admin','admin123');
  ok('record am2 → fully paid', ev("recordInstallmentPayment('reqMAN1','am2',5000)")===true && ev("remainingOf("+acctReq('reqMAN1')+")")===0);
  ev("showView('enroll-requests')");
  ev("document.querySelector('[data-action=\"er-filter\"][data-id=\"approved\"]').click()");
  const acA5 = $id('accCtrl');
  ok('Enrollment Requests list shows inline Block + Approve/Restore on the fully-paid approved row',
     !!document.querySelector('#erList [data-action="access-block"][data-req="reqMAN1"]')
     && !!document.querySelector('#erList [data-action="access-restore"][data-req="reqMAN1"]'));
  acA5.querySelector('[data-action="access-block"][data-req="reqMAN1"]').click();
  $id('macReason').value='';   /* empty reason → system default */
  $id('macConfirmBtn').click();
  ok('blocked even with zero dues (manual restriction any time)', ev("reqAccessBlocked("+acctReq('reqMAN1')+")")===true && !!ev(acctReq('reqMAN1')+".manualBlock.active"));
  ok('payment status untouched — still Fully Paid', ev("paymentStatusText("+acctReq('reqMAN1')+")").includes('Fully Paid') && ev("paidOf("+acctReq('reqMAN1')+")")===10000);
  ok('payment records byte-identical count (2 payments)', ev("("+acctReq('reqMAN1')+").payments.length")===2);
  ok('accessStatusText = Admin restriction only', ev("accessStatusText("+acctReq('reqMAN1')+")").includes('Admin restriction') && !ev("accessStatusText("+acctReq('reqMAN1')+")").includes('overdue'));

  console.log('== 6. TEACHER RESTRICTION (separate manual reason) LIFTED BY ADMIN ==');
  $id('accCtrl').querySelector('[data-action="access-restore"][data-req="reqMAN1"]').click();
  $id('macReason').value='';
  $id('macConfirmBtn').click();
  ok('admin restored the admin-blocked course', ev("reqAccessBlocked("+acctReq('reqMAN1')+")")===false);
  logout(); login('rema','teach123');
  ev("showView('enroll-requests')");
  ok('teacher panel shows the enrollment + block button', !!$id('accCtrl').querySelector('[data-action="access-block"][data-req="reqMAN1"]'));
  $id('accCtrl').querySelector('[data-action="access-block"][data-req="reqMAN1"]').click();
  $id('macReason').value='Teacher: missing assignment submissions';
  $id('macConfirmBtn').click();
  ok('teacher (rema) applied a TEACHER restriction', ev(acctReq('reqMAN1')+".manualBlock.role")==='teacher' && ev("accessStatusText("+acctReq('reqMAN1')+")").includes('Teacher restriction'));
  ok('teacher restriction logged as manual_blocked by rema', ev("getActivity('"+fasilId+"').some(a=>a.type==='manual_blocked' && a.by==='Rema Teacher')")===true);
  ok('payments still Fully Paid after teacher block', ev("paymentStatusText("+acctReq('reqMAN1')+")").includes('Fully Paid'));
  logout(); login('arjun','teach123');
  ev("showView('enroll-requests')");
  ok('out-of-scope teacher (arjun) sees NO reqMAN1 row', !$id('accCtrl').textContent.includes('reqMAN1') && !$id('accCtrl').textContent.includes('MAN001'));
  logout(); login('admin','admin123');
  ev("showView('enroll-requests')");
  $id('accCtrl').querySelector('[data-action="access-restore"][data-req="reqMAN1"]').click();
  $id('macReason').value='Cleared after parent call';
  $id('macConfirmBtn').click();
  ok('admin lifted the TEACHER restriction → access active', ev("reqAccessBlocked("+acctReq('reqMAN1')+")")===false && ev("manualRestriction("+acctReq('reqMAN1')+")")===null);

  console.log('== 7. COMBINED: two overdue installments + manual block — restore order enforced ==');
  ev(`(function(){
    enrollRequests.push({id:'reqMAN2',studentId:'${fasilId}',studentName:'Fasil Muhammed',username:'fasil',courseId:'c4',courseTitle:byId('c4').title,amount:10000,status:'approved',requestedAt:Date.now()-20*86400000,decidedAt:Date.now()-15*86400000,decidedBy:'Admin',payRef:'MAN002',payStatus:'awaiting',paidAmount:0,paymentPlan:'installments',
      installments:[{id:'bm1',amount:3000,paidAmount:0,dueDate:addDaysISO(todayISO(),-5),status:'due'},{id:'bm2',amount:3000,paidAmount:0,dueDate:addDaysISO(todayISO(),-2),status:'due'}],
      payments:[],accessBlocked:false});
    saveRequests();runAutoAccessSweep('test');
  })()`);
  ev("showView('enroll-requests')");
  ok('reqMAN2 payment-blocked (2 overdue)', ev("restrictionReasons("+acctReq('reqMAN2')+").length")===1 && ev("reqAccessBlocked("+acctReq('reqMAN2')+")")===true);
  $id('accCtrl').querySelector('[data-action="access-block"][data-req="reqMAN2"]').click();
  $id('macReason').value='Admin: escalation case';
  $id('macConfirmBtn').click();
  ok('now restricted by payment + manual (2 reasons)', ev("restrictionReasons("+acctReq('reqMAN2')+").length")===2);
  $id('dashPayConfirmA').querySelector('[data-action="mon-confirm"][data-req="reqMAN2"][data-inst="bm1"]').click();
  ok('after bm1 verified: payment restriction remains (bm2) — still blocked', ev("overdueInstallmentsOf("+acctReq('reqMAN2')+").length")===1 && ev("reqAccessBlocked("+acctReq('reqMAN2')+")")===true);
  $id('accCtrl').querySelector('[data-action="access-restore"][data-req="reqMAN2"]').click();
  $id('macReason').value='Admin hand — manual part cleared';
  $id('macConfirmBtn').click();
  ok('manual restore does NOT lift payment restriction', ev("reqAccessBlocked("+acctReq('reqMAN2')+")")===true && ev("manualRestriction("+acctReq('reqMAN2')+")")===null && ev("restrictionReasons("+acctReq('reqMAN2')+")[0].key")==='payment');
  ok('bm2 still UNPAID after manual restore (never marked paid)', ev("("+acctReq('reqMAN2')+").installments[1].status")==='due');
  ev("showView('dashboard')");
  $id('dashPayConfirmA').querySelector('[data-action="mon-confirm"][data-req="reqMAN2"][data-inst="bm2"]').click();
  ok('after bm2 verified: fully clear → access restored automatically', ev("reqAccessBlocked("+acctReq('reqMAN2')+")")===false && !!ev(acctReq('reqMAN2')+".restoredAt"));
  ok('access_restored notification recorded', ev("notifsOf('"+fasilId+"').filter(n=>n.type==='access_restored').length")>=1);

  console.log('== 8. SWEEP IDEMPOTENCY + MANUAL MIRROR CONSISTENCY ==');
  ok('sweep stays a no-op while everything clear', ev("runAutoAccessSweep('test')")===0);
  ok('combined audit mirror consistent', ev("enrollRequests.find(r=>r.id==='reqMAN1').accessBlocked")===false && ev("enrollRequests.find(r=>r.id==='reqMAN2').accessBlocked")===false);

  console.log('== 9. SOURCE WIRING ==');
  ok('modal overlay present in source', html.includes('id="manualAccessOverlay"') && html.includes('macReason'));
  ok('Enrollment Requests carries the Access Control card', html.includes('id="accCtrl"') && html.includes('enroll-requests'));
  ok('delegation for access-block/access-restore present', html.includes("a==='access-block'") && html.includes("a==='access-restore'"));
  ok('auto + manual restriction engine present', html.includes('restrictionReasons') && html.includes('manualRestriction') && html.includes('payment_cleared') && html.includes('manual_restored'));

  console.log('\\n== ERRORS ==');
  const uniq = [...new Set(errors)].filter(e=>!/scrollTo|Not implemented/.test(e));
  ok('no window errors during the whole suite', uniq.length===0);
  if(uniq.length) console.log('   errors:', uniq.slice(0,5));
  console.log('== RESULT: '+pass+' passed, '+fail+' failed ==');
  process.exit(fail?1:0);
}, 800);
