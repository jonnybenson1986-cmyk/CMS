// QA — Settings → 🔗 Link Twilio (System Manager): the Account SID and Auth Token go once to the text
// service as a link request (which a browser can create but never read back), the screen is cleared,
// and the card then shows only the masked account, the number and whether replies are set up.
// The text service (functions-sms linkTwilio) is played by the test. Made-up credentials only.
const {start}=require('./harness.cjs');
const T='teams/worngundidj/';
const SID='AC'+'1a'.repeat(16), TOKEN='9f'.repeat(16);
(async()=>{
  const {p,ok,done}=await start({});
  const W=ms=>p.waitForTimeout(ms||400);
  const alerts=[]; p.on('dialog',d=>alerts.push(d.message()));
  const reqs=()=>p.evaluate(T=>window.__cloud.read(T+'smsLinkRequests'),T);
  const service=(status)=>p.evaluate(([T,status])=>{ Object.keys(window.__cloud.read(T+'smsLinkRequests')).forEach(id=>window.__cloud.remove(T+'smsLinkRequests',id)); window.__cloud.write(T+'smsLink','status',status); },[T,status]);
  await p.evaluate(()=>showPage('settings')); await W();
  ok('L1 the System Manager has "Link Twilio" in Settings, not linked yet, asking for the Account SID and Auth Token', await p.evaluate(()=>!!document.getElementById('tw-card') && !!document.getElementById('tw-notlinked') && document.getElementById('tw-token').type==='password'));
  await p.fill('#tw-sid','not-a-sid'); await p.fill('#tw-token',TOKEN); await p.click('#tw-link'); await W(300);
  ok('L2 a wrong-looking Account SID is refused before anything is sent', alerts.some(a=>/isn’t a Twilio Account SID/.test(a)) && Object.keys(await reqs()).length===0);
  await p.fill('#tw-sid',SID); await p.fill('#tw-token','short'); alerts.length=0; await p.click('#tw-link'); await W(300);
  ok('L3 …and so is a wrong-looking Auth Token', alerts.some(a=>/isn’t a Twilio Auth Token/.test(a)) && Object.keys(await reqs()).length===0);
  await p.fill('#tw-sid',SID); await p.fill('#tw-token',TOKEN); await p.click('#tw-link'); await W(400);
  const r=Object.values(await reqs());
  ok('L4 linking sends ONE request to the text service: the SID, the token and who asked — nothing else', r.length===1 && r[0].action==='link' && r[0].accountSid===SID && r[0].authToken===TOKEN && r[0].requestedBy==='uid-jon.benson@worngundidj.org.au' && Object.keys(r[0]).sort().join()==='accountSid,action,authToken,requestedAt,requestedBy,requestedByName', JSON.stringify(r));
  ok('L5 the token is gone from the screen at once, and it shows "Checking with Twilio…"', await p.evaluate(TOKEN=>!document.body.innerHTML.includes(TOKEN) && !!document.getElementById('tw-waiting'),TOKEN));
  ok('L6 the token is not kept on this device (local storage)', await p.evaluate(TOKEN=>!Object.keys(localStorage).some(k=>String(localStorage.getItem(k)).includes(TOKEN)),TOKEN));
  ok('L7 the audit log records the request without the token', await p.evaluate(TOKEN=>auditLog.some(a=>a.action==='Twilio link requested' && /AC1a…1a1a/.test(a.detail)) && !JSON.stringify(auditLog).includes(TOKEN),TOKEN));
  // the account has two numbers → choose one
  await service({state:'choose-number',numbers:[{number:'+61412345678',name:'Main'},{number:'+61498765432',name:'Spare'}],at:new Date().toISOString(),lastError:''}); await W(500);
  ok('L8 if the account has several numbers, it asks which one', await p.evaluate(()=>!!document.getElementById('tw-choose') && document.getElementById('tw-number').options.length===2));
  await p.selectOption('#tw-number','+61498765432'); await p.click('#tw-use'); await W(400);
  const r2=Object.values(await reqs());
  ok('L9 choosing sends just the number (the login is not sent again)', r2.length===1 && r2[0].action==='number' && r2[0].from==='+61498765432' && !('authToken' in r2[0]), JSON.stringify(r2));
  // linked
  await service({linked:true,state:'linked',account:'AC1a…1a1a',accountName:'Worn Gundidj',trial:true,from:'+61498765432',webhookSet:true,webhookError:'',by:'Jon Benson',at:new Date().toISOString(),lastError:'',numbers:[]}); await W(500);
  const card=await p.evaluate(()=>document.getElementById('tw-card').innerText);
  ok('L10 once linked it shows the masked account, the number, that replies come back, and who linked it', /Linked/.test(card) && /AC1a…1a1a/.test(card) && /\+61498765432/.test(card) && /Replies come back to the CMS/.test(card) && /Linked by Jon Benson/.test(card), card);
  ok('L11 a trial account is flagged (it can only text verified numbers)', /trial/i.test(card));
  ok('L12 the full SID and the token appear nowhere on the page', await p.evaluate(([SID,TOKEN])=>!document.body.innerHTML.includes(SID) && !document.body.innerHTML.includes(TOKEN),[SID,TOKEN]));
  // an error from the text service is shown
  await service(Object.assign({}, await p.evaluate(()=>twilioLink), {lastError:'Twilio didn\'t accept that Account SID and Auth Token.',lastErrorAt:new Date().toISOString()})); await W(500);
  ok('L13 if Twilio refuses a new login, the reason is shown (and the existing link stays)', await p.evaluate(()=>/didn't accept/.test(document.getElementById('tw-error')?.innerText||'') && !!document.getElementById('tw-linked')));
  // unlink
  await p.click('#tw-unlink'); await W(400);
  const r3=Object.values(await reqs());
  ok('L14 Unlink sends an unlink request (after asking)', alerts.some(a=>/Unlink Twilio\?/.test(a)) && r3.length===1 && r3[0].action==='unlink' && !('authToken' in r3[0]));
  await service({linked:false,state:'unlinked',by:'Jon Benson',at:new Date().toISOString(),account:'',from:'',numbers:[],lastError:''}); await W(500);
  ok('L15 …and it shows "Not linked" again', await p.evaluate(()=>!!document.getElementById('tw-notlinked')));
  // other staff
  await p.evaluate(()=>logout()); await W(700); await p.fill('#login-email','sam.worker@worngundidj.org.au'); await p.fill('#login-pass','x'); await p.click('#login-btn'); await W(2200);
  await p.evaluate(()=>showPage('settings')); await W(300);
  ok('L16 other staff don\'t see Link Twilio', await p.evaluate(()=>!document.getElementById('tw-card')));
  await done('LINK TWILIO');
})().catch(e=>{ console.error(e); process.exit(1); });
