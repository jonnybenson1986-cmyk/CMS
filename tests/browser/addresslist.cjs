// QA — v136: Settings → 🏠 Client names & addresses (System Manager): open and/or closed, only with an
// address, search, view, print and CSV download — each audited. Synthetic people only.
const {start}=require('./harness.cjs');
const SEED=new Function('w',`
  w('clients','a',{id:'a',fullName:'Citizen Jordan',status:'active',address:'1 Example St, Warrnambool VIC 3280'});
  w('clients','b',{id:'b',fullName:'Sample Alex',status:'closed',address:'22 Test Rd',suburb:'Portland',postcode:'3305'});
  w('clients','c',{id:'c',fullName:'Example Casey',status:'active'});
  w('clients','d',{id:'d',fullName:'=Formula Person',status:'active',address:'3 Demo Ave, Koroit'});
`);
(async()=>{
  const {p,ok,done}=await start({seed:SEED, width:1300, height:950});
  const W=ms=>p.waitForTimeout(ms||300);
  await p.evaluate(()=>showPage('settings')); await W(400);
  ok('A1 Settings has "Client names & addresses" for the System Manager', await p.evaluate(()=>!!document.getElementById('al-card') && /3 of 4 clients have an address/.test(document.getElementById('al-card').innerText)));
  const cnt=()=>p.evaluate(()=>document.getElementById('al-count').innerText);
  ok('A2 open and closed, only with an address: 3', /^3 clients/.test(await cnt()));
  await p.selectOption('#al-status','closed'); await W(200);
  ok('A3 closed only: 1', /^1 client\b/.test(await cnt()));
  await p.selectOption('#al-status','all'); await p.uncheck('#al-only'); await W(200);
  ok('A4 everyone, with or without an address: 4', /^4 clients/.test(await cnt()));
  await p.fill('#al-search','portland'); await W(200);
  ok('A5 search finds by suburb', /^1 client\b/.test(await cnt()));
  await p.fill('#al-search',''); await W(200);
  await p.click('#al-view'); await W(300);
  const view=await p.evaluate(()=>document.querySelector('.modal-overlay, .modal')?.innerText||document.body.innerText);
  ok('A6 the list shows names A–Z, the address (suburb and postcode added when kept separately) and Open/Closed', /Citizen Jordan\s+1 Example St, Warrnambool VIC 3280\s+Open/.test(view) && /Sample Alex\s+22 Test Rd, Portland, 3305\s+Closed/.test(view) && /Example Casey\s+No address on file/.test(view), view.slice(0,600));
  await p.evaluate(()=>closeModal()); await W(200);
  const [dl]=await Promise.all([p.waitForEvent('download'), p.click('#al-csv')]);
  const csv=require('fs').readFileSync(await dl.path(),'utf8');
  ok('A7 the CSV has a header, one row per client, the file name with the date, and a guarded formula-like name', dl.suggestedFilename().startsWith('client-addresses-') && /^﻿"Name","Address","Suburb","Postcode","File"/.test(csv) && csv.split('\r\n').length===5 && /"Sample Alex","22 Test Rd","Portland","3305","Closed"/.test(csv) && /"'=Formula Person"/.test(csv), csv);
  const aud=await p.evaluate(()=>auditLog.filter(e=>/client names & addresses/.test(e.action)).map(e=>e.action));
  ok('A8 viewing and downloading are in the audit log', aud.includes('Viewed client names & addresses') && aud.includes('Downloaded client names & addresses'), JSON.stringify(aud));
  await p.evaluate(()=>{ currentUser.role='worker'; showPage('settings'); }); await W(300);
  ok('A9 other roles don\'t see it', await p.evaluate(()=>!document.getElementById('al-card')));
  await done('SETTINGS → CLIENT NAMES & ADDRESSES');
})().catch(e=>{ console.error(e); process.exit(1); });
