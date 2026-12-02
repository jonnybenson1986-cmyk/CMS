// QA — v134: Settings → 📣 Text all clients. One text to every client with a mobile, open and closed,
// leaving out those who haven't agreed to texts or replied STOP; {name} personalised; in rounds of the
// hourly limit; progress shown; System Manager only; no time logged. Synthetic people only.
const {start}=require('./harness.cjs');
const T='teams/worngundidj/';
const SEED=new Function('w',`
  w('clients','a',{id:'a',fullName:'Citizen Jordan',status:'active',phone:'0491 570 156',ifSafeContact:'Yes'});
  w('clients','b',{id:'b',fullName:'Sample Alex',status:'closed',phone:'0491570157',ifSafeContact:'Yes'});
  w('clients','c',{id:'c',fullName:'Example Casey',status:'active',phone:'03 5561 0000',ifSafeContact:'Yes'});
  w('clients','d',{id:'d',fullName:'Tester Riley',status:'closed',phone:'0491570158',ifSafeContact:'No'});
  w('clients','e',{id:'e',fullName:'Demo Sam',status:'active',phone:'0491570159',ifSafeContact:'Yes'});
  w('clients','f',{id:'f',fullName:'No Phone',status:'active',ifSafeContact:'Yes'});
  w('smsOptOut','0491570159',{mobile:'0491570159',at:'2026-11-01T00:00:00Z'});
  w('smsConfig','settings',{autoHandbook:false,twoWay:true});
  w('smsLink','status',{linked:true,from:'+61400000001'});
`);
(async()=>{
  const {p,ok,done}=await start({seed:SEED, width:1300, height:950});
  const W=ms=>p.waitForTimeout(ms||300);
  const cloud=path=>p.evaluate(path=>window.__cloud.read(path),T+path);
  const dialogs=[]; p.on('dialog',d=>dialogs.push(d.message()));
  await p.evaluate(()=>showPage('settings')); await W(400);
  ok('B1 Settings has the "Text all clients" card for the System Manager', await p.evaluate(()=>!!document.getElementById('bc-card') && /Text all clients/.test(document.getElementById('bc-card').innerText)));
  const card=await p.evaluate(()=>({ n:document.getElementById('bc-count').innerText, left:document.getElementById('bc-left').innerText, txt:document.getElementById('bc-card').innerText }));
  ok('B2 counts: 3 get it (1 open, 2 closed — "Safe to leave calls/texts?" No included) of 5 with a phone; left out: landline, replied STOP', card.n==='3' && /1 open · 2 closed/.test(card.txt) && /Not a mobile number: 1/.test(card.left) && /Replied STOP: 1/.test(card.left) && !/agreed/.test(card.left), JSON.stringify(card));
  await p.fill('#bc-body','Hi {name}, the office is closed this Friday. - Worn Gundidj'); await W(100);
  await p.click('#bc-send'); await W(1200);
  const box=Object.values(await cloud('smsOutbox'));
  ok('B3 a confirmation was asked first (with the count and the open/closed split)', dialogs.length===1 && /Send this text to 3 clients \(1 open, 2 closed\)/.test(dialogs[0]), dialogs[0]);
  ok('B4 one text per client, open and closed, each personalised and carrying the same broadcast id', box.length===3 && box.every(o=>o.kind==='message' && /^bc-\d{8}-/.test(o.broadcastId)) && new Set(box.map(o=>o.broadcastId)).size===1
    && box.some(o=>o.clientId==='a' && o.body==='Hi Jordan, the office is closed this Friday. - Worn Gundidj') && box.some(o=>o.clientId==='b' && /^Hi Alex,/.test(o.body)), JSON.stringify(box.map(o=>[o.clientId,o.body])));
  ok('B5 the client marked "No" gets it; nobody who replied STOP or has no mobile was asked for', box.some(o=>o.clientId==='d') && !box.some(o=>['c','e','f'].includes(o.clientId)));
  // the service sends one, fails one on the hourly limit → progress, Continue re-sends just that one
  const ids=Object.keys(await cloud('smsOutbox')), all=await cloud('smsOutbox');
  await p.evaluate(([ids,all,T])=>{ const t=new Date().toISOString();
    window.__cloud.write(T+'smsOutbox',ids[0],Object.assign({},all[ids[0]],{status:'sent',sentAt:t,processedAt:t,to:'0491 ••• 156'}));
    window.__cloud.write(T+'smsOutbox',ids[1],Object.assign({},all[ids[1]],{status:'failed',reason:'Hourly limit of 150 texts reached - try again later',processedAt:t})); },[ids,all,T]); await W(600);
  const prog=await p.evaluate(()=>document.getElementById('bc-progress').innerText);
  ok('B6 progress: 1 sent, 1 not sent (hourly limit), 1 still to go, with a Continue button', /Sent 1/.test(prog) && /Not sent 1/.test(prog) && /Hourly limit of 150 texts reached/.test(prog) && /Still to go 1/.test(prog) && /Continue/.test(prog), prog);
  await p.click('#bc-continue'); await W(900);
  const box2=Object.values(await cloud('smsOutbox'));
  const failedClient=all[ids[1]].clientId;
  ok('B7 Continue asks again only for the one that wasn\'t sent', box2.length===4 && box2.filter(o=>o.clientId===failedClient).length===2, JSON.stringify(box2.map(o=>o.clientId)));
  ok('B8 no time is logged for these texts', await p.evaluate(()=>!timeLogs.some(t=>/^sms-/.test(t.id||''))));
  await p.evaluate(()=>{ openClientProfile('a'); switchProfileTab('texts','a'); }); await W(400);
  const th=await p.evaluate(()=>document.getElementById('tx-thread').innerText);
  ok('B9 the client\'s Texts tab shows it as "Text to all clients", without "15 min logged"', /Text to all clients/.test(th) && !/15 min logged/.test(th), th);
  // ---- a file: uploaded to Cloud Storage (stubbed here) and its link goes at the end of every text ----
  await p.evaluate(()=>{ closeModal(); showPage('settings'); }); await W(300);
  await p.evaluate(()=>{ window.__uploads=[]; FSYNC.storageReady=()=>true; FSYNC.uploadFile=async(folder,file)=>{ window.__uploads.push([folder,file.name,file.type,file.size]); return { storagePath:folder+'/x_'+file.name, url:'https://files.example.org/'+file.name+'?token=abc', name:file.name, type:file.type, size:file.size }; }; });
  ok('B11 the card has an "Attach a file" box (choose, drag or paste)', await p.evaluate(()=>!!document.getElementById('bc-file') && /Attach a file/.test(document.getElementById('bc-file').innerText) && !!document.getElementById('bc-file-input')));
  await p.fill('#bc-body','Hi {name}, our Christmas closure dates are in the flyer.');
  await p.setInputFiles('#bc-file-input',{ name:'Christmas-closure.pdf', mimeType:'application/pdf', buffer:Buffer.from('%PDF-1.4 synthetic') }); await W(500);
  const fc=await p.evaluate(()=>({ up:window.__uploads, card:document.getElementById('bc-file').innerText, msg:document.getElementById('bc-body').value, meta:document.getElementById('bc-meta').innerText }));
  ok('B12 choosing a PDF uploads it to the team\'s smsFiles folder, shows its name, and keeps the message typed', fc.up.length===1 && fc.up[0][0]==='smsFiles' && fc.up[0][1]==='Christmas-closure.pdf' && /Christmas-closure\.pdf/.test(fc.card) && /Christmas closure dates/.test(fc.msg), JSON.stringify(fc));
  // pasting a picture into the message box attaches it instead
  await p.evaluate(()=>{ const dt=new DataTransfer(); dt.items.add(new File([new Uint8Array([137,80,78,71])],'image.png',{type:'image/png'})); const ev=new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}); document.getElementById('bc-body').dispatchEvent(ev); }); await W(500);
  const pc=await p.evaluate(()=>({ up:window.__uploads.map(u=>u[1]), card:document.getElementById('bc-file').innerText }));
  ok('B13 pasting a picture (Ctrl+V) into the message attaches it, named with the date', pc.up.length===2 && /^picture-\d{4}-\d{2}-\d{2}\.png$/.test(pc.up[1]) && /picture-/.test(pc.card), JSON.stringify(pc));
  const nBefore=dialogs.length;
  await p.evaluate(()=>{ const i=document.querySelector('#bc-file .btn'); i.click(); }); await W(200);
  await p.setInputFiles('#bc-file-input',{ name:'run.exe', mimeType:'application/x-msdownload', buffer:Buffer.from('MZ') }); await W(300);
  ok('B14 other kinds of file (e.g. a program) are refused', dialogs.length===nBefore+1 && /can’t be sent/.test(dialogs[nBefore]) && (await p.evaluate(()=>window.__uploads.length))===2);
  await p.setInputFiles('#bc-file-input',{ name:'Christmas-closure.pdf', mimeType:'application/pdf', buffer:Buffer.from('%PDF-1.4 synthetic') }); await W(400);
  const before=Object.keys(await cloud('smsOutbox')).length;
  await p.click('#bc-send'); await W(1200);
  const fresh=Object.values(await cloud('smsOutbox')).filter(o=>o.body && /Christmas closure/.test(o.body));
  ok('B15 each text is the message plus the file\'s link on its own line', fresh.length===3 && fresh.every(o=>/\nhttps:\/\/files\.example\.org\/Christmas-closure\.pdf\?token=abc$/.test(o.body)) && fresh.some(o=>/^Hi Jordan, our Christmas closure/.test(o.body)), JSON.stringify(fresh.map(o=>o.body)));
  ok('B16 the last-send summary names the file', /📎 Christmas-closure\.pdf/.test(await p.evaluate(()=>document.getElementById('bc-progress').innerText)));
  ok('B17 after sending, the box is clear for the next text (no file carried over)', await p.evaluate(()=>!broadcastFile() && !!document.getElementById('bc-file-input')));
  await p.evaluate(()=>{ closeModal(); currentUser.role='worker'; showPage('settings'); }); await W(300);
  ok('B10 other roles don\'t see the card', await p.evaluate(()=>!document.getElementById('bc-card')));
  await done('SETTINGS → TEXT ALL CLIENTS');
})().catch(e=>{ console.error(e); process.exit(1); });
