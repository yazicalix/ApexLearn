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
function adv(id){ document.querySelector(`[data-action="er-advance"][data-id="${id}"]`).click(); }

setTimeout(() => {
  console.log('== OFFLINE REQUEST (NO ONLINE PAYMENT ANYWHERE) ==');
  login('fasil','student123');
  ev("openEnrollRequest('c1')");
  ok('no payment inputs in request modal', !document.querySelector('#enrollReqOverlay input') && !document.getElementById('upiId'));
  ok('modal explains offline process', document.getElementById('enrollReqOverlay').textContent.includes('offline') && document.getElementById('enrollReqOverlay').textContent.includes('WhatsApp'));
  document.getElementById('enrollReqSubmitBtn').click();
  ok('request created: pending + Offline + awaiting', ev("enrollRequests.length")===1 && ev("enrollRequests[0].status")==='pending' && ev("enrollRequests[0].method")==='Offline' && ev("enrollRequests[0].payStatus")==='awaiting');
  const reqId=ev("enrollRequests[0].id");

  console.log('== PIPELINE: pending -> contacted -> payment-pending -> payment-confirmed -> approved ==');
  ev('doLogout()'); login('rema','teach123');
  ev("showView('enroll-requests')");
  ok('row shows Mark Contacted button', !!document.querySelector(`[data-action="er-advance"][data-id="${reqId}"]`) && document.querySelector(`[data-action="er-advance"][data-id="${reqId}"]`).textContent.includes('Mark Contacted'));
  ok('WhatsApp + Email contact links present (seeded phone/email)', !!document.querySelector(`a[href^="https://wa.me/919876543210"]`) && !!document.querySelector(`a[href^="mailto:fasil@example.com"]`));
  adv(reqId);
  ok('status = contacted + timestamp', ev(`enrollRequests.find(r=>r.id==='${reqId}').status`)==='contacted' && !!ev(`enrollRequests.find(r=>r.id==='${reqId}').contactedAt`));
  ok('next button = Mark Payment Pending', document.querySelector(`[data-action="er-advance"][data-id="${reqId}"]`).textContent.includes('Mark Payment Pending'));
  adv(reqId);
  ok('status = payment-pending', ev(`enrollRequests.find(r=>r.id==='${reqId}').status`)==='payment-pending');
  ok('next button = Confirm Payment', document.querySelector(`[data-action="er-advance"][data-id="${reqId}"]`).textContent.includes('Confirm Payment'));
  adv(reqId);
  ok('status = payment-confirmed, NOTHING booked yet (payment type chosen at approval)', ev(`enrollRequests.find(r=>r.id==='${reqId}').status`)==='payment-confirmed' && ev(`paidOf(enrollRequests.find(r=>r.id==='${reqId}'))`)===0 && ev(`enrollRequests.find(r=>r.id==='${reqId}').payStatus`)==='awaiting');
  ok('next button = Approve & Grant Access', document.querySelector(`[data-action="er-advance"][data-id="${reqId}"]`).textContent.includes('Approve'));
  // student sees stage meanings live
  ev('doLogout()'); login('fasil','student123');
  ev("showView('my-requests')");
  ok('student sees Payment Confirmed + meaning', document.getElementById('myReqList').textContent.includes('Payment Confirmed') && document.getElementById('myReqList').textContent.includes('approval in progress'));
  ok('still not enrolled before final approval', ev("isEnrolled('c1')")===false);
  ev('doLogout()'); login('rema','teach123');
  ev("showView('enroll-requests')");
  adv(reqId);
  ok('approval opens payment TYPE modal (Full vs Installment)', document.getElementById('approvePaymentOverlay').classList.contains('open'));
  document.getElementById('apOptA').click();
  document.getElementById('apConfirmBtn').click();
  ok('approved via pipeline', ev(`enrollRequests.find(r=>r.id==='${reqId}').status`)==='approved');
  ev('doLogout()'); login('fasil','student123');
  ok('access granted only after approval', ev("isEnrolled('c1')")===true);

  console.log('== DETAIL MODAL: PAYMENT + STUDENT + STATUS HISTORY ==');
  ev('doLogout()'); login('admin','admin123');
  ev("showView('enroll-requests')");
  document.querySelector('[data-action="er-filter"][data-id="all"]').click();
  document.querySelector(`[data-action="er-view"][data-id="${reqId}"]`).click();
  ok('detail modal opens', document.getElementById('requestDetailOverlay').classList.contains('open'));
  const det=document.getElementById('requestDetailBody').textContent;
  ok('offline payment details shown', det.includes('Payment Details (Offline)') && det.includes('Paid (verified offline)'));
  ok('status history timeline shown', det.includes('Status History') && det.includes('Request sent') && det.includes('Contacted') && det.includes('Payment details shared') && det.includes('Payment confirmed') && det.includes('Approved'));
  ok('student details with phone/email', det.includes('Student Details') && det.includes('9876543210') && det.includes('fasil@example.com'));
  ok('WhatsApp/Email/Call contact buttons in detail', det.includes('WhatsApp Student') && det.includes('Email Student') && det.includes('Call'));
  ok('request history section present', det.includes('Request History'));
  ev("document.getElementById('requestDetailOverlay').classList.remove('open')");

  console.log('== CANCEL FLOW (pre-approval stages) ==');
  ev('doLogout()'); login('fasil','student123');
  sendRequest('c4');
  const c4Id=ev("enrollRequests.find(r=>r.courseId==='c4'&&r.status==='pending').id");
  ev("showView('my-requests')");
  document.querySelector(`[data-action="myreq-cancel"][data-id="${c4Id}"]`).click();
  document.getElementById('confirmBtn').click();
  ok('cancelled while pending', ev(`enrollRequests.find(r=>r.id==='${c4Id}').status`)==='cancelled');
  ok('payStatus unpaid (never paid)', ev(`enrollRequests.find(r=>r.id==='${c4Id}').payStatus`)==='unpaid');
  // cancel AFTER payment-confirmed still allowed (pre-approval), refund pending
  sendRequest('c5');
  const c5Id=ev("enrollRequests.find(r=>r.courseId==='c5'&&r.status==='pending').id");
  ev('doLogout()'); login('admin','admin123');
  ev("showView('enroll-requests')");
  adv(c5Id); adv(c5Id); adv(c5Id);
  ok('c5 reached payment-confirmed', ev(`enrollRequests.find(r=>r.id==='${c5Id}').status`)==='payment-confirmed');
  ev('doLogout()'); login('fasil','student123');
  ev(`cancelMyRequest('${c5Id}')`);
  document.getElementById('confirmBtn').click();
  ok('cancel after payment-confirmed (nothing recorded) -> unpaid', ev(`enrollRequests.find(r=>r.id==='${c5Id}').status`)==='cancelled' && ev(`enrollRequests.find(r=>r.id==='${c5Id}').payStatus`)==='unpaid');
  ok('c5 never enrolled', ev("isEnrolled('c5')")===false);
  // cancelled excluded from admin active queue
  ev('doLogout()'); login('admin','admin123');
  ev("showView('enroll-requests')");
  ok('admin Active list excludes cancelled (no cancel buttons left)', !document.querySelector('[data-action="myreq-cancel"]') && !document.querySelector(`[data-action="er-advance"][data-id="${c4Id}"]`) && !document.querySelector(`[data-action="er-advance"][data-id="${c5Id}"]`));
  document.querySelector('[data-action="er-filter"][data-id="cancelled"]').click();
  ok('Cancelled filter shows both cancelled', document.getElementById('erList').textContent.includes('Cancelled'));

  console.log('== MANAGE STUDENTS: PHONE/EMAIL SAVE ==');
  ev("showView('manage-students')");
  ev("openStudentModal()");
  document.getElementById('sName').value='Contact Test';
  document.getElementById('sUsername').value='contacttest';
  document.getElementById('sPassword').value='test123';
  document.getElementById('sPhone').value='9000011111';
  document.getElementById('sEmail').value='ct@example.com';
  ev('saveStudentForm()');
  ok('phone+email saved on student', ev("users.find(u=>u.username==='contacttest').phone")==='9000011111' && ev("users.find(u=>u.username==='contacttest').email")==='ct@example.com');
  const ctId=ev("users.find(u=>u.username==='contacttest').id");
  ev(`deleteStudentFlow('${ctId}')`);
  document.getElementById('confirmBtn').click();
  ok('temp student cleaned up', !ev("users.find(u=>u.username==='contacttest')"));

  console.log('== ACCESS GUARDS ==');
  ev('doLogout()'); login('fasil','student123');
  ok('student nav has NO enroll-requests', !document.querySelector('#sideNav [data-nav="enroll-requests"]'));
  ev("showView('enroll-requests')");
  ok('student blocked from enroll-requests view', !document.getElementById('view-enroll-requests').classList.contains('active'));
  ev(`openRequestDetail('${reqId}')`);
  ok('student blocked from request detail modal', !document.getElementById('requestDetailOverlay').classList.contains('open'));
  ev('doLogout()'); login('rema','teach123');
  ev("showView('my-requests')");
  ok('teacher blocked from my-requests', !document.getElementById('view-my-requests').classList.contains('active'));

  const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
  console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
  if(realErrors.length) console.log('Unhandled errors:', realErrors);
  process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
}, 600);
