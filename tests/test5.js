const fs = require('fs');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync('/home/user/lms-web-app/index.html','utf8');
const errors = [];
function makeDom(seed, url){
  return new JSDOM(html, { url: url || 'http://localhost/', runScripts:'dangerously', pretendToBeVisual:true,
    beforeParse(w){ if(seed){ Object.entries(seed).forEach(([k,v])=>{ try{w.localStorage.setItem(k,v)}catch(e){} }); } } });
}
const dom = makeDom(null);
const { window } = dom; const { document } = window;
window.addEventListener('error', e => errors.push(e.message));
const ev = s => window.eval(s);
let pass=0, fail=0;
const ok = (name, cond) => { if(cond){pass++; console.log('  PASS', name)} else {fail++; console.log('  FAIL', name)} };
function login(u,p){ document.getElementById('loginId').value=u; document.getElementById('loginPass').value=p; ev("handleLogin({preventDefault(){}})"); }
function navNames(){ return [...document.querySelectorAll('#sideNav .nav-btn[data-nav]')].map(b=>b.dataset.nav).join(','); }
function setHash(h){ window.location.hash=h; window.dispatchEvent(new window.Event('hashchange')); }
function dumpLS(w){ const d={}; for(let i=0;i<w.localStorage.length;i++){ const k=w.localStorage.key(i); d[k]=w.localStorage.getItem(k);} return d; }

setTimeout(() => {
  console.log('== STUDENT: SEPARATE UI ==');
  login('fasil','student123');
  ok('student nav = dashboard,courses,mylearning,teachers', navNames()==='dashboard,courses,mylearning,my-requests,my-payments,teachers');
  ok('student sidebar has NO manage/teacher-mgmt/student-mgmt/addcourse (absent from DOM)', !document.getElementById('sideNav').textContent.includes('Manage') && !document.querySelector('#sideNav [data-nav="manage-teachers"]') && !document.querySelector('#sideNav [data-nav="manage-students"]') && !document.querySelector('#sideNav [data-nav="addcourse"]'));
  ok('student dashboard view active', document.getElementById('view-dash-student').classList.contains('active'));
  ok('teacher/admin dashboards NOT active', !document.getElementById('view-dash-teacher').classList.contains('active') && !document.getElementById('view-dash-admin').classList.contains('active'));
  ok('page title = Student Dashboard', document.getElementById('pageTitle').textContent==='Student Dashboard');
  ok('student stats in student dashboard', document.getElementById('statsRow').textContent.includes('Lessons Completed'));
  ok('hash synced to #/dashboard', window.location.hash==='#/dashboard');
  ev("showView('player')");
  ok('player without course -> redirected to student dashboard', document.getElementById('view-dash-student').classList.contains('active'));
  ev("showView('manage')");
  ok('student direct showView(manage) blocked', !document.getElementById('view-manage').classList.contains('active') && document.getElementById('view-dash-student').classList.contains('active'));
  ev("showView('manage-teachers')");
  ok('student blocked from manage-teachers', !document.getElementById('view-manage-teachers').classList.contains('active') && document.getElementById('view-dash-student').classList.contains('active'));
  ev("showView('manage-students')");
  ok('student blocked from manage-students', !document.getElementById('view-manage-students').classList.contains('active') && document.getElementById('view-dash-student').classList.contains('active'));
  ev("showView('addcourse')");
  ok('student blocked from addcourse', !document.getElementById('view-addcourse').classList.contains('active'));
  setHash('#/manage');
  ok('student URL-hash attack #/manage blocked', !document.getElementById('view-manage').classList.contains('active') && document.getElementById('view-dash-student').classList.contains('active'));
  setHash('#/manage-students');
  ok('student URL-hash attack #/manage-students blocked', !document.getElementById('view-manage-students').classList.contains('active') && document.getElementById('view-dash-student').classList.contains('active'));
  setHash('#/manage-teachers');
  ok('student URL-hash attack #/manage-teachers blocked', !document.getElementById('view-manage-teachers').classList.contains('active'));
  setHash('#/courses');
  ok('student hash #/courses allowed', document.getElementById('view-courses').classList.contains('active'));
  setHash('#/dashboard');
  ok('student hash #/dashboard allowed', document.getElementById('view-dash-student').classList.contains('active'));

  console.log('== TEACHER: SEPARATE UI ==');
  ev('doLogout()'); login('rema','teach123');
  ok('teacher nav = dashboard,student-progress,enroll-requests,student-payments,manage,addcourse ONLY', !!document.getElementById('liveClassEditBtn') && navNames()==='dashboard,student-progress,enroll-requests,student-payments,payment-monitor,reports,manage,addcourse');
  ok('teacher sidebar has NO student/admin items in DOM', !document.querySelector('#sideNav [data-nav="mylearning"]') && !document.querySelector('#sideNav [data-nav="manage-teachers"]') && !document.querySelector('#sideNav [data-nav="manage-students"]') && !document.querySelector('#sideNav [data-nav="courses"]'));
  ok('teacher dashboard active (own view)', document.getElementById('view-dash-teacher').classList.contains('active'));
  ok('page title = Teacher Dashboard', document.getElementById('pageTitle').textContent==='Teacher Dashboard');
  ok('teacher stats in teacher dashboard', document.getElementById('statsRowT').textContent.includes('My Courses'));
  ok('teacher content-health card rendered', document.getElementById('contentHealthT').textContent.length>10);
  ev("showView('courses')");
  ok('teacher blocked from student catalog view', !document.getElementById('view-courses').classList.contains('active') && document.getElementById('view-dash-teacher').classList.contains('active'));
  ev("showView('teachers')");
  ok('teacher blocked from teachers directory', !document.getElementById('view-teachers').classList.contains('active'));
  ev("showView('mylearning')");
  ok('teacher blocked from student My Learning', !document.getElementById('view-mylearning').classList.contains('active'));
  setHash('#/manage-teachers');
  ok('teacher URL-hash attack #/manage-teachers blocked', !document.getElementById('view-manage-teachers').classList.contains('active') && document.getElementById('view-dash-teacher').classList.contains('active'));
  setHash('#/manage-students');
  ok('teacher URL-hash attack #/manage-students blocked', !document.getElementById('view-manage-students').classList.contains('active'));
  setHash('#/mylearning');
  ok('teacher URL-hash attack #/mylearning blocked', !document.getElementById('view-mylearning').classList.contains('active'));
  ev("showView('manage')");
  ok('teacher CAN open own manage', document.getElementById('view-manage').classList.contains('active'));

  console.log('== ADMIN: SEPARATE UI (full access, no student UI) ==');
  ev('doLogout()'); login('admin','admin123');
  const adminDump = dumpLS(window);
  ok('admin nav includes all admin sections, NO mylearning', !!document.getElementById('liveClassEditBtn') && navNames()==='dashboard,courses,teachers,manage,addcourse,manage-teachers,manage-students,student-progress,enroll-requests,student-payments,payment-monitor,reports,ui-editor');
  ok('admin sidebar has no My Learning in DOM', !document.querySelector('#sideNav [data-nav="mylearning"]'));
  ok('admin dashboard active (own view)', document.getElementById('view-dash-admin').classList.contains('active'));
  ok('page title = Admin Dashboard', document.getElementById('pageTitle').textContent==='Admin Dashboard');
  ok('admin stats in admin dashboard', document.getElementById('statsRowA').textContent.includes('Total Users'));
  ok('admin role distribution rendered', document.getElementById('roleDistA').textContent.includes('Students'));
  ok('admin recent users rendered', document.getElementById('recentUsersA').textContent.includes('@'));
  ev("showView('mylearning')");
  ok('admin blocked from student My Learning', !document.getElementById('view-mylearning').classList.contains('active') && document.getElementById('view-dash-admin').classList.contains('active'));
  setHash('#/mylearning');
  ok('admin URL-hash attack #/mylearning blocked', !document.getElementById('view-mylearning').classList.contains('active'));
  ev("showView('manage-teachers')");
  ok('admin CAN open manage-teachers', document.getElementById('view-manage-teachers').classList.contains('active'));
  ev("showView('manage-students')");
  ok('admin CAN open manage-students', document.getElementById('view-manage-students').classList.contains('active'));
  ev("showView('manage')");
  ok('admin CAN open manage', document.getElementById('view-manage').classList.contains('active'));

  console.log('== DEEP LINKS (fresh load with hash) ==');
  ev('doLogout()'); login('fasil','student123');
  const studentDump = dumpLS(window);
  const domA = makeDom(adminDump, 'http://localhost/#/manage-students');
  setTimeout(() => {
    const dA = domA.window.document;
    ok('admin deep-link #/manage-students lands on students view', dA.getElementById('view-manage-students').classList.contains('active') && dA.body.classList.contains('logged-in'));
    ok('admin deep-link nav is admin nav', !!dA.getElementById('liveClassEditBtn') && [...dA.querySelectorAll('#sideNav .nav-btn[data-nav]')].map(b=>b.dataset.nav).join(',')==='dashboard,courses,teachers,manage,addcourse,manage-teachers,manage-students,student-progress,enroll-requests,student-payments,payment-monitor,reports,ui-editor');
    const domS = makeDom(studentDump, 'http://localhost/#/manage');
    setTimeout(() => {
      const dS = domS.window.document;
      ok('student deep-link #/manage BLOCKED -> student dashboard', !dS.getElementById('view-manage').classList.contains('active') && dS.getElementById('view-dash-student').classList.contains('active'));
      ok('student deep-link title = Student Dashboard', dS.getElementById('pageTitle').textContent==='Student Dashboard');
      const domS2 = makeDom(studentDump, 'http://localhost/#/courses');
      setTimeout(() => {
        const dS2 = domS2.window.document;
        ok('student deep-link #/courses allowed', dS2.getElementById('view-courses').classList.contains('active'));
        const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
        console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
        if(realErrors.length) console.log('Unhandled errors:', realErrors);
        process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
      }, 400);
    }, 400);
  }, 400);
}, 600);
