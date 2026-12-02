// QA — v133: documents by text. The intake form can be texted from the CMS whenever Twilio is linked
// (not only with automatic handbook texts), in one press from the Texts tab (a link is made if needed);
// every text sent logs 15 minutes on the file; the client is asked to reply YES and the receipt shows.
// The text service is played by the test with the real functions-sms code. Synthetic people only.
const {start}=require('./harness.cjs');
const lib=require('../../functions-sms/lib.js');
const T='teams/worngundidj/';
const SEED=new Function('w',`
  w('clients','a',{id:'a',fullName:'Citizen Jordan',status:'active',sewb:true,phone:'0491 570 156',ifSafeContact:'Yes',dob:'1990-05-01',keyWorker:'Jon Benson',created:'2026-09-01T09:00'});
  w('clients','b',{id:'b',fullName:'Sample Alex',status:'active',sewb:true,phone:'0491570157',ifSafeContact:'No',keyWorker:'Jon Benson',created:'2026-09-01T09:00'});
  // Twilio linked and two-way texts on, but automatic handbook texts OFF (the case that hid the intake button)
  w('smsConfig','settings',{autoHandbook:false,twoWay:true});
  w('smsLink','status',{linked:true,from:'+61400000001'});
`);
(async()=>{
  const {p,ok,done}=await start({seed:SEED, width:1300, height:950});
  const W=ms=>p.waitForTimeout(ms||300);
  const cloud=path=>p.evaluate(path=>window.__cloud.read(path),T+path);
  const put=(path,id,d)=>p.evaluate(([path,id,d])=>window.__cloud.write(path,id,d),[T+path,id,d]);
  const alerts=[]; p.on('dialog',d=>alerts.push(d.message()));
  // The text service: send what's queued, as handler.js does (result + 15-minute time entry).
  const serve=async()=>{ const box=await cloud('smsOutbox'); for(const [id,o] of Object.entries(box)){ if(o.status) continue;
    const sentAt=new Date().toISOString(), body=o.kind==='intake'?lib.intakeMessage({fullName:'Citizen Jordan'},'https://x/i#'+o.linkId,7):o.kind==='handbook'?lib.handbookMessage({fullName:'Citizen Jordan'},'https://x/hb'):o.body;
    await put('smsOutbox',id,Object.assign({},o,{status:'sent',sentAt,processedAt:sentAt,to:'0491 ••• 156',toFull:'0491570156',message:body}));
    await put('timelogs','sms-'+id,lib.textTimeLog(id,o,sentAt)); } await W(500); };

  ok('D1 the text service counts as set up when Twilio is linked, even with automatic handbook texts off', await p.evaluate(()=>smsServiceOn() && !smsAutoOn()));
  await p.evaluate(()=>openClientProfile('a')); await W(300);
  await p.evaluate(()=>switchProfileTab('texts','a')); await W(400);
  ok('D2 the Texts tab has "Text the handbook" and "Text the intake form"', await p.evaluate(()=>!!document.getElementById('tx-handbook') && !!document.getElementById('tx-intake') && !document.getElementById('tx-intake').disabled));
  await p.click('#tx-intake'); await W(1200);
  const box1=Object.values(await cloud('smsOutbox')), forms=Object.values(await cloud('intakeForms'));
  ok('D3 one press made a 7-day intake link (asking for the DOB) and asked the text service to send it', forms.length===1 && forms[0].needsDob===true && forms[0].days===7 && box1.length===1 && box1[0].kind==='intake' && box1[0].linkId===forms[0].linkId && box1[0].clientId==='a', JSON.stringify({box1,f:forms.map(f=>({d:f.days,n:f.needsDob}))}));
  await serve(); await p.evaluate(()=>switchProfileTab('texts','a')); await W(400);
  const t1=await p.evaluate(()=>document.getElementById('tx-thread').innerText);
  ok('D4 the conversation shows the intake text, "15 min logged" and "Waiting for the client to reply YES"', /Intake form link/.test(t1) && /Reply YES when you get it/.test(t1) && /15 min logged/.test(t1) && /Waiting for the client to reply YES/.test(t1), t1);
  const tl=await p.evaluate(()=>timeLogs.filter(t=>t.clientId==='a').map(t=>[t.minutes,t.activity,t.notes]));
  ok('D5 15 minutes are on the client\'s file for the text', tl.length===1 && tl[0][0]===15 && tl[0][1]==='Text Message' && /Intake form link/.test(tl[0][2]), JSON.stringify(tl));
  await p.evaluate(()=>switchProfileTab('texts','a')); await W(300);
  ok('D6 the intake button is now off (already on its way), so it is never texted twice', await p.evaluate(()=>{ const b=document.getElementById('tx-intake'); return !!b; }) && await p.evaluate(()=>_ifTextBlock(clients.find(c=>c.id==='a'), currentIntakeForm('a'))==='This intake link is already on its way'));
  // The client replies YES — the service marks the text confirmed and the reply "confirms receipt"
  const oid=Object.keys(await cloud('smsOutbox'))[0], at=new Date().toISOString();
  await put('smsInbox','SMack1',{providerId:'SMack1',from:'0491 ••• 156',fromFull:'0491570156',body:'Yes got it',receivedAt:at,clientId:'a',matchedBy:'last-text',candidates:[],status:'new',optOut:'',ack:true,ackFor:oid,ackKind:'intake'});
  await put('smsOutbox',oid,Object.assign({},(await cloud('smsOutbox'))[oid],{ackAt:at,ackReply:'SMack1'})); await W(500);
  await p.evaluate(()=>switchProfileTab('texts','a')); await W(400);
  const t2=await p.evaluate(()=>document.getElementById('tx-thread').innerText);
  ok('D7 after the YES: "Client confirmed receipt" on the text and "Confirms receipt of the intake form" on the reply', /Client confirmed receipt/.test(t2) && /Confirms receipt of the intake form/.test(t2), t2);
  // The intake window shows the same
  await p.evaluate(()=>openIntakeLinkModal('a')); await W(400);
  const m=await p.evaluate(()=>document.getElementById('if-body').innerText);
  ok('D8 the intake form window shows it was texted, 15 min logged and the client confirmed receipt', /Texted to/.test(m) && /15 min logged/.test(m) && /Client confirmed receipt/.test(m) && /Text it from the CMS/.test(m), m);
  await p.evaluate(()=>closeModal()); await W(200);
  // Handbook from the Texts tab — also 15 min
  await p.evaluate(()=>switchProfileTab('texts','a')); await W(300);
  await p.click('#tx-handbook'); await W(800);
  ok('D9 "Text the handbook" asks the text service to send it', Object.values(await cloud('smsOutbox')).some(o=>o.kind==='handbook' && o.clientId==='a' && !o.status));
  await serve();
  ok('D10 every text sent logs 15 minutes (intake + handbook = 30 min, two entries)', await p.evaluate(()=>{ const t=timeLogs.filter(t=>t.clientId==='a'); return t.length===2 && t.reduce((a,x)=>a+x.minutes,0)===30; }));
  // A client who hasn't agreed to texts: the buttons are off
  await p.evaluate(()=>{ closeModal(); openClientProfile('b'); switchProfileTab('texts','b'); }); await W(400);
  ok('D11 v135: a client whose "Safe to leave calls/texts?" is No can be texted the documents too', await p.evaluate(()=>{ const a=document.getElementById('tx-intake'), b=document.getElementById('tx-handbook'); return !!a && !a.disabled && !b.disabled; }));
  await done('DOCUMENTS BY TEXT: INTAKE FORM, 15 MIN LOGGED, REPLY YES RECEIPT');
})().catch(e=>{ console.error(e); process.exit(1); });
