/* test23.js — Manual Payment Confirmation & Automatic Course Access.
   Spec: Admin/Teacher dashboards carry a ✅ Confirm Payment button. On click:
     1. installment → Paid   2. Total Paid / Remaining auto-update   3. other overdue installments re-checked
     4. no overdue left → course access restored automatically   5. previously blocked → auto-unblocked
     6. lesson progress preserved
   No separate manual Block/Unblock button may exist for normal payment operations. */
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
  console.log('== SETUP: fasil enrolled c1 + lesson 0 completed; rema approves overdue ₹10,000 schedule (2×₹5,000) ==');
  login('fasil','student123');
  ev("enrollCourse('c1')");
  ev(`toggleCompleteById('c1','${ev("flatLessons(byId('c1'))[0].id")}')`);
  const fasilId = ev("users.find(u=>u.username==='fasil').id");
  logout(); login('rema','teach123');
  ev(`(function(){
    enrollRequests.push({id:'reqDASH1',studentId:'${fasilId}',studentName:'Fasil Muhammed',username:'fasil',courseId:'c1',courseTitle:byId('c1').title,amount:10000,status:'approved',requestedAt:Date.now()-20*86400000,decidedAt:Date.now()-15*86400000,decidedBy:'Rema Teacher',payRef:'DASH001',payStatus:'partial',paidAmount:0,paymentPlan:'installments',
      installments:[{id:'ad1',amount:5000,paidAmount:0,dueDate:addDaysISO(todayISO(),-6),status:'due'},{id:'ad2',amount:5000,paidAmount:0,dueDate:addDaysISO(todayISO(),-3),status:'due'}],
      payments:[],accessBlocked:false});
    saveRequests();runAutoAccessSweep('test');
  })()`);
  ok('fixture: course auto-blocked by the engine', ev("reqAccessBlocked(enrollRequests.find(r=>r.id==='reqDASH1'))")===true);

  console.log('== 1. ADMIN DASHBOARD: Payment Confirmations panel + Confirm Payment button ==');
  logout(); login('admin','admin123');
  ev("showView('dashboard')");
  const pa = $id('dashPayConfirmA');
  ok('admin dashboard renders the confirmations panel', !!pa && pa.textContent.includes('Fasil') && pa.textContent.includes('Class 10 Mathematics'));
  ok('panel shows both overdue installments with amounts', pa.textContent.includes('₹5,000') && pa.textContent.includes('Installment 1') && pa.textContent.includes('Installment 2'));
  ok('panel shows per-row status chips (Overdue)', pa.textContent.includes('Overdue'));
  const confirmBtns = pa.querySelectorAll('[data-action="mon-confirm"]');
  ok('two ✅ Confirm Payment buttons (one per overdue installment)', confirmBtns.length===2);
  ok('NO block/unblock buttons anywhere in the admin panel', !pa.innerHTML.includes('pay-block') && !pa.innerHTML.includes('pay-restore') && !/data-action="(un)?block/.test(pa.innerHTML));
  ok('panel shows auto-blocked pill', pa.textContent.includes('auto-blocked'));

  console.log('== 2. CONFIRM #1 → installment Paid; balance updated; OTHER overdue remains → still blocked ==');
  pa.querySelector('[data-action="mon-confirm"][data-inst="ad1"]').click();
  ok('installment 1 marked Paid', ev("enrollRequests.find(r=>r.id==='reqDASH1').installments[0].status")==='paid');
  ok('Total Paid auto-updated to ₹5,000', ev("paidOf(enrollRequests.find(r=>r.id==='reqDASH1'))")===5000);
  ok('Remaining auto-updated to ₹5,000', ev("remainingOf(enrollRequests.find(r=>r.id==='reqDASH1'))")===5000);
  ok('still blocked — installment 2 remains overdue', ev("enrollRequests.find(r=>r.id==='reqDASH1').accessBlocked")===true);
  const paAfter1 = $id('dashPayConfirmA').textContent;
  ok('admin panel refreshed: only the second installment remains confirmable', !paAfter1.includes('Installment 1') && paAfter1.includes('Installment 2'));

  console.log('== 3. LESSON PROGRESS PRESERVED WHILE BLOCKED ==');
  logout(); login('fasil','student123');
  ev("openPlayer('c1',0,'courses')");
  ok('blocked student cannot open the player', !$id('view-player').classList.contains('active'));
  ok('lesson 0 completion preserved', ev("state.completed.filter(k=>k.indexOf('c1:')===0).length")===1);

  console.log('== 4. CONFIRM #2 → no overdue left → course AUTO-UNBLOCKED ==');
  logout(); login('admin','admin123');
  ev("showView('dashboard')");
  $id('dashPayConfirmA').querySelector('[data-action="mon-confirm"][data-inst="ad2"]').click();
  ok('installment 2 marked Paid', ev("enrollRequests.find(r=>r.id==='reqDASH1').installments[1].status")==='paid');
  ok('balance fully cleared — Fully Paid', ev("remainingOf(enrollRequests.find(r=>r.id==='reqDASH1'))")===0 && ev("paymentStatusText(enrollRequests.find(r=>r.id==='reqDASH1'))").includes('Fully Paid'));
  ok('course access automatically restored (no manual unblock anywhere)', ev("enrollRequests.find(r=>r.id==='reqDASH1').accessBlocked")===false && !!ev("enrollRequests.find(r=>r.id==='reqDASH1').restoredAt"));
  ok('auto_restored activity + access_restored notification recorded', ev("getActivity('"+fasilId+"').some(a=>a.type==='auto_restored')")===true && ev("notifsOf('"+fasilId+"').some(n=>n.type==='access_restored')")===true);

  console.log('== 5. STUDENT RESUMES EXACTLY WHERE THEY LEFT OFF ==');
  logout(); login('fasil','student123');
  ev("openPlayer('c1',0,'courses')");
  ok('player opens again after auto-restore', $id('view-player').classList.contains('active'));
  ev(`toggleCompleteById('c1','${ev("flatLessons(byId('c1'))[1].id")}')`);
  ok('lesson 1 completable — resumed, never reset', ev("state.completed.filter(k=>k.indexOf('c1:')===0).length")===2);

  console.log('== 6. TEACHER DASHBOARD: scoped panel (rema sees c1, arjun does not) ==');
  logout(); login('rema','teach123');
  ev("showView('dashboard')");
  const pt = $id('dashPayConfirmT');
  ok('teacher panel renders (empty state after full settlement)', !!pt && pt.textContent.includes('Nothing to confirm'));
  ok('teacher panel contains NO block/unblock buttons', !pt.innerHTML.includes('pay-block') && !/data-action="(un)?block/.test(pt.innerHTML));
  logout(); login('arjun','teach123');
  ev("showView('dashboard')");
  ok('arjun (out-of-scope teacher) cannot see rema’s course installments', !$id('dashPayConfirmT').textContent.includes('reqDASH1') && !$id('dashPayConfirmT').textContent.includes('Fasil'));

  console.log('== 7. REPORTED (UNVERIFIED) PAYMENT → "Verify Payment" BUTTON FLOW ==');
  logout(); login('rema','teach123');
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqDASH1');r.payments.push({id:'pendD1',amount:5000,date:Date.now(),installmentId:'ad1',recordedBy:'Staff',note:'reported via WhatsApp',kind:'installment',verified:false});
    r.installments.forEach(i=>{i.status='due';i.paidAmount=0;delete i.paidAt});r.paidAmount=0;r.payStatus='partial';r.payments=r.payments.filter(p=>p.id==='pendD1');saveRequests();runAutoAccessSweep('test')})()`);
  ev("showView('dashboard')");
  const p2 = $id('dashPayConfirmT');
  ok('unverified row offers ✅ Verify Payment (not a second Confirm)', !!p2.querySelector('[data-action="mon-verify"][data-pay="pendD1"]'));
  p2.querySelector('[data-action="mon-verify"][data-pay="pendD1"]').click();
  ok('verify → payment marked verified', ev("enrollRequests.find(r=>r.id==='reqDASH1').payments.find(p=>p.id==='pendD1').verified")===true);
  ok('verify → linked installment auto-marked Paid', ev("enrollRequests.find(r=>r.id==='reqDASH1').installments[0].status")==='paid');
  ok('verify → Total Paid updated automatically', ev("paidOf(enrollRequests.find(r=>r.id==='reqDASH1'))")===5000);

  console.log('== 8. SOURCE WIRING ==');
  ok('dashboards contain both panels in source', html.includes('dashPayConfirmA') && html.includes('dashPayConfirmT') && html.includes('renderDashPaymentConfirmations'));
  ok('refreshPaymentViews re-renders dashboard panels (live sync)', html.includes("renderDashPaymentConfirmations") && html.includes('Payment Confirmations'));

  console.log('\\n== ERRORS ==');
  const uniq = [...new Set(errors)].filter(e=>!/scrollTo|Not implemented/.test(e));
  ok('no window errors during the whole suite', uniq.length===0);
  if(uniq.length) console.log('   errors:', uniq.slice(0,5));
  console.log('== RESULT: '+pass+' passed, '+fail+' failed ==');
  process.exit(fail?1:0);
}, 800);
