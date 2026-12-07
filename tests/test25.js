const fs=require('fs'),{JSDOM}=require('jsdom');
const dom=new JSDOM(fs.readFileSync('../index.html','utf8'),{url:'http://localhost/',runScripts:'dangerously',pretendToBeVisual:true});
const w=dom.window,d=w.document,ev=s=>w.eval(s);let pass=0,fail=0;
function ok(n,v){console.log('  '+(v?'PASS ':'FAIL ')+n);v?pass++:fail++}
function login(u,p){d.getElementById('loginId').value=u;d.getElementById('loginPass').value=p;ev('handleLogin({preventDefault(){}})')}
setTimeout(()=>{try{
login('admin','admin123');
ev(`enrollRequests.push({id:'corr1',studentId:users.find(x=>x.username==='fasil').id,username:'fasil',courseId:'c1',courseTitle:'Test',amount:1000,status:'approved',payStatus:'partial',paidAmount:200,paymentPlan:'installments',manualBlock:{active:true,role:'admin',by:'Admin',reason:'test'},installments:[{id:'i1',amount:500,paidAmount:200,dueDate:addDaysISO(todayISO(),30),status:'partial'},{id:'i2',amount:500,paidAmount:0,dueDate:addDaysISO(todayISO(),60),status:'scheduled'}],payments:[{id:'p1',amount:200,date:Date.now(),installmentId:'i1',kind:'initial',status:'confirmed',verified:true,recordedBy:'Admin'}]}); enrollRequests.push({id:'other1',studentId:users.find(x=>x.username==='fasil').id,courseId:'c4',amount:500,status:'approved',payments:[],installments:[],paidAmount:0});`);
ev("runAutoAccessSweep('test'); refreshPaymentViews()");
const r="enrollRequests.find(x=>x.id==='corr1')";const v=x=>ev(x.replaceAll('$r',r));const before=v("JSON.stringify(enrollRequests.find(x=>x.id==='other1'))");
ok('edit amount and metadata',v("editPaymentFlow('corr1','p1',{amount:300,status:'confirmed',ref:'TX123',note:'corrected'},'correction')"));
ok('amount recalculated',v('paidOf($r)')===300 && v('remainingOf($r)')===700 && v('$r.installments[0].paidAmount')===300);
ok('reference and note retained',v('$r.payments[0].ref')==='TX123' && v('$r.payments[0].note')==='corrected');
ok('audit records before after actor time',v("$r.corrections.some(c=>c.field==='amount'&&c.before==='200'&&c.after==='300'&&c.byRole==='admin'&&c.t&&c.by)"));
ok('manual block survives edits',v('$r.manualBlock.active')===true);
ok('unrelated enrollment untouched',before===v("JSON.stringify(enrollRequests.find(x=>x.id==='other1'))"));
ok('pending excludes payment',v("editPaymentFlow('corr1','p1',{status:'pending'},'')") && v('paidOf($r)')===0 && v('$r.installments[0].paidAmount')===0);
ok('failed excludes payment',v("editPaymentFlow('corr1','p1',{status:'failed'},'')") && v('paidOf($r)')===0);
ok('confirmed restores allocation',v("editPaymentFlow('corr1','p1',{status:'confirmed'},'')") && v('paidOf($r)')===300 && v('$r.installments[0].paidAmount')===300);
ok('date update',v("editPaymentFlow('corr1','p1',{date:'2026-10-01'},'')") && v("dInp($r.payments[0].date)")==='2026-10-01');
ok('fee edit recomputes balance',v("editFeeFlow('corr1',{fee:1200,payRef:'R123',note:'remarks'},'')") && v('remainingOf($r)')===900);
ok('installment change',v("editInstallmentFlow('corr1','i1',{amount:400,dueDate:'2027-01-01',note:'new'},'')") && v('$r.installments[0].amount')===400 && v("$r.corrections.some(c=>c.field==='dueDate')"));
let prev=v('$r.installments[0].amount');ok('invalid date is atomic',!v("editInstallmentFlow('corr1','i1',{amount:777,dueDate:'bad'},'')") && v('$r.installments[0].amount')===prev);
ok('reverse requires reason',!v("reversePaymentFlow('corr1','p1','')") && v('paidOf($r)')===300);
ok('reverse retains record',v("reversePaymentFlow('corr1','p1','wrong entry')") && v('$r.payments.length')===1 && v('paidOf($r)')===0 && v('$r.installments[0].paidAmount')===0);
ok('delete requires reason',!v("deletePaymentFlow('corr1','p1','')") && v('$r.payments.length')===1);
ev("openPayDanger('corr1','p1','delete')");ok('delete confirmation opens',d.getElementById('payDangerOverlay').classList.contains('open'));d.getElementById('pdReason').value='duplicate';d.getElementById('pdConfirmBtn').click();
ok('delete snapshot retained',v('$r.payments.length')===0 && v('$r.deletedPayments.length')===1 && v('$r.deletedPayments[0].deleteReason')==='duplicate');
ok('last deletion cannot resurrect paid amount',v('paidOf($r)')===0 && v('remainingOf($r)')===1200);
ok('admin audit visible',v('renderCorrectionHistoryHtml($r)').includes('duplicate'));
ev(`$r.corrections.push(...Array.from({length:310},(_,i)=>({t:Date.now(),by:'Admin',byRole:'admin',action:'edit',target:'payment',field:'note',before:'early'+i,after:'after'})))`.replaceAll('$r',r));v("logCorrection($r,'edit','payment','p','note','old','new','')");ok('complete audit not truncated',v('$r.corrections.length')>310 && v('renderCorrectionHistoryHtml($r)').includes('early0'));
ev('doLogout()');login('rema','teach123');ok('teacher audit restricted',v('renderCorrectionHistoryHtml($r)').includes('Admin accounts only'));
ok('teacher assigned course can edit',v("editFeeFlow('corr1',{note:'teacher note'},'')") && v('$r.note')==='teacher note');
ev('doLogout()');login('fasil','student123');ok('student cannot edit',!v("editFeeFlow('corr1',{fee:5},'')") && v('$r.amount')===1200);
}catch(e){fail++;console.log('  FAIL exception',e.stack)}
console.log(`== RESULT: ${pass} passed, ${fail} failed ==`);dom.window.close();process.exit(fail?1:0)},50);
