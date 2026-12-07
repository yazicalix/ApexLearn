/* test22.js — Automated Installment-Based Course Access Control.
   Spec anchors:
     • Automatic due-date monitoring (per student per course schedule)
     • Automatic blocking when an installment is not confirmed by its due date (+ optional grace)
     • Automatic restoration the moment staff verify the pending payment (no other overdue for the course)
     • Statuses: Upcoming · Due Today · Pending Confirmation · Paid · Overdue · Access Blocked
     • Admin/Teacher Payment Monitor section (upcoming / due today / overdue / awaiting confirmation / auto-blocked / auto-restored / history)
     • Student dashboard: fee · paid · remaining · next installment · next due · history · access status · restriction reason
     • Sweep is idempotent, runs at boot, never deletes progress, applies per course. */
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
  /* ============ FIXTURE ============ */
  console.log('== SETUP: fasil enrolled c1 (rema) + c4 (admin); approved schedule reqAUTO1: 2×₹5,000 ==');
  login('fasil','student123');
  ev("enrollCourse('c1')"); ev("enrollCourse('c4')");
  const fasilId = ev("users.find(u=>u.username==='fasil').id");
  logout(); login('rema','teach123');
  ev(`(function(){
    enrollRequests.push({id:'reqAUTO1',studentId:'${fasilId}',studentName:'Fasil Muhammed',username:'fasil',courseId:'c1',courseTitle:byId('c1').title,amount:10000,status:'approved',requestedAt:Date.now()-30*86400000,decidedAt:Date.now()-25*86400000,decidedBy:'Rema Teacher',payRef:'AUTO001',payStatus:'partial',paidAmount:0,paymentPlan:'installments',
      installments:[{id:'ai1',amount:5000,paidAmount:0,dueDate:addDaysISO(todayISO(),5),status:'due'},{id:'ai2',amount:5000,paidAmount:0,dueDate:addDaysISO(todayISO(),35),status:'due'}],
      payments:[],accessBlocked:false});
    enrollRequests.push({id:'reqAUTO2',studentId:'${fasilId}',studentName:'Fasil Muhammed',username:'fasil',courseId:'c4',courseTitle:byId('c4').title,amount:20000,status:'approved',requestedAt:Date.now()-30*86400000,decidedAt:Date.now()-25*86400000,decidedBy:'Admin',payRef:'AUTO002',payStatus:'paid',paidAmount:20000,paymentPlan:'full',
      installments:[],payments:[{id:'ap1',amount:20000,date:Date.now()-20*86400000,installmentId:null,recordedBy:'Admin',note:'Full payment',kind:'full',verified:true,verifiedBy:'Admin',verifiedAt:Date.now()-20*86400000}],accessBlocked:false});
    saveRequests();
  })()`);
  ok('fixture in place (approved c1 schedule + paid c4)', ev("!!enrollRequests.find(r=>r.id==='reqAUTO1') && !!enrollRequests.find(r=>r.id==='reqAUTO2')")===true);

  console.log('== 1. STATUS ENGINE: Upcoming / Due Today / Overdue / Paid / Pending Confirmation ==');
  ok('future installment → Upcoming', ev("installmentMonitorStatus(enrollRequests.find(r=>r.id==='reqAUTO1'),enrollRequests.find(r=>r.id==='reqAUTO1').installments[0]).key")==='upcoming');
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqAUTO1');r.installments[0].dueDate=todayISO();saveRequests()})()`);
  ok('installment due today → Due Today', ev("installmentMonitorStatus(enrollRequests.find(r=>r.id==='reqAUTO1'),enrollRequests.find(r=>r.id==='reqAUTO1').installments[0]).key")==='today');
  ok('Due Today does NOT block access', ev("reqAccessBlocked(enrollRequests.find(r=>r.id==='reqAUTO1'))")===false);
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqAUTO1');r.installments[0].dueDate=addDaysISO(todayISO(),-2);saveRequests();runAutoAccessSweep('test')})()`);
  ok('past due → Overdue', ev("installmentMonitorStatus(enrollRequests.find(r=>r.id==='reqAUTO1'),enrollRequests.find(r=>r.id==='reqAUTO1').installments[0]).key")==='overdue');
  ok('paid installment → Paid', ev("installmentMonitorStatus(enrollRequests.find(r=>r.id==='reqAUTO2'), {id:'x',amount:1,paidAmount:1,status:'paid',dueDate:todayISO()}).key")==='paid');
  /* pending confirmation: seeded UNVERIFIED payment linked to installment */
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqAUTO1');r.installments[0].dueDate=addDaysISO(todayISO(),-2);r.payments.push({id:'pendT1',amount:5000,date:Date.now(),installmentId:'ai1',recordedBy:'Staff',note:'reported',kind:'installment',verified:false});saveRequests()})()`);
  ok('unverified payment on installment → Pending Confirmation', ev("installmentMonitorStatus(enrollRequests.find(r=>r.id==='reqAUTO1'),enrollRequests.find(r=>r.id==='reqAUTO1').installments[0]).key")==='pending');
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqAUTO1');r.payments=[];saveRequests();runAutoAccessSweep('test')})()`);

  console.log('== 2. AUTOMATIC BLOCKING (past due, no pending confirmation) ==');
  const blockedNow = ev("reqAccessBlocked(enrollRequests.find(r=>r.id==='reqAUTO1'))");
  ok('sweep auto-blocked the overdue course', blockedNow===true && ev("enrollRequests.find(r=>r.id==='reqAUTO1').blockedBy")==='System (auto)');
  ok('block carries a human-readable reason', (ev("enrollRequests.find(r=>r.id==='reqAUTO1').blockReason||''")).indexOf('Overdue')>-1);
  ok('isCourseBlockedFor(c1, fasil) = true', ev("isCourseBlockedFor('c1','"+fasilId+"')")===true);
  ok('UNRELATED course c4 unaffected (per-course control)', ev("isCourseBlockedFor('c4','"+fasilId+"')")===false);
  ok('access_blocked notification pushed', ev("notifsOf('"+fasilId+"').some(n=>n.type==='access_blocked')")===true);
  ok('auto_blocked activity recorded', ev("getActivity('"+fasilId+"').some(a=>a.type==='auto_blocked')")===true);
  ok('sweep idempotent — second run changes nothing', ev("runAutoAccessSweep('test')")===0);
  logout(); login('fasil','student123');
  ev("toggleCompleteById('c1','fake')"); /* no-op guard */
  const before = ev("state.completed.filter(k=>k.indexOf('c1:')===0).length");
  ev("openPlayer('c1',0,'courses')");
  ok('blocked student: player does NOT open', !$id('view-player').classList.contains('active'));
  ok('blocked student: completions unchanged', ev("state.completed.filter(k=>k.indexOf('c1:')===0).length")===before);
  ev("showView('my-payments')");
  ok('student still sees fee/paid/schedule/reason while blocked', $id('myPayList').textContent.includes('₹10,000') && $id('myPayList').textContent.includes('Reason:') && $id('myPayList').textContent.includes('₹5,000'));
  ok('student dashboard summary shows blocked banner', $id('studentPaymentSummary').textContent.includes('automatically blocked'));
  ev("showView('dashboard')");
  ok('dashboard restriction reason visible', $id('studentPaymentSummary').textContent.includes('automatically blocked'));

  console.log('== 3. PENDING CONFIRMATION RECORDED BEFORE DUE DATE NEVER BLOCKS ==');
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqAUTO1');r.installments[0].dueDate=addDaysISO(todayISO(),-1);r.payments=[{id:'pendT2',amount:2500,date:new Date(addDaysISO(todayISO(),-4)+'T10:00:00').getTime(),installmentId:'ai1',recordedBy:'Staff',note:'partial reported',kind:'installment',verified:false}];r.accessBlocked=false;saveRequests();runAutoAccessSweep('test')})()`);
  ok('payment recorded BEFORE due date, awaiting staff → NOT blocked', ev("reqAccessBlocked(enrollRequests.find(r=>r.id==='reqAUTO1'))")===false);
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqAUTO1');r.payments=[{id:'pendT3',amount:2500,date:Date.now(),installmentId:'ai1',recordedBy:'Staff',note:'late report',kind:'installment',verified:false}];saveRequests();runAutoAccessSweep('test')})()`);
  ok('payment recorded AFTER due date → still blocked (no grace protection)', ev("reqAccessBlocked(enrollRequests.find(r=>r.id==='reqAUTO1'))")===true);
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqAUTO1');r.payments=[];r.accessBlocked=false;saveRequests();runAutoAccessSweep('test')})()`);

  console.log('== 4. GRACE PERIOD (configurable, pre-block) ==');
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqAUTO1');r.installments[0].dueDate=addDaysISO(todayISO(),-3);saveRequests()})()`);
  ev("graceSet(5)"); ev("runAutoAccessSweep('test')");
  ok('3 days overdue + 5-day grace → NOT blocked', ev("reqAccessBlocked(enrollRequests.find(r=>r.id==='reqAUTO1'))")===false && ev("graceDays()")===5);
  ev("graceSet(0)"); ev("runAutoAccessSweep('test')");
  ok('grace removed → blocked again', ev("reqAccessBlocked(enrollRequests.find(r=>r.id==='reqAUTO1'))")===true);
  ok('grace clamps above 30', ev("graceSet(99)")===30);
  ok('grace clamps below 0', ev("graceSet(-7)")===0);
  ev("runAutoAccessSweep('test')");

  console.log('== 5. RESTORATION ONLY WHEN NO OTHER OVERDUE REMAINS ==');
  logout(); login('rema','teach123');
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqAUTO1');r.installments[0].dueDate=addDaysISO(todayISO(),-4);r.installments[1].dueDate=addDaysISO(todayISO(),-2);r.accessBlocked=false;saveRequests();runAutoAccessSweep('test')})()`);
  ok('two overdue installments → blocked', ev("reqAccessBlocked(enrollRequests.find(r=>r.id==='reqAUTO1'))")===true);
  ok('verifying only one still leaves the other overdue', (function(){ ev("recordInstallmentPayment('reqAUTO1','ai1',5000)"); return ev("reqAccessBlocked(enrollRequests.find(r=>r.id==='reqAUTO1'))")===true })());
  ok('verifying the second restores access automatically', (function(){ ev("recordInstallmentPayment('reqAUTO1','ai2',5000)"); return ev("enrollRequests.find(r=>r.id==='reqAUTO1').accessBlocked")===false })());
  ok('balance fully paid after both verifications', ev("remainingOf(enrollRequests.find(r=>r.id==='reqAUTO1'))")===0 && ev("paymentStatusText(enrollRequests.find(r=>r.id==='reqAUTO1'))").indexOf('Fully Paid')>-1);
  ok('auto_restored activity + notification recorded', ev("getActivity('"+fasilId+"').some(a=>a.type==='auto_restored')")===true && ev("notifsOf('"+fasilId+"').some(n=>n.type==='access_restored')")===true);
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqAUTO1');r.installments.forEach(i=>{i.status='due';i.paidAmount=0;delete i.paidAt});r.paidAmount=0;r.payStatus='awaiting';r.payments=[];r.accessBlocked=false;r.installments[0].dueDate=addDaysISO(todayISO(),5);r.installments[1].dueDate=addDaysISO(todayISO(),35);saveRequests();runAutoAccessSweep('test')})()`);
  ok('fixture reset for monitor tests', ev("remainingOf(enrollRequests.find(r=>r.id==='reqAUTO1'))")===10000);

  console.log('== 6. PAYMENT MONITOR — NAV & ACCESS ==');
  logout(); login('rema','teach123');
  ok('teacher sees Payment Monitor nav', !!document.querySelector('#sideNav [data-nav="payment-monitor"]'));
  ev("showView('payment-monitor')");
  ok('monitor view active for teacher', $id('view-payment-monitor').classList.contains('active'));
  ok('monitor summary renders pills', ['Overdue','Due today','Upcoming','Awaiting confirmation','Auto-blocked','Installments'].every(t=>$id('monSummary').textContent.includes(t)));
  ok('monitor renders all sections', ['monOverdue','monToday','monUpcoming','monPending','monBlocked','monRestored','monHistory'].every(id=>!!$id(id)));
  ok('grace input present and numeric', $id('monGrace') && $id('monGrace').value==='0');
  logout(); login('admin','admin123');
  ok('admin sees Payment Monitor nav too', !!document.querySelector('#sideNav [data-nav="payment-monitor"]'));
  ev("showView('payment-monitor')");
  ok('monitor view active for admin', $id('view-payment-monitor').classList.contains('active'));
  logout(); login('fasil','student123');
  ok('student has NO payment-monitor nav', !document.querySelector('#sideNav [data-nav="payment-monitor"]'));
  ev("showView('payment-monitor')");
  ok('student cannot open monitor (redirected)', !$id('view-payment-monitor').classList.contains('active'));
  window.location.hash='#/payment-monitor'; window.dispatchEvent(new window.Event('hashchange'));
  ok('student hash attack blocked', !$id('view-payment-monitor').classList.contains('active'));
  window.location.hash='';

  console.log('== 7. PAYMENT MONITOR — LIVE CONFIRM BUTTON RESTORES ACCESS ==');
  logout(); login('rema','teach123');
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqAUTO1');r.installments[0].dueDate=addDaysISO(todayISO(),-2);r.accessBlocked=false;saveRequests();runAutoAccessSweep('test')})()`);
  ev("showView('payment-monitor')");
  ok('overdue section lists fasil installment', $id('monOverdue').textContent.includes('Fasil') && $id('monOverdue').textContent.includes('₹5,000'));
  const confirmBtn = document.querySelector('#monOverdue [data-action="mon-confirm"][data-req="reqAUTO1"]');
  ok('Confirm button rendered for overdue row', !!confirmBtn);
  confirmBtn.click();
  ok('Confirm → payment recorded & verified', ev("enrollRequests.find(r=>r.id==='reqAUTO1').installments[0].status")==='paid' && ev("enrollRequests.find(r=>r.id==='reqAUTO1').payments.length")===1);
  ok('Confirm → access restored automatically', ev("enrollRequests.find(r=>r.id==='reqAUTO1').accessBlocked")===false);
  ok('monitor re-rendered without errors', $id('monOverdue').textContent.includes('on track') || !$id('monOverdue').textContent.includes('Fasil'));

  console.log('== 8. PAYMENT MONITOR — VERIFY AWAITING-CONFIRMATION PAYMENT ==');
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqAUTO1');r.payments.push({id:'pendT4',amount:5000,date:Date.now()-86400000,installmentId:'ai2',recordedBy:'Staff',note:'reported via WhatsApp',kind:'installment',verified:false});saveRequests()})()`);
  ev("renderPaymentMonitor()");
  ok('pending section shows the unverified payment', $id('monPending').textContent.includes('₹5,000') && $id('monPending').textContent.includes('Fasil'));
  const verifyBtn = document.querySelector('#monPending [data-action="mon-verify"][data-req="reqAUTO1"][data-pay="pendT4"]');
  ok('Verify button rendered for pending payment', !!verifyBtn);
  verifyBtn.click();
  ok('Verify → payment marked verified', ev("enrollRequests.find(r=>r.id==='reqAUTO1').payments.find(p=>p.id==='pendT4').verified")===true);
  ok('Verify → linked installment synced to paid', ev("enrollRequests.find(r=>r.id==='reqAUTO1').installments[1].status")==='paid');
  ok('Verify → payment_verified notification pushed', ev("notifsOf('"+fasilId+"').some(n=>n.type==='payment_verified')")===true);

  console.log('== 9. PAYMENT MONITOR — GRACE INPUT APPLIES LIVE ==');
  $id('monGrace').value='7';
  document.querySelector('[data-action="mon-grace-save"]').click();
  ok('grace input applied (7 days)', ev("graceDays()")===7);
  ok('grace note reflects current config', $id('monGraceNote').textContent.includes('7'));
  $id('monGrace').value='0';
  document.querySelector('[data-action="mon-grace-save"]').click();
  ok('grace reset to 0', ev("graceDays()")===0);

  console.log('== 10. AUTO-RESTORED + HISTORY SECTIONS ==');
  ok('auto-restored section renders history (reqAUTO1 was restored)', $id('monRestored').textContent.includes('Fasil') || $id('monHistory').textContent.includes('₹5,000'));
  ok('history section shows records', $id('monHistory').textContent.includes('₹5,000'));

  console.log('== 11. SOURCE-LEVEL AUTOMATION WIRING (boot / interval / focus / sweep calls) ==');
  ok('boot sweep present in source', html.includes("runAutoAccessSweep('boot')"));
  ok('60s interval sweep present in source', html.includes("runAutoAccessSweep('tick')"));
  ok('window focus sweep present in source', html.includes("runAutoAccessSweep('focus')"));
  ok('manual block button/action fully removed', !html.includes('data-action="pay-block"') && !html.includes('data-action="pay-restore"') && !html.includes('blockCourseAccess') && !html.includes('restoreCourseAccess'));
  ok('payment-monitor nav button present in source', html.includes('navPaymentMonitor') && html.includes('monBadge') && html.includes("routeFromHash") && html.includes('payment-monitor'));

  console.log('== 12. STUDENT DASHBOARD — FULL SPEC FIELD SET WHEN BLOCKED ==');
  logout(); login('rema','teach123');
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqAUTO1');r.payments=[];r.installments.forEach(i=>{i.status='due';i.paidAmount=0;delete i.paidAt});r.paidAmount=0;r.payStatus='awaiting';r.installments[0].dueDate=addDaysISO(todayISO(),-2);r.accessBlocked=false;saveRequests();runAutoAccessSweep('test')})()`);
  logout(); login('fasil','student123');
  ev("showView('dashboard')");
  const sum2 = $id('studentPaymentSummary').textContent;
  ['Total Course Fee','Initial Payment','Total Paid','Remaining to Collect','Next due','PAYMENT HISTORY','₹10,000','₹5,000'].forEach(t=>ok('blocked dashboard shows: '+t, sum2.indexOf(t)>-1));
  ok('blocked dashboard shows restriction reason', sum2.includes('automatically blocked') && sum2.includes('Reason:'));
  ok('access status text = blocked', ev("accessStatusText(enrollRequests.find(r=>r.id==='reqAUTO1'))").indexOf('Blocked')>-1);
  ev("showView('courses')");
  ok('course card offers Access Blocked (not Continue)', [...document.querySelectorAll('#courseGrid .course-card')].some(c=>c.textContent.includes('Class 10 Mathematics') && c.textContent.includes('Access Blocked')));

  console.log('\n== ERRORS ==');
  const uniq = [...new Set(errors)].filter(e=>!/scrollTo|Not implemented/.test(e));
  ok('no window errors during the whole suite', uniq.length===0);
  if(uniq.length) console.log('   errors:', uniq.slice(0,5));
  console.log('== RESULT: '+pass+' passed, '+fail+' failed ==');
  process.exit(fail?1:0);
}, 800);
