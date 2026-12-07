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

setTimeout(() => {
  console.log('== DAY 0: only 2 lessons unlocked ==');
  login('fasil','student123');
  ev("enrollCourse('c1')");
  const ls = ev("flatLessons(byId('c1'))");
  const total = ls.length;
  ok('c1 has at least 5 lessons (test premise)', total>=5);
  ok('enrolledAt recorded at enrollment', !!ev("state.enrolledAt['c1']"));
  ok('day0 unlockedCount = 2', ev("unlockedCount('c1')")===2);
  ok('lessons 0,1 unlocked; lesson2 locked', ev("isDailyLocked(byId('c1'),0)")===false && ev("isDailyLocked(byId('c1'),1)")===false && ev("isDailyLocked(byId('c1'),2)")===true);
  ok('lesson2 unlock date = tomorrow', ev("fmtUnlockDate(lessonUnlockDate('c1',2))")===ev("fmtUnlockDate(new Date(Date.now()+86400000))"));
  ok('lesson4 unlock date = day+2', ev("lessonUnlockDate('c1',4).getTime()-lessonUnlockDate('c1',0).getTime()")===2*86400000);
  // player enforcement
  ev("openPlayer('c1',0,'courses')");
  ok('player opens lesson0', ev('curLessonIdx')===0);
  ev('loadLesson(2)');
  ok('loadLesson(2) blocked on day0 (stays 0)', ev('curLessonIdx')===0);
  ev('stepLesson(1)');
  ok('step to lesson1 ok', ev('curLessonIdx')===1);
  ev('stepLesson(1)');
  ok('step into locked lesson2 blocked (stays 1)', ev('curLessonIdx')===1);
  // completion guard
  ev(`toggleCompleteById('c1','${ls[2].id}')`);
  ok('cannot complete locked lesson2', !ev(`state.completed.includes('c1:${ls[2].id}')`));
  ev(`toggleCompleteById('c1','${ls[0].id}')`);
  ok('can complete unlocked lesson0', !!ev(`state.completed.includes('c1:${ls[0].id}')`));
  // unlocked YouTube lesson plays
  ev("byId('c1').chapters[0].lessons[0].youtubeId='dQw4w9WgXcQ'");
  ev("openPlayer('c1',0,'courses')");
  ok('unlocked YouTube lesson shows video player', document.getElementById('ytWrap').style.display==='block');
  // syllabus display
  ev('renderSyllabus()');
  ok('syllabus locks all but 2 lessons', document.querySelectorAll('.lesson-row.locked').length===total-2);
  ok('syllabus shows unlock date on locked lessons', document.body.textContent.includes('Unlocks '+ev("fmtUnlockDate(lessonUnlockDate('c1',2))")));
  // dashboard widget (day 0)
  ev("showView('dashboard')");
  const dl = document.getElementById('dailyLessons').textContent;
  ok('widget shows Day 1', dl.includes('Day 1'));
  ok('widget shows 2/total unlocked', dl.includes('2/'+total+' lessons unlocked'));
  ok('widget lists today lesson0', dl.includes(ls[0].title));
  ok('widget shows Coming next lesson2', dl.includes('Coming next') && dl.includes(ls[2].title));
  ok('widget shows next unlock date', dl.includes('Next unlocks '+ev("fmtUnlockDate(lessonUnlockDate('c1',2))")));
  document.querySelector('[data-action="open-player-lesson"][data-idx="1"]').click();
  ok('widget Watch opens lesson1 in player', ev('curLessonIdx')===1 && document.getElementById('view-player').classList.contains('active'));

  console.log('== DAY 2 (backdated): 6 lessons unlocked ==');
  ev("state.enrolledAt['c1']=Date.now()-2*86400000;save()");
  ok('unlockedCount now 6', ev("unlockedCount('c1')")===Math.min(total,6));
  ok('lesson5 unlocked', ev("isDailyLocked(byId('c1'),5)")===false);
  ok('lesson6 still locked', total<=6 || ev("isDailyLocked(byId('c1'),6)")===true);
  ev("openPlayer('c1',0,'courses')"); ev('loadLesson(5)');
  ok('can open lesson5 on day2', ev('curLessonIdx')===5);
  ev('loadLesson(6)');
  ok('lesson6 blocked on day2 (stays 5)', ev('curLessonIdx')===5);
  ok('enrolledAt persisted in progress store', !!ev("store.get('apex_progress_'+sessionUser.id).enrolledAt['c1']"));
  ev("showView('dashboard')");
  const dl2 = document.getElementById('dailyLessons').textContent;
  ok('widget shows Day 3 + 6/total', dl2.includes('Day 3') && dl2.includes(Math.min(total,6)+'/'+total+' lessons unlocked'));

  console.log('== STAFF UNAFFECTED ==');
  ev('doLogout()'); login('rema','teach123');
  ok('teacher isDailyLocked always false', ev("isDailyLocked(byId('c1'),5)")===false && ev("isDailyLocked(byId('c1'),0)")===false);
  ev('doLogout()'); login('admin','admin123');
  ok('admin isDailyLocked always false', ev("isDailyLocked(byId('c1'),5)")===false);

  console.log('== FULLY UNLOCKED (enrolled long ago) ==');
  ev('doLogout()'); login('fasil','student123');
  ev("state.enrolledAt['c1']=Date.now()-60*86400000;save()");
  ok('all lessons unlocked', ev("unlockedCount('c1')")===total && ev(`isDailyLocked(byId('c1'),${total-1})`)===false);
  ev("showView('dashboard')");
  ok('widget celebrates all unlocked', document.getElementById('dailyLessons').textContent.includes('All lessons unlocked'));

  const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
  console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
  if(realErrors.length) console.log('Unhandled errors:', realErrors);
  process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
}, 600);
