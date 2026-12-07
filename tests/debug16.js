const fs = require('fs');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync('/home/user/lms-web-app/index.html','utf8');
const dom = new JSDOM(html, { url:'http://localhost/', runScripts:'dangerously', pretendToBeVisual:true });
const { window } = dom; const { document } = window;
const ev = s => window.eval(s);
function login(u,p){ document.getElementById('loginId').value=u; document.getElementById('loginPass').value=p; ev("handleLogin({preventDefault(){}})"); }
setTimeout(() => {
  login('rema','teach123');
  ev("showView('reports')");
  ev("window.__cap=[];triggerDownload=function(bytes,filename,mime){window.__cap.push({n:bytes.length,f:filename,m:mime,h:String.fromCharCode(bytes[0],bytes[1],bytes[2])});return true}");
  ev("repDoExport('xlsx')"); ev("repDoExport('pdf')"); ev("repSetType('monthly-financial')"); ev("repDoExport('xlsx')"); ev("repSetType('individual-student')"); ev("repDoExport('xlsx')");
  console.log(JSON.stringify(ev("window.__cap"),null,1));
  console.log('course options:', JSON.stringify(ev("Array.from(document.getElementById('repCourse').options).map(o=>o.value)")));
  process.exit(0);
}, 700);
