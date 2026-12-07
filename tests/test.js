const fs = require('fs');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync('/home/user/lms-web-app/index.html','utf8');
const errors = [];
const dom = new JSDOM(html, { url:'http://localhost', runScripts:'dangerously', pretendToBeVisual:true });
const { window } = dom;
const { document } = window;
window.addEventListener('error', e => errors.push(e.message));
const ev = s => window.eval(s);
let pass=0, fail=0;
const ok = (name, cond) => { if(cond){pass++; console.log('  PASS', name)} else {fail++; console.log('  FAIL', name)} };

setTimeout(() => {
  console.log('== INIT RENDER ==');
  ok('no JS errors on load', errors.length===0 || errors.every(m=>/scrollTo|Not implemented/i.test(m)));
  if(errors.length) console.log('   (raw errors:', errors, ')');
  ok('9 course cards rendered', document.querySelectorAll('#courseGrid .course-card').length===9);
  ok('stats rendered (4)', document.querySelectorAll('#statsRow .stat').length===4);
  ok('leaderboard 6 rows', document.querySelectorAll('#leaderboard .leader-row').length===6);
  ok('continue learning has items', document.querySelectorAll('#continueList .continue-item').length===2);
  ok('batches rendered (3)', document.querySelectorAll('#batchesRow .batch-card').length===3);
  ok('teachers rendered (6)', document.querySelectorAll('#teacherGrid .teacher-card').length===6);
  ok('badges rendered (6)', document.querySelectorAll('#badgesRow .badge-item').length===6);
  const statsTxt = document.getElementById('statsRow').textContent;
  ok('quiz stat shows percent or dash (not wrong /10 scale)', !statsTxt.includes('/ 10'));

  console.log('== DETAIL MODAL + ENROLL ==');
  document.querySelector('#courseGrid [data-action="open-detail"]').click();
  ok('detail modal opens', document.getElementById('detailOverlay').classList.contains('open'));
  ok('modal title set', document.getElementById('modalTitle').textContent.length>3);
  ev('closeDetail()');
  ev("enrollCourse('c1')");
  ok('c1 enrolled', ev("isEnrolled('c1')")===true);
  ok('myBadge updated to 3', document.getElementById('myBadge').textContent==='3');
  ev("enrollCourse('c1')");
  ok('double-enroll prevented', ev("state.enrolled.filter(x=>x==='c1').length")===1);

  console.log('== PREVIEW PAYWALL (v1 auto-enroll bug) ==');
  ev("openPlayer('c4', undefined, 'courses')");
  ok('NOT auto-enrolled into paid c4', ev("isEnrolled('c4')")===false);
  ok('preview banner visible', document.getElementById('previewBanner').classList.contains('show'));
  ok('player on first lesson', ev('curLessonIdx')===0);
  ev('loadLesson(2)');
  ok('locked lesson blocked (still idx 0)', ev('curLessonIdx')===0);
  ok('detail modal opened for locked lesson', document.getElementById('detailOverlay').classList.contains('open'));
  ev('closeDetail()');
  document.querySelector('[data-action="enroll-current"]').click();
  ok('enroll-current opens request modal', document.getElementById('enrollReqOverlay').classList.contains('open'));
  document.getElementById('enrollReqSubmitBtn').click();
  ok('request alone does NOT enroll', ev("isEnrolled('c4')")===false);
  ev("grantEnrollmentFromRequest(enrollRequests[enrollRequests.length-1])");
  ev("(()=>{const p=store.get('apex_progress_'+users.find(u=>u.username==='fasil').id);state.enrolled=[...new Set([...state.enrolled,...p.enrolled])];state.enrolledAt=p.enrolledAt;save();openPlayer('c4',0,'courses')})()");
  ok('enroll-current works after approval', ev("isEnrolled('c4')")===true);
  ok('banner hidden after approval', !document.getElementById('previewBanner').classList.contains('show'));
  ev('loadLesson(2)');
  ok('lesson 2 unlocked after approval', ev('curLessonIdx')===2);

  console.log('== COMPLETE TOGGLE ==');
  const before = ev("state.completed.length");
  document.getElementById('completeBtn').click();
  ok('mark complete adds lesson', ev('state.completed.length')===before+1);
  ok('button synced to Completed', document.getElementById('completeBtn').textContent.includes('Completed'));
  document.getElementById('completeBtn').click();
  ok('undo removes lesson', ev('state.completed.length')===before);

  console.log('== QUIZ FLOW + SCORING (v1 scale bug) ==');
  ev("openPlayer('c3', 5, 'courses')"); // quiz lesson idx 5 (answers: 1,1,2)
  ok('quiz area shown', document.getElementById('quizArea').style.display==='block');
  ev('answerQuiz(1)'); ev('quizState.idx++'); ev('renderQuizQ()');
  ev('answerQuiz(1)'); ev('quizState.idx++'); ev('renderQuizQ()');
  ev('answerQuiz(2)'); ev('quizState.idx++'); ev('renderQuizQ()');
  ok('quiz result shows 3/3 (100%)', document.getElementById('quizArea').textContent.includes('100%'));
  ok('quiz percent stored =100', ev("state.quiz['c3:c3b3']")===100);
  ok('quiz lesson auto-completed', ev("state.completed.includes('c3:c3b3')")===true);
  ok('completeBtn synced after quiz (v1 bug)', document.getElementById('completeBtn').textContent.includes('Completed'));
  ev('renderDashboard()');
  ok('Quiz Star badge unlocked at 100%', document.getElementById('badgesRow').textContent.includes('Quiz Star') && !document.querySelectorAll('#badgesRow .badge-item')[3].classList.contains('locked'));

  console.log('== SEARCH SYNC ==');
  ev("onTopSearch('python')");
  ok('search switches to courses view', document.getElementById('view-courses').classList.contains('active'));
  ok('filtered to python courses (2)', document.querySelectorAll('#courseGrid .course-card').length===2);
  ok('search-info bar visible', document.getElementById('searchInfo').classList.contains('show'));
  document.querySelector('[data-action="clear-search"]').click();
  ok('clear-search restores all', document.querySelectorAll('#courseGrid .course-card').length===9);

  console.log('== TEACHER: CREATE COURSE + XSS ==');
  ev("setRole('teacher')");
  ok('add-course nav visible for teacher', document.getElementById('navAddCourse').style.display!=='none');
  document.getElementById('fTitle').value = 'Test <script>alert(1)<\/script> Course';
  document.getElementById('fTeacher').value = "O'Brien";
  document.getElementById('fPrice').value = '0';
  ev("createCourse({preventDefault(){}})");
  const first = ev('COURSES[0]');
  ok('course created at top', !!first && first.title.includes('Test'));
  ok('free course oldPrice = 0 (v1 fake-strike bug)', first.oldPrice===0);
  ok('lesson IDs unique to course', first.chapters[0].lessons[0].id.startsWith(first.id));
  ev("activeCat='All'; searchQ=''; renderCourses()");
  const gridHTML = document.getElementById('courseGrid').innerHTML;
  ok('XSS escaped in grid', gridHTML.includes('&lt;script&gt;') && !gridHTML.includes('<script>alert'));
  ok('no script element injected in grid', document.querySelectorAll('#courseGrid script').length===0);
  ok('preview card rendered safely', document.getElementById('formPreview').innerHTML.length>50);

  console.log('== PROFILE / CERT / THEME ==');
  document.getElementById('pName').value = 'Aisha K';
  document.getElementById('pGoal').value = 'Class 10';
  ev('saveProfile()');
  ok('profile name applied', document.getElementById('userNameLbl').textContent==='Aisha K');
  ev("openCert('c3')");
  ok('certificate uses profile name', document.getElementById('certName').textContent==='Aisha K');
  ev('toggleTheme()');
  ok('theme toggles to light', document.documentElement.getAttribute('data-theme')==='light');
  ev('toggleTheme()');
  ok('theme toggles back to dark', document.documentElement.getAttribute('data-theme')==='dark');

  console.log('== MISC GUARDS ==');
  ev("openPlayer('c2',0,'mylearning')");
  ev('stepLesson(-1)');
  ok('prev at first lesson safe', ev('curLessonIdx')===0);
  ev('toggleFs()'); // jsdom has no fullscreen API - must not throw
  ok('fullscreen toggle does not throw', true);
  ev('loadLesson(99)');
  ok('out-of-range lesson ignored', ev('curLessonIdx')===0);
  ev("showView('dashboard')");
  ok('back nav works', document.getElementById('view-dash-teacher').classList.contains('active'));

  const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
  console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
  if(realErrors.length) console.log('Unhandled errors:', realErrors);
  process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
}, 600);
