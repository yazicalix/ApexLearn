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
function setHash(h){ window.location.hash=h; window.dispatchEvent(new window.Event('hashchange')); }
function sendRequest(cid){ ev(`openEnrollRequest('${cid}')`); document.getElementById('enrollReqSubmitBtn').click(); }
function advBtn(id){ return document.querySelector(`[data-action="er-advance"][data-id="${id}"]`); }
function advanceAll(id){ for(let i=0;i<5;i++){ const b=advBtn(id); if(!b)break; b.click(); const m=document.getElementById('approvePaymentOverlay'); if(m&&m.classList.contains('open')){document.getElementById('apOptA').click();document.getElementById('apConfirmBtn').click();} } }
const reqOf = cid => `enrollRequests.find(r=>r.courseId==='${cid}'&&r.studentId===users.find(u=>u.username==='fasil').id)`;

setTimeout(() => {
  console.log('== SETUP: fasil requests c1 (installments), c4 (full), c5 (pending) ==');
  login('fasil','student123');
  sendRequest('c1'); sendRequest('c4'); sendRequest('c5');
  ok('3 requests created', ev("enrollRequests.length")===3);
  const c1Id=ev(reqOf('c1')+".id"), c4Id=ev(reqOf('c4')+".id"), c5Id=ev(reqOf('c5')+".id");
  const price=ev("byId('c1').price");
  ok('c1 request has payment fields (plan full, paid 0)', ev(`${reqOf('c1')}.paymentPlan`)==='full' && ev(`${reqOf('c1')}.paidAmount`)===0 && Array.isArray(ev(`${reqOf('c1')}.installments`)));

  console.log('== TEACHER: STUDENT PAYMENT MANAGEMENT + SET INSTALLMENT PLAN (UI) ==');
  ev('doLogout()'); login('rema','teach123');
  ok('teacher nav has Student Payments', !!document.querySelector('#sideNav [data-nav="student-payments"]'));
  ev("showView('student-payments')");
  ok('payments view active + title', document.getElementById('view-student-payments').classList.contains('active') && document.getElementById('pageTitle').textContent==='Student Payment Management');
  ok('rema sees only own-course payments (no JEE c4)', document.getElementById('pmList').textContent.includes('Class 10 Mathematics') && !document.getElementById('pmList').textContent.includes('JEE Advanced'));
  ok('summary shows Remaining to Collect / Total Paid', document.getElementById('pmSummary').textContent.includes('Remaining to Collect') && document.getElementById('pmSummary').textContent.includes('Total Paid'));
  ok('c1 row shows Total Course Fee + Remaining to Collect + Next Due', document.getElementById('pmList').textContent.includes('Total Course Fee') && document.getElementById('pmList').textContent.includes('Remaining to Collect') && document.getElementById('pmList').textContent.includes('Next Due'));
  ok('setPlan with 1 installment refused', ev(`setInstallmentPlan('${c1Id}',1,'','30')`)===false);
  document.getElementById('spInstCount_'+c1Id).value='3';
  document.getElementById('spInstFirst_'+c1Id).value=ev("addDaysISO(todayISO(),30)");
  document.getElementById('spInstInterval_'+c1Id).value='30';
  document.querySelector(`#pmList [data-action="pay-setplan"][data-id="${c1Id}"]`).click();
  ok('plan = installments, 3 scheduled', ev(`${reqOf('c1')}.paymentPlan`)==='installments' && ev(`${reqOf('c1')}.installments.length`)===3);
  ok('installment amounts sum to fee', ev(`${reqOf('c1')}.installments.reduce((a,i)=>a+i.amount,0)`)===price);
  ok('next due = first date (+30d)', ev(`nextDueDateOf(${reqOf('c1')})`)===ev("addDaysISO(todayISO(),30)"));
  ok('dates spaced 30d', ev(`${reqOf('c1')}.installments[1].dueDate`)===ev("addDaysISO(todayISO(),60)"));
  ok('sweep never blocks a non-approved request', ev(`(function(){const r=${reqOf('c1')};r.installments[0].dueDate=addDaysISO(todayISO(),-5);saveRequests();runAutoAccessSweep('test');const b=r.accessBlocked;r.installments[0].dueDate=addDaysISO(todayISO(),30);saveRequests();return b})()`)===false);

  console.log('== PIPELINE: first installment recorded at Confirm step, then approve ==');
  ev("showView('enroll-requests')");
  advBtn(c1Id).click();
  ok('pending -> contacted', ev(`${reqOf('c1')}.status`)==='contacted');
  advBtn(c1Id).click();
  ok('contacted -> payment-pending', ev(`${reqOf('c1')}.status`)==='payment-pending');
  ok('button label = Record Next Installment', advBtn(c1Id).textContent.includes('Record Next Installment'));
  const inst1Amt=ev(`${reqOf('c1')}.installments[0].amount`);
  advBtn(c1Id).click();
  ok('advance records 1st installment (paidOf = inst1)', ev(`paidOf(${reqOf('c1')})`)===inst1Amt);
  ok('status payment-confirmed + payStatus partial', ev(`${reqOf('c1')}.status`)==='payment-confirmed' && ev(`${reqOf('c1')}.payStatus`)==='partial');
  ok('balance = fee - inst1', ev(`remainingOf(${reqOf('c1')})`)===price-inst1Amt);
  advBtn(c1Id).click();
  ok('approval opens payment TYPE modal (Full vs Installment)', document.getElementById('approvePaymentOverlay').classList.contains('open') && document.getElementById('apOptA').textContent.includes('Full Payment') && document.getElementById('apOptB').textContent.includes('Installment Payment'));
  document.getElementById('apConfirmBtn').click();
  ok('approved with balance remaining', ev(`${reqOf('c1')}.status`)==='approved' && ev(`remainingOf(${reqOf('c1')})`)>0);

  console.log('== ADMIN: c4 FULL PAYMENT PIPELINE (regression) ==');
  ev('doLogout()'); login('admin','admin123');
  ev("showView('enroll-requests')");
  advanceAll(c4Id);
  ok('c4 approved + fully paid', ev(`${reqOf('c4')}.status`)==='approved' && ev(`remainingOf(${reqOf('c4')})`)===0 && ev(`${reqOf('c4')}.payStatus`)==='paid');

  console.log('== STUDENT: DASHBOARD PAYMENT SUMMARY + LEARNING STARTS ==');
  ev('doLogout()'); login('fasil','student123');
  ev("showView('dashboard')");
  const sum=document.getElementById('studentPaymentSummary').textContent;
  ok('summary card shows the six spec figures + next due', sum.includes('Total Course Fee') && sum.includes('Initial Payment') && sum.includes('Installment Payments') && sum.includes('Total Paid') && sum.includes('Remaining to Collect') && sum.includes('Overpaid Amount') && sum.includes('Next Due'));
  ok('summary shows Partially Paid + Access Active', sum.includes('Partially Paid') && sum.includes('Access Active'));
  ok('summary shows installment history', sum.includes('Installment 1') && sum.includes('Installment 2'));
  ok('enrolled in c1 + c4', ev("isEnrolled('c1')")&&ev("isEnrolled('c4')"));
  ev("openPlayer('c1',0,'courses')");
  ok('c1 lesson0 plays', document.getElementById('view-player').classList.contains('active') && ev('curLessonIdx')===0);
  ev(`toggleCompleteById('c1','${ev("flatLessons(byId('c1'))[0].id")}')`);
  ok('lesson0 completed pre-block', ev("state.completed.filter(k=>k.indexOf('c1:')===0).length")===1);

  console.log('== TEACHER: PARTIAL INSTALLMENT RECORD + BLOCK ACCESS (UI) ==');
  ev('doLogout()'); login('rema','teach123');
  const inst2=ev(`${reqOf('c1')}.installments[1]`);
  const half=Math.floor(inst2.amount/2);
  ok('rema cannot manage c4 payments (other teacher)', ev(`canDecideRequest(${reqOf('c4')})`)===false && ev(`recordNextInstallment('${c4Id}')`)===false);
  ok('record partial inst2 payment', ev(`recordInstallmentPayment('${c1Id}','${inst2.id}',${half})`)===true);
  ok('inst2 = partial, paidOf updated', ev(`${reqOf('c1')}.installments[1].status`)==='partial' && ev(`paidOf(${reqOf('c1')})`)===inst1Amt+half);
  ev(`(function(){const r=${reqOf('c1')};const inst=(r.installments||[]).find(i=>(i.amount-(Number(i.paidAmount)||0))>0);inst.dueDate=addDaysISO(todayISO(),-4);saveRequests();runAutoAccessSweep('test')})()`);
  ev("showView('student-payments')");
  ok('installment past due + unverified → access auto-blocked by the engine', ev(`${reqOf('c1')}.accessBlocked`)===true && ev(`${reqOf('c1')}.blockedBy`)==='System (auto)' && !!ev(`${reqOf('c1')}.blockedAt`));
  ok('payBadge shows 1 blocked', document.getElementById('payBadge') && document.getElementById('payBadge').textContent==='1');
  ok('spSummary Auto-blocked = 1', document.getElementById('pmSummary').textContent.includes('Auto-blocked: 1'));

  console.log('== STUDENT: BLOCKED — LESSONS LOCKED, PROGRESS SAFE, OTHER COURSE FINE ==');
  ev('doLogout()'); login('fasil','student123');
  ok('still enrolled in c1 (history kept)', ev("isEnrolled('c1')")===true);
  ok('isCourseBlockedFor c1 = true, c4 = false', ev("isCourseBlockedFor('c1')")===true && ev("isCourseBlockedFor('c4')")===false);
  ok('completed lesson preserved in store', ev("store.get('apex_progress_'+users.find(u=>u.username==='fasil').id).completed.filter(k=>k.indexOf('c1:')===0).length")===1);
  ev("openPlayer('c1',0,'courses')");
  ok('openPlayer blocked: player view NOT active', !document.getElementById('view-player').classList.contains('active'));
  ev("curCourse=byId('c1');curLessonIdx=0");
  ev('loadLesson(1)');
  ok('loadLesson blocked: index unchanged', ev('curLessonIdx')===0);
  ev(`toggleCompleteById('c1','${ev("flatLessons(byId('c1'))[1].id")}')`);
  ok('toggleComplete blocked: no new completion', ev("state.completed.filter(k=>k.indexOf('c1:')===0).length")===1);
  ev("showView('dashboard')");
  ok('dashboard daily widget shows blocked notice', document.getElementById('dailyLessons').textContent.includes('Blocked due to pending payments'));
  const sum2=document.getElementById('studentPaymentSummary').textContent;
  ok('summary shows BLOCKED banner + pending balance', sum2.includes('automatically blocked') && sum2.includes('Pending balance'));
  ev("showView('my-requests')");
  ok('my-requests shows Blocked pill + Access Blocked button', document.getElementById('myReqList').textContent.includes('Blocked') && !!document.querySelector('[data-action="blocked-info"][data-id="c1"]'));
  ev("showView('courses')"); ev('renderCourses()');
  const c1Card=[...document.querySelectorAll('#courseGrid .course-card')].find(c=>c.textContent.includes('Class 10 Mathematics'));
  ok('course card shows Access Blocked', !!c1Card && c1Card.textContent.includes('Access Blocked'));
  ev("openPlayer('c4',0,'courses')");
  ok('c4 still accessible (independent control)', document.getElementById('view-player').classList.contains('active'));
  ev(`toggleCompleteById('c4','${ev("flatLessons(byId('c4'))[0].id")}')`);
  ok('c4 lesson completable while c1 blocked', ev("state.completed.filter(k=>k.indexOf('c4:')===0).length")===1);
  ok('student nav has NO student-payments', !document.querySelector('#sideNav [data-nav="student-payments"]'));
  ev("showView('student-payments')");
  ok('student blocked from payments view', !document.getElementById('view-student-payments').classList.contains('active'));
  setHash('#/student-payments');
  ok('student hash attack blocked', !document.getElementById('view-student-payments').classList.contains('active'));

  console.log('== TEACHER: CLEAR BALANCE, STILL BLOCKED UNTIL MANUAL RESTORE ==');
  ev('doLogout()'); login('rema','teach123');
  ok('record rest of inst2', ev(`recordNextInstallment('${c1Id}')`)===true);
  ok('record inst3 (final)', ev(`recordNextInstallment('${c1Id}')`)===true);
  ok('balance cleared + Fully Paid status', ev(`remainingOf(${reqOf('c1')})`)===0 && ev(`paymentStatusText(${reqOf('c1')})`).includes('Fully Paid'));
  ok('cleared balance auto-restores access — no manual restore step exists', ev(`${reqOf('c1')}.accessBlocked`)===false);
  ok('payments persisted in store', ev("store.get('apex_enroll_requests',[]).find(r=>r.id==='"+c1Id+"').paidAmount")===price);
  ev("showView('student-payments')");
  ok('access already restored automatically with balance cleared', ev(`${reqOf('c1')}.accessBlocked`)===false && !!ev(`${reqOf('c1')}.restoredAt`) && !!ev(`${reqOf('c1')}.restoredBy`));

  console.log('== STUDENT: ACCESS RESTORED, RESUMES FROM SAME PLACE ==');
  ev('doLogout()'); login('fasil','student123');
  ok('no longer blocked', ev("isCourseBlockedFor('c1')")===false);
  ev("openPlayer('c1',0,'courses')");
  ok('player opens again', document.getElementById('view-player').classList.contains('active'));
  ok('lesson0 completion still intact', ev("state.completed.filter(k=>k.indexOf('c1:')===0).length")===1);
  ev(`toggleCompleteById('c1','${ev("flatLessons(byId('c1'))[1].id")}')`);
  ok('lesson1 completable after restore (resume)', ev("state.completed.filter(k=>k.indexOf('c1:')===0).length")===2);
  ev("showView('dashboard')");
  ok('summary now Fully Paid / Access Active', document.getElementById('studentPaymentSummary').textContent.includes('Fully Paid'));

  console.log('== ADMIN: DETAIL MODAL (SCHEDULE + HISTORY + TIMELINE) + OVERDUE ==');
  ev('doLogout()'); login('admin','admin123');
  ev(`openRequestDetail('${c1Id}')`);
  ok('detail modal opens', document.getElementById('requestDetailOverlay').classList.contains('open'));
  const det=document.getElementById('requestDetailBody').textContent;
  ok('schedule + history sections', det.includes('Installment Schedule') && det.includes('Installment Payment History'));
  ok('amount paid / balance / next due lines', det.includes('Amount paid') && det.includes('Remaining balance') && det.includes('Next payment due'));
  ok('timeline has blocked + restored', det.includes('Access blocked') && det.includes('Access restored'));
  ok('payment history lists recorded payments', det.includes('Installment payment (offline)'));
  ev("document.getElementById('requestDetailOverlay').classList.remove('open')");
  ok('overdue plan: first due in past flagged Overdue', ev(`setInstallmentPlan('${c5Id}',2,addDaysISO(todayISO(),-5),30)`)===true && ev(`installmentHistoryHtml(${reqOf('c5')},true)`).includes('Overdue'));
  ok('c5 next due in the past', ev(`nextDueDateOf(${reqOf('c5')})`)===ev("addDaysISO(todayISO(),-5)"));

  const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
  console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
  if(realErrors.length) console.log('Unhandled errors:', realErrors);
  process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
}, 600);
