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
function logout(){ ev('doLogout()'); }
const $id = id => document.getElementById(id);
const click = sel => document.querySelector(sel).click();
const setSelect = (id,v) => { const el=$id(id); el.value=v; el.dispatchEvent(new window.Event('change',{bubbles:true})); };
const setCheck = (id,v) => { const el=$id(id); el.checked=v; el.dispatchEvent(new window.Event('change',{bubbles:true})); };
const setInput = (id,v) => { const el=$id(id); el.value=v; el.dispatchEvent(new window.Event('input',{bubbles:true})); };
const dfull = ts => new Date(ts).toLocaleDateString('en-IN',{day:'2-digit',month:'long',year:'numeric'});

setTimeout(() => {
  console.log('== SETUP (fasil learns c1) ==');
  login('fasil','student123');
  const fasilId = ev("users.find(u=>u.username==='fasil').id");
  ev("enrollCourse('c1')");
  ev("openPlayer('c1',0,'courses')");
  const c1Lessons = ev("flatLessons(byId('c1')).map(l=>l.id)");
  ev(`toggleCompleteById('c1','${c1Lessons[0]}')`);
  ev(`toggleCompleteById('c1','${c1Lessons[1]}')`);
  ev(`toggleCompleteById('c1','${c1Lessons[0]}')`); // un-complete records activity too
  ev(`toggleCompleteById('c1','${c1Lessons[0]}')`); // re-complete
  ok('view activity recorded for watch opens', ev("getActivity('"+fasilId+"').some(a=>a.type==='view'&&a.lessonId==='"+c1Lessons[0]+"')")===true);
  ok('complete + uncomplete activity recorded', ev("getActivity('"+fasilId+"').filter(a=>a.type==='complete').length")>=2 && ev("getActivity('"+fasilId+"').some(a=>a.type==='uncomplete')")===true);
  ok('login activity recorded', ev("getActivity('"+fasilId+"').some(a=>a.type==='login')")===true);
  ok('progress doc persists viewed map', ev("(function(){const p=store.get('apex_progress_'+users.find(u=>u.username==='fasil').id,{});return p&&p.viewed&&Object.keys(p.viewed).some(k=>k.indexOf('c1:')===0)})()")===true);
  logout();

  console.log('== TEACHER VIEW + SUMMARY ==');
  login('rema','teach123');
  ev("showView('student-progress')");
  const sp = () => $id('spList').textContent;
  ok('fasil listed for Rema (c1)', sp().includes('Fasil Muhammed'));
  ok('ananya NOT listed for Rema', !sp().includes('Ananya'));
  ok('joined date shown in row', sp().includes('Joined'));
  ok('watch count + watch time shown', sp().includes('Watched') && sp().includes('Watch time'));
  ok('engagement badge shown (Active)', sp().includes('Active'));
  ok('summary has tracking pills', $id('spSummary').textContent.includes('Active:') && $id('spSummary').textContent.includes('Balance Due:') && $id('spSummary').textContent.includes('Blocked Access:') && $id('spSummary').textContent.includes('Lessons Completed: 2'));
  ok('filter controls present', !!$id('spPayFilter') && !!$id('spEngFilter') && !!$id('spCompFilter') && !!$id('spRecentJoin'));

  console.log('== FILTERS ==');
  setSelect('spPayFilter','none');
  ok('pay filter "no payment records" keeps fasil', sp().includes('Fasil'));
  setSelect('spPayFilter','due');
  ok('pay filter "balance due" hides fasil (no dues yet)', !sp().includes('Fasil'));
  setSelect('spPayFilter','blocked');
  ok('pay filter "blocked" hides fasil', !sp().includes('Fasil'));
  setSelect('spPayFilter','all');
  setSelect('spEngFilter','inactive');
  ok('eng filter "inactive" hides fasil (just active)', !sp().includes('Fasil'));
  setSelect('spEngFilter','never');
  ok('eng filter "never" hides fasil', !sp().includes('Fasil'));
  setSelect('spEngFilter','active');
  ok('eng filter "active" keeps fasil', sp().includes('Fasil'));
  setSelect('spEngFilter','all');
  setSelect('spCompFilter','completed');
  ok('completion filter "completed" hides fasil (in progress)', !sp().includes('Fasil'));
  setSelect('spCompFilter','inprogress');
  ok('completion filter "in progress" keeps fasil', sp().includes('Fasil'));
  setSelect('spCompFilter','notstarted');
  ok('completion filter "not started" hides fasil', !sp().includes('Fasil'));
  setSelect('spCompFilter','all');
  setCheck('spRecentJoin',true);
  ok('recently joined (30d) keeps fasil', sp().includes('Fasil'));
  setCheck('spRecentJoin',false);
  setInput('spSearch','Batch A');
  ok('search by batch finds fasil', sp().includes('Fasil'));
  setInput('spSearch','zzz-no-match');
  ok('search with no match shows empty state', sp().includes('No students match'));
  const clearBtn=document.querySelector('#spList [data-action="sp-clear-filters"]');
  ok('empty state offers clear-filters button', !!clearBtn);
  if(clearBtn)clearBtn.click();
  ok('clear-filters restores fasil', sp().includes('Fasil') && $id('spSearch').value==='');

  console.log('== PROFILE DETAIL — OVERVIEW + TABS ==');
  click(`[data-action="sp-view"][data-id="${fasilId}"]`);
  ok('detail overlay opens', $id('studentProgressOverlay').classList.contains('open'));
  const det = $id('spDetailBody').textContent;
  ok('header: name + registration info', det.includes('Fasil Muhammed') && det.includes('Registered'));
  ok('overview stats present', det.includes('Enrolled Courses') && det.includes('Last Active') && det.includes('Watch Time') && det.includes('Payment Completion'));
  ok('tab bar with 6 tabs', ['overview','courses','payments','activity','progress','timeline'].every(t=>!!document.querySelector('#spDetailBody [data-tab="'+t+'"]')));
  const c1Title = ev("byId('c1').title");
  const tabBtn = t => document.querySelector('#spDetailBody [data-tab="'+t+'"]');
  tabBtn('courses').click();
  ok('courses tab: enrolled course + joined date', $id('spTab-courses').style.display!=='none' && $id('spDetailBody').textContent.includes(c1Title) && $id('spDetailBody').textContent.includes('Joined'));
  ok('courses tab: staff preview button present', !!document.querySelector('#spTab-courses [data-action="sp-preview"]'));
  tabBtn('activity').click();
  const act = $id('spTab-activity').textContent;
  const completedTitle = ev("flatLessons(byId('c1'))[0].title");
  ok('activity tab: watched + Done/Pending + watch stats', act.includes(completedTitle) && act.includes('Done') && act.includes('Pending') && act.includes('Watch Time'));
  tabBtn('progress').click();
  ok('progress tab: % complete + recent completions', $id('spTab-progress').textContent.includes('% complete') && $id('spTab-progress').textContent.includes('Recent Completions'));
  tabBtn('timeline').click();
  const tl = $id('spTab-timeline').textContent;
  ok('timeline: login + completions + date header', tl.includes('Logged in') && tl.includes('Completed lesson') && tl.includes(dfull(Date.now())));
  ok('timeline: lesson opens visible', tl.includes('Opened'));
  click('[data-action="sp-close"]');
  ok('close button closes overlay', !$id('studentProgressOverlay').classList.contains('open'));

  console.log('== ARJUN SCOPE (shares ONLY c3 with fasil — must NOT see c1 slice) ==');
  logout(); login('arjun','teach123');
  ev("showView('student-progress')");
  ok('arjun sees fasil (via c3 Python)', sp().includes('Fasil'));
  ok('arjun does NOT see fasil\'s c1 (Mathematics)', !sp().includes('Class 10 Mathematics'));
  ok('arjun sees Python slice only', sp().includes('Python Programming'));
  ok('arjun summary counts only scoped slice', !$id('spSummary').textContent.includes('Lessons Completed: 4'));

  console.log('== PAYMENTS + BLOCKED ACCESS (engine-driven, as Rema) ==');
  logout(); login('rema','teach123');
  const yesterday = new Date(Date.now()-86400000);
  const yISO = yesterday.getFullYear()+'-'+String(yesterday.getMonth()+1).padStart(2,'0')+'-'+String(yesterday.getDate()).padStart(2,'0');
  const in14 = new Date(Date.now()+14*86400000);
  const i14ISO = in14.getFullYear()+'-'+String(in14.getMonth()+1).padStart(2,'0')+'-'+String(in14.getDate()).padStart(2,'0');
  ev(`(function(){
    enrollRequests.push({id:'reqTrack1',studentId:'${fasilId}',studentName:'Fasil Muhammed',username:'fasil',courseId:'c1',courseTitle:byId('c1').title,amount:1200,status:'approved',requestedAt:Date.now()-20*86400000,decidedAt:Date.now()-15*86400000,decidedBy:'Rema Teacher',payRef:'REQ777001',payStatus:'partial',paidAmount:400,paymentPlan:'installments',
      installments:[{id:'t1i1',amount:600,paidAmount:400,dueDate:'${yISO}',status:'partial'},{id:'t1i2',amount:600,paidAmount:0,dueDate:'${i14ISO}',status:'due'}],
      payments:[{id:'tp1',amount:400,date:Date.now()-3*86400000,installmentId:'t1i1',recordedBy:'Rema Teacher',note:'Installment payment (offline)'}],
      accessBlocked:false});
    saveRequests();
  })()`);
  ok('engine records installment payment', ev("recordInstallmentPayment('reqTrack1','t1i2',600)")===true);
  ev("showView('student-progress')");
  ok('row shows balance due info (₹200)', sp().includes('₹200'));
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqTrack1');r.installments[0].dueDate='${i14ISO}';saveRequests();runAutoAccessSweep('test')})()`);
  setSelect('spPayFilter','due');
  ok('balance-due filter keeps fasil (₹200 due)', sp().includes('Fasil'));
  setSelect('spPayFilter','clear');
  ok('clear filter hides fasil with balance', !sp().includes('Fasil'));
  setSelect('spPayFilter','all');
  ok('engine auto-blocks course when installment overdue (no manual action)', ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqTrack1');r.installments[0].dueDate='${yISO}';saveRequests();runAutoAccessSweep('test');return reqAccessBlocked(r)})()`)===true);
  ev("showView('student-progress')");
  ok('row shows blocked badge', sp().includes('Access Blocked'));
  setSelect('spPayFilter','blocked');
  ok('blocked filter keeps fasil', sp().includes('Fasil'));
  setSelect('spPayFilter','due');
  ok('blocked counts as blocked, not merely due (blocked precedence)', !sp().includes('Fasil'));
  setSelect('spPayFilter','clear');
  ok('clear filter hides blocked fasil', !sp().includes('Fasil'));
  setSelect('spPayFilter','all');

  console.log('== PROFILE DETAIL — PAYMENTS TAB ==');
  click(`[data-action="sp-view"][data-id="${fasilId}"]`);
  document.querySelector('#spDetailBody [data-tab="payments"]').click();
  const pay = $id('spTab-payments').textContent;
  ok('payments: fee, paid, balance', pay.includes('₹1,200') && pay.includes('₹1,000') && pay.includes('₹200'));
  ok('payments: status Partially Paid + access blocked', pay.includes('Partially Paid') && pay.includes('Blocked'));
  ok('payments: installment table + overdue flag + Paid On col', pay.includes('INSTALLMENTS') && pay.includes('Overdue') && pay.includes('Paid On'));
  ok('payments: payment history with recorder', pay.includes('PAYMENT HISTORY') && pay.includes('400') && pay.includes('Rema Teacher'));
  ok('payments tab notes automatic restore (no manual button)', $id('spTab-payments').textContent.includes('restored automatically') && !document.querySelector('#spTab-payments [data-action="pay-restore"]'));
  document.querySelector('#spDetailBody [data-tab="timeline"]').click();
  const tl2 = $id('spTab-timeline').textContent;
  ok('timeline: engine payment event', tl2.includes('Payment of ₹600 recorded'));
  ok('timeline: block event', tl2.includes('blocked'));
  ok('timeline: request lifecycle (requested/approved)', tl2.includes('Requested') && tl2.includes('approved'));
  click('[data-action="sp-close"]');

  console.log('== VERIFICATION PAYMENT RESTORES ACCESS AUTOMATICALLY ==');
  ok('recording the overdue ₹200 payment verifies it', ev("recordInstallmentPayment('reqTrack1','t1i1',200)")===true);
  ev("showView('student-progress')");
  ok('after verification: access auto-restored — blocked badge gone', !sp().includes('Access Blocked'));
  ok('auto-restore logged as activity', ev("getActivity('"+fasilId+"').some(a=>a.type==='auto_restored')")===true);
  click(`[data-action="sp-view"][data-id="${fasilId}"]`);
  document.querySelector('#spDetailBody [data-tab="payments"]').click();
  ok('payments tab shows access Active after restore', !$id('spTab-payments').textContent.includes('Blocked') && $id('spTab-payments').textContent.includes('Active'));
  click('[data-action="sp-close"]');

  console.log('== STUDENT EXCLUDED + ADMIN SEES ALL ==');
  logout(); login('ananya','student123');
  ok('student has no student-progress nav', !document.querySelector('#sideNav [data-nav="student-progress"]'));
  logout(); login('admin','admin123');
  ev("showView('student-progress')");
  ok('admin sees fasil', sp().includes('Fasil'));
  click(`[data-action="sp-view"][data-id="${fasilId}"]`);
  ok('admin detail includes c1 + c3 slices', $id('spDetailBody').textContent.includes('Class 10 Mathematics') && $id('spDetailBody').textContent.includes('Python Programming'));
  ok('admin detail: Registered date shown', $id('spDetailBody').textContent.includes('Registered'));
  click('[data-action="sp-close"]');

  console.log('== SEED REGISTRY DATES STAGGERED ==');
  ok('fasil registered ~124 days ago', Math.abs(ev("Date.now()-users.find(u=>u.username==='fasil').createdAt")-124*86400000)<86400000*2);
  ok('ananya registered ~78 days ago', Math.abs(ev("Date.now()-users.find(u=>u.username==='ananya').createdAt")-78*86400000)<86400000*2);

  const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
  console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
  if(realErrors.length) console.log('Unhandled errors:', realErrors);
  process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
}, 600);
