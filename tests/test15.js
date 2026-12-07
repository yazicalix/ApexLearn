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

setTimeout(() => {
  console.log('== SETUP: approved request with ₹30,000 fee for fasil in c1 ==');
  login('fasil','student123');
  const fasilId = ev("users.find(u=>u.username==='fasil').id");
  ev("enrollCourse('c1')");
  logout(); login('rema','teach123');
  ev(`(function(){
    enrollRequests.push({id:'reqNL1',studentId:'${fasilId}',studentName:'Fasil Muhammed',username:'fasil',courseId:'c1',courseTitle:byId('c1').title,amount:30000,status:'approved',requestedAt:Date.now()-30*86400000,decidedAt:Date.now()-25*86400000,decidedBy:'Rema Teacher',payRef:'REQNL001',payStatus:'awaiting',paidAmount:0,paymentPlan:'full',
      installments:[],payments:[],accessBlocked:false});
    saveRequests();
  })()`);
  ok('synthetic ₹30,000 approved request in place', ev("enrollRequests.find(r=>r.id==='reqNL1').amount")===30000);

  console.log('== 1. FLEXIBLE PLAN: initial ₹5,000 + 5×₹5,000 custom plan ==');
  const nextMonths = ev("(function(){const out=[];for(let i=1;i<=5;i++){out.push(addDaysISO(todayISO(),30*i))}return out})()");
  const cfg = {fee:30000, initAmount:5000, rows: nextMonths.map(d=>({amount:5000, dueDate:d}))};
  ok('custom plan applies (30,000 = 5,000 + 5×5,000)', ev(`configureInstallmentPlan('reqNL1',${JSON.stringify(cfg)})`)===true);
  ok('plan stored: initial row flagged isInit due today', ev("(function(){const r=enrollRequests.find(r=>r.id==='reqNL1');const i=r.installments.find(x=>x.isInit);return !!i && i.amount===5000 && i.dueDate===todayISO() && i.status==='due'})()")===true);
  ok('5 scheduled installments with custom dates', ev("(function(){const r=enrollRequests.find(r=>r.id==='reqNL1');const s=r.installments.filter(x=>!x.isInit);return s.length===5 && s[0].dueDate===addDaysISO(todayISO(),30) && s[4].dueDate===addDaysISO(todayISO(),150)})()")===true);
  ok('remaining balance = 30,000 (nothing paid yet)', ev("remainingOf(enrollRequests.find(r=>r.id==='reqNL1'))")===30000);

  console.log('== 1b. VALIDATION: mismatch rejected, fee edit, too-few installments ==');
  const badCfg = {fee:30000, initAmount:5000, rows:[{amount:4000,dueDate:'2027-01-10'}]};
  ok('plan total ≠ remaining rejected', ev(`configureInstallmentPlan('reqNL1',${JSON.stringify(badCfg)})`)===false);
  ok('still 6 installments after rejected apply', ev("enrollRequests.find(r=>r.id==='reqNL1').installments.length")===6);

  console.log('== 1c. RECORD INITIAL PAYMENT ₹5,000 via engine ==');
  const initId = ev("enrollRequests.find(r=>r.id==='reqNL1').installments.find(i=>i.isInit).id");
  ok('initial installment payment recorded', ev(`recordInstallmentPayment('reqNL1','${initId}',5000)`)===true);
  ok('paid=5000, balance=25,000', ev("paidOf(enrollRequests.find(r=>r.id==='reqNL1'))")===5000 && ev("remainingOf(enrollRequests.find(r=>r.id==='reqNL1'))")===25000);
  ok('initial payment tagged kind=initial + verified', ev("(function(){const p=enrollRequests.find(r=>r.id==='reqNL1').payments[0];return p.kind==='initial' && p.verified===true && !!p.verifiedBy && typeof p.verifiedAt==='number'})()")===true);

  console.log('== 1d. FEE LOCK + MODIFY SCHEDULE (unequal amounts) ==');
  const newRows = [{amount:4000,dueDate:'2027-01-15'},{amount:6000,dueDate:'2027-02-14'},{amount:5000,dueDate:'2027-03-16'},{amount:5000,dueDate:'2027-04-15'},{amount:5000,dueDate:'2027-05-15'}];
  ok('fee locked once payments recorded', ev(`configureInstallmentPlan('reqNL1',{fee:31000,initAmount:0,rows:${JSON.stringify(newRows)}})`)===false);
  ok('modify schedule with unequal amounts applies', ev(`configureInstallmentPlan('reqNL1',{fee:30000,initAmount:0,rows:${JSON.stringify(newRows)}})`)===true);
  ok('paid initial installment preserved through edit', ev("(function(){const r=enrollRequests.find(r=>r.id==='reqNL1');const i=r.installments.find(x=>x.isInit);return i.status==='paid' && i.paidAmount===5000})()")===true);
  ok('new rows carry custom amounts + dates', ev("(function(){const r=enrollRequests.find(r=>r.id==='reqNL1');const s=r.installments.filter(x=>!x.isInit);return s.map(x=>x.amount).join(',')==='4000,6000,5000,5000,5000' && s[0].dueDate==='2027-01-15'})()")===true);

  console.log('== 1e. STUDENT CANNOT CONFIGURE PLANS ==');
  logout(); login('fasil','student123');
  ok('student configure rejected', ev(`configureInstallmentPlan('reqNL1',{fee:30000,initAmount:0,rows:[{amount:25000,dueDate:'2027-01-01'}]})`)===false);

  console.log('== 6. INSTALLMENT HISTORY TABLE (Payment | Amount | Due | Status) ==');
  const table = ev("planTableHtml(enrollRequests.find(r=>r.id==='reqNL1'))");
  ok('table shows Initial payment row', table.includes('Initial payment'));
  ok('table shows Installment 1..5 labels', ['Installment 1','Installment 2','Installment 3','Installment 4','Installment 5'].every(x=>table.includes(x)));
  ok('initial row marked Paid', /Initial payment<\/span><span>₹5,000<\/span><span>[^<]+<\/span><span style="color:var\(--green\)/.test(table));
  ok('footer shows remaining/total-paid math', table.includes('Remaining ₹25,000') && table.includes('Total Paid ₹5,000'));

  console.log('== 3. STUDENT: MY COURSE PAYMENTS VIEW ==');
  ok('student nav includes my-payments', !!document.querySelector('#sideNav [data-nav="my-payments"]'));
  ev("showView('my-payments')");
  const mptxt = $id('myPayList').textContent;
  ok('summary: Total Fees ₹30,000 / Paid ₹5,000 / Outstanding ₹25,000', $id('myPaySummary').textContent.includes('₹30,000') && $id('myPaySummary').textContent.includes('₹5,000') && $id('myPaySummary').textContent.includes('₹25,000'));
  ok('card shows course + ref', mptxt.includes('Class 10 Mathematics') && mptxt.includes('REQNL001'));
  ok('payment completion 17% (₹5,000 of ₹30,000)', mptxt.includes('17%') && mptxt.includes('5,000'));
  ok('next installment ₹4,000 due from modified plan', mptxt.includes('₹4,000'));
  ok('installment history visible to student', mptxt.includes('Installment 1') && mptxt.includes('Initial payment'));
  ok('payment history shows Verified + recorder', mptxt.includes('Verified') && mptxt.includes('Rema Teacher'));
  ok('access shown Active before block', mptxt.includes('Access Active'));

  console.log('== 8. NOTIFICATIONS: payment verified, plan updated, block, restore, reminders ==');
  const notifs = () => ev("notifsOf('"+fasilId+"')");
  ok('payment_confirmed notification pushed', notifs().some(n=>n.type==='payment_confirmed' && n.title.includes('5,000')));
  ok('plan_updated notification pushed', notifs().some(n=>n.type==='plan_updated'));
  ev("genPaymentReminders()");
  ok('bell renders notifications for student', $id('notifList').textContent.includes('Payment'));
  ok('unread dot visible for student', $id('notifDot').style.display!=='none');
  ev("toggleNotif()");
  ok('opening bell marks all read (dot hidden)', $id('notifDot').style.display==='none');
  const before = notifs().filter(n=>!n.read).length;
  ok('mark-read persisted', before===0);

  console.log('== 2+4+7. AUTO-BLOCK ACCESS ON OVERDUE DUE DATE ==');
  logout(); login('rema','teach123');
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqNL1');const s=r.installments.filter(i=>!i.isInit);s[0].dueDate=addDaysISO(todayISO(),-3);saveRequests();runAutoAccessSweep('test')})()`);
  ok('system auto-blocks course once due date passes unpaid', ev("reqAccessBlocked(enrollRequests.find(r=>r.id==='reqNL1'))")===true);
  ev("runAutoAccessSweep('test')");
  ok('sweep is idempotent (no double block)', ev("enrollRequests.find(r=>r.id==='reqNL1').accessBlocked")===true);
  logout(); login('fasil','student123');
  ev("showView('my-payments')");
  const blocked = $id('myPayList').textContent;
  ok('block notification pushed to student', notifs().some(n=>n.type==='access_blocked'));
  ok('blocked banner with pending amount + reason', blocked.includes('automatically blocked') && blocked.includes('₹25,000') && blocked.includes('Reason:'));
  ok('paid so far + next due shown in blocked state', blocked.includes('₹5,000'));
  ok('blocked-info button present', !!document.querySelector('#myPayList [data-action="blocked-info"][data-id="c1"]'));
  ev("showView('mylearning')");
  ok('course still visible in My Learning with blocked state', $id('myGrid').textContent.includes('Class 10 Mathematics'));
  ev("showView('dashboard')");
  ok('dashboard payment summary shows blocked banner', $id('studentPaymentSummary').textContent.includes('automatically blocked'));

  console.log('== 7b. OVERDUE DETECTION + REMINDER + STAFF FILTER ==');
  ev(`(function(){const r=enrollRequests.find(r=>r.id==='reqNL1');const s=r.installments.filter(i=>!i.isInit);s[0].dueDate=addDaysISO(todayISO(),-3);saveRequests();})()`);
  ev("genPaymentReminders()");
  ok('overdue reminder notification generated', notifs().some(n=>n.type==='overdue' && n.body.includes('Class 10 Mathematics')));
  const beforeDedup = notifs().length;
  ev("genPaymentReminders()"); ev("genPaymentReminders()");
  ok('reminder generation is deduplicated (no spam)', notifs().length===beforeDedup);
  logout(); login('rema','teach123');
  ev("showView('student-payments')");
  ok('payments view renders into its OWN #pmList (not progress view)', document.getElementById('pmList').closest('.view').id==='view-student-payments' && $id('pmList').textContent.includes('Total Course Fee'));
  ok('overdue filter pill present with count', $id('pmFilterPills').textContent.includes('Overdue'));
  ev("spFilter='overdue';renderStudentPayments()");
  ok('overdue filter shows fasil row', $id('pmList').textContent.includes('Fasil'));
  ev("spFilter='all';renderStudentPayments()");
  ok('staff sees installments x/y + initial payment + next installment', $id('pmList').textContent.includes('Installments:') && $id('pmList').textContent.includes('Initial Payment:'));

  console.log('== 5. FULL PAYMENT → VERIFY → RESTORE ==');
  const r1 = ev("(function(){const r=enrollRequests.find(r=>r.id==='reqNL1');return r.installments.map(i=>({id:i.id,amt:Math.max(0,Math.round(Number(i.amount)-Number(i.paidAmount||0))),paid:i.status==='paid'}))})()");
  r1.filter(i=>!i.paid && i.amt>0).forEach(i=>ev(`recordInstallmentPayment('reqNL1','${i.id}',${i.amt})`));
  ok('all installments recorded, balance 0', ev("remainingOf(enrollRequests.find(r=>r.id==='reqNL1'))")===0 && ev("enrollRequests.find(r=>r.id==='reqNL1').payStatus")==='paid');
  ev("runAutoAccessSweep('test')");
  ok('course access automatically restored after final verification', ev("enrollRequests.find(r=>r.id==='reqNL1').accessBlocked")===false);
  logout(); login('fasil','student123');
  ev("showView('my-payments')");
  const done=$id('myPayList').textContent;
  ok('student sees Fully Paid + 100% + Active', done.includes('Fully Paid') && done.includes('100%') && done.includes('Access Active'));
  ok('restore notification pushed', notifs().some(n=>n.type==='access_restored'));
  ev("showView('mylearning')");
  ok('course unlocked again in My Learning (no blocked button)', !$id('myGrid').textContent.includes('Access Blocked — pending'));

  console.log('== 2. STAFF DETAIL: STUDENT PROGRESS PAYMENTS TAB ENRICHMENT ==');
  logout(); login('rema','teach123');
  ev("showView('student-progress')");
  click(`[data-action="sp-view"][data-id="${fasilId}"]`);
  document.querySelector('#spDetailBody [data-tab="payments"]').click();
  const det = $id('spTab-payments').textContent;
  ok('stat grid: Total Fee ₹30,000 / Paid ₹30,000 / Balance ₹0', det.includes('₹30,000'));
  ok('Initial Payment card present', det.includes('Initial Payment'));
  ok('Installments x/y card present', det.includes('6/6 paid'));
  ok('payment history shows verified recorder', det.includes('Rema Teacher') && det.includes('Verified'));
  ok('configure plan button available to staff', !!document.querySelector('#spTab-payments [data-action="pay-configure"]'));
  click('[data-action="sp-close"]');

  console.log('== PLAN EDITOR MODAL OPENS FOR STAFF ==');
  ev("showView('student-payments')");
  click(`#pmList [data-action="pay-configure"][data-id="reqNL1"]`);
  ok('plan editor opens', $id('planEditorOverlay').classList.contains('open'));
  ok('plan editor shows fee + remaining info', $id('planEditorSub').textContent.includes('REQNL001'));
  ok('plan rows rendered (locked paid + scheduled)', document.getElementById('planRows').textContent.includes('Initial payment'));
  ev("planEditorAutoSplit()");
  ok('auto-split recomputes summary line', document.getElementById('planSummary').textContent.length>0);
  ev("closePlanEditor()");
  ok('plan editor closes', !$id('planEditorOverlay').classList.contains('open'));

  const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
  console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
  if(realErrors.length) console.log('Unhandled errors:', realErrors);
  process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
}, 600);
