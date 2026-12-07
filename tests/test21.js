/* test21.js — Approval: Full vs Installment payment type selection.
   Spec: at approval, staff chooses
     Option A (Full Payment) — confirm full payment → full course access; or
     Option B (Installment)   — student paid only the initial; remaining balance is auto-split into
                                N monthly installments; access granted on INITIAL payment verification;
                                approved installment request is NOT marked fully paid; payment info
                                stays visible on the dashboard even when access is blocked.
   Acceptance anchor: fee ₹1,499 · initial ₹200 · remaining ₹1,299 · 3 months ⇒ ₹433/month. */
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
function sendRequest(cid){ ev(`openEnrollRequest('${cid}')`); document.getElementById('enrollReqSubmitBtn').click(); }
function advBtn(id){ return document.querySelector(`[data-action="er-advance"][data-id="${id}"]`); }
function $id(id){ return document.getElementById(id); }

setTimeout(() => {
  console.log('== SETUP: fasil requests c1 (₹1,499 · rema), c4 (admin), c5 (₹1,299 · admin) ==');
  login('fasil','student123');
  sendRequest('c1'); sendRequest('c4'); sendRequest('c5');
  ok('3 requests created', ev("enrollRequests.length")===3);
  const c1Id=ev("enrollRequests.find(r=>r.courseId==='c1').id"), c4Id=ev("enrollRequests.find(r=>r.courseId==='c4').id"), c5Id=ev("enrollRequests.find(r=>r.courseId==='c5').id");
  const reqSel = id => "enrollRequests.find(r=>r.id==='"+id+"')";

  console.log('== 1. TEACHER WALKS c1 TO payment-confirmed — confirm books nothing automatically ==');
  logout(); login('rema','teach123');
  ev("showView('enroll-requests')");
  advBtn(c1Id).click(); advBtn(c1Id).click(); advBtn(c1Id).click(); /* pending -> contacted -> payment-pending -> confirm */
  ok('status = payment-confirmed + NOTHING booked (no silent full payment)', ev(`${reqSel(c1Id)}.status`)==='payment-confirmed' && ev(`paidOf(${reqSel(c1Id)})`)===0 && ev(`${reqSel(c1Id)}.payStatus`)==='awaiting');

  console.log('== 2. APPROVAL CLICK OPENS PAYMENT TYPE SELECTION (Option A / Option B) ==');
  advBtn(c1Id).click();
  ok('approve & grant overlay opens', $id('approvePaymentOverlay').classList.contains('open'));
  ok('Option B selected by default (balance outstanding)', $id('apOptBTick').style.visibility==='visible' && $id('apOptATick').style.visibility==='hidden');
  ok('both options rendered', $id('apOptA').textContent.includes('Full Payment') && $id('apOptB').textContent.includes('Installment Payment'));
  ok('nothing granted to the student yet', ev("isEnrolled('c1')")===false);
  ok('SPEC EXAMPLE: remaining = ₹1,299 (1499 − 200)', $id('apRemaining').textContent==='₹1,299');
  ok('SPEC EXAMPLE: monthly = ₹433 × 3 months', $id('apMonthly').textContent.indexOf('433')>-1 && $id('apMonthly').textContent.indexOf('3 months')>-1);
  ok('SPEC EXAMPLE: schedule totals exactly (433 + 433 + 433 = ₹1,299)', $id('apScheduleSummary').textContent.indexOf('433 + 433 + 433')>-1 && $id('apScheduleSummary').textContent.indexOf('₹1,299')>-1);
  ok('schedule rows rendered (3 rows)', $id('apSchedule').querySelectorAll('.pay-table-row').length>=3);
  ok('confirm button announces schedule creation', $id('apConfirmBtn').textContent.indexOf('Create schedule')>-1);
  const tOver = ev("nextInstallment("+reqSel(c1Id)+")"); /* no schedule pushed yet */
  ok('no schedule committed before approval', tOver===null || tOver===undefined);

  console.log('== 2b. Initial payment validation (must be ≥ ₹1 for Option B) ==');
  $id('apInit').value='0'; ev('apRecalc()');
  ok('confirm disabled with empty/zero initial', $id('apConfirmBtn').disabled===true);
  $id('apInit').value='200'; ev('apRecalc()');
  ok('confirm re-enabled with ₹200 initial', $id('apConfirmBtn').disabled===false);

  console.log('== 2c. Duration chips + custom durations + rounding ==');
  ev('apSetDur(6)');
  ok('6 months: monthly ₹216 (final row rounding) / Σ = 1,299', $id('apDuration').value==='6' && $id('apMonthly').textContent.indexOf('216')>-1 && $id('apScheduleSummary').textContent.indexOf('₹1,299')>-1);
  ev('apSetDur(12)');
  ok('12 months: monthly ₹108', $id('apMonthly').textContent.indexOf('108')>-1 && $id('apMonthly').textContent.indexOf('12 months')>-1);
  ev('apSetDur(3)');
  $id('apDuration').value='2'; ev('apRecalc()');
  ok('2 months: 649 + 650 (final absorbs ₹1 rounding)', $id('apScheduleSummary').textContent.indexOf('649 + 650')>-1 && $id('apMonthly').textContent.indexOf('649')>-1 && $id('apNote').textContent.indexOf('650')>-1);
  $id('apDuration').value='3'; ev('apRecalc()');
  ok('back to 3 months → ₹433 / exact split note', $id('apMonthly').textContent.indexOf('433')>-1 && $id('apNote').textContent.indexOf('exact split')>-1);

  console.log('== 3. CONFIRM OPTION B — access on INITIAL payment verification; plan auto-created ==');
  $id('apConfirmBtn').click();
  ok('approve overlay closed', !$id('approvePaymentOverlay').classList.contains('open'));
  ok('request approved', ev(`${reqSel(c1Id)}.status`)==='approved');
  ok('access granted per-course (isEnrolled)', ev("store.get('apex_progress_'+users.find(u=>u.username==='fasil').id).enrolled.includes('c1')")===true);
  ok('initial payment ₹200 recorded & VERIFIED', ev(`${reqSel(c1Id)}.payments.some(p=>p.kind==='initial'&&p.amount===200&&p.verified!==false)`)===true);
  ok('paidOf = 200 (initial only)', ev(`paidOf(${reqSel(c1Id)})`)===200);
  ok('remaining = ₹1,299', ev(`remainingOf(${reqSel(c1Id)})`)===1299);
  ok('NOT auto-marked fully paid (business rule)', ev(`${reqSel(c1Id)}.payStatus`)==='partial' && ev(`${reqSel(c1Id)}.payStatus`)!=='paid');
  ok('schedule created: isInit 200 + 3 × 433', ev(`${reqSel(c1Id)}.installments.length`)===4 && ev(`${reqSel(c1Id)}.installments.filter(i=>i.isInit).length`)===1 && ev(`${reqSel(c1Id)}.installments.filter(i=>!i.isInit).map(i=>i.amount).join(',')`)==='433,433,433');
  ok('isInit row already paid/verified', ev(`${reqSel(c1Id)}.installments.find(i=>i.isInit).status`)==='paid');
  ok('plan metadata: duration 3 · monthly ₹433', ev(`${reqSel(c1Id)}.planDuration`)===3 && ev(`${reqSel(c1Id)}.planMonthly`)===433);
  ok('installments due ~ monthly spacing', ev(`${reqSel(c1Id)}.installments[1].dueDate`)!==ev(`${reqSel(c1Id)}.installments[3].dueDate`));

  console.log('== 3b. STUDENT CAN START LEARNING IMMEDIATELY ==');
  logout(); login('fasil','student123');
  ev("openPlayer('c1',0,'courses')");
  ok('player opens for course 1 (access active)', $id('view-player').classList.contains('active') && ev('curLessonIdx')===0);
  ev(`toggleCompleteById('c1','${ev("flatLessons(byId('c1'))[0].id")}')`);
  ok('lesson 0 completable', ev("state.completed.filter(k=>k.indexOf('c1:')===0).length")===1);

  console.log('== 4. STUDENT DASHBOARD SHOWS FULL SPEC FIELD SET ==');
  ev("showView('dashboard')");
  const sum=$id('studentPaymentSummary').textContent;
  ['Total Course Fee','Initial Payment','Total Paid','Remaining to Collect','Duration','Monthly','Next Due','PAYMENT HISTORY','₹1,499','₹200','₹1,299','₹433','3 month'].forEach(t=>ok('dashboard includes: '+t, sum.indexOf(t)>-1));
  ok('dashboard includes access status', sum.indexOf('Access')>-1);

  console.log('== 5. BLOCKED ACCESS — PAYMENT INFO STILL FULLY VISIBLE ==');
  logout(); login('rema','teach123');
  ev(`(function(){const r=${reqSel(c1Id)};const inst=(r.installments||[]).find(i=>(i.amount-(Number(i.paidAmount)||0))>0);inst.dueDate=addDaysISO(todayISO(),-2);saveRequests();runAutoAccessSweep('test')})()`);
  ok('access auto-blocked once installment overdue (no manual staff action)', ev(`${reqSel(c1Id)}.accessBlocked`)===true && ev(`${reqSel(c1Id)}.blockedBy`)==='System (auto)');
  logout(); login('fasil','student123');
  ev("showView('dashboard')");
  const sum2=$id('studentPaymentSummary').textContent;
  ok('BLOCKED banner shown with reason', sum2.indexOf('automatically blocked')>-1);
  ['Total Course Fee','Initial Payment','Total Paid','Remaining to Collect','Duration','Monthly','Next Due','PAYMENT HISTORY','₹1,299','Initial payment'].forEach(t=>ok('blocked dashboard still shows: '+t, sum2.indexOf(t)>-1));
  ev("openPlayer('c1',0,'courses')");
  ok('player blocked: view-player NOT active', !$id('view-player').classList.contains('active'));
  ev(`toggleCompleteById('c1','${ev("flatLessons(byId('c1'))[1].id")}')`);
  ok('lessons not completable while blocked', ev("state.completed.filter(k=>k.indexOf('c1:')===0).length")===1);

  console.log('== 6. STAFF RECORDS INSTALLMENTS — ACCESS AUTO-RESTORES ON FINAL VERIFICATION ==');
  logout(); login('rema','teach123');
  ev("showView('student-payments')");
  ok('record inst 2 (₹433)', ev(`recordNextInstallment('${c1Id}')`)===true);
  ok('recording the overdue installment auto-restores access (balance may remain)', ev(`${reqSel(c1Id)}.accessBlocked`)===false);
  ok('record inst 3 (₹433)', ev(`recordNextInstallment('${c1Id}')`)===true);
  ok('record inst 4 (₹433)', ev(`recordNextInstallment('${c1Id}')`)===true);
  ok('balance cleared + Fully Paid', ev(`remainingOf(${reqSel(c1Id)})`)===0 && ev(`paymentStatusText(${reqSel(c1Id)})`).indexOf('Fully Paid')>-1);
  ok('access AUTO-restored on final verified payment (no manual restore exists)', ev(`${reqSel(c1Id)}.accessBlocked`)===false && !!ev(`${reqSel(c1Id)}.restoredAt`));
  logout(); login('fasil','student123');
  ev("openPlayer('c1',0,'courses')");
  ok('player opens again after restore', $id('view-player').classList.contains('active'));
  ev(`toggleCompleteById('c1','${ev("flatLessons(byId('c1'))[1].id")}')`);
  ok('resumes where stopped (lesson 1 completable)', ev("state.completed.filter(k=>k.indexOf('c1:')===0).length")===2);

  console.log('== 7. OPTION A — FULL PAYMENT PIPELINE (admin, c4) ==');
  logout(); login('admin','admin123');
  ev("showView('enroll-requests')");
  advBtn(c4Id).click(); advBtn(c4Id).click(); advBtn(c4Id).click(); /* → payment-confirmed, nothing booked */
  ok('nothing booked before approval (Option A unpaid)', ev(`paidOf(${reqSel(c4Id)})`)===0);
  advBtn(c4Id).click(); /* modal */
  ok('modal opens at payment-confirmed', $id('approvePaymentOverlay').classList.contains('open'));
  $id('apOptA').click();
  ok('Option A confirm announces full payment recording', $id('apConfirmBtn').textContent.indexOf('Confirm full payment')>-1);
  $id('apConfirmBtn').click();
  ok('approved + FULLY PAID (fee ₹5,999)', ev(`${reqSel(c4Id)}.status`)==='approved' && ev(`remainingOf(${reqSel(c4Id)})`)===0 && ev(`${reqSel(c4Id)}.payStatus`)==='paid' && ev(`paidOf(${reqSel(c4Id)})`)===5999);
  ok('full payment recorded & verified (kind full)', ev(`${reqSel(c4Id)}.payments.some(p=>p.kind==='full'&&p.amount===5999&&p.verified!==false)`)===true);
  ok('access granted', ev("store.get('apex_progress_'+users.find(u=>u.username==='fasil').id).enrolled.includes('c4')")===true);

  console.log('== 8. OPTION B — CUSTOM INITIAL + EVEN-SPLIT ROUNDING (c5, ₹1,299, 2 months) ==');
  logout(); login('admin','admin123');
  ev("showView('enroll-requests')");
  advBtn(c5Id).click(); advBtn(c5Id).click(); advBtn(c5Id).click(); advBtn(c5Id).click(); /* → modal (Option B default) */
  ok('modal opens, Option B default', $id('approvePaymentOverlay').classList.contains('open') && $id('apOptBTick').style.visibility==='visible');
  $id('apInit').value='250'; $id('apDuration').value='2'; ev('apRecalc()');
  ok('remaining = ₹1,049 · 2 equal months 524 + 525', $id('apRemaining').textContent==='₹1,049' && $id('apScheduleSummary').textContent.indexOf('524 + 525')>-1 && $id('apScheduleSummary').textContent.indexOf('₹1,049')>-1);
  $id('apConfirmBtn').click();
  ok('approved, initial ₹250 verified', ev(`${reqSel(c5Id)}.status`)==='approved' && ev(`paidOf(${reqSel(c5Id)})`)===250 && ev(`${reqSel(c5Id)}.payments.find(p=>p.kind==='initial').verified!==false`)===true);
  ok('plan auto-created: 524 + 525, duration 2, monthly 524', ev(`${reqSel(c5Id)}.installments.filter(i=>!i.isInit).map(i=>i.amount).join(',')`)==='524,525' && ev(`${reqSel(c5Id)}.planDuration`)===2 && ev(`${reqSel(c5Id)}.planMonthly`)===524);
  ok('Σ schedule + initial == fee (₹1,299)', ev(`${reqSel(c5Id)}.payments.filter(p=>p.verified!==false).reduce((a,p)=>a+p.amount,0) + ${reqSel(c5Id)}.installments.filter(i=>!i.isInit).reduce((a,i)=>a+Math.max(0,Number(i.amount)-Number(i.paidAmount||0)),0)`)===1299);
  ok('access granted for c5', ev("store.get('apex_progress_'+users.find(u=>u.username==='fasil').id).enrolled.includes('c5')")===true);

  console.log('== 9. STAFF UPDATE PAYMENT DATE (✏️) ==');
  const payId=ev(`${reqSel(c5Id)}.payments[0].id`);
  ev(`openPayDateEdit('${c5Id}','${payId}')`);
  ok('date editor opens with payment context', $id('payDateEditOverlay').classList.contains('open') && $id('payDateSub').textContent.indexOf('₹250')>-1);
  $id('payDateInput').value='2026-03-04';
  ev('savePayDateEdit()');
  ok('date editor closes + date updated', !$id('payDateEditOverlay').classList.contains('open') && ev(`${reqSel(c5Id)}.payments.find(p=>p.id==='${payId}').date`)===new Date('2026-03-04T12:00:00').getTime());
  ok('payment still verified (date edit does not alter verification)', ev(`${reqSel(c5Id)}.payments.find(p=>p.id==='${payId}').verified!==false`)===true);

  console.log('== 10. EDGE: FULLY COLLECTED FEE — Option B NOT OFFERED ==');
  /* c4 is fully collected now; the approval modal cannot be reopened (already approved) — inspect the modal guard instead */
  ev(`openApprovePayment('${c4Id}')`);
  ok('already-decided request cannot reopen the approval modal', !$id('approvePaymentOverlay').classList.contains('open'));

  const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
  console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
  if(realErrors.length) console.log('Unhandled errors:', realErrors);
  process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
}, 600);
