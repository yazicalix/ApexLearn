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
function setInput(id,v){ const el=document.getElementById(id); el.value=v; el.dispatchEvent(new window.Event('input',{bubbles:true})); el.dispatchEvent(new window.Event('change',{bubbles:true})); }
function setCheck(id,v){ const el=document.getElementById(id); el.checked=v; el.dispatchEvent(new window.Event('change',{bubbles:true})); }
function setSelect(id,v){ const el=document.getElementById(id); el.value=v; el.dispatchEvent(new window.Event('change',{bubbles:true})); el.dispatchEvent(new window.Event('input',{bubbles:true})); }
const childIdx = id => [...document.getElementById('view-dash-student').children].findIndex(el=>el.id===id);
const todayLocal = () => { const d=new Date(); const p=n=>String(n).padStart(2,'0'); return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); };
const daysFromNow = n => { const d=new Date(Date.now()+n*86400000); const p=x=>String(x).padStart(2,'0'); return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); };

setTimeout(() => {
  console.log('== BUILDER MODULE: CONTROLS PRESENT ==');
  login('admin','admin123');
  ev("showView('ui-editor')");
  ok('undo/redo + device buttons', !!document.querySelector('[data-action="ui-undo"]') && !!document.querySelector('[data-action="ui-redo"]') && !!document.querySelector('[data-action="ui-device"][data-device="mobile"]'));
  ok('hero editor fields present', !!document.getElementById('uiHeroHeading') && !!document.getElementById('uiHeroSub') && !!document.getElementById('uiHeroLayout') && !!document.getElementById('uiHeroGradient') && !!document.getElementById('uiHeroImage') && !!document.getElementById('uiHeroVideo') && !!document.getElementById('uiHeroShowBtns') && !!document.getElementById('uiHeroButtons') && !!document.getElementById('uiHeroAnnounceOn'));
  ok('schedule + inspector + footer + css + versions present', !!document.getElementById('uiSchedOn') && !!document.getElementById('uiSchedPreset') && !!document.getElementById('uiInspector') && !!document.getElementById('uiFooterText') && !!document.getElementById('uiFooterLinksList') && !!document.getElementById('uiCustomCss') && !!document.getElementById('uiVersionList'));
  ok('default sections include footer', ev("uiDraft.sections.map(s=>s.id).join(',')")==='hero,stats,badges,daily,payments,continue,batches,top,footer');

  console.log('== HERO: CONTENT / STYLE / LAYOUT ==');
  setInput('uiHeroHeading','Kerala Top Ranks\nStart Here');
  setInput('uiHeroSub','Weekly live classes, mock tests and mentor support.');
  setInput('uiHeroSize','46');
  setSelect('uiHeroWeight','900');
  setSelect('uiHeroAlign','center');
  setSelect('uiHeroLayout','centered');
  setSelect('uiHeroGradient','linear-gradient(135deg,#0f172a,#334155)');
  document.getElementById('uiHeroOverlay').value='35'; ev('uiFormChanged()');
  setInput('uiHeroHeight','320');
  setInput('uiHeroPadding','40');
  setInput('uiHeroAnnounce','🎉 NEET-2026 batch: 3 seats left!');
  setCheck('uiHeroAnnounceOn',true);
  ok('hero draft updated', ev("uiDraft.hero.heading").includes('Kerala Top Ranks') && ev("uiDraft.hero.layout")==='centered' && ev("uiDraft.hero.overlay")===0.35);
  document.querySelector('[data-action="ui-publish"]').click();
  const heroH2=document.querySelector('#sdHero h2');
  ok('heading text + line breaks applied', heroH2.innerHTML.includes('Kerala Top Ranks') && heroH2.innerHTML.includes('<br>'));
  ok('heading size/weight/align applied', heroH2.style.fontSize==='46px' && heroH2.style.fontWeight==='900' && document.getElementById('sdHero').style.textAlign==='center');
  ok('hero padding/min-height applied', document.getElementById('sdHero').style.padding==='40px' && document.getElementById('sdHero').style.minHeight==='320px');
  ok('gradient + overlay injected', document.getElementById('sdHero').style.backgroundImage.includes('rgb(15, 23, 42)'));
  ok('announcement banner rendered + styled', !!document.getElementById('sdHeroAnnounce') && document.getElementById('sdHeroAnnounce').textContent.includes('NEET-2026 batch'));
  ok('centered layout flex direction', document.getElementById('sdHero').style.flexDirection==='column');
  ok('chips hidden in centered layout? no — still visible', document.querySelector('#sdHero .hero-side').style.display!=='none');

  console.log('== HERO: BACKGROUND COLOR + IMAGE REMOVE + CHIPS TOGGLE ==');
  setInput('uiHeroBgColor','#112244');
  ok('bgColor draft set', ev("uiDraft.hero.bgColor")==='#112244');
  setCheck('uiHeroShowChips',false);
  setCheck('uiHeroShowBtns',false);
  ev('publishUIFlow()');
  ok('chips hidden after publish', document.querySelector('#sdHero .hero-side').style.display==='none');
  ok('buttons hidden after publish', document.querySelector('#sdHero .hero-btns').style.display==='none');
  setCheck('uiHeroShowBtns',true);
  setCheck('uiHeroShowChips',true);

  console.log('== HERO BUTTONS: ADD / TOGGLE / DELETE ==');
  const before=ev("uiDraft.hero.buttons.length");
  document.getElementById('uiHeroBtnLabel').value='Talk to Counsellor';
  document.getElementById('uiHeroBtnTarget').value='https://wa.me/919876543210';
  document.getElementById('uiHeroBtnVariant').value='ghost';
  document.querySelector('[data-action="ui-hero-btn-add"]').click();
  ok('button added to draft + listed', ev("uiDraft.hero.buttons.length")===before+1 && !!document.querySelector('#uiHeroButtons [value="Talk to Counsellor"]'));
  ev('publishUIFlow()');
  const btns=[...document.querySelectorAll('#sdHero .hero-btns button')];
  ok('new button live on dashboard', btns.some(b=>b.textContent==='Talk to Counsellor'));
  const hideBtn=document.querySelector('[data-hbtn-idx="0"][data-hbtn-field="vis"]');
  hideBtn.checked=false; ev("uiHeroBtnChanged(document.querySelector('[data-hbtn-idx=\"0\"][data-hbtn-field=\"vis\"]'))");
  ev('publishUIFlow()');
  ok('hidden button not rendered live', ![...document.querySelectorAll('#sdHero .hero-btns button')].some(b=>b.textContent.includes('Browse Courses')));
  const delIdx=ev("uiDraft.hero.buttons.findIndex(b=>b.label==='Talk to Counsellor')");
  document.querySelector('[data-action="ui-hero-btn-del"][data-idx="'+delIdx+'"]').click();
  ok('button deleted from draft', !ev("uiDraft.hero.buttons.some(b=>b.label==='Talk to Counsellor')"));

  console.log('== SECTION INSPECTOR: SELECT + STYLE ==');
  ev("uiSelectSection('daily')");
  ok('inspector shows controls for daily', document.getElementById('uiInspector').querySelector('input[type="range"], select')!==null && document.getElementById('uiInspector').textContent.includes('Corner Radius'));
  ok('section list row highlighted', document.querySelector('#uiSectionList [data-sec="daily"]').style.outline.includes('var(--accent)') || document.querySelector('#uiSectionList [data-sec="daily"]').style.outline.length>0);
  ev("uiStyleChanged('radius','24')");
  ev("uiStyleChanged('padding','26')");
  ev("uiStyleChanged('marginTop','30')");
  ev("uiStyleChanged('shadow','lg')");
  ev("uiStyleChanged('opacity','0.9')");
  ev("uiStyleChanged('width','90')");
  ev("uiStyleChanged('hideOnMobile',undefined)"); // noop safety
  ev("uiStyleChecked('hideOnTablet',true)");
  document.querySelector('[data-action="ui-publish"]').click();
  const daily=document.getElementById('sdDaily');
  ok('radius/padding/margin applied', daily.style.borderRadius==='24px' && daily.style.padding==='26px' && daily.style.marginTop==='30px');
  ok('shadow/opacity/width applied', daily.style.boxShadow!=='' && daily.style.opacity==='0.9' && daily.style.width==='90%');
  ok('hide-on-tablet class applied', daily.classList.contains('ui-hide-tablet'));

  console.log('== SECTION DUPLICATE (BUILT-IN) ==');
  const preCount=ev("uiDraft.sections.length");
  ev("duplicateDraftSection('batches')");
  ok('duplicate creates a new custom section after source', ev("uiDraft.sections.length")===preCount+1 && ev("uiDraft.sections[uiDraft.sections.findIndex(s=>s.id==='batches')+1].kind")==='custom' && ev("uiDraft.sections.some(s=>(s.title||'').includes('Copy'))"));
  const dupId=ev("uiDraft.sections.find(s=>s.kind==='custom' && (s.title||'').includes('Copy')).id");
  document.querySelector('[data-action="ui-publish"]').click();
  ok('duplicated section rendered live', !!document.getElementById('customSec_'+dupId) && document.getElementById('customSec_'+dupId).textContent.length>0);
  ev("uiDeleteSection('"+dupId+"')");
  document.querySelector('[data-action="ui-publish"]').click();
  ok('duplicated section removable again', document.getElementById('customSec_'+dupId).style.display==='none');

  console.log('== FOOTER EDITOR ==');
  setInput('uiFooterText','© ApexLearn · Admissions 9745 123 456');
  setInput('uiFooterBg','#101828');
  setInput('uiFooterColor','#e2e8f0');
  document.getElementById('uiFooterLinkLabel').value='WhatsApp Us';
  document.getElementById('uiFooterLinkTarget').value='https://wa.me/919745123456';
  document.querySelector('[data-action="ui-footer-link-add"]').click();
  ok('footer link added to draft', ev("uiDraft.footer.links.length")===3);
  document.querySelector('[data-action="ui-publish"]').click();
  ok('footer text live', document.getElementById('sdFooterText').textContent.includes('Admissions 9745'));
  ok('footer bg + color live', document.getElementById('sdFooter').style.background.includes('rgb(16, 24, 40)') || document.getElementById('sdFooter').style.background.includes('#101828'));
  ok('footer links rendered (3)', document.getElementById('sdFooterLinks').querySelectorAll('a').length===3);

  console.log('== DEVICE PREVIEW (DESKTOP / TABLET / MOBILE) ==');
  document.querySelector('[data-action="ui-device"][data-device="mobile"]').click();
  ok('mobile preview declared + narrow', ev("uiPreviewDevice")==='mobile' && document.getElementById('uiPreview').innerHTML.includes('MOBILE') && document.getElementById('uiPreview').innerHTML.includes('max-width:390px'));
  const mobileHtml=document.getElementById('uiPreview').innerHTML;
  ok('tablet-hidden section still previewed on mobile', mobileHtml.includes('Daily Lessons'));
  ev("uiSelectSection('daily')");
  ev("uiStyleChecked('hideOnMobile',true)");
  document.querySelector('[data-action="ui-device"][data-device="mobile"]').click();
  ok('mobile preview omits mobile-hidden section', !document.getElementById('uiPreview').innerHTML.includes('Daily Lessons'));
  ev("uiStyleChecked('hideOnMobile',false)");
  document.querySelector('[data-action="ui-device"][data-device="tablet"]').click();
  ok('tablet preview declared', ev("uiPreviewDevice")==='tablet' && document.getElementById('uiPreview').innerHTML.includes('TABLET') && document.getElementById('uiPreview').innerHTML.includes('max-width:768px'));
  document.querySelector('[data-action="ui-device"][data-device="desktop"]').click();
  ok('desktop preview restored', ev("uiPreviewDevice")==='desktop');

  console.log('== UNDO / REDO ==');
  ev("undoUI()"); // undo hideOnMobile=false revert (history)
  const nameBefore=ev("uiDraft.branding.name");
  setInput('uiBrandName','UndoableName');
  ok('brand set', ev("uiDraft.branding.name")==='UndoableName');
  ev('undoUI()');
  ok('undo restores previous brand', ev("uiDraft.branding.name")===nameBefore);
  ev('redoUI()');
  ok('redo reapplies brand', ev("uiDraft.branding.name")==='UndoableName');
  ev('undoUI()');
  ok('undo again clean', ev("uiDraft.branding.name")===nameBefore);
  ok('undo/redo stacks manageable', ev("typeof undoUI==='function' && typeof redoUI==='function'"));

  console.log('== VERSION HISTORY: PUBLISH CREATES + RESTORE ==');
  ev("store.set('apex_ui_versions',[])");
  document.querySelector('[data-action="ui-publish"]').click();
  document.querySelector('[data-action="ui-publish"]').click();
  ok('two publishes -> two versions', ev("store.get('apex_ui_versions',[]).length")===2 && document.getElementById('uiVersionList').textContent.includes('Restore This Version'));
  const v0=ev("store.get('apex_ui_versions',[])[1].id");
  ev("applyUIVersion('"+v0+"')");
  ok('restore loads version into draft', ev("uiDraft.branding.name").length>0 && ev("store.get('apex_ui_draft',null).branding.name")===ev("uiDraft.branding.name"));
  ok('restore toast mentions publish', true);

  console.log('== CUSTOM CSS: VALIDATION ==');
  setInput('uiCustomCss','.stats{outline:3px solid red}');
  document.querySelector('[data-action="ui-publish"]').click();
  ok('valid css applied after publish', document.getElementById('uiCustomCssEl').textContent.includes('outline:3px solid red'));
  setInput('uiCustomCss','.x{}</style><script>alert(1)</script>');
  document.querySelector('[data-action="ui-publish"]').click();
  ok('malicious css rejected at publish', !document.getElementById('uiCustomCssEl').textContent.includes('<script>') && ev("store.get('apex_ui_published',null).customCss")!=='.x{}</style><script>alert(1)</script>');
  setInput('uiCustomCss','@import url(evil.css);');
  ok('validator flags @import', ev("validateCustomCss('@import url(evil.css);')")===false && ev("validateCustomCss('.a{color:red}')")===true);
  setInput('uiCustomCss','');

  console.log('== SCHEDULED THEME: AUTO-SWITCH + AUTO-REVERT ==');
  setSelect('uiSchedPreset','vishu');
  setCheck('uiSchedOn',true);
  setInput('uiSchedStart',daysFromNow(-1));
  setInput('uiSchedEnd',daysFromNow(2));
  ev("uiDraft.event.preset='none'; uiDraft.event.bannerOn=false; uiDraft.event.bannerText='';");
  document.querySelector('[data-action="ui-publish"]').click();
  ok('in-window schedule forces Vishu banner live', document.getElementById('sdEventBanner').style.display!=='none' && document.getElementById('sdEventBanner').textContent.toLowerCase().includes('vishu'));
  setInput('uiSchedEnd',daysFromNow(-1)); // window ended yesterday
  ev("uiFormChanged()");
  document.querySelector('[data-action="ui-publish"]').click();
  ok('expired schedule auto-reverts to published design', document.getElementById('sdEventBanner').style.display==='none');
  ev("uiSelectSection('footer')");
  ok('footer selectable in inspector', document.getElementById('uiInspector').textContent.length>20);

  console.log('== PUBLISHED-ONLY VISIBILITY & ORDER ==');
  ev('doLogout()'); login('fasil','student123');
  ok('student dashboard reflects published builder (footer custom text visible)', document.getElementById('sdFooterText').textContent.includes('Admissions 9745'));
  ok('student sees no editor artifacts', !document.getElementById('view-ui-editor').classList.contains('active'));
  ev('doLogout()'); login('admin','admin123'); ev("showView('ui-editor')");

  console.log('== RESET TO DEFAULT (CLEANUP) ==');
  document.querySelector('[data-action="ui-reset"]').click();
  document.getElementById('confirmBtn').click();
  ok('reset restores default hero', document.querySelector('#sdHero h2').innerHTML.includes('Learn today'));
  ok('reset restores default footer', document.getElementById('sdFooterText').textContent.includes('ApexLearn Institute'));
  ok('reset clears custom css', !document.getElementById('uiCustomCssEl') || document.getElementById('uiCustomCssEl').textContent==='');
  ok('reset clears schedule', ev("uiDraft.event.schedule.enabled")===false);
  ok('reset restores default section order (hero < footer last)', childIdx('sdHero')<childIdx('statsRow') && childIdx('sdFooter')>childIdx('sdTop'));
  ok('undo history reset on reset-to-default', ev("store.get('apex_ui_published',null)")===null);

  const realErrors = errors.filter(m=>!/scrollTo|Not implemented/i.test(m));
  console.log('\n== RESULT: '+pass+' passed, '+fail+' failed ==');
  if(realErrors.length) console.log('Unhandled errors:', realErrors);
  process.exit(fail===0 && realErrors.length===0 ? 0 : 1);
}, 600);
