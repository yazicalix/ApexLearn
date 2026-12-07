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
const C = id => ev(`byId('${id}')`);

setTimeout(() => {
  console.log('== ACCESS CONTROL ==');
  ok('Manage nav absent for student', !document.getElementById('navManage'));
  ev("showView('manage')");
  ok('student blocked from manage view', !document.getElementById('view-manage').classList.contains('active'));
  ev("setRole('admin')");
  ok('Manage nav present for admin', !!document.getElementById('navManage'));
  ok('Add Course also present for admin', !!document.getElementById('navAddCourse'));
  ev("showView('manage')");
  ok('admin opens manage view', document.getElementById('view-manage').classList.contains('active'));
  ok('course list shows 9 courses', document.querySelectorAll('#manageCourseList .manage-course-item').length===9);
  ok('editor rendered with course form', !!document.getElementById('mTitle'));

  console.log('== SELECT + EDIT COURSE ==');
  document.querySelector('[data-action="manage-select"][data-id="c1"]').click();
  ok('c1 selected in editor', document.getElementById('mTitle').value.includes('Class 10 Mathematics'));
  document.getElementById('mTitle').value = 'Class 10 Mathematics — EDITED';
  document.getElementById('mPrice').value = '999';
  document.querySelector('[data-action="manage-save-course"]').click();
  ok('title saved to data', C('c1').title.includes('EDITED'));
  ok('price saved', C('c1').price===999);
  const cat1 = JSON.parse(window.localStorage.getItem('apex_catalog'));
  ok('edit persisted to localStorage catalog', cat1.find(c=>c.id==='c1').title.includes('EDITED'));
  ev('renderCourses()');
  ok('student catalog reflects edit', document.getElementById('courseGrid').textContent.includes('EDITED'));

  console.log('== ADD CHAPTER + ADD LESSONS ==');
  document.getElementById('newChapterTitle').value = 'Revision Sprint';
  document.querySelector('[data-action="add-chapter-btn"]').click();
  ok('chapter added', C('c1').chapters.length===3 && C('c1').chapters[2].title==='Revision Sprint' && C('c1').chapters[2].lessons.length===0);
  document.querySelector('[data-action="toggle-add-lesson"][data-ch="2"]').click();
  ok('add-lesson form appears', !!document.getElementById('al-title-2'));
  document.getElementById('al-title-2').value = 'Revision Sprint PRO';
  document.getElementById('al-dur-2').value = '09:30';
  document.querySelector('[data-action="submit-add-lesson"][data-ch="2"]').click();
  ok('lesson added', C('c1').chapters[2].lessons.length===1 && C('c1').chapters[2].lessons[0].title==='Revision Sprint PRO');
  ok('duration normalized 09:30 -> 9:30', C('c1').chapters[2].lessons[0].dur==='9:30');
  ok('lesson id unique to course', C('c1').chapters[2].lessons[0].id.startsWith('c1-l'));
  // invalid duration rejected
  document.querySelector('[data-action="toggle-add-lesson"][data-ch="2"]').click();
  document.getElementById('al-title-2').value = 'Bad Lesson';
  document.getElementById('al-dur-2').value = '99:99';
  document.querySelector('[data-action="submit-add-lesson"][data-ch="2"]').click();
  ok('invalid duration rejected', C('c1').chapters[2].lessons.length===1);
  document.getElementById('al-title-2').value = 'Mock Test';
  document.getElementById('al-dur-2').value = '10:00';
  document.querySelector('[data-action="submit-add-lesson"][data-ch="2"]').click();
  ok('second lesson added', C('c1').chapters[2].lessons.length===2);

  console.log('== REORDER LESSONS ==');
  const titles = () => C('c1').chapters[2].lessons.map(l=>l.title).join('|');
  ok('order before: PRO|Mock', titles()==='Revision Sprint PRO|Mock Test');
  document.querySelector('[data-action="lesson-down"][data-ch="2"][data-idx="0"]').click();
  ok('move-down reorders', titles()==='Mock Test|Revision Sprint PRO');
  document.querySelector('[data-action="lesson-up"][data-ch="2"][data-idx="1"]').click();
  ok('move-up reorders back', titles()==='Revision Sprint PRO|Mock Test');

  console.log('== EDIT LESSON + MOVE TO ANOTHER CHAPTER ==');
  document.querySelector('[data-action="lesson-edit"][data-ch="2"][data-idx="0"]').click();
  ok('edit modal opens', document.getElementById('lessonOverlay').classList.contains('open'));
  ok('modal prefilled', document.getElementById('leTitle').value==='Revision Sprint PRO');
  document.getElementById('leTitle').value = 'Revision Sprint FINAL';
  document.getElementById('leChapter').value = '0';
  document.querySelector('#lessonOverlay .btn.primary').click();
  ok('lesson moved to chapter 0', C('c1').chapters[0].lessons.some(l=>l.title==='Revision Sprint FINAL'));
  ok('source chapter shrunk to 1', C('c1').chapters[2].lessons.length===1);
  ok('title edit saved', C('c1').chapters[0].lessons[4].title==='Revision Sprint FINAL');

  console.log('== CHAPTER RENAME + REORDER ==');
  ev("renameChapter(0,'Algebra Fundamentals')");
  ok('chapter renamed', C('c1').chapters[0].title==='Algebra Fundamentals');
  ev("renameChapter(0,'   ')");
  ok('empty rename rejected/reverted', C('c1').chapters[0].title==='Algebra Fundamentals');
  ev('moveChapter(2,-1)');
  ok('chapter moved up', C('c1').chapters[1].title==='Revision Sprint');

  console.log('== DELETE LESSON (with cancel + confirm) ==');
  document.querySelector('[data-action="lesson-delete"][data-ch="0"][data-idx="4"]').click();
  ok('confirm modal opens', document.getElementById('confirmOverlay').classList.contains('open'));
  document.querySelector('#confirmOverlay .btn:not(.danger-btn)').click(); // Cancel
  ok('cancel keeps lesson', C('c1').chapters[0].lessons.length===5);
  document.querySelector('[data-action="lesson-delete"][data-ch="0"][data-idx="4"]').click();
  document.getElementById('confirmBtn').click();
  ok('confirm deletes lesson', C('c1').chapters[0].lessons.length===4 && !C('c1').chapters[0].lessons.some(l=>l.title.includes('FINAL')));

  console.log('== DELETE CHAPTER ==');
  document.querySelector('[data-action="chapter-delete"][data-ch="1"]').click();
  document.getElementById('confirmBtn').click();
  ok('chapter deleted with its lesson', C('c1').chapters.length===2 && !C('c1').chapters.some(ch=>ch.title==='Revision Sprint'));

  console.log('== DELETE COURSE (+ cleanup) ==');
  ev("setRole('student')"); ev("enrollCourse('c5')");
  ok('c5 enrolled before delete', ev("isEnrolled('c5')")===true);
  ev("setRole('admin')"); document.querySelector('[data-action="manage-select"][data-id="c5"]').click();
  document.querySelector('[data-action="manage-delete-course"]').click();
  ok('delete-course confirm opens', document.getElementById('confirmOverlay').classList.contains('open'));
  document.getElementById('confirmBtn').click();
  ok('course removed from catalog', !C('c5'));
  ok('enrollment cleaned up', ev("isEnrolled('c5')")===false);
  ok('8 courses remain', ev('COURSES.length')===8);
  ev('renderCourses()');
  ok('student grid no longer shows deleted course', !document.getElementById('courseGrid').textContent.includes('Spoken English'));

  console.log('== DETAIL MODAL MANAGE BUTTON (admin) ==');
  ev("setRole('admin')"); ev("openDetail('c2')");
  ok('Manage button visible in detail modal for admin', document.getElementById('modalManageBtn').style.display!=='none');
  document.getElementById('modalManageBtn').click();
  ok('jumps to manage with c2 selected', document.getElementById('view-manage').classList.contains('active') && document.getElementById('mTitle').value.includes('NEET Biology'));

  console.log('== TEACHER MANAGE ACCESS (role-based) ==');
  ev("setRole('teacher')");
  ok('Manage nav present for teacher', !!document.getElementById('navManage'));
  ev("showView('manage')");
  ok('teacher can open manage view (own courses filtered in auth suite)', document.getElementById('view-manage').classList.contains('active'));

  console.log('== PERSISTENCE AFTER RELOAD ==');
  const dump = {};
  for(let i=0;i<window.localStorage.length;i++){ const k=window.localStorage.key(i); dump[k]=window.localStorage.getItem(k); }
  const dom2 = makeDom(dump);
  const w2 = dom2.window, d2 = w2.document;
  setTimeout(() => {
    const ev2 = s => w2.eval(s);
    ok('reloaded: edited title persisted', ev2("byId('c1').title").includes('EDITED'));
    ok('reloaded: chapter rename persisted', ev2("byId('c1').chapters[0].title")==='Algebra Fundamentals');
    ok('reloaded: lesson deletion persisted (4 lessons)', ev2("byId('c1').chapters[0].lessons.length")===4);
    ok('reloaded: deleted course stays deleted', ev2("byId('c5')")===undefined && ev2('COURSES.length')===8);
    ok('reloaded: student grid correct', d2.getElementById('courseGrid').textContent.includes('EDITED') && !d2.getElementById('courseGrid').textContent.includes('Spoken English'));
    const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
    console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
    if(realErrors.length) console.log('Unhandled errors:', realErrors);
    process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
  }, 500);
}, 600);
