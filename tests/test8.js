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
function advanceAll(id){ for(let i=0;i<4;i++){ const b=document.querySelector(`[data-action="er-advance"][data-id="${id}"]`); if(!b)break; b.click(); const m=document.getElementById('approvePaymentOverlay'); if(m&&m.classList.contains('open')){document.getElementById('apOptA').click();document.getElementById('apConfirmBtn').click();} } }

setTimeout(() => {
  console.log('== STUDENT: REQUEST FIRST (OFFLINE), NO INSTANT ACCESS ==');
  login('fasil','student123');
  ok('fasil NOT enrolled in c1 initially', ev("isEnrolled('c1')")===false);
  ev("openEnrollRequest('c1')");
  ok('request modal opens', document.getElementById('enrollReqOverlay').classList.contains('open'));
  ok('modal shows course + fee (offline)', document.getElementById('enrollReqTitle').textContent.includes('Class 10 Mathematics') && document.getElementById('enrollReqTotal').textContent.includes('₹') && document.getElementById('enrollReqOverlay').textContent.includes('offline'));
  ok('no online payment field in modal', !document.getElementById('upiId') && !document.querySelector('#enrollReqOverlay input'));
  ok('still not enrolled before sending', ev("isEnrolled('c1')")===false);
  document.getElementById('enrollReqSubmitBtn').click();
  ok('modal closed after sending request', !document.getElementById('enrollReqOverlay').classList.contains('open'));
  ok('sending request does NOT enroll', ev("isEnrolled('c1')")===false);
  ok('pending request created (offline, awaiting)', ev("enrollRequests.filter(r=>r.courseId==='c1'&&r.status==='pending').length")===1 && ev("enrollRequests[0].method")==='Offline' && ev("enrollRequests[0].payStatus")==='awaiting');
  ok('request amount = course fee + ref', ev("enrollRequests[0].amount")===ev("byId('c1').price") && !!ev("enrollRequests[0].payRef"));
  ok('request persisted in store', ev("store.get('apex_enroll_requests',[])").length===1);
  ev("openEnrollRequest('c4')"); document.getElementById('enrollReqSubmitBtn').click();
  ok('second pending request (c4)', ev("enrollRequests.filter(r=>r.status==='pending').length")===2);
  ev("openPlayer('c1',0,'courses')");
  ev('loadLesson(1)');
  ok('pending: lesson2 preview-locked (stays 0)', ev('curLessonIdx')===0);
  ev(`toggleCompleteById('c1','${ev("flatLessons(byId('c1'))[0].id")}')`);
  ok('pending: cannot complete lessons', ev("state.completed.filter(k=>k.indexOf('c1:')===0).length")===0);
  ev("showView('courses')"); ev('renderCourses()');
  const c1Card=[...document.querySelectorAll('#courseGrid .course-card')].find(c=>c.textContent.includes('Class 10 Mathematics'));
  ok('card shows Request Pending', !!c1Card && c1Card.textContent.includes('Request Pending'));
  ev('doLogout()');

  console.log('== TEACHER (rema): SEES ONLY OWN REQUESTS, REJECTS c1 ==');
  login('rema','teach123');
  ok('teacher nav has Enrollment Requests', !!document.querySelector('#sideNav [data-nav="enroll-requests"]'));
  ok('badge shows 1 active (own courses)', !!document.getElementById('enrollBadge') && document.getElementById('enrollBadge').textContent==='1');
  ev("showView('enroll-requests')");
  ok('enroll-requests view active', document.getElementById('view-enroll-requests').classList.contains('active'));
  ok('page title = Enrollment Requests', document.getElementById('pageTitle').textContent==='Enrollment Requests');
  const erText=document.getElementById('erList').textContent;
  ok('rema sees fasil c1 request', erText.includes('Fasil') && erText.includes('Class 10 Mathematics'));
  ok('rema does NOT see c4 request (other teacher)', !erText.includes('JEE Advanced'));
  ok('summary Pending = 1', document.getElementById('erSummary').textContent.includes('Pending: 1'));
  const c4ReqId=ev("enrollRequests.find(r=>r.courseId==='c4').id");
  ev(`decideEnrollment('${c4ReqId}',true)`);
  ok('rema cannot approve other teacher request (guard)', ev(`enrollRequests.find(r=>r.id==='${c4ReqId}').status`)==='pending');
  const c1ReqId=ev("enrollRequests.find(r=>r.courseId==='c1'&&r.status==='pending').id");
  document.querySelector(`[data-action="er-reject"][data-id="${c1ReqId}"]`).click();
  ok('reject opens confirm', document.getElementById('confirmOverlay').classList.contains('open'));
  document.getElementById('confirmBtn').click();
  ok('request rejected', ev(`enrollRequests.find(r=>r.id==='${c1ReqId}').status`)==='rejected');
  ok('badge back to 0', document.getElementById('enrollBadge').textContent==='0');
  ev('doLogout()');

  console.log('== STUDENT: REJECTED STATE + RE-APPLY ==');
  login('fasil','student123');
  ok('still not enrolled after rejection', ev("isEnrolled('c1')")===false);
  ev('renderCourses()');
  const c1Card2=[...document.querySelectorAll('#courseGrid .course-card')].find(c=>c.textContent.includes('Class 10 Mathematics'));
  ok('card shows Rejected · Enroll Again', !!c1Card2 && c1Card2.textContent.includes('Rejected'));
  ev("openEnrollRequest('c1')"); document.getElementById('enrollReqSubmitBtn').click();
  ok('re-application creates new pending request', ev("enrollRequests.filter(r=>r.courseId==='c1'&&r.status==='pending').length")===1 && ev("isEnrolled('c1')")===false);
  ev('doLogout()');

  console.log('== TEACHER: FULL OFFLINE PIPELINE -> APPROVAL GRANTS ACCESS ==');
  login('rema','teach123');
  ev("showView('enroll-requests')");
  const c1Req2=ev("enrollRequests.find(r=>r.courseId==='c1'&&r.status==='pending').id");
  advanceAll(c1Req2);
  ok('pipeline walked to approved', ev(`enrollRequests.find(r=>r.id==='${c1Req2}').status`)==='approved');
  ok('decidedBy recorded', ev(`enrollRequests.find(r=>r.id==='${c1Req2}').decidedBy`)==='Rema Teacher');
  ok('enrollment granted in student progress store', !!ev("store.get('apex_progress_'+users.find(u=>u.username==='fasil').id).enrolledAt['c1']"));
  ev('doLogout()');
  login('fasil','student123');
  ok('fasil now enrolled in c1', ev("isEnrolled('c1')")===true);
  ok('c4 still pending (not enrolled)', ev("isEnrolled('c4')")===false);
  ev("showView('dashboard')");
  ok('approved course on dashboard widget', document.getElementById('dailyLessons').textContent.includes('Class 10 Mathematics'));
  ev("openPlayer('c1',0,'courses')");
  ok('lesson0 plays after approval', ev('curLessonIdx')===0);
  ev('loadLesson(1)');
  ok('lesson1 unlocked (day0 daily pair)', ev('curLessonIdx')===1);
  ev(`toggleCompleteById('c1','${ev("flatLessons(byId('c1'))[0].id")}')`);
  ok('can complete lesson after approval', ev("state.completed.filter(k=>k.indexOf('c1:')===0).length")===1);
  ev('doLogout()');

  console.log('== ADMIN: SEES ALL + PIPELINE ANY ==');
  login('admin','admin123');
  ev("showView('enroll-requests')");
  ok('admin sees all active requests (c4 pending)', document.getElementById('erList').textContent.includes('JEE Advanced'));
  ok('admin summary Pending = 1', document.getElementById('erSummary').textContent.includes('Pending: 1'));
  const c4Req=ev("enrollRequests.find(r=>r.courseId==='c4'&&r.status==='pending').id");
  advanceAll(c4Req);
  ok('admin pipeline approved c4', ev(`enrollRequests.find(r=>r.id==='${c4Req}').status`)==='approved');
  ev('doLogout()');
  login('fasil','student123');
  ok('fasil enrolled in c4 after admin approval', ev("isEnrolled('c4')")===true);

  console.log('== STUDENT BLOCKED FROM REQUESTS VIEW ==');
  ok('student nav has NO enroll-requests item', !document.querySelector('#sideNav [data-nav="enroll-requests"]'));
  ev("showView('enroll-requests')");
  ok('student blocked from enroll-requests', !document.getElementById('view-enroll-requests').classList.contains('active') && document.getElementById('view-dash-student').classList.contains('active'));
  setHash('#/enroll-requests');
  ok('student hash attack blocked', !document.getElementById('view-enroll-requests').classList.contains('active'));

  const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
  console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
  if(realErrors.length) console.log('Unhandled errors:', realErrors);
  process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
}, 600);
