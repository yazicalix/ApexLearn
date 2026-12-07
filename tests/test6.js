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

setTimeout(() => {
  console.log('== SETUP: student learns (fasil in c1=Rema, c2=other teacher) ==');
  login('fasil','student123');
  ev("enrollCourse('c1')"); ev("enrollCourse('c2')");
  ev("openPlayer('c1',0,'courses')");
  const c1Lessons = ev("flatLessons(byId('c1')).map(l=>l.id)");
  const c1Total = c1Lessons.length;
  ev(`toggleCompleteById('c1','${c1Lessons[0]}')`);
  ev(`toggleCompleteById('c1','${c1Lessons[1]}')`);
  ok('fasil completed 2 c1 lessons', ev("state.completed.filter(k=>k.indexOf('c1:')===0).length")===2);
  const pct2 = Math.round(2/c1Total*100);
  const fasilId = ev("users.find(u=>u.username==='fasil').id");
  ev('doLogout()');

  console.log('== TEACHER: STUDENT PROGRESS SECTION ==');
  login('rema','teach123');
  ok('teacher nav has Student Progress', !!document.querySelector('#sideNav [data-nav="student-progress"]'));
  ev("showView('student-progress')");
  ok('student-progress view active', document.getElementById('view-student-progress').classList.contains('active'));
  ok('page title = Student Progress', document.getElementById('pageTitle').textContent==='Student Progress');
  const spList = document.getElementById('spList').textContent;
  ok('fasil listed (enrolled in rema course)', spList.includes('Fasil Muhammed'));
  ok('ananya NOT listed (not enrolled in c1)', !spList.includes('Ananya'));
  ok('fasil c1 progress % shown ('+pct2+'%)', spList.includes(pct2+'%'));
  ok('summary Lessons Completed = 2', document.getElementById('spSummary').textContent.includes('Lessons Completed: 2'));
  ok('summary Students = 1', document.getElementById('spSummary').textContent.includes('Students: 1'));
  ok('course pills include All + c1 only', document.getElementById('spCoursePills').textContent.includes('All Courses') && document.getElementById('spCoursePills').textContent.includes('Class 10 Mathematics') && !document.getElementById('spCoursePills').textContent.includes('NEET Biology'));
  // detail drill-down
  document.querySelector(`[data-action="sp-view"][data-id="${fasilId}"]`).click();
  ok('detail modal opens', document.getElementById('studentProgressOverlay').classList.contains('open'));
  const det = document.getElementById('spDetailBody').textContent;
  const firstLessonTitle = ev("byId('c1').chapters[0].lessons[0].title");
  const lastLessonTitle = ev("flatLessons(byId('c1')).slice(-1)[0].title");
  ok('detail shows completed lesson + Done', det.includes(firstLessonTitle) && det.includes('Done'));
  ok('detail shows pending lesson', det.includes(lastLessonTitle) && det.includes('Pending'));
  ok('detail scoped to rema courses (no c2)', !det.includes('NEET Biology'));
  ok('detail overall % correct', det.includes('Overall:') && det.includes(pct2+'%'));
  ok('detail completed/pending counts', det.includes('Completed: 2') && det.includes('Pending: '+(c1Total-2)));
  ev("document.getElementById('studentProgressOverlay').classList.remove('open')");
  // search filter
  const sInput = document.getElementById('spSearch');
  sInput.value='ananya'; sInput.dispatchEvent(new window.Event('input',{bubbles:true}));
  ok('search filters list -> empty state', !document.getElementById('spList').textContent.includes('Fasil') && document.getElementById('spList').textContent.includes('No students match'));
  sInput.value='fasil'; sInput.dispatchEvent(new window.Event('input',{bubbles:true}));
  ok('search finds fasil again', document.getElementById('spList').textContent.includes('Fasil'));
  sInput.value=''; sInput.dispatchEvent(new window.Event('input',{bubbles:true}));
  // teacher dashboard snapshot card + hero chip
  ev("showView('dashboard')");
  ok('teacher dashboard card lists fasil', document.getElementById('myStudentsT').textContent.includes('Fasil'));
  ok('hero students chip = 1 student', document.getElementById('tHeroStudents').textContent.includes('1 student'));
  ev('doLogout()');

  console.log('== AUTO-UPDATE: student completes another lesson ==');
  login('fasil','student123');
  ev("state.enrolledAt['c1']=Date.now()-86400000;save()"); /* next day: lessons 3-4 unlocked */
  ev("openPlayer('c1',0,'courses')");
  ev(`toggleCompleteById('c1','${c1Lessons[2]}')`);
  const pct3 = Math.round(3/c1Total*100);
  ev('doLogout()');
  login('rema','teach123');
  ev("showView('student-progress')");
  ok('progress updated automatically (now 3 lessons)', document.getElementById('spSummary').textContent.includes('Lessons Completed: 3') && document.getElementById('spList').textContent.includes(pct3+'%'));
  ev('doLogout()');

  console.log('== STUDENT BLOCKED ==');
  login('fasil','student123');
  ok('student nav has NO student-progress item', !document.querySelector('#sideNav [data-nav="student-progress"]'));
  ev("showView('student-progress')");
  ok('student blocked from student-progress view', !document.getElementById('view-student-progress').classList.contains('active') && document.getElementById('view-dash-student').classList.contains('active'));
  setHash('#/student-progress');
  ok('student hash attack #/student-progress blocked', !document.getElementById('view-student-progress').classList.contains('active'));
  ev('doLogout()');

  console.log('== ADMIN: FULL VISIBILITY ==');
  login('admin','admin123');
  ok('admin nav has Student Progress', !!document.querySelector('#sideNav [data-nav="student-progress"]'));
  ev("showView('student-progress')");
  ok('admin opens student-progress', document.getElementById('view-student-progress').classList.contains('active'));
  ok('admin pills include ALL courses (c2 too)', document.getElementById('spCoursePills').textContent.includes('NEET Biology'));
  ok('admin sees fasil', document.getElementById('spList').textContent.includes('Fasil'));
  document.querySelector(`[data-action="sp-view"][data-id="${fasilId}"]`).click();
  const detA = document.getElementById('spDetailBody').textContent;
  ok('admin detail includes c1 + c2 breakdowns', detA.includes('NEET Biology') && detA.includes('Class 10 Mathematics'));

  const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
  console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
  if(realErrors.length) console.log('Unhandled errors:', realErrors);
  process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
}, 600);
