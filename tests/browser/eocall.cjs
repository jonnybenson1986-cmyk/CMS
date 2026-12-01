// QA — v132: every contact in every program (Work Foundations included) counts toward SEWB episodes of care, counted
// from 1 July 2026, and the annual KPI is SEWB alone (no AOD/Justice double count). Synthetic people only.
const {start}=require('./harness.cjs');
const SEED=new Function('w',`
  const days=[0,21,42,63,85];
  const dt=(d)=>new Date(Date.UTC(2026,6,10)+d*864e5).toISOString().slice(0,10);   // 10 Jul – 3 Oct 2026
  const mk=(id,name,flags,fn)=>{ w('clients',id,Object.assign({id,fullName:name,status:'active',keyWorker:'Jon Benson',created:'2026-07-01T09:00'},flags)); days.forEach((d,i)=>fn(i,dt(d))); };
  const note=(cid,i,type,d)=>w('notes',cid+i,{id:cid+i,clientId:cid,type,worker:'Jon Benson',text:'x',created:d+'T10:00'});
  mk('a','Aod Person',{sewb:true,aod:true},(i,d)=>note('a',i,'aod',d));
  mk('j','Justice Person',{sewb:true,justice:true},(i,d)=>note('j',i,'justice',d));
  mk('c','Cultural Person',{sewb:true,cultural:true},(i,d)=>note('c',i,'cultural',d));
  mk('d','Ndis Only',{disability:true},(i,d)=>note('d',i,'disability',d));
  mk('h','Home Only',{homeOwnership:true},(i,d)=>w('timelogs','h'+i,{id:'h'+i,clientId:'h',worker:'Jon Benson',date:d,minutes:60,program:'fpho'}));
  mk('w','Work Only',{sewb:true,workFoundations:true},(i,d)=>note('w',i,'workfoundations',d));
  mk('x','Mixed Person',{sewb:true,aod:true,justice:true},(i,d)=>note('x',i,['aod','justice','cultural','general','disability'][i],d));
  // three contacts BEFORE 1 July 2026 and two after: no episode (only 2 count)
  w('clients','o',{id:'o',fullName:'Old Contacts',status:'active',sewb:true,keyWorker:'Jon Benson',created:'2026-01-01T09:00'});
  ['2026-03-01','2026-04-15','2026-06-20','2026-07-20','2026-08-30'].forEach((d,i)=>note('o',i,'sewb',d));
`);
(async()=>{
  const {p,ok,done}=await start({seed:SEED});
  const st=await p.evaluate(()=>Object.fromEntries(['a','j','c','d','h','w','x','o'].map(id=>{ const s=clientEpisodeStats(id,'sewb'); return [id,{c:s.totalContacts,e:s.completeEpisodes,p:Math.round(s.partialFraction*100)}]; })));
  ok('A1 AOD, Justice and Cultural sessions each complete a SEWB episode of care', st.a.e===1 && st.j.e===1 && st.c.e===1, JSON.stringify(st));
  ok('A2 Disability/NDIS sessions and First Peoples Home Ownership time count toward SEWB too, even for clients with no SEWB tick', st.d.e===1 && st.h.e===1, JSON.stringify({d:st.d,h:st.h}));
  ok('A3 Work Foundations sessions count toward SEWB too', st.w.c===5 && st.w.e===1, JSON.stringify(st.w));
  ok('A4 a mix of AOD, Justice, Cultural, General and Disability contacts adds up to one SEWB episode', st.x.c===5 && st.x.e===1, JSON.stringify(st.x));
  ok('A5 contacts before 1 July 2026 are left out (2 of 5 count, no episode, 40% partial)', st.o.c===2 && st.o.e===0 && st.o.p===40, JSON.stringify(st.o));
  const k=await p.evaluate(()=>{ const x=fundingKPI(['sewb','aod','justice']); return { fy:x.episodesFY, all:x.episodesAll, from:x.countFrom, aod:fundingProgramStats('aod').totalEpisodes, jus:fundingProgramStats('justice').totalEpisodes, wk:fundingProgramStats('sewb').rows.some(r=>r.client.id==='w'&&r.totalContacts) }; });
  ok('A6 the annual KPI is SEWB alone: 7 episodes (a, j, c, d, h, w, x), not 7 + AOD 1 + Justice 1', k.fy===7 && k.all===7 && k.aod===1 && k.jus===1, JSON.stringify(k));
  ok('A7 counting starts 1 July 2026 by default', k.from==='2026-07-01', k.from);
  const rep=await p.evaluate(()=>{ const h=buildFundingReport('all'); return { tot:/<div class="sv">7<\/div><div class="sl">Complete Episodes \(since/.test(h), note:/also counted in SEWB above/.test(h), from:/Contacts from 01 July? 2026/.test(h) }; });
  ok('A8 the All Programs funding report totals SEWB only, says AOD/Justice are already included, and shows the start date', rep.tot && rep.note && rep.from, JSON.stringify(rep));
  await p.evaluate(()=>showPage('reports')); await p.waitForTimeout(300);
  const txt=await p.innerText('#content');
  ok('A9 the Reports page KPI shows "Counting from" 1 July 2026 and the new rule', /Every contact in every program counts toward SEWB, counted from 01 July? 2026/.test(txt) && await p.$eval('#kpi-from-input',e=>e.value)==='2026-07-01');
  await p.fill('#kpi-from-input','2026-03-01'); await p.click('button:has-text("Set")'); await p.waitForTimeout(300);
  const o2=await p.evaluate(()=>({ from:eocCountFromISO(), c:clientEpisodeStats('o','sewb').totalContacts }));
  ok('A10 changing the start date re-counts (from 1 Mar 2026 all 5 of the older contacts count)', o2.from==='2026-03-01' && o2.c===5, JSON.stringify(o2));
  await p.evaluate(()=>showPage('dashboard')); await p.waitForTimeout(300);
  ok('A11 the dashboard tile uses the SEWB-only KPI and says it counts from the start date', /Episodes of Care\s*8 \/ 70\s*Completed since 01 Mar(ch)? 2026/i.test(await p.evaluate(()=>document.body.innerText)));
  await done('EVERY PROGRAM → SEWB EPISODES OF CARE, FROM 1 JULY 2026');
})().catch(e=>{ console.error(e); process.exit(1); });
