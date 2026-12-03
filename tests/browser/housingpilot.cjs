// QA — v138: 🏘️ Housing Pilot. Its own section: add/enrol renters (renter IDs), the profile with every
// form from the evaluation pack (draft → completed, who/when), consent gating, practice reflections,
// reports with filters and de-identified tracker downloads — and nothing touches client files, case
// notes, logged time or SEWB episodes of care. Synthetic people only.
const {start}=require('./harness.cjs');
const T='teams/worngundidj/';
const SEED=new Function('w',`
  w('hpConfig','settings',{startDate:'2026-10-01',prefix:'WG-'});
  w('clients','c1',{id:'c1',fullName:'Existing Client',status:'active',sewb:true});
`);
(async()=>{
  const {p,ok,done}=await start({seed:SEED, width:1300, height:950});
  const W=ms=>p.waitForTimeout(ms||300);
  const cloud=path=>p.evaluate(path=>window.__cloud.read(path),T+path);
  const dialogs=[]; p.on('dialog',d=>dialogs.push(d.message()));
  const save=async()=>{ await p.click('.modal-footer .btn-primary'); await W(500); };
  const before=await p.evaluate(()=>({ n:notes.length, t:timeLogs.length, eoc:fundingProgramStats('sewb').totalContacts }));

  ok('H1 "Housing Pilot" is in the menu under Programs, and can be hidden per person (Section access)', await p.evaluate(()=>[...document.querySelectorAll('.nav-item')].some(e=>/Housing Pilot/.test(e.innerText)) && RESTRICTABLE_PAGES.housingpilot==='Housing Pilot'));
  await p.evaluate(()=>showPage('housingpilot')); await W(400);
  ok('H2 the page opens with Renters, Practice reflections, Reports and Pilot settings', await p.evaluate(()=>['renters','practice','reports','settings'].every(k=>!!document.getElementById('hp-tab-'+k)) && /No renters yet/.test(document.getElementById('hp-body').innerText)));

  // ---- add a renter ----
  await p.click('#hp-add'); await W(300);
  ok('H3 a new renter gets the next ID (WG-01)', (await p.innerText('#hpr-rid'))==='WG-01');
  await save();
  ok('H4 the name is required', dialogs.some(d=>/name/.test(d)));
  await p.fill('#hpr-name','Citizen Jordan'); await p.fill('#hpr-phone','0491 570 156');
  await p.selectOption('#hpr-site','Portland'); await p.selectOption('#hpr-channel','DFFH letter'); await p.selectOption('#hpr-firstResponse','Interested');
  await p.fill('#hpr-dateApproached','2026-11-02'); await p.selectOption('#hpr-decision','Opted in'); await p.fill('#hpr-decisionDate','2026-11-05');
  await save();
  const rs=Object.values(await cloud('hpRenters'));
  ok('H5 the renter is saved to the cloud with recruitment details and who added them', rs.length===1 && rs[0].renterId==='WG-01' && rs[0].name==='Citizen Jordan' && rs[0].decision==='Opted in' && rs[0].site==='Portland' && !!rs[0].createdBy && !!rs[0].createdAt, JSON.stringify(rs));
  const prof=await p.evaluate(()=>document.getElementById('hp-profile')?.innerText||'');
  ok('H6 the profile opens: ID and name, decision, consent "Not yet", must-haves and what\'s due', /WG-01 · Citizen Jordan/.test(prof) && /Opted in/.test(prof) && /Evaluation consent: Not yet/.test(prof) && /Pilot explained/.test(prof) && /Journey plan 2 \(review\)/.test(prof), prof);
  ok('H7 every renter form has its own section with New', await p.evaluate(()=>['consent','reflection','phrs','journey','referral','admin','endref'].every(k=>!!document.getElementById('hp-new-'+k)) && !document.getElementById('hp-new-practice')));

  // ---- consent (Form 1) ----
  await p.click('#hp-new-consent'); await W(300);
  await p.check('#hpf-notes-0'); await p.check('#hpf-survey-0'); await p.check('#hpf-copl-1'); await p.check('#hpf-caseStudy-2'); await p.check('#hpf-photos-1');
  await p.check('#hp-status-completed'); await save();
  ok('H8 consent saved as completed → "Evaluation consent: Yes, part"', /Evaluation consent: Yes, part/.test(await p.innerText('#hp-profile')));

  // ---- reflection record (Form 2): draft → completed; conditional fields; validation ----
  await p.click('#hp-new-reflection'); await W(300);
  const hidden=await p.evaluate(()=>({ dec:document.querySelector('.hp-field[data-key="decision"]').style.display, imp:document.querySelector('.hp-field[data-key="imp1"]').style.display }));
  await p.check('#hpf-musts-2'); await p.check('#hpf-first'); await W(150);
  const shown=await p.evaluate(()=>({ dec:document.querySelector('.hp-field[data-key="decision"]').style.display, imp:document.querySelector('.hp-field[data-key="imp1"]').style.display }));
  ok('H9 follow-on questions appear only when they apply (their decision; first impressions)', hidden.dec==='none' && hidden.imp==='none' && shown.dec==='' && shown.imp==='', JSON.stringify({hidden,shown}));
  ok('H10 the six areas have their prompts (why it matters · ideas · look out for)', await p.evaluate(()=>/If this all goes really well/.test(document.querySelector('.hp-field[data-key="outcome"]').textContent)));
  await p.check('#hpf-musts-0'); await p.check('#hpf-musts-1'); await p.check('#hpf-musts-3');
  await p.fill('#hpf-outcome-said','A settled home for the kids'); await p.fill('#hpf-imp1','Things are tight but OK');
  await p.check('#hp-status-completed'); const n0=dialogs.length; await save();
  ok('H11 completing needs the required fields (how, who got in touch)', dialogs.length===n0+1 && /How is required/.test(dialogs[n0]) && /Who got in touch is required/.test(dialogs[n0]), dialogs[n0]);
  await p.check('#hp-status-draft'); await save();
  let recs=Object.values(await cloud('hpRecords')).filter(r=>r.kind==='reflection');
  ok('H12 saved as a draft, with its answers, worker and time', recs.length===1 && recs[0].status==='draft' && recs[0].answers.outcome.said==='A settled home for the kids' && recs[0].answers.first===true && !!recs[0].createdBy, JSON.stringify(recs));
  await p.click('#hp-sec-reflection .hp-rec .btn'); await W(300);
  await p.selectOption('#hpf-how','Home visit'); await p.selectOption('#hpf-who','Caseworker');
  await p.check('#hpf-issues-1'); await p.selectOption('#hpf-early','Yes, before a problem'); await p.check('#hpf-actions-2'); await W(100);
  await p.fill('#hpf-referralTo','Financial counselling'); await p.check('#hpf-firstPicture');
  await p.check('#hp-status-completed'); await save();
  recs=Object.values(await cloud('hpRecords')).filter(r=>r.kind==='reflection');
  ok('H13 opened again and completed: the same record, history kept', recs.length===1 && recs[0].status==='completed' && recs[0].answers.how==='Home visit' && recs[0].history.length===2 && recs[0].history[1].status==='completed', JSON.stringify(recs[0].history));
  const musts=await p.innerText('#hp-musts');
  ok('H14 must-haves tick off from the reflection and consent records', (musts.match(/✅/g)||[]).length===5 && /⬜ Housing survey questions offered/.test(musts), musts);

  // ---- survey (Form 3) ----
  await p.click('#hp-new-phrs'); await W(300);
  ok('H15 the housing survey has the 15 questions with their answer scales, plus Don\'t know / Prefer not to say', await p.evaluate(()=>{ const qs=[...document.querySelectorAll('.hp-field')].filter(e=>/^q\d+$/.test(e.dataset.key)); return qs.length===15 && /Very comfortable/i.test(qs[0].innerText) && /Prefer not to say/i.test(qs[14].innerText) && /Excellent/i.test(qs[12].innerText); }));
  await p.check('#hpf-consultation-0'); await p.check('#hpf-q1-0'); await p.check('#hpf-q13-5'); await p.check('#hp-status-completed'); await save();

  // ---- a draft can be deleted (tombstone) ----
  await p.click('#hp-new-referral'); await W(300); await p.selectOption('#hpf-to','Legal'); await save();
  await p.click('#hp-sec-referral .hp-rec .btn'); await W(300);
  await p.click('text=Delete draft'); await W(500);
  const ref=Object.values(await cloud('hpRecords')).filter(r=>r.kind==='referral');
  ok('H16 deleting a draft keeps a tombstone (so it can\'t come back) and it disappears from the profile', ref.length===1 && ref[0]._deleted===true && /None yet/.test(await p.innerText('#hp-sec-referral')), JSON.stringify(ref));

  // ---- practice reflection (whole caseload) ----
  await p.click('#hp-back'); await W(200); await p.click('#hp-tab-practice'); await W(300);
  await p.click('#hp-new-practice'); await W(300); await p.fill('#hpf-p1','Early contact is working'); await p.check('#hp-status-completed'); await save();
  const pr=Object.values(await cloud('hpRecords')).filter(r=>r.kind==='practice');
  ok('H17 a practice reflection is saved for the whole caseload (no renter)', pr.length===1 && pr[0].renterId===null && pr[0].status==='completed', JSON.stringify(pr));

  // ---- a second renter who declines ----
  await p.click('#hp-tab-renters'); await W(200); await p.click('#hp-add'); await W(300);
  ok('H18 the next renter gets WG-02', (await p.innerText('#hpr-rid'))==='WG-02');
  await p.fill('#hpr-name','Sample Alex'); await p.fill('#hpr-dateApproached','2026-11-10'); await p.selectOption('#hpr-decision','Declined'); await p.fill('#hpr-decisionDate','2026-11-12'); await p.fill('#hpr-reason','Not now, too much going on'); await save();
  await p.click('#hp-back'); await W(200);
  await p.fill('#hp-q','WG-02'); await W(200);
  ok('H19 the renter list searches and shows the decision', await p.evaluate(()=>{ const t=document.getElementById('hp-list').innerText; return /WG-02/.test(t) && !/WG-01/.test(t) && /Declined/.test(t); }));

  // ---- reports ----
  await p.click('#hp-tab-reports'); await W(300);
  await p.selectOption('#hp-r-preset','all'); await W(300);
  const rep=await p.innerText('#hp-reports');
  ok('H20 reports: recruitment funnel, contacts, caught early, completion rates, survey hidden under 5', /2\s*Approached/.test(rep) && /1\s*Opted in/.test(rep) && /1\s*Consented to evaluation/.test(rep) && /100%\s*Issues caught early/.test(rep) && /Consent recorded\s*1 of 1\s*100%/.test(rep) && /Shown once at least 5 renters/.test(rep), rep.slice(0,1500));
  await p.selectOption('#hp-r-preset','week'); await W(300);
  ok('H21 the period filter works (nothing approached this week — and a 0 shows as 0)', /^0\s*Approached/i.test(await p.innerText('.hp-report-body')));
  await p.selectOption('#hp-r-preset','all'); await W(200);
  const [dl]=await Promise.all([p.waitForEvent('download'), p.click('#hp-csv-contacts')]);
  const csv=require('fs').readFileSync(await dl.path(),'utf8');
  ok('H22 the Contacts download has the tracker\'s columns, renter IDs only — never a name', /^﻿"Date","Renter ID","Who started it","Caught early\?","Type","Main issue","Action","Notes \(no names\)"/.test(csv) && /"WG-01","Caseworker","Yes, before a problem","Home visit","Repairs","Referral"/.test(csv) && !/Citizen|Jordan/.test(csv), csv);
  const [dl2]=await Promise.all([p.waitForEvent('download'), p.click('#hp-csv-recruitment')]);
  const rc=require('fs').readFileSync(await dl2.path(),'utf8');
  ok('H23 the Recruitment download includes the decline and its reason, and the consent column', /"WG-02","Warrnambool","","","Declined","2026-11-10","2026-11-12","Not yet","No","Not now, too much going on"/.test(rc) && /"WG-01","Portland","DFFH letter","Interested","Opted in","2026-11-02","2026-11-05","Yes, part","Yes",""/.test(rc), rc);
  const [dl3]=await Promise.all([p.waitForEvent('download'), p.click('#hp-csv-phrs')]);
  const ph=require('fs').readFileSync(await dl3.path(),'utf8');
  ok('H24 the PHRS download uses the survey codes and DK/PNS', /"Renter ID","Consultation","Date","F3","F4a"/.test(ph) && /"WG-01","C1 \(baseline\)",".{10}","Very comfortable"(,""){11},"DK"/.test(ph), ph);
  ok('H25 downloads are in the audit log', await p.evaluate(()=>auditLog.filter(e=>e.action==='Housing Pilot: tracker downloaded').length===3));

  // ---- kept apart ----
  const after=await p.evaluate(()=>({ n:notes.length, t:timeLogs.length, eoc:fundingProgramStats('sewb').totalContacts, c:clients.length }));
  ok('H26 nothing went into client files, case notes, logged time or SEWB episodes of care', after.n===before.n && after.t===before.t && after.eoc===before.eoc && after.c===1, JSON.stringify({before,after}));
  await done('HOUSING PILOT');
})().catch(e=>{ console.error(e); process.exit(1); });
