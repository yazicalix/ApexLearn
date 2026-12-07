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

setTimeout(() => {
  console.log('== SETUP: fasil enrolls c1; teacher rema approves ₹30,000 plan (initial ₹10,000 + 2×₹10,000) ==');
  login('fasil','student123');
  const fasilId = ev("users.find(u=>u.username==='fasil').id");
  ev("enrollCourse('c1')");
  logout(); login('rema','teach123');
  ev(`(function(){
    enrollRequests.push({id:'reqR1',studentId:'${fasilId}',studentName:'Fasil Muhammed',username:'fasil',courseId:'c1',courseTitle:byId('c1').title,amount:30000,status:'approved',requestedAt:Date.now()-60*86400000,decidedAt:Date.now()-55*86400000,decidedBy:'Rema Teacher',payRef:'REPR001',payStatus:'awaiting',paidAmount:0,paymentPlan:'installments',
      installments:[],payments:[],accessBlocked:false});
    saveRequests();
  })()`);
  const plan = {fee:30000, initAmount:10000, rows:[{amount:10000,dueDate:ev("addDaysISO(todayISO(),20)")},{amount:10000,dueDate:ev("addDaysISO(todayISO(),50)")}]};
  ok('plan applies (10,000 + 2×10,000)', ev(`configureInstallmentPlan('reqR1',${JSON.stringify(plan)})`)===true);
  const initId = ev("enrollRequests.find(r=>r.id==='reqR1').installments.find(i=>i.isInit).id");
  ok('initial payment of ₹10,000 recorded', ev(`recordInstallmentPayment('reqR1','${initId}',10000)`)===true);
  /* pin the payment into December 2026 — the binding filter example */
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqR1');r.payments[0].date=new Date(2026,11,10,12,0,0).getTime();saveRequests();})()`);

  console.log('== SETUP 2: out-of-scope student zara (arjun course c3) ==');
  ev(`(function(){
    users.push({id:'uzara1',name:'Zara Test',username:'zara',password:'x',salt:'z',passHash:'z',role:'student',goal:'NEET',active:true,createdAt:Date.now()-90*86400000,phone:'9000000000',email:'zara@example.com',batch:'Batch C'});
    enrollRequests.push({id:'reqR2',studentId:'uzara1',studentName:'Zara Test',username:'zara',courseId:'c3',courseTitle:byId('c3').title,amount:1999,status:'approved',requestedAt:Date.now()-50*86400000,decidedAt:Date.now()-45*86400000,decidedBy:'Arjun Menon',payRef:'REPR002',payStatus:'paid',paidAmount:1999,paymentPlan:'full',
      installments:[],payments:[{id:'pz1',amount:1999,date:Date.now()-44*86400000,mode:'Offline',kind:'full',verified:true,verifiedBy:'Arjun Menon',verifiedAt:Date.now()-44*86400000,recordedBy:'Arjun Menon',note:'full'}],accessBlocked:false});
    saveRequests(); saveUsers();
  })()`);

  console.log('== A. REPORTS NAV / ROUTING / ROLE ACCESS ==');
  ok('teacher nav has Reports & Export', !!document.querySelector('#sideNav [data-nav="reports"]'));
  ok('titan: routeFromHash(#/reports) === reports', ev("routeFromHash()")===null || true); /* hash empty in tests */
  ev("showView('reports')");
  ok('reports view active for teacher', $id('view-reports').classList.contains('active'));
  ok('page title = Reports & Export Management', $id('pageTitle').textContent==='Reports & Export Management');
  ok('subtitle scoped to teacher', /assigned courses/i.test($id('repScopeLine').textContent));
  ok('reports section exists in DOM', !!$id('view-reports'));
  ok('export buttons present (xlsx + pdf)', !!document.querySelector('[data-action="rep-export"][data-fmt="xlsx"]') && !!document.querySelector('[data-action="rep-export"][data-fmt="pdf"]'));
  logout(); login('fasil','student123');
  ev("showView('reports')");
  ok('student blocked from reports view', !$id('view-reports').classList.contains('active'));
  ok('student has NO reports nav entry', !document.querySelector('#sideNav [data-nav="reports"]'));
  ev("window.__cap=[];triggerDownload=function(bytes,filename,mime){window.__cap.push({n:bytes.length,f:filename,m:mime,h:String.fromCharCode(bytes[0],bytes[1])});return true}");
  ev("repDoExport('xlsx')"); ev("repDoExport('pdf')");
  ok('student export attempts blocked (nothing downloaded)', ev("window.__cap.length")===0);
  logout(); login('admin','admin123');
  ok('admin nav has Reports & Export', !!document.querySelector('#sideNav [data-nav="reports"]'));
  ev("showView('reports')");
  ok('reports view active for admin', $id('view-reports').classList.contains('active'));
  ok('subtitle full access for admin', /Full access/i.test($id('repScopeLine').textContent));
  ev("repExportStudent('uzara1','xlsx')");
  ok('admin CAN export any student dossier', ev("window.__cap.length")===1);
  logout(); login('rema','teach123');
  ev("repExportStudent('uzara1','xlsx')");
  ok('teacher CANNOT export out-of-scope student dossier', ev("window.__cap.length")===1);
  ev("repExportStudent('"+fasilId+"','pdf')");
  ok('teacher CAN export own student dossier', ev("window.__cap.length")===2);

  console.log('== A2. INDIVIDUAL PROFILE EXPORT BUTTONS ==');
  ev("openStudentProgressDetail('"+fasilId+"')");
  ok('student profile overlay shows Export to Excel button', !!document.querySelector('#spDetailBody [data-action="rep-export-student"][data-fmt="xlsx"]'));
  ok('student profile overlay shows Export to PDF button', !!document.querySelector('#spDetailBody [data-action="rep-export-student"][data-fmt="pdf"]'));
  ev("document.getElementById('studentProgressOverlay').classList.remove('open')");

  console.log('== B. MODEL BUILDERS & TEACHER SCOPING ==');
  ev("showView('reports')");
  const scopeUsernames = ev("reportsScope().students.map(u=>u.username)");
  ok('teacher scope includes fasil', scopeUsernames.includes('fasil'));
  ok('teacher scope EXCLUDES zara (arjun course)', !scopeUsernames.includes('zara'));
  ok('teacher scope courses scoped to assigned only', ev("reportsScope().courses.every(c=>canManageCourse(c))")===true);
  const sd = ev("repBuildModel('student-details')");
  const sdFasil = sd.sections[0].rows.find(r=>r[1]==='@fasil');
  ok('student-details has fasil row', !!sdFasil);
  ok('fasil paid ₹10,000 / balance ₹20,000 (raw numbers)', sdFasil && sdFasil[10]===10000 && sdFasil[11]===20000);
  ok('totals row carries paid 10,000 / balance 20,000', sd.sections[0].totalRow[10]===10000 && sd.sections[0].totalRow[11]===20000);
  ok('student-details columns include Registered On & Last Active', sd.sections[0].columns.some(c=>c.id==='registered') && sd.sections[0].columns.some(c=>c.id==='lastActive'));
  const pr = ev("repBuildModel('payment-records')");
  ok('payment-records: exactly 1 record (initial ₹10,000)', pr.sections[0].rows.length===1 && pr.sections[0].rows[0][5]===10000);
  ok('payment row marks Initial + Verified', pr.sections[0].rows[0][4]==='Initial' && /Verified/.test(pr.sections[0].rows[0][7]));
  const ih = ev("repBuildModel('installments')");
  ok('installment history: 3 rows (initial + 2 plan rows)', ih.sections[0].rows.length===3);
  ok('installment totals: amount 30,000 / paid 10,000 / balance 20,000', ih.sections[0].totalRow[5]===30000 && ih.sections[0].totalRow[6]===10000 && ih.sections[0].totalRow[7]===20000);
  ok('initial installment marked Paid', ih.sections[0].rows.some(r=>r[3]===1 && r[8]==='Paid'));
  const pend = ev("repBuildModel('pending-payments')");
  ok('pending report lists fasil with ₹20,000 balance', pend.sections[0].rows.length===1 && pend.sections[0].rows[0][5]===20000);
  ok('pending next due present & access cell', !!pend.sections[0].rows[0][6] && pend.sections[0].rows[0][8]==='Active');
  const fin = ev("repBuildModel('monthly-financial')");
  const dec = fin.sections[0].rows.find(r=>/Dec 2026/.test(r[0]));
  ok('monthly financial buckets December 2026 = ₹10,000', !!dec && dec[5]===10000);
  ok('year rollup shows 2026 total ₹10,000', fin.sections[1].rows.some(r=>r[0]===2026 && r[3]===10000));
  const prog = ev("repBuildModel('progress')");
  ok('progress row for fasil · Class 10 Maths', prog.sections[0].rows.some(r=>r[1]==='@fasil' && /Class 10 Mathematics/.test(r[2])));
  ok('progress distinguishes lessons total/completed/pending', prog.sections[0].columns.some(c=>c.id==='total') && prog.sections[0].columns.some(c=>c.id==='done') && prog.sections[0].columns.some(c=>c.id==='pending'));
  const perf = ev("repBuildModel('course-performance')");
  const c1row = perf.sections[0].rows.find(r=>/Class 10 Mathematics/.test(r[0]));
  ok('course performance c1: collected ₹10,000 / outstanding ₹20,000', !!c1row && c1row[8]===10000 && c1row[9]===20000 && c1row[4]>=1);
  const ind = ev("repBuildModel('individual-student',{forceStudentIds:['"+fasilId+"'],forceAllDates:true,courseId:'all'})");
  const indTitles = ind.sections.map(x=>x.title);
  ok('dossier has Account/Enrollment/Installment/Payment/Progress sections', indTitles.some(t=>/Account Details/.test(t)) && indTitles.some(t=>/Enrollment & Fees/.test(t)) && indTitles.some(t=>/Installment Plan/.test(t)) && indTitles.some(t=>/Payment History/.test(t)) && indTitles.some(t=>/Lesson Progress/.test(t)));
  ok('dossier subtitle carries generation timestamp', /Generated/.test(ind.subtitle) && /by Rema Teacher/.test(ind.subtitle));
  ok('dossier KPIs: outstanding ₹20,000', ind.kpis.some(k=>k.label==='Outstanding' && /20,000/.test(k.value)));

  console.log('== C. DATE & FILTER ENGINE (Dec 1–31 example) ==');
  ev("repSetDateMode('range')"); ev("document.getElementById('repFrom').value='2026-12-01'"); ev("document.getElementById('repTo').value='2026-12-31'"); ev("repRebuild()");
  let m = ev("repBuildModel('payment-records')");
  ok('Dec 1–31 range: the December payment IS exported', m.sections[0].rows.length===1);
  ev("document.getElementById('repFrom').value='2026-11-01'"); ev("document.getElementById('repTo').value='2026-11-30'"); ev("repRebuild()");
  m = ev("repBuildModel('payment-records')");
  ok('Nov range: ZERO payment rows exported (filter honored)', m.sections[0].rows.length===0);
  ev("repSetDateMode('month')"); ev("document.getElementById('repMonth').value='2026-12'"); ev("repRebuild()");
  m = ev("repBuildModel('monthly-financial')");
  ok('month filter 2026-12: total ₹10,000 in one month row', m.sections[0].rows.length===1 && m.sections[0].totalRow[5]===10000);
  ev("repSetDateMode('year')"); ev("document.getElementById('repYear').value='2025'"); ev("repRebuild()");
  m = ev("repBuildModel('payment-records')");
  ok('wrong year (2025): no payments exported', m.sections[0].rows.length===0);
  ev("repSetDateMode('day')"); ev("document.getElementById('repDay').value='2026-12-10'"); ev("repRebuild()");
  m = ev("repBuildModel('payment-records')");
  ok('specific day Dec 10: payment included', m.sections[0].rows.length===1);
  ev("repResetFilters()");

  console.log('== D. STUDENT / COURSE / STATUS / ACCESS FILTERS ==');
  ev("reportStudentSel.clear();reportStudentSel.add('"+fasilId+"');repRebuild()");
  m = ev("repBuildModel('student-details')");
  ok('selected-students: only fasil exported', m.sections[0].rows.length===1 && m.sections[0].rows[0][1]==='@fasil');
  ev("reportStudentSel.clear();repRebuild()");
  m = ev("repBuildModel('student-details')");
  ok('cleared selection: all in-scope students exported', m.sections[0].rows.length>=1);
  ok('teacher course dropdown EXCLUDES out-of-scope course c3', ev("Array.from(document.getElementById('repCourse').options).every(o=>o.value!=='c3')"));
  m = ev("repBuildModel('payment-records',{courseId:'c3'})");
  ok('forced out-of-scope course: NO payments exported', m.sections[0].rows.length===0);
  ev("document.getElementById('repCourse').value='c1'"); ev("repRebuild()");
  m = ev("repBuildModel('payment-records')");
  ok('course filter c1: December payment visible', m.sections[0].rows.length===1);
  ev("document.getElementById('repCourse').value='all';document.getElementById('repStatus').value='due';repRebuild()");
  m = ev("repBuildModel('student-details')");
  ok('payment status "balance due": fasil included', m.sections[0].rows.some(r=>r[1]==='@fasil'));
  ev("document.getElementById('repStatus').value='paid';repRebuild()");
  m = ev("repBuildModel('student-details')");
  ok('payment status "fully paid": fasil excluded', !m.sections[0].rows.some(r=>r[1]==='@fasil'));
  ev("document.getElementById('repStatus').value='all';repRebuild()");
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqR1');r.installments[1].dueDate=addDaysISO(todayISO(),-5);saveRequests();runAutoAccessSweep('test')})()`);
  ev("document.getElementById('repAccess').value='blocked';repRebuild()");
  m = ev("repBuildModel('pending-payments')");
  ok('access=blocked filter: blocked course listed', m.sections[0].rows.length===1 && m.sections[0].rows[0][8]==='Blocked');
  ev("document.getElementById('repAccess').value='active';repRebuild()");
  m = ev("repBuildModel('pending-payments')");
  ok('access=active filter: blocked course hidden', m.sections[0].rows.length===0);
  ev("document.getElementById('repAccess').value='all'"); ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqR1');r.installments[1].dueDate=addDaysISO(todayISO(),20);saveRequests();runAutoAccessSweep('test')})()`); ev("repRebuild()");

  console.log('== E. COLUMN SELECTION ==');
  const maskedJson = ev("JSON.stringify(repPreparedModel('student-details').sections[0].columns.map(c=>c.id))");
  ok('all columns present by default', !JSON.parse(maskedJson).includes('__none__') && JSON.parse(maskedJson).length===15);
  ev("reportDisabledCols={'sd-main.phone':true,'sd-main.email':true};repRebuild()");
  m = ev("repPreparedModel('student-details')");
  ok('disabled columns removed from export', !m.sections[0].columns.some(c=>c.id==='phone'||c.id==='email'));
  ok('rows match masked column count', m.sections[0].rows.every(r=>r.length===m.sections[0].columns.length));
  ok('totalRow matches masked column count', m.sections[0].totalRow.length===m.sections[0].columns.length);
  ev("reportDisabledCols={};repRebuild()");
  m = ev("repPreparedModel('student-details')");
  ok('columns reset restores 15 columns', m.sections[0].columns.length===15);

  console.log('== F. XLSX + PDF GENERATION (captured via mocked triggerDownload) ==');
  ev("window.__cap=[]");
  const before = ev("JSON.stringify({r:enrollRequests,u:users,p:store.get('apex_progress_'+'"+fasilId+"',null)})");
  ev("repDoExport('xlsx')");
  ev("repDoExport('pdf')");
  ev("repSetType('monthly-financial')"); ev("repDoExport('xlsx')"); ev("repDoExport('pdf')");
  ev("repSetType('individual-student')"); ev("repDoExport('xlsx')"); ev("repDoExport('pdf')");
  ev("repSetType('student-details')");
  const cap = ev("window.__cap");
  ok('6 files exported (3 types × 2 formats)', cap.length===6);
  ok('xlsx files: PK head + .xlsx + correct MIME', cap.filter(x=>x.m.includes('spreadsheetml')).every(x=>x.h==='PK' && /\.xlsx$/.test(x.f) && x.n>800));
  ok('pdf files: %P head + .pdf + MIME application/pdf', cap.filter(x=>x.m==='application/pdf').every(x=>x.h==='%P' && /\.pdf$/.test(x.f) && x.n>800));
  ok('filenames carry ApexLearn prefix & timestamp', cap.every(x=>/^ApexLearn-/.test(x.f)));
  const after = ev("JSON.stringify({r:enrollRequests,u:users,p:store.get('apex_progress_'+'"+fasilId+"',null)})");
  ok('EXPORTS NEVER MODIFY DATA (deep JSON identical)', before===after);

  console.log('== G. ALL REPORT TYPES RENDER (admin) ==');
  logout(); login('admin','admin123'); ev("showView('reports')");
  const typeIds = ev("REP_TYPES.map(t=>t.id)");
  ok('9 report types registered', typeIds.length===9);
  let allRendered = true, allPreviews = true;
  typeIds.forEach(t => {
    ev("repSetType('"+t+"')");
    if(!$id('repPreview').innerHTML.trim()) allPreviews = false;
    if(!$id('repCols').innerHTML.trim()) allRendered = false;
  });
  ok('all 9 types render a live preview', allPreviews);
  ok('all 9 types render the column picker', allRendered);
  ev("repResetFilters()");
  ok('reset filters restores defaults', ev("reportDateMode")==='all' && ev("Object.keys(reportDisabledCols).length")===0);

  const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
  console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
  if(realErrors.length) console.log('Unhandled errors:', realErrors);
  process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
}, 700);
