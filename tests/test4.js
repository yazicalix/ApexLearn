const fs = require('fs');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync('/home/user/lms-web-app/index.html','utf8');
const errors = [];
function makeDom(seed){
  return new JSDOM(html, { url:'http://localhost', runScripts:'dangerously', pretendToBeVisual:true,
    beforeParse(w){ if(seed){ Object.entries(seed).forEach(([k,v])=>{ try{w.localStorage.setItem(k,v)}catch(e){} }); } } });
}
const dom = makeDom(null);
const { window } = dom; const { document } = window;
window.addEventListener('error', e => errors.push(e.message));
const ev = s => window.eval(s);
let pass=0, fail=0;
const ok = (name, cond) => { if(cond){pass++; console.log('  PASS', name)} else {fail++; console.log('  FAIL', name)} };
function login(u,p){ document.getElementById('loginId').value=u; document.getElementById('loginPass').value=p; return ev("handleLogin({preventDefault(){}})"); }
const navVis = id => { const e=document.getElementById(id); return !!e && e.style.display!=='none'; };

setTimeout(() => {
  console.log('== LOCKED STATE (logged out) ==');
  ok('body starts logged-out', !document.body.classList.contains('logged-in'));
  ok('app hidden while logged out', window.getComputedStyle(document.querySelector('.app')).display==='none');
  ok('login screen visible', window.getComputedStyle(document.getElementById('loginScreen')).display==='flex');
  ok('5 seeded users exist', ev('users.length')===5);
  ok('passwords hashed (no plaintext stored)', ev("users.every(u=>u.passHash && u.passHash.length>=16 && u.salt && !('password' in u))")===true);
  ok('admin123 not stored as hash', ev("users.find(u=>u.username==='admin').passHash")!=='admin123');
  ok('authenticate is case-insensitive on username', !!ev("authenticate('ReMa','teach123').user"));

  console.log('== FAILED LOGINS ==');
  login('admin','wrongpass');
  ok('wrong password -> generic error', document.getElementById('loginError').textContent.includes('Invalid Login ID or password') && !document.body.classList.contains('logged-in'));
  login('nosuchuser','whatever1');
  ok('unknown user -> same generic error', document.getElementById('loginError').textContent.includes('Invalid Login ID or password'));
  document.querySelector('[data-action="demo-fill"][data-u="admin"]').click();
  ok('demo-fill autofills credentials', document.getElementById('loginId').value==='admin' && document.getElementById('loginPass').value==='admin123');

  console.log('== ADMIN LOGIN + DASHBOARD ==');
  login('admin','admin123');
  ok('logged in', document.body.classList.contains('logged-in'));
  ok('login screen hidden', document.getElementById('loginScreen').style.display==='none');
  ok('redirected to admin dashboard', document.getElementById('view-dash-admin').classList.contains('active'));
  ok('admin nav: manage-teachers+manage-students+manage+add visible, no combined users', navVis('navManageTeachers') && navVis('navManageStudents') && navVis('navManage') && navVis('navAddCourse') && !navVis('navUsers'));
  ok('admin nav: my-learning absent', !document.querySelector('[data-nav="mylearning"]'));
  ok('role badge shows Admin', document.getElementById('roleBadge').textContent.includes('Admin'));
  ok('sidebar user is Institute Admin', document.getElementById('userNameLbl').textContent==='Institute Admin');
  ok('admin dashboard stats (Total Users)', document.getElementById('statsRowA').textContent.includes('Total Users'));
  ok('admin quick actions card', document.getElementById('view-dash-admin').textContent.includes('Platform Quick Actions'));

  console.log('== TEACHER MANAGEMENT (admin, separate section) ==');
  ev("showView('manage-teachers')");
  ok('manage-teachers view active', document.getElementById('view-manage-teachers').classList.contains('active'));
  ok('2 teacher rows listed initially', document.querySelectorAll('#teachersAdminList .continue-item').length===2);
  ok('teachers summary rendered', document.getElementById('teachersAdminSummary').textContent.includes('Total Teachers'));
  ok('teacher list has NO students', !document.getElementById('teachersAdminList').textContent.includes('Fasil') && !document.getElementById('teachersAdminList').textContent.includes('@teststud'));
  ok('teacher list has NO admin account', !document.getElementById('teachersAdminList').textContent.includes('Institute Admin'));
  // create teacher via the dedicated teacher form
  ev('openTeacherModal()');
  ok('add-teacher modal opens', document.getElementById('teacherOverlay').classList.contains('open'));
  ok('teacher form is teacher-only (no role selector)', !document.getElementById('tRole') && document.getElementById('teacherModalTitle').textContent.includes('Teacher'));
  document.getElementById('tName').value='Test Teacher';
  document.getElementById('tUsername').value='testteach';
  document.getElementById('tPassword').value='teach123';
  document.getElementById('tSubject').value='Physics';
  ev('saveTeacherForm()');
  ok('teacher created (6 total)', ev('users.length')===6 && !!ev("users.find(u=>u.username==='testteach')"));
  ok('created account role=teacher + subject saved', ev("users.find(u=>u.username==='testteach').role")==='teacher' && ev("users.find(u=>u.username==='testteach').subject")==='Physics');
  ok('new teacher can authenticate', !!ev("authenticate('testteach','teach123').user"));
  ok('teacher modal closed after save', !document.getElementById('teacherOverlay').classList.contains('open'));
  ok('teacher list now shows 3 rows', document.querySelectorAll('#teachersAdminList .continue-item').length===3);
  const teachId = ev("users.find(u=>u.username==='testteach').id");
  // duplicate username rejected in teacher form
  ev('openTeacherModal()');
  document.getElementById('tName').value='Copy Cat';
  document.getElementById('tUsername').value='TESTTEACH';
  document.getElementById('tPassword').value='abcdef';
  ev('saveTeacherForm()');
  ok('duplicate Login ID rejected (teacher form)', document.getElementById('teacherError').textContent.includes('already taken') && ev('users.length')===6);
  // weak password rejected
  document.getElementById('tUsername').value='weakteach';
  document.getElementById('tPassword').value='abc';
  ev('saveTeacherForm()');
  ok('weak password rejected (teacher form)', document.getElementById('teacherError').textContent.includes('at least 6'));
  // invalid username rejected
  document.getElementById('tUsername').value='Bad Name!';
  document.getElementById('tPassword').value='abcdef';
  ev('saveTeacherForm()');
  ok('invalid Login ID rejected (teacher form)', document.getElementById('teacherError').textContent.includes('Login ID must be'));
  ev("document.getElementById('teacherOverlay').classList.remove('open')");
  // edit teacher + password reset
  document.querySelector(`[data-action="teacher-edit"][data-id="${teachId}"]`).click();
  ok('edit-teacher modal prefilled', document.getElementById('tUsername').value==='testteach' && document.getElementById('tSubject').value==='Physics');
  document.getElementById('tName').value='Test Teacher Renamed';
  document.getElementById('tSubject').value='Chemistry';
  document.getElementById('tPassword').value='newteach99';
  ev('saveTeacherForm()');
  ok('teacher name+subject updated', ev(`users.find(u=>u.id==='${teachId}').name`)==='Test Teacher Renamed' && ev(`users.find(u=>u.id==='${teachId}').subject`)==='Chemistry');
  ok('teacher old password no longer works', !ev("authenticate('testteach','teach123').user"));
  ok('teacher new password works (reset)', !!ev("authenticate('testteach','newteach99').user"));
  ok('teacher role unchanged by edit (fixed per section)', ev(`users.find(u=>u.id==='${teachId}').role`)==='teacher');

  console.log('== STUDENT MANAGEMENT (admin, separate section) ==');
  ev("showView('manage-students')");
  ok('manage-students view active', document.getElementById('view-manage-students').classList.contains('active'));
  ok('2 student rows listed initially', document.querySelectorAll('#studentsAdminList .continue-item').length===2);
  ok('students summary rendered', document.getElementById('studentsAdminSummary').textContent.includes('Total Students'));
  ok('student list has NO teachers', !document.getElementById('studentsAdminList').textContent.includes('Rema') && !document.getElementById('studentsAdminList').textContent.includes('Test Teacher'));
  ok('student list has NO admin account', !document.getElementById('studentsAdminList').textContent.includes('Institute Admin'));
  // create student via the dedicated student form
  ev('openStudentModal()');
  ok('add-student modal opens', document.getElementById('studentOverlay').classList.contains('open'));
  ok('student form is student-only (no role selector)', !document.getElementById('sRole') && document.getElementById('studentModalTitle').textContent.includes('Student'));
  document.getElementById('sName').value='Test Student';
  document.getElementById('sUsername').value='teststud';
  document.getElementById('sPassword').value='test123';
  document.getElementById('sGoal').value='NEET';
  document.getElementById('sBatch').value='Batch A · Morning';
  ev('saveStudentForm()');
  ok('student created (7 total)', ev('users.length')===7 && !!ev("users.find(u=>u.username==='teststud')"));
  ok('created account role=student + batch saved', ev("users.find(u=>u.username==='teststud').role")==='student' && ev("users.find(u=>u.username==='teststud').batch")==='Batch A · Morning');
  ok('new student can authenticate', !!ev("authenticate('teststud','test123').user"));
  const testId = ev("users.find(u=>u.username==='teststud').id");
  // duplicate username rejected in student form
  ev('openStudentModal()');
  document.getElementById('sName').value='Copy Cat';
  document.getElementById('sUsername').value='TESTSTUD';
  document.getElementById('sPassword').value='abcdef';
  ev('saveStudentForm()');
  ok('duplicate Login ID rejected (student form)', document.getElementById('studentError').textContent.includes('already taken') && ev('users.length')===7);
  ev("document.getElementById('studentOverlay').classList.remove('open')");
  // edit student + password reset
  document.querySelector(`[data-action="student-edit"][data-id="${testId}"]`).click();
  ok('edit-student modal prefilled', document.getElementById('sUsername').value==='teststud' && document.getElementById('sBatch').value==='Batch A · Morning');
  document.getElementById('sName').value='Test Student Renamed';
  document.getElementById('sPassword').value='newpass99';
  ev('saveStudentForm()');
  ok('student name updated', ev(`users.find(u=>u.id==='${testId}').name`)==='Test Student Renamed');
  ok('student old password no longer works', !ev("authenticate('teststud','test123').user"));
  ok('student new password works (reset)', !!ev("authenticate('teststud','newpass99').user"));
  // disable -> cannot login
  document.querySelector(`[data-action="student-toggle"][data-id="${testId}"]`).click();
  ok('student account disabled', ev(`users.find(u=>u.id==='${testId}').active`)===false);
  ok('disabled student authenticate blocked', (ev("authenticate('teststud','newpass99')").error||'').includes('disabled'));
  // cross-section protections: each section's tools refuse the other role's accounts
  ev(`toggleTeacherActive('${testId}')`);
  ok('teacher-toggle refuses student account', ev(`users.find(u=>u.id==='${testId}').active`)===false);
  ev(`deleteStudentFlow('${teachId}')`);
  ok('student-delete refuses teacher account (no confirm, still exists)', !document.getElementById('confirmOverlay').classList.contains('open') && !!ev(`users.find(u=>u.id==='${teachId}')`));
  ev(`editTeacherById('${testId}')`);
  ok('teacher-edit refuses student account (modal stays closed)', !document.getElementById('teacherOverlay').classList.contains('open'));
  // self protections (admin account appears in neither section; functions still guard)
  const selfId = ev('sessionUser.id');
  ev(`toggleStudentActive('${selfId}')`);
  ok('cannot disable self via student tools', ev(`users.find(u=>u.id==='${selfId}').active`)!==false);
  ev(`deleteTeacherFlow('${selfId}')`);
  ok('cannot delete self via teacher tools (no confirm, still exists)', !document.getElementById('confirmOverlay').classList.contains('open') && !!ev(`users.find(u=>u.id==='${selfId}')`));
  // re-enable student, button presence, then logout flow checks
  document.querySelector(`[data-action="student-toggle"][data-id="${testId}"]`).click();
  ok('student account re-enabled', ev(`users.find(u=>u.id==='${testId}').active`)===true);
  ok('student delete button present in student list', !!document.querySelector(`[data-action="student-delete"][data-id="${testId}"]`));
  ok('teacher delete button present in teacher list', !!document.querySelector(`[data-action="teacher-delete"][data-id="${teachId}"]`));
  ev('doLogout()');
  ok('logout returns to login screen', !document.body.classList.contains('logged-in') && window.getComputedStyle(document.getElementById('loginScreen')).display==='flex');
  ok('session cleared on logout', window.localStorage.getItem('apex_session')===null);

  console.log('== TEACHER LOGIN + PERMISSIONS ==');
  login('rema','teach123');
  ok('teacher logged in', document.body.classList.contains('logged-in') && ev('sessionUser.role')==='teacher');
  ok('teacher nav: manage+add visible, teacher/student mgmt+my-learning absent', navVis('navManage') && navVis('navAddCourse') && !navVis('navManageTeachers') && !navVis('navManageStudents') && !document.querySelector('[data-nav="mylearning"]'));
  ok('role badge shows Teacher', document.getElementById('roleBadge').textContent.includes('Teacher'));
  ok('teacher dashboard stats (My Courses)', document.getElementById('statsRowT').textContent.includes('My Courses'));
  ok('teacher dashboard lists own courses', document.getElementById('myCoursesListT').textContent.includes('Class 10'));
  ev("showView('manage-teachers')");
  ok('teacher blocked from manage-teachers view', !document.getElementById('view-manage-teachers').classList.contains('active'));
  ev("showView('manage-students')");
  ok('teacher blocked from manage-students view', !document.getElementById('view-manage-students').classList.contains('active'));
  ev("showView('manage')");
  ok('teacher opens manage', document.getElementById('view-manage').classList.contains('active'));
  const manageItems = document.querySelectorAll('#manageCourseList .manage-course-item');
  ok('teacher sees ONLY own course(s) (1: Class 10 Maths)', manageItems.length===1 && manageItems[0].textContent.includes('Class 10 Mathematics'));
  ok('manage count says yours only', document.getElementById('manageCount').textContent.includes('yours only'));
  ok('delete-course button replaced by lock note', document.getElementById('manageEditor').textContent.includes('Only Admins can delete') && !document.querySelector('[data-action="manage-delete-course"]'));
  ok('price field disabled for teacher', document.getElementById('mPrice').disabled===true);
  // teacher adds lesson to OWN course
  const c1Before = ev("byId('c1').chapters[0].lessons.length");
  document.querySelector('[data-action="toggle-add-lesson"][data-ch="0"]').click();
  document.getElementById('al-title-0').value='Teacher Added Lesson';
  document.getElementById('al-dur-0').value='11:11';
  document.querySelector('[data-action="submit-add-lesson"][data-ch="0"]').click();
  ok('teacher can add lesson to own course', ev("byId('c1').chapters[0].lessons.length")===c1Before+1);
  // teacher blocked from OTHER course via direct guard call
  const c2Before = ev("byId('c2').chapters[0].lessons.length");
  ev("manageSelId='c2'");
  ev('submitAddLesson(0)');
  ok('teacher blocked from editing others\' course (guard)', ev("byId('c2').chapters[0].lessons.length")===c2Before);
  ev("deleteCourseFlow('c1')");
  ok('teacher cannot delete courses (guard, no confirm)', !document.getElementById('confirmOverlay').classList.contains('open') && !!ev("byId('c1')"));
  ev("manageSelId='c1'; renderManage()");
  // teacher adds YT to own lesson
  document.querySelector('[data-action="yt-open"][data-ch="0"][data-idx="0"]').click();
  document.getElementById('ytLinkInput').value='https://youtu.be/dQw4w9WgXcQ';
  document.getElementById('ytSaveBtn').click();
  ok('teacher can add YouTube to own lesson', ev("byId('c1').chapters[0].lessons[0].youtubeId")==='dQw4w9WgXcQ');

  console.log('== STUDENT LOGIN + PERMISSIONS + ISOLATION ==');
  ev('doLogout()');
  login('fasil','student123');
  ok('student logged in', ev('sessionUser.role')==='student');
  ok('student nav: my-learning visible, manage/add/teacher-mgmt/student-mgmt hidden', document.querySelector('[data-nav="mylearning"]').style.display!=='none' && !navVis('navManage') && !navVis('navAddCourse') && !navVis('navManageTeachers') && !navVis('navManageStudents'));
  ok('student dashboard stats (Lessons Completed)', document.getElementById('statsRow').textContent.includes('Lessons Completed'));
  ev("showView('manage')"); ok('student blocked from manage', !document.getElementById('view-manage').classList.contains('active'));
  ev("showView('addcourse')"); ok('student blocked from add-course', !document.getElementById('view-addcourse').classList.contains('active'));
  ev("showView('manage-teachers')"); ok('student blocked from manage-teachers', !document.getElementById('view-manage-teachers').classList.contains('active'));
  ev("showView('manage-students')"); ok('student blocked from manage-students', !document.getElementById('view-manage-students').classList.contains('active'));
  ev("showView('courses')"); ev('renderCourses()');
  const c5Card = [...document.querySelectorAll('#courseGrid .course-card')].find(c=>c.textContent.includes('Spoken English'));
  ok('student sees Enroll button on course card', !!c5Card && c5Card.textContent.includes('Enroll'));
  c5Card.querySelector('[data-action="enroll"]').click();
  ok('enroll opens request modal', document.getElementById('enrollReqOverlay').classList.contains('open'));
  document.getElementById('enrollReqSubmitBtn').click();
  ok('request alone does NOT enroll (c5)', ev("isEnrolled('c5')")===false);
  ev("grantEnrollmentFromRequest(enrollRequests[enrollRequests.length-1]);loadProgressForUser(sessionUser);save();renderCourses();renderMyLearning();renderDashboard()");
  ok('student enrolled in c5 after approval', ev("isEnrolled('c5')")===true);
  ev("openPlayer('c1',0,'courses')");
  ok('student sees teacher-added YouTube lesson in player', document.getElementById('ytWrap').style.display==='block');
  // isolation: ananya must not inherit fasil's enrollment
  ev('doLogout()'); login('ananya','student123');
  ok('ananya logged in as student', ev('sessionUser.username')==='ananya');
  ok('progress isolated: ananya NOT enrolled in c5', ev("isEnrolled('c5')")===false);
  ok('ananya has her own migrated defaults (c2 enrolled)', ev("isEnrolled('c2')")===true);
  ev('doLogout()'); login('fasil','student123');
  ok('fasil progress restored on re-login (c5 enrolled)', ev("isEnrolled('c5')")===true);

  console.log('== SESSION PERSISTENCE ACROSS RELOAD ==');
  const dump = {};
  for(let i=0;i<window.localStorage.length;i++){ const k=window.localStorage.key(i); dump[k]=window.localStorage.getItem(k); }
  const dom2 = makeDom(dump); const w2 = dom2.window, d2 = w2.document;
  setTimeout(() => {
    const ev2 = s => w2.eval(s);
    ok('reload restores session (still logged in)', d2.body.classList.contains('logged-in'));
    ok('reload: same user (Fasil)', d2.getElementById('userNameLbl').textContent==='Fasil Muhammed');
    ok('reload: role badge Student', d2.getElementById('roleBadge').textContent.includes('Student'));
    ok('reload: progress kept (c5 enrolled)', ev2("isEnrolled('c5')")===true);
    ok('reload: login screen hidden', d2.getElementById('loginScreen').style.display==='none');
    const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
    console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
    if(realErrors.length) console.log('Unhandled errors:', realErrors);
    process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
  }, 500);
}, 600);
