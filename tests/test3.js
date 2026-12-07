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
const L0 = () => ev("byId('c1').chapters[0].lessons[0]");

setTimeout(() => {
  console.log('== LINK PARSER ==');
  const P = s => ev(`extractYouTubeId(${JSON.stringify(s)})`);
  const ID = 'dQw4w9WgXcQ';
  ok('watch?v= link', P('https://www.youtube.com/watch?v='+ID)===ID);
  ok('watch with extra params', P('https://www.youtube.com/watch?v='+ID+'&t=42s&si=xyz')===ID);
  ok('watch v= not first param', P('https://www.youtube.com/watch?t=42&v='+ID)===ID);
  ok('youtu.be short link', P('https://youtu.be/'+ID+'?si=abc123')===ID);
  ok('shorts link', P('https://www.youtube.com/shorts/'+ID)===ID);
  ok('embed link', P('https://www.youtube.com/embed/'+ID)===ID);
  ok('nocookie embed link', P('https://www.youtube-nocookie.com/embed/'+ID)===ID);
  ok('live link', P('https://www.youtube.com/live/'+ID+'?feature=share')===ID);
  ok('music.youtube link', P('https://music.youtube.com/watch?v='+ID)===ID);
  ok('bare 11-char ID', P(ID)===ID);
  ok('empty -> null', P('')===null);
  ok('vimeo -> null', P('https://vimeo.com/12345678')===null);
  ok('too-short id -> null', P('https://www.youtube.com/watch?v=short')===null);
  ok('overlong id token -> null', P('https://www.youtube.com/watch?v='+ID+'extra')===null);
  ok('plain text -> null', P('hello world this is not a link')===null);

  console.log('== ADMIN: ADD VIDEO (invalid first) ==');
  ev("setRole('admin')"); ev("showView('manage')");
  document.querySelector('[data-action="manage-select"][data-id="c1"]').click();
  document.querySelector('[data-action="yt-open"][data-ch="0"][data-idx="0"]').click();
  ok('YT modal opens', document.getElementById('ytOverlay').classList.contains('open'));
  ok('modal shows lesson context', document.getElementById('ytModalSub').textContent.includes('Introduction to Polynomials'));
  ok('save button says Add Video', document.getElementById('ytSaveBtn').textContent.includes('Add Video'));
  ok('remove button hidden when no video', document.getElementById('ytRemoveBtn').style.display==='none');
  document.getElementById('ytLinkInput').value = 'https://vimeo.com/12345';
  ev('onYtInput()');
  ok('invalid link shows error', document.getElementById('ytError').style.display==='block');
  document.getElementById('ytSaveBtn').click();
  ok('invalid save rejected, modal stays open', document.getElementById('ytOverlay').classList.contains('open') && !L0().youtubeId);
  document.getElementById('ytLinkInput').value = 'https://www.youtube.com/watch?v='+ID+'&t=42s';
  ev('onYtInput()');
  ok('valid link shows preview', document.getElementById('ytPreview').style.display==='flex' && document.getElementById('ytPreviewId').textContent.includes(ID));
  document.getElementById('ytSaveBtn').click();
  ok('modal closed after save', !document.getElementById('ytOverlay').classList.contains('open'));
  ok('youtubeId saved on lesson', L0().youtubeId===ID);
  ok('manage row shows YouTube badge', document.getElementById('manageEditor').textContent.includes('▶ YouTube'));
  ok('persisted to catalog', JSON.parse(window.localStorage.getItem('apex_catalog')).find(c=>c.id==='c1').chapters[0].lessons[0].youtubeId===ID);

  console.log('== STUDENT PLAYER: YT LESSON ==');
  ev("setRole('student')"); ev("enrollCourse('c1')");
  ev("openPlayer('c1',0,'courses')");
  ok('ytWrap visible', document.getElementById('ytWrap').style.display==='block');
  ok('simulated screen hidden', document.getElementById('screenBg').style.display==='none');
  ok('custom controls hidden', document.getElementById('controlsBar').style.display==='none');
  ok('ytBar visible with watch link', document.getElementById('ytBar').classList.contains('show') && document.getElementById('ytWatchLink').href.includes('watch?v='+ID));
  ok('poster thumbnail set', document.getElementById('ytPoster').src.includes('img.youtube.com/vi/'+ID));
  ok('facade title = lesson title', document.getElementById('ytFacadeTitle').textContent.includes('Introduction to Polynomials'));
  document.getElementById('ytFacade').click();
  const frame = document.getElementById('ytFrame');
  ok('facade click loads embed iframe', frame.src.includes('youtube-nocookie.com/embed/'+ID) && frame.src.includes('autoplay=1'));
  ok('iframe visible, facade hidden', frame.style.display==='block' && document.getElementById('ytFacade').style.display==='none');
  ev('loadLesson(1)');
  ok('switching lesson stops/clears YT', !(frame.getAttribute('src')||'').includes(ID) && document.getElementById('ytWrap').style.display==='none' && document.getElementById('screenBg').style.display==='flex');
  ev('loadLesson(0)');
  ok('back to YT lesson shows facade again (no autoplay)', document.getElementById('ytFacade').style.display==='flex' && !(frame.getAttribute('src')||'').includes(ID));
  document.getElementById('ytFacade').click();
  ok('replay works', frame.src.includes(ID));
  ev("showView('courses')");
  ok('navigating away stops YT playback', !(frame.getAttribute('src')||'').includes(ID));
  ev('loadLesson(7)'); // quiz lesson of c1 - but player course still c1; loadLesson works regardless of view
  ok('quiz lesson unaffected, YT hidden', document.getElementById('quizArea').style.display==='block' && document.getElementById('ytWrap').style.display==='none');

  console.log('== ADMIN: REPLACE VIDEO ==');
  ev("setRole('admin')"); ev("showView('manage')");
  document.querySelector('[data-action="manage-select"][data-id="c1"]').click();
  document.querySelector('[data-action="yt-open"][data-ch="0"][data-idx="0"]').click();
  ok('modal prefilled with current link', document.getElementById('ytLinkInput').value.includes(ID));
  ok('current-video block visible', document.getElementById('ytCurrent').style.display==='flex');
  ok('save button says Replace', document.getElementById('ytSaveBtn').textContent.includes('Replace'));
  ok('remove button visible', document.getElementById('ytRemoveBtn').style.display!=='none');
  document.getElementById('ytLinkInput').value = 'https://youtu.be/aqz-KE-bpKQ?si=xyz';
  ev('onYtInput()');
  document.getElementById('ytSaveBtn').click();
  ok('link replaced via youtu.be', L0().youtubeId==='aqz-KE-bpKQ');

  console.log('== EDIT-LESSON MODAL SHORTCUT ==');
  document.querySelector('[data-action="lesson-edit"][data-ch="0"][data-idx="1"]').click();
  ok('edit modal opens', document.getElementById('lessonOverlay').classList.contains('open'));
  const ytShortcut = [...document.querySelectorAll('#lessonOverlay button')].find(b=>b.textContent.includes('Manage YouTube'));
  ok('shortcut button exists in edit modal', !!ytShortcut);
  ytShortcut.click();
  ok('shortcut opens YT modal & closes edit', document.getElementById('ytOverlay').classList.contains('open') && !document.getElementById('lessonOverlay').classList.contains('open'));
  ev('closeYouTubeModal()');

  console.log('== ADMIN: REMOVE VIDEO ==');
  document.querySelector('[data-action="yt-open"][data-ch="0"][data-idx="0"]').click();
  document.getElementById('ytRemoveBtn').click();
  ok('remove asks for confirmation', document.getElementById('confirmOverlay').classList.contains('open'));
  ok('confirm overlay stacked above (z-index 135)', document.getElementById('confirmOverlay').style.zIndex==='135');
  document.querySelector('#confirmOverlay .btn:not(.danger-btn)').click(); // Cancel
  ok('cancel keeps video', L0().youtubeId==='aqz-KE-bpKQ');
  document.getElementById('ytRemoveBtn').click();
  document.getElementById('confirmBtn').click();
  ok('video removed from lesson', !L0().youtubeId && !('youtube' in L0()));
  ok('YT modal closed after removal', !document.getElementById('ytOverlay').classList.contains('open'));
  ok('badge gone from manage row', !document.getElementById('manageEditor').textContent.includes('▶ YouTube'));
  ev("openPlayer('c1',0,'courses')");
  ok('lesson falls back to standard player', document.getElementById('screenBg').style.display==='flex' && document.getElementById('ytWrap').style.display==='none');

  console.log('== ADD VIA SHORTS LINK + PERSISTENCE ==');
  ev("setRole('admin')"); ev("showView('manage')");
  document.querySelector('[data-action="manage-select"][data-id="c1"]').click();
  document.querySelector('[data-action="yt-open"][data-ch="0"][data-idx="0"]').click();
  document.getElementById('ytLinkInput').value = 'https://www.youtube.com/shorts/'+ID;
  document.getElementById('ytSaveBtn').click();
  ok('shorts link saved', L0().youtubeId===ID);
  const dump = {};
  for(let i=0;i<window.localStorage.length;i++){ const k=window.localStorage.key(i); dump[k]=window.localStorage.getItem(k); }
  const dom2 = makeDom(dump); const w2 = dom2.window, d2 = w2.document;
  setTimeout(() => {
    const ev2 = s => w2.eval(s);
    ok('reloaded: youtubeId persisted', ev2("byId('c1').chapters[0].lessons[0].youtubeId")===ID);
    ev2("openPlayer('c1',0,'courses')");
    ok('reloaded: player shows YT wrap', d2.getElementById('ytWrap').style.display==='block');
    const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
    console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
    if(realErrors.length) console.log('Unhandled errors:', realErrors);
    process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
  }, 500);
}, 600);
