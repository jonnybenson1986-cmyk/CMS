// QA — CorePlus appointment import (Reports): the real export layout (14 columns), dates written
// month/day/year (as in the Jul–Sep 2026 SEWB export) or day/month/year — worked out per file, shown,
// and changeable; time logged on the matching existing file (names here are first-name-first in
// CorePlus, surname-first in the CMS); optional case notes linked to their time entry (counted once).
// Synthetic people only.
const {start}=require('./harness.cjs');
const SEED=new Function('w',`
  w('clients','a',{id:'a',fullName:'Citizen Jordan',status:'active',sewb:true,keyWorker:'Jon Benson',created:'2026-06-01T09:00'});
  w('clients','b',{id:'b',fullName:'Sample Alex',status:'active',sewb:true,disability:true,keyWorker:'Jade Atkinson',email:'',created:'2026-06-01T09:00'});
  w('clients','c',{id:'c',fullName:'Example Casey',status:'active',sewb:true,keyWorker:'Jon Benson',created:'2026-06-01T09:00'});
`);
const HEAD='CLIENT NAME/SUBJECT,APPOINTMENT STATUS,BOOKED BY,APPOINTMENT DATE,APPOINTMENT LENGTH,Minutes,APPOINTMENT TYPE,APPOINTMENT NOTES,LOCATION,CLIENT GROUP,BOOKED FOR,REFERRER,MOBILE NUMBER,EMAIL ADDRESS';
const MDY=[HEAD,
 'Jordan Citizen,Attended,Jon Benson,7/1/2026 10:00,"1 hour, 0 minutes",60,SEWB,Yarning about family supports,Office,S.E.W.B,Jon Benson,,0491 570 156,',
 'Jordan Citizen,Attended,Jon Benson,8/20/2026 11:30,30 minutes,30,SEWB,Follow-up about housing,Office,S.E.W.B,Jon Benson,,,',
 'Alex Sample,Attended,Jade Atkinson,9/8/2026 9:30,"2 hours, 0 minutes",120,NDIS,Plan review,Client property,NDIS,Jade Atkinson,,,alex.sample@example.com',
 'Alex Sample,Booked,Jade Atkinson,9/29/2026 9:30,"1 hour, 0 minutes",60,NDIS,,Office,NDIS,Jade Atkinson,,,',
 'Casey Example,Attended,Jon Benson,7/14/2026 10:00,15 minutes,15,Client Intake,,Office,General,Jon Benson,,,'].join('\n');
(async()=>{
  const {p,ok,done}=await start({seed:SEED});
  const W=ms=>p.waitForTimeout(ms||350);
  await p.evaluate(()=>showPage('reports')); await W();
  await p.evaluate(()=>{ document.getElementById('coreplus-body').style.display=''; });
  await p.evaluate(t=>corePlusLoadText(t,'SEWB_Appointments_Jul-Sep_2026.csv'),MDY); await W();
  const plan=await p.evaluate(()=>({ order:_cp.plan.dateOrder, ready:_cp.plan.ready.map(r=>r.client.id+' '+r.date+' '+r.time+' '+r.minutes+' '+(r.program||'-')).sort(), skipped:_cp.plan.skipped.map(s=>s.reason), banner:document.getElementById('cp-dates').innerText }));
  ok('C1 a month/day/year export is recognised as such (a second number over 12 can only be a day)', plan.order.used==='mdy' && plan.order.detected==='mdy', JSON.stringify(plan.order));
  ok('C2 every attended appointment gets its real date: 7/1/2026 = 1 July, 8/20/2026 = 20 August, 9/8/2026 = 8 September', JSON.stringify(plan.ready)===JSON.stringify(['a 2026-07-01 10:00 60 sewb','a 2026-08-20 11:30 30 sewb','b 2026-09-08 09:30 120 disability','c 2026-07-14 10:00 15 -']), JSON.stringify(plan.ready));
  ok('C3 the preview says how the dates were read, with an example and the date range', /month\/day\/year/.test(plan.banner) && /worked out from this file/.test(plan.banner) && /= 01 July 2026/.test(plan.banner) && /to 08 Sept 2026/.test(plan.banner), plan.banner);
  ok('C4 names written first-name-first in CorePlus match the surname-first files in the CMS; booked (not attended) is skipped', plan.ready.length===4 && plan.skipped.some(r=>/only attended/.test(r)), JSON.stringify(plan.skipped));
  // the old day-first reading would have mis-dated or rejected these
  await p.selectOption('#cp-dateorder','dmy'); await W();
  const wrong=await p.evaluate(()=>({ ready:_cp.plan.ready.map(r=>r.date), skipped:_cp.plan.skipped.length }));
  ok('C5 read day-first instead (what the import used to do), the same file would log 7 Jan / 9 Aug and reject the rest — the reason this matters', JSON.stringify(wrong.ready.sort())===JSON.stringify(['2026-01-07','2026-08-09']) && wrong.skipped===3, JSON.stringify(wrong));
  await p.selectOption('#cp-dateorder','auto'); await W();
  // apply with case notes + contacts
  await p.check('#cp-casenotes'); await p.check('#cp-contacts');
  const before=await p.evaluate(()=>({n:notes.length,t:timeLogs.length}));
  await p.click('#cp-apply'); await W(600);
  const after=await p.evaluate(()=>({ n:notes.length, t:timeLogs.length, logs:timeLogs.filter(t=>t.source==='CorePlus').map(t=>({c:t.clientId,d:t.date,m:t.minutes,w:t.worker,p:t.program||'',linked:!!t.fromNoteId})), cn:notes.filter(n=>n.source==='CorePlus').map(n=>({c:n.clientId,created:n.created,type:n.type,w:n.worker,text:n.text})), b:clients.find(c=>c.id==='b').email, a:clients.find(c=>c.id==='a').phone }));
  ok('C6 the time is logged on each file, on the right date, with the worker (Booked For) and program', after.t===before.t+4 && after.logs.some(l=>l.c==='a'&&l.d==='2026-07-01'&&l.m===60&&l.w==='Jon Benson'&&l.p==='sewb') && after.logs.some(l=>l.c==='b'&&l.d==='2026-09-08'&&l.m===120&&l.w==='Jade Atkinson'&&l.p==='disability'), JSON.stringify(after.logs));
  ok('C7 appointments with notes become case notes on their date and time (3 of 4 had notes), each linked to its time entry', after.n===before.n+3 && after.cn.some(n=>n.c==='a'&&n.created==='2026-07-01T10:00'&&n.type==='sewb'&&/Yarning about family supports/.test(n.text)&&/From CorePlus: SEWB · Office · 60 min/.test(n.text)) && after.logs.filter(l=>l.linked).length===3, JSON.stringify(after.cn));
  const eoc=await p.evaluate(()=>clientEpisodeStats('a','sewb').totalContacts);
  ok('C8 a linked note and its time count as ONE contact toward episodes of care', eoc===2, String(eoc));
  const sewb=await p.evaluate(()=>{ const f=fundingProgramStats('sewb'); const r=c=>{ const x=f.rows.find(r=>r.client.id===c); return x?x.totalContacts:0; }; return { a:r('a'), b:r('b'), c:r('c'), dis:clientEpisodeStats('b','disability').totalContacts }; });
  ok('C8b imported SEWB, intake and (since v132) NDIS appointments count toward SEWB episodes of care; NDIS ones also count toward Disability', sewb.a===2 && sewb.c===1 && sewb.b===1 && sewb.dis===1, JSON.stringify(sewb));
  ok('C9 a blank mobile / email on the file is filled from the export (only when ticked; never overwrites)', after.a.replace(/\s/g,'')==='0491570156' && after.b==='alex.sample@example.com', JSON.stringify({a:after.a,b:after.b}));
  await p.evaluate(t=>corePlusLoadText(t,'again.csv'),MDY); await W();
  ok('C10 importing the same export again logs nothing twice', await p.evaluate(()=>_cp.plan.ready.length===0 && _cp.plan.skipped.filter(s=>/Already imported/.test(s.reason)).length===4));
  // a day-first export and a mixed one
  const DMY=[HEAD,'Jordan Citizen,Attended,Jon Benson,20/10/2026 10:00,"1 hour, 0 minutes",60,SEWB,Day-first file,Office,S.E.W.B,Jon Benson,,,','Jordan Citizen,Attended,Jon Benson,3/11/2026 10:00,30 minutes,30,SEWB,,Office,S.E.W.B,Jon Benson,,,'].join('\n');
  await p.evaluate(t=>corePlusLoadText(t,'dmy.csv'),DMY); await W();
  ok('C11 a day/month/year export is still read day-first (3/11/2026 = 3 November)', await p.evaluate(()=>_cp.plan.dateOrder.used==='dmy' && _cp.plan.ready.map(r=>r.date).sort().join()==='2026-10-20,2026-11-03'));
  const MIX=[HEAD,'Jordan Citizen,Attended,Jon Benson,20/10/2026 10:00,30 minutes,30,SEWB,,Office,,Jon Benson,,,','Jordan Citizen,Attended,Jon Benson,10/21/2026 10:00,30 minutes,30,SEWB,,Office,,Jon Benson,,,'].join('\n');
  await p.evaluate(t=>corePlusLoadText(t,'mixed.csv'),MIX); await W();
  ok('C12 a file that mixes both ways is not guessed: nothing is logged and it says why', await p.evaluate(()=>_cp.plan.dateOrder.used==='mixed' && _cp.plan.ready.length===0 && _cp.plan.skipped.every(s=>/mixes day\/month and month\/day/.test(s.reason)) && /can.t be read safely/.test(document.getElementById('cp-dates').innerText)));
  // ---- pasted into Bulk Client Import instead (as copied from Excel: tab-separated, BOOKED BY with its
  //      own booking time in day/month, appointment date month/day, no Minutes column) ----
  const TSV=['CLIENT NAME/SUBJECT\tAPPOINTMENT STATUS\tBOOKED BY\tAPPOINTMENT DATE\tAPPOINTMENT LENGTH\tAPPOINTMENT TYPE\tAPPOINTMENT NOTES\tLOCATION\tCLIENT GROUP\tBOOKED FOR',
   'Jordan Citizen\tAttended\tJon Benson 02/09/2026 3:29 PM\t9/2/2026 13:30\t2 hours, 0 minutes\tSEWB\tSEWB\tSEWB\tS.E.W.B\tJon Benson',
   'Casey Example\tAttended\tJon Benson 28/07/2026 1:22 PM\t7/28/2026 12:00\t15 minutes\tSEWB\tattempted call\tSEWB\tA.O.D\tJon Benson',
   'Alex Sample\tAttended\tJade Atkinson 03/07/2026 1:59 PM\t7/3/2026 13:45\t30 minutes\tSEWB\tSEWB\tSEWB\tA.O.D\tJade Atkinson'].join('\n');
  await p.evaluate(()=>{ const b=document.getElementById('bulk-import-body'); if(b) b.style.display=''; const d=document.getElementById('bulk-dest'); if(d) d.value='update'; });
  await p.fill('#bulk-paste', TSV); await W(600);
  const bulk=await p.evaluate(()=>({ msg:(document.getElementById('bulk-is-appointments')||{}).innerText||'', cpOpen:document.getElementById('coreplus-body').style.display!=='none', order:_cp.plan&&_cp.plan.dateOrder.used, ready:(_cp.plan?_cp.plan.ready:[]).map(r=>r.client.id+' '+r.date+' '+r.time+' '+r.minutes+' '+r.worker).sort(), noName:/\(no name\)/.test(document.getElementById('bulk-preview').innerText) }));
  ok('C13 appointments pasted into Bulk Client Import are recognised and handed to the Appointment Import (no more "(no name)")', /list of 3 appointments/.test(bulk.msg) && bulk.cpOpen && !bulk.noName, JSON.stringify(bulk));
  ok('C14 …which matches each name to its file and reads the appointment dates month/day (not the booking time): 2 Sep, 28 Jul, 3 Jul — worker from BOOKED FOR', bulk.order==='mdy' && JSON.stringify(bulk.ready)===JSON.stringify(['a 2026-09-02 13:30 120 Jon Benson','b 2026-07-03 13:45 30 Jade Atkinson','c 2026-07-28 12:00 15 Jon Benson']), JSON.stringify(bulk.ready));
  await p.fill('#bulk-paste','Name\tAddress\tMobile\nCitizen Jordan\t1 Synthetic St\t0491 570 156'); await W(400);
  ok('C15 a real client-details paste still goes to the client import as before', await p.evaluate(()=>!document.getElementById('bulk-is-appointments')));
  await done('COREPLUS IMPORT — DATES, TIME AND CASE NOTES');
})().catch(e=>{ console.error(e); process.exit(1); });
