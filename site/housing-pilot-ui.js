// Worn Gundidj CMS — Housing Pilot: the screens. The rules (forms, consent, schedule, figures,
// exports) are in housing-pilot.js (WG_HP). This file uses the CMS's shared helpers (sanitize,
// showModal, audit, FSYNC…) when they are called, and the state kept in index.html:
//   hpRenters  — teams/{team}/hpRenters   one per renter (renter ID, name, recruitment, enrolment)
//   hpRecords  — teams/{team}/hpRecords   every form (kind, renterId, status, answers, who/when)
//   hpConfig   — teams/{team}/hpConfig/settings   Pilot start date, renter ID prefix
// Kept apart from the rest of the CMS: no case notes, no logged time, no SEWB episodes of care.

let _hpView = { tab: 'renters', renterId: null };
let _hpFilter = { q: '', site: '', decision: '', worker: '' };
let _hpRep = { preset: 'quarter', from: '', to: '', worker: '', renterId: '' };

function hpToday() { return typeof today === 'function' ? today() : new Date().toISOString().slice(0, 10); }
function hpMe() { return (typeof currentUser !== 'undefined' && currentUser && currentUser.name) || ''; }
function hpCanManage() { return typeof _clientOversightRole === 'function' && _clientOversightRole(); }
function hpRenter(id) { return (hpRenters || []).find(r => r.id === id && !r._deleted); }
function hpLive() { return WG_HP.live(hpRenters); }
function hpPilotStart() { return (hpConfig && hpConfig.startDate) || ''; }
function hpWorkers() { return [...new Set([...(workersList || []), ...hpLive().map(r => r.worker).filter(Boolean)])].sort(); }

// ---- saving ------------------------------------------------------------------------------------
function hpPersist(colName, doc) {
  const key = colName === 'hpRenters' ? 'hpRenters' : 'hpRecords';
  const list = key === 'hpRenters' ? hpRenters : hpRecords;
  const i = list.findIndex(x => x.id === doc.id); if (i >= 0) list[i] = doc; else list.push(doc);
  DB.save(key, list);
  if (FSYNC.isReady() && FSYNC.hpSave) FSYNC.hpSave(colName, doc).catch(e => { console.warn('Housing Pilot sync:', e.message); showToast('⚠️ Saved on this device — it will go to the cloud when the connection is back'); });
}
function hpStamp(doc, status) {
  const at = new Date().toISOString(), by = hpMe();
  if (!doc.createdAt) { doc.createdAt = at; doc.createdBy = by; }
  doc.updatedAt = at; doc.updatedBy = by;
  doc.history = [...(doc.history || []), { at, by, status: status || doc.status || '' }].slice(-50);
  return doc;
}

// ---- the page ----------------------------------------------------------------------------------
function renderHousingPilot() {
  if (_hpView.renterId && !hpRenter(_hpView.renterId)) _hpView.renterId = null;
  const tabs = [['renters', '👥 Renters'], ['practice', '🪞 Practice reflections'], ['reports', '📊 Reports'], ['settings', '⚙️ Pilot settings']];
  const body = _hpView.renterId ? hpProfileHTML(_hpView.renterId)
    : _hpView.tab === 'reports' ? hpReportsHTML() : _hpView.tab === 'practice' ? hpPracticeHTML() : _hpView.tab === 'settings' ? hpSettingsHTML() : hpRentersHTML();
  return `<div id="hp-page">
    <div class="card" style="margin-bottom:12px;border-left:4px solid #b45309">
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
        <div><div class="card-title">🏘️ Housing Pilot</div>
          <div style="font-size:12px;color:var(--muted);margin-top:2px">Worn Gundidj taking on some tenancy management alongside COPL. Kept separate from the rest of the CMS — nothing here is a case note, logged time or a SEWB episode of care.</div></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap" role="tablist">${tabs.map(([k, l]) => `<button class="btn btn-sm ${!_hpView.renterId && _hpView.tab === k ? 'btn-primary' : 'btn-outline'}" role="tab" id="hp-tab-${k}" onclick="hpGo('${k}')">${l}</button>`).join('')}</div>
      </div>
      ${hpPilotStart() ? '' : `<div class="alert alert-info" style="font-size:12px;margin:10px 0 0">Set the Pilot’s start date in <a href="#" onclick="hpGo('settings');return false">Pilot settings</a> so journey plans 2 and 3, the end survey and practice reflections can be scheduled.</div>`}
    </div>
    <div id="hp-body">${body}</div></div>`;
}
function hpGo(tab) { _hpView = { tab, renterId: null }; hpRefresh(); }
function hpOpenRenter(id) { _hpView = { tab: 'renters', renterId: id }; hpRefresh(); const r = hpRenter(id); if (r) audit('Housing Pilot: opened renter profile', r.renterId); }
function hpRefresh() { if (currentPage === 'housingpilot') { const el = document.getElementById('content'); if (el) el.innerHTML = renderHousingPilot(); else showPage('housingpilot'); } }

// ---- Renters tab -------------------------------------------------------------------------------
function hpNextDue(r) {
  const d = WG_HP.due(r, hpRecords, hpPilotStart(), hpToday());
  return d.find(x => x.state === 'overdue') || d.find(x => x.state === 'due') || null;
}
function hpRentersHTML() {
  const f = _hpFilter, q = f.q.trim().toLowerCase();
  const list = hpLive().filter(r => (!f.site || r.site === f.site) && (!f.decision || (r.decision || 'Undecided') === f.decision) && (!f.worker || r.worker === f.worker)
    && (!q || [r.renterId, r.name, r.phone].some(v => String(v || '').toLowerCase().includes(q)))).sort((a, b) => String(a.renterId).localeCompare(String(b.renterId)));
  const opts = (arr, cur, all) => `<option value="">${all}</option>` + arr.map(v => `<option ${v === cur ? 'selected' : ''}>${sanitize(v)}</option>`).join('');
  const chip = (t, bg, fg) => `<span style="background:${bg};color:${fg};border-radius:10px;padding:1px 8px;font-size:11px;white-space:nowrap">${sanitize(t)}</span>`;
  return `<div class="card">
    <div class="card-header" style="flex-wrap:wrap;gap:8px"><div class="card-title">👥 Renters (${hpLive().length})</div>
      <button class="btn btn-primary btn-sm" id="hp-add" onclick="hpEditRenter()">➕ Add a renter</button></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
      <input id="hp-q" placeholder="Search renter ID, name or phone…" value="${sanitize(f.q)}" oninput="_hpFilter.q=this.value;hpRefreshList()" style="flex:1;min-width:180px">
      <select id="hp-f-site" onchange="_hpFilter.site=this.value;hpRefreshList()">${opts(WG_HP.C.site, f.site, 'All sites')}</select>
      <select id="hp-f-decision" onchange="_hpFilter.decision=this.value;hpRefreshList()">${opts(['Opted in', 'Deferred', 'Declined', 'Undecided'], f.decision, 'Any decision')}</select>
      <select id="hp-f-worker" onchange="_hpFilter.worker=this.value;hpRefreshList()">${opts(hpWorkers(), f.worker, 'All workers')}</select>
    </div>
    <div id="hp-list">${list.length ? `<table class="table" style="width:100%;font-size:13px"><tr><th>ID</th><th>Name</th><th>Site</th><th>Decision</th><th>Evaluation consent</th><th>Next</th><th>Worker</th><th></th></tr>
      ${list.map(r => { const c = WG_HP.evalConsentLabel(hpRecords, r.id, hpToday()), n = hpNextDue(r);
        return `<tr><td><strong>${sanitize(r.renterId)}</strong></td><td>${sanitize(r.name || '')}${(r.enrolment || 'Active') === 'Ended' ? ' ' + chip('Ended', '#f3f4f6', '#6b7280') : ''}</td><td>${sanitize(r.site || '—')}</td>
          <td>${r.decision ? chip(r.decision, r.decision === 'Opted in' ? '#d1fae5' : r.decision === 'Declined' ? '#fee2e2' : '#fef3c7', r.decision === 'Opted in' ? '#065f46' : r.decision === 'Declined' ? '#991b1b' : '#92400e') : chip('Undecided', '#f3f4f6', '#6b7280')}</td>
          <td>${sanitize(c)}</td><td style="font-size:12px">${n ? `<span style="color:${n.state === 'overdue' ? '#b91c1c' : '#92400e'}">${n.state === 'overdue' ? '⚠️ ' : ''}${sanitize(n.label)}</span>` : '—'}</td><td style="font-size:12px">${sanitize(r.worker || '—')}</td>
          <td><button class="btn btn-sm btn-outline hp-open" onclick="hpOpenRenter('${sanitize(r.id)}')">Open</button></td></tr>`; }).join('')}</table>`
      : `<div class="empty-state"><div class="icon">🏘️</div><p>${hpLive().length ? 'No renters match.' : 'No renters yet. Press <strong>Add a renter</strong> to start.'}</p></div>`}</div></div>`;
}
function hpRefreshList() { const el = document.getElementById('hp-list'); if (!el) return; const tmp = document.createElement('div'); tmp.innerHTML = hpRentersHTML(); el.innerHTML = tmp.querySelector('#hp-list').innerHTML; }

// Add or edit a renter: recruitment and enrolment (the tracker's Recruitment tab).
function hpEditRenter(id) {
  const r = id ? hpRenter(id) : null, v = r || { site: 'Warrnambool', worker: hpMe(), dateApproached: hpToday(), enrolment: 'Active' };
  const prefix = (hpConfig && hpConfig.prefix) || 'WG-';
  const rid = r ? r.renterId : WG_HP.nextRenterId(hpRenters, prefix);
  const sel = (key, arr, label, blank) => `<div class="form-group"><label for="hpr-${key}">${label}</label><select id="hpr-${key}"><option value="">${blank || '—'}</option>${arr.map(o => `<option ${v[key] === o ? 'selected' : ''}>${sanitize(o)}</option>`).join('')}</select></div>`;
  const inp = (key, label, type) => `<div class="form-group"><label for="hpr-${key}">${label}</label><input id="hpr-${key}" type="${type || 'text'}" value="${sanitize(v[key] || '')}"></div>`;
  showModal(r ? `✏️ ${sanitize(rid)} — details` : '➕ Add a renter', `
    <p style="font-size:13px;margin-top:0">Renter ID <strong id="hpr-rid">${sanitize(rid)}</strong> — used on anything that leaves this profile. The name stays here, with Worn Gundidj only.</p>
    <div class="grid-2">${inp('name', 'Name *')}${inp('phone', 'Phone')}</div>
    ${inp('address', 'Address')}
    <div class="grid-2">${sel('site', WG_HP.C.site, 'Site')}<div class="form-group"><label for="hpr-worker">Caseworker</label><select id="hpr-worker"><option value="">—</option>${hpWorkers().map(w => `<option ${v.worker === w ? 'selected' : ''}>${sanitize(w)}</option>`).join('')}</select></div></div>
    <h4 style="margin:10px 0 6px">Recruitment</h4>
    <div class="grid-2">${sel('channel', WG_HP.C.channel, 'How approached')}${inp('dateApproached', 'Date approached', 'date')}</div>
    <div class="grid-2">${sel('firstResponse', WG_HP.C.firstResponse, 'First response')}${sel('decision', WG_HP.C.decision, 'Opt-in decision', 'Not decided yet')}</div>
    <div class="grid-2">${inp('decisionDate', 'Decision date', 'date')}${sel('enrolment', WG_HP.C.enrolment, 'Enrolment')}</div>
    <div class="form-group"><label for="hpr-reason">Reason given, in their words (if declined or deferred) — a “no” and the reasons matter to the evaluation too</label><textarea id="hpr-reason" rows="2">${sanitize(v.reason || '')}</textarea></div>
    <div class="form-group"><label for="hpr-notes">Notes</label><textarea id="hpr-notes" rows="2">${sanitize(v.notes || '')}</textarea></div>`, () => {
    const g = k => (document.getElementById('hpr-' + k)?.value || '').trim();
    const name = g('name'); if (!name) { alert('Add the renter’s name.'); return false; }
    for (const k of ['dateApproached', 'decisionDate']) if (g(k) && !WG_HP.isDate(g(k))) { alert('Check the dates.'); return false; }
    if (g('decision') && !g('decisionDate')) { alert('Add the date of their decision.'); return false; }
    let renterId = rid;
    if (!r && hpLive().some(x => x.renterId === renterId)) renterId = WG_HP.nextRenterId(hpRenters, prefix);   // someone else just took it
    const doc = Object.assign({}, r || { id: uid(), renterId }, { name, phone: g('phone'), address: g('address'), site: g('site'), worker: g('worker'), channel: g('channel'),
      dateApproached: g('dateApproached'), firstResponse: g('firstResponse'), decision: g('decision'), decisionDate: g('decisionDate'), enrolment: g('enrolment') || 'Active',
      reason: g('reason'), notes: g('notes') });
    hpStamp(doc); hpPersist('hpRenters', doc);
    audit(r ? 'Housing Pilot: renter details updated' : 'Housing Pilot: renter added', `${doc.renterId}${doc.decision ? ' — ' + doc.decision : ''}`);
    showToast(r ? 'Saved ✓' : `✓ ${doc.renterId} added`);
    _hpView = { tab: 'renters', renterId: doc.id }; setTimeout(hpRefresh, 0);
    return true;
  }, '680px');
}

// ---- Renter profile ----------------------------------------------------------------------------
function hpSummary(rec) {
  const a = rec.answers || {}, k = rec.kind;
  if (k === 'consent') return a.withdrawnDate ? 'Changed their mind ' + fmt(a.withdrawnDate + 'T00:00') : ['notes', 'survey', 'copl'].map(x => ({ notes: 'Notes', survey: 'Survey', copl: 'COPL records' })[x] + ': ' + (a[x] || '—')).join(' · ');
  if (k === 'reflection') return [a.how, a.who && 'from ' + a.who, (a.issues || []).filter(i => i !== 'None').join(', '), a.first && 'first conversation', a.firstPicture && 'first picture'].filter(Boolean).join(' · ');
  if (k === 'phrs') return (a.consultation || '') + ' · ' + WG_HP.PHRS.filter(q => a['q' + q.n]).length + ' of 15 answered';
  if (k === 'journey') return (a.touchpoint || '') + (a.summary ? ' · “' + String(a.summary).slice(0, 60) + '”' : '');
  if (k === 'referral') return [a.to === 'Other' ? a.toOther || 'Other' : a.to, a.warm, a.followed, a.brokerage ? '$' + a.brokerage : ''].filter(Boolean).join(' · ');
  if (k === 'admin') return [a.extract, a.tenancy, a.arrears !== undefined ? 'arrears $' + a.arrears : ''].filter(Boolean).join(' · ');
  if (k === 'endref' || k === 'practice') return String(a.e1 || a.p1 || '').slice(0, 80);
  return '';
}
function hpRecordsListHTML(kind, renterId) {
  const list = WG_HP.live(hpRecords).filter(r => r.kind === kind && (renterId ? r.renterId === renterId : !r.renterId)).sort(WG_HP.byDate).reverse();
  if (!list.length) return '<div style="font-size:12px;color:var(--muted);padding:4px 0">None yet.</div>';
  return list.map(r => `<div class="hp-rec" data-id="${sanitize(r.id)}" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:6px 0;border-top:1px solid var(--border);font-size:13px">
    <strong>${r.answers && r.answers.date ? sanitize(fmt(r.answers.date + 'T00:00')) : '—'}</strong>
    <span style="border-radius:10px;padding:1px 8px;font-size:11px;${r.status === 'completed' ? 'background:#d1fae5;color:#065f46' : 'background:#fef3c7;color:#92400e'}">${r.status === 'completed' ? 'Completed' : 'Draft'}</span>
    <span style="flex:1;min-width:160px;color:var(--muted)">${sanitize(hpSummary(r))}</span>
    <span style="font-size:11px;color:var(--muted)">${sanitize(r.updatedBy || r.createdBy || '')}</span>
    <button class="btn btn-sm btn-outline" onclick="hpOpenForm('${kind}','${sanitize(renterId || '')}','${sanitize(r.id)}')">Open</button></div>`).join('');
}
function hpProfileHTML(id) {
  const r = hpRenter(id); if (!r) return '';
  const musts = WG_HP.mustHaves(hpRecords, r.id), dues = WG_HP.due(r, hpRecords, hpPilotStart(), hpToday()), c = WG_HP.consentAt(hpRecords, r.id, hpToday());
  const stateStyle = { done: 'background:#d1fae5;color:#065f46', overdue: 'background:#fee2e2;color:#991b1b', due: 'background:#fef3c7;color:#92400e', later: 'background:#f3f4f6;color:#6b7280' };
  const kinds = WG_HP.KINDS.filter(k => WG_HP.FORMS[k].perRenter);
  return `<div style="margin-bottom:10px"><button class="btn btn-sm btn-outline" id="hp-back" onclick="hpGo('renters')">← All renters</button></div>
    <div class="card" id="hp-profile" style="margin-bottom:12px">
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">
        <div><div style="font-size:20px;font-weight:700">${sanitize(r.renterId)} · ${sanitize(r.name || '')}</div>
          <div style="font-size:13px;color:var(--muted);margin-top:3px">${[r.site, r.worker && 'Caseworker: ' + r.worker, r.phone, r.address].filter(Boolean).map(sanitize).join(' · ')}</div>
          <div style="font-size:13px;margin-top:6px">Decision: <strong>${sanitize(r.decision || 'Not decided yet')}</strong>${r.decisionDate ? ' (' + sanitize(fmt(r.decisionDate + 'T00:00')) + ')' : ''} · Enrolment: <strong>${sanitize(r.enrolment || 'Active')}</strong> · Evaluation consent: <strong id="hp-consent">${sanitize(WG_HP.evalConsentLabel(hpRecords, r.id, hpToday()))}</strong>${c.withdrawn ? ' <span style="color:#b91c1c">(changed their mind — nothing from then on is used)</span>' : ''}</div></div>
        <div><button class="btn btn-sm btn-outline" id="hp-edit-renter" onclick="hpEditRenter('${sanitize(r.id)}')">✏️ Details & recruitment</button></div>
      </div>
      ${r.decision === 'Declined' ? '<div class="alert alert-info" style="font-size:12px;margin:10px 0 0">They’re not joining. Keep working with them exactly as you would anyway — only their decision (and reasons) are recorded for the Pilot.</div>' : ''}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin-top:12px">
        <div><div style="font-weight:600;font-size:13px;margin-bottom:4px">Must-haves (Tool 1)</div>
          <div id="hp-musts">${musts.map(m => `<div style="font-size:12px;padding:2px 0">${m.done ? '✅' : '⬜'} ${sanitize(m.label)}${m.done && m.date ? ` <span style="color:var(--muted)">${sanitize(fmt(m.date + 'T00:00'))}</span>` : ''}</div>`).join('')}</div></div>
        <div><div style="font-weight:600;font-size:13px;margin-bottom:4px">What’s due</div>
          <div id="hp-due">${dues.length ? dues.map(d => `<div style="font-size:12px;padding:2px 0;display:flex;gap:6px;align-items:center"><span style="border-radius:10px;padding:0 7px;font-size:11px;${stateStyle[d.state]}">${{ done: 'Done', overdue: 'Overdue', due: 'Due', later: 'Later' }[d.state]}</span> ${sanitize(d.label)}${d.state !== 'done' && d.by ? ` <span style="color:var(--muted)">by ${sanitize(fmt(d.by + 'T00:00'))}</span>` : ''}</div>`).join('') : '<div style="font-size:12px;color:var(--muted)">Starts when they opt in.</div>'}</div></div>
      </div>
    </div>
    ${kinds.map(k => { const F = WG_HP.FORMS[k];
      return `<div class="card hp-section" id="hp-sec-${k}" style="margin-bottom:10px"><div class="card-header" style="flex-wrap:wrap;gap:8px"><div class="card-title" style="font-size:15px">${F.icon} ${sanitize(F.title)} <span style="font-size:11px;color:var(--muted);font-weight:400">${sanitize(F.tool)}</span></div>
        <button class="btn btn-sm btn-primary" id="hp-new-${k}" onclick="hpOpenForm('${k}','${sanitize(r.id)}')">➕ New</button></div>${hpRecordsListHTML(k, r.id)}</div>`; }).join('')}`;
}

// ---- the forms ---------------------------------------------------------------------------------
function hpFieldHTML(f, a) {
  const id = 'hpf-' + f.key, v = a[f.key], req = f.required ? ' <span style="color:#b91c1c">*</span>' : '';
  const wrap = inner => `<div class="form-group hp-field" data-key="${f.key}" style="${WG_HP.visible(f, a) ? '' : 'display:none'}">${inner}${f.help ? `<div style="font-size:11px;color:var(--muted);margin-top:3px">${sanitize(f.help)}</div>` : ''}</div>`;
  if (f.type === 'section') return `<h4 style="margin:16px 0 4px;border-bottom:1px solid var(--border);padding-bottom:4px">${sanitize(f.label)}</h4>${f.help ? `<div style="font-size:12px;color:var(--muted);margin-bottom:6px">${sanitize(f.help)}</div>` : ''}`;
  if (f.type === 'textarea') return wrap(`<label for="${id}">${sanitize(f.label)}${req}</label><textarea id="${id}" rows="3">${sanitize(v || '')}</textarea>`);
  if (f.type === 'date') return wrap(`<label for="${id}">${sanitize(f.label)}${req}</label><input id="${id}" type="date" value="${sanitize(v || '')}">`);
  if (f.type === 'money' || f.type === 'number') return wrap(`<label for="${id}">${sanitize(f.label)}${req}</label><input id="${id}" type="number" min="0" step="${f.type === 'money' ? '0.01' : '1'}" value="${v === undefined ? '' : sanitize(v)}" style="max-width:180px">`);
  if (f.type === 'select') return wrap(`<label for="${id}">${sanitize(f.label)}${req}</label><select id="${id}"><option value="">—</option>${f.options.map(o => `<option ${v === o ? 'selected' : ''}>${sanitize(o)}</option>`).join('')}</select>`);
  if (f.type === 'radio') return wrap(`<div style="font-weight:600;font-size:13px;margin-bottom:4px">${sanitize(f.label)}${req}</div><div style="display:flex;gap:6px 14px;flex-wrap:wrap">${f.options.map((o, i) => `<label class="hp-opt"><input type="radio" name="${id}" id="${id}-${i}" value="${sanitize(o)}" ${v === o ? 'checked' : ''}> ${sanitize(o)}</label>`).join('')}${!f.required ? `<button type="button" class="btn btn-sm" style="padding:0 6px;font-size:11px" onclick="document.querySelectorAll('input[name=${id}]').forEach(x=>x.checked=false);hpFormChanged()">clear</button>` : ''}</div>`);
  if (f.type === 'checks') { const keys = f.keys || f.options; return wrap(`<div style="font-weight:600;font-size:13px;margin-bottom:4px">${sanitize(f.label)}${req}</div><div style="display:flex;gap:6px 14px;flex-wrap:wrap">${f.options.map((o, i) => `<label class="hp-opt"><input type="checkbox" class="${id}" id="${id}-${i}" value="${sanitize(keys[i])}" ${(v || []).includes(keys[i]) ? 'checked' : ''}> ${sanitize(o)}</label>`).join('')}</div>`); }
  if (f.type === 'check') return wrap(`<label class="hp-opt" style="align-items:flex-start"><input type="checkbox" id="${id}" ${v ? 'checked' : ''} style="margin-top:3px"> <span>${sanitize(f.label)}</span></label>`);
  if (f.type === 'pair') { const ar = f.area || {}, said = (v && v.said) || '', noticed = (v && v.noticed) || '';
    return wrap(`<div style="font-weight:600;font-size:13px">${sanitize(f.label)}</div>
      ${ar.ideas && ar.ideas.length ? `<details style="font-size:12px;color:var(--muted);margin:2px 0 4px"><summary>Why it matters · ideas · look out for</summary>${ar.why ? `<div><strong>Why:</strong> ${sanitize(ar.why)}</div>` : ''}<ul style="margin:4px 0;padding-left:18px">${ar.ideas.map(i => `<li>${sanitize(i)}</li>`).join('')}</ul>${ar.lookFor ? `<div><strong>Look out for:</strong> ${sanitize(ar.lookFor)}</div>` : ''}</details>` : ''}
      <div class="grid-2"><textarea id="${id}-said" rows="2" placeholder="What they said (their words)">${sanitize(said)}</textarea><textarea id="${id}-noticed" rows="2" placeholder="What I noticed">${sanitize(noticed)}</textarea></div>`); }
  return wrap(`<label for="${id}">${sanitize(f.label)}${req}</label><input id="${id}" value="${sanitize(v || '')}">`);
}
function hpReadForm(kind) {
  const a = {};
  WG_HP.FORMS[kind].fields.forEach(f => {
    const id = 'hpf-' + f.key;
    if (f.type === 'section' || f.type === 'note') return;
    if (f.type === 'radio') { const x = document.querySelector(`input[name="${id}"]:checked`); if (x) a[f.key] = x.value; return; }
    if (f.type === 'checks') { const xs = [...document.querySelectorAll('input.' + id + ':checked')].map(x => x.value); if (xs.length) a[f.key] = xs; return; }
    if (f.type === 'check') { if (document.getElementById(id)?.checked) a[f.key] = true; return; }
    if (f.type === 'pair') { const s = (document.getElementById(id + '-said')?.value || '').trim(), n = (document.getElementById(id + '-noticed')?.value || '').trim(); if (s || n) a[f.key] = { said: s, noticed: n }; return; }
    const v = (document.getElementById(id)?.value || '').trim(); if (v === '') return;
    a[f.key] = (f.type === 'money' || f.type === 'number') ? Number(v) : v;
  });
  return a;
}
let _hpForm = null;
// Choice labels: ordinary text beside their box (the CMS styles form labels as small capitals, full width).
const HP_FORM_CSS = `<style>
  #hp-form .hp-opt { display:inline-flex !important; gap:6px; align-items:center; width:auto !important; margin:0 !important;
    text-transform:none !important; letter-spacing:normal !important; font-weight:400 !important; font-size:13px !important; color:var(--text) !important; }
  #hp-form .hp-opt input { width:auto !important; margin:0; flex:none; }
  #hp-form .hp-field > label { margin-bottom:4px; }
</style>`;
function hpFormChanged() {
  if (!_hpForm) return;
  const a = hpReadForm(_hpForm.kind);
  WG_HP.FORMS[_hpForm.kind].fields.forEach(f => { const el = document.querySelector(`.hp-field[data-key="${f.key}"]`); if (el) el.style.display = WG_HP.visible(f, a) ? '' : 'none'; });
}
function hpOpenForm(kind, renterId, recordId) {
  const F = WG_HP.FORMS[kind]; if (!F) return;
  const rec = recordId ? WG_HP.live(hpRecords).find(x => x.id === recordId) : null;
  const r = renterId ? hpRenter(renterId) : null;
  const a = rec ? Object.assign({}, rec.answers) : { date: hpToday() };
  _hpForm = { kind, renterId: renterId || null, id: rec ? rec.id : null };
  const hist = rec ? (rec.history || []).slice(-6).reverse().map(h => `${fmtdt(h.at)} — ${sanitize(h.by || '')} (${h.status === 'completed' ? 'completed' : 'draft'})`).join('<br>') : '';
  showModal(`${F.icon} ${sanitize(F.title)}${r ? ' — ' + sanitize(r.renterId) : ''}`, `${HP_FORM_CSS}<form id="hp-form" onsubmit="return false" oninput="hpFormChanged()" onchange="hpFormChanged()">
    ${F.intro ? `<div style="font-size:12px;color:var(--muted);background:var(--bg);border-radius:8px;padding:8px 10px;margin-bottom:8px">${sanitize(F.intro)}</div>` : ''}
    ${kind === 'phrs' && r && !WG_HP.consentAt(hpRecords, r.id, hpToday()).survey ? '<div class="alert alert-warning" style="font-size:12px">The consent record doesn’t say yes to the survey questions yet. Answers can be kept, but they’re only used once the renter has agreed.</div>' : ''}
    ${F.fields.map(f => hpFieldHTML(f, a)).join('')}
    <div style="margin-top:14px;padding:10px 12px;border:1px solid var(--border);border-radius:8px;display:flex;gap:14px;flex-wrap:wrap;align-items:center">
      <strong style="font-size:13px">Status</strong>
      <label class="hp-opt"><input type="radio" name="hp-status" id="hp-status-draft" value="draft" ${!rec || rec.status === 'draft' ? 'checked' : ''}> Draft — keep working on it</label>
      <label class="hp-opt"><input type="radio" name="hp-status" id="hp-status-completed" value="completed" ${rec && rec.status === 'completed' ? 'checked' : ''}> Completed</label>
      ${rec && rec.status === 'draft' ? `<button type="button" class="btn btn-sm btn-outline" style="margin-left:auto;color:#b91c1c" onclick="hpDeleteDraft('${sanitize(rec.id)}')">🗑️ Delete draft</button>` : ''}
    </div>
    ${hist ? `<div style="font-size:11px;color:var(--muted);margin-top:8px"><strong>History:</strong><br>${hist}</div>` : ''}</form>`, () => hpSaveForm(), '820px', false, { fullscreen: 'hpform' });
}
function hpSaveForm() {
  const s = _hpForm; if (!s) return true;
  const status = document.querySelector('input[name="hp-status"]:checked')?.value || 'draft';
  const answers = WG_HP.tidy(s.kind, hpReadForm(s.kind));
  const errs = WG_HP.validate(s.kind, answers, status);
  if (errs.length) { alert((status === 'completed' ? 'To mark it completed:\n\n' : 'Please check:\n\n') + errs.join('\n')); return false; }
  const old = s.id ? hpRecords.find(x => x.id === s.id) : null;
  const doc = Object.assign({}, old || { id: uid(), kind: s.kind, renterId: s.renterId }, { answers, status });
  hpStamp(doc, status); hpPersist('hpRecords', doc);
  const r = s.renterId ? hpRenter(s.renterId) : null;
  audit(`Housing Pilot: ${WG_HP.FORMS[s.kind].title} ${old ? 'updated' : 'saved'} (${status})`, r ? r.renterId : 'whole caseload');
  showToast(status === 'completed' ? '✓ Saved as completed' : '✓ Draft saved');
  _hpForm = null; setTimeout(hpRefresh, 0);
  return true;
}
function hpDeleteDraft(id) {
  const rec = hpRecords.find(x => x.id === id); if (!rec || rec.status !== 'draft') return;
  if (!confirm('Delete this draft? It can’t be brought back.')) return;
  const doc = Object.assign({}, rec, { _deleted: true }); hpStamp(doc, 'deleted'); hpPersist('hpRecords', doc);
  const r = rec.renterId ? hpRenter(rec.renterId) : null;
  audit('Housing Pilot: draft deleted', `${WG_HP.FORMS[rec.kind].title}${r ? ' — ' + r.renterId : ''}`);
  _hpForm = null; closeModal(); setTimeout(hpRefresh, 0);
}

// ---- Practice reflections (whole caseload) ----------------------------------------------------
function hpPracticeHTML() {
  const exp = WG_HP.practiceExpected(hpPilotStart(), hpToday()), n = WG_HP.done(hpRecords).filter(r => r.kind === 'practice').length;
  return `<div class="card"><div class="card-header" style="flex-wrap:wrap;gap:8px"><div class="card-title">🪞 Practice reflections <span style="font-size:11px;color:var(--muted);font-weight:400">Tool 4a — whole caseload, no renter names</span></div>
    <button class="btn btn-primary btn-sm" id="hp-new-practice" onclick="hpOpenForm('practice','')">➕ New</button></div>
    <p style="font-size:13px;margin-top:0">About 30 minutes with Eddie — fortnightly for months 0–3, then monthly. ${hpPilotStart() ? `<strong>${n}</strong> done of about <strong>${exp}</strong> expected so far.` : 'Set the Pilot start date to see how many are expected.'}</p>
    ${hpRecordsListHTML('practice', null)}</div>`;
}

// ---- Pilot settings ------------------------------------------------------------------------------
function hpSettingsHTML() {
  const can = hpCanManage(), c = hpConfig || {};
  return `<div class="card"><div class="card-title" style="margin-bottom:10px">⚙️ Pilot settings</div>
    <div class="grid-2"><div class="form-group"><label for="hp-start">Pilot start date</label><input type="date" id="hp-start" value="${sanitize(c.startDate || '')}" ${can ? '' : 'disabled'}>
      <div style="font-size:11px;color:var(--muted);margin-top:3px">Journey plan 2 is months 6–8, journey plan 3 and the end survey months 9–11, practice reflections fortnightly for months 0–3.</div></div>
    <div class="form-group"><label for="hp-prefix">Renter ID starts with</label><input id="hp-prefix" value="${sanitize(c.prefix || 'WG-')}" maxlength="8" ${can ? '' : 'disabled'}>
      <div style="font-size:11px;color:var(--muted);margin-top:3px">e.g. WG-01, WG-02. The key linking IDs to names stays here, with Worn Gundidj only.</div></div></div>
    ${can ? '<button class="btn btn-primary" id="hp-save-settings" onclick="hpSaveSettings()">Save</button>' : '<div style="font-size:12px;color:var(--muted)">Only the System Manager, admins and supervisors can change these.</div>'}</div>`;
}
function hpSaveSettings() {
  if (!hpCanManage()) return;
  const startDate = document.getElementById('hp-start')?.value || '', prefix = (document.getElementById('hp-prefix')?.value || 'WG-').trim() || 'WG-';
  if (startDate && !WG_HP.isDate(startDate)) { alert('Check the start date.'); return; }
  hpConfig = Object.assign({}, hpConfig || {}, { startDate, prefix, updatedAt: new Date().toISOString(), updatedBy: hpMe() });
  DB.save('hpConfig', hpConfig);
  if (FSYNC.isReady() && FSYNC.hpSaveConfig) FSYNC.hpSaveConfig(hpConfig).catch(e => showToast('⚠️ Not saved to the cloud: ' + e.message));
  audit('Housing Pilot: settings changed', `start ${startDate || '—'}, IDs ${prefix}`);
  showToast('Saved ✓'); hpRefresh();
}

// ---- Reports -------------------------------------------------------------------------------------
function hpRepFilters() { const g = WG_HP.range(_hpRep.preset, hpToday(), _hpRep.from, _hpRep.to); return { from: g.from, to: g.to, label: g.label, worker: _hpRep.worker, renterId: _hpRep.renterId }; }
function hpFilterLabel(f) { const r = f.renterId ? hpRenter(f.renterId) : null; return [f.label, f.worker && 'Worker: ' + f.worker, r && 'Renter: ' + r.renterId].filter(Boolean).join(' · '); }
function hpReportBodyHTML(m, f) {
  const box = (v, l) => `<div class="stat-box"><div class="sv">${sanitize(String(v))}</div><div class="sl">${sanitize(l)}</div></div>`;   // String(): 0 must show as 0
  const rate = (l, x) => `<tr><td>${sanitize(l)}</td><td style="text-align:center">${x.n} of ${x.of}</td><td style="text-align:center"><strong>${x.pct}%</strong></td></tr>`;
  const tbl = (o, h) => { const e = Object.entries(o || {}).sort((a, b) => b[1] - a[1]); return e.length ? `<table><tr><th>${sanitize(h)}</th><th>Count</th></tr>${e.map(([k, v]) => `<tr><td>${sanitize(k)}</td><td style="text-align:center">${v}</td></tr>`).join('')}</table>` : '<p style="color:#6b7280;font-size:12px">None in this period.</p>'; };
  const C = m.completion;
  return `<div class="stat-row">${box(m.recruitment.approached, 'Approached')}${box(m.recruitment.interested, 'Interested')}${box(m.recruitment.optedIn, 'Opted in')}${box(m.recruitment.consented, 'Consented to evaluation')}${box(m.enrolment.active, 'Active enrolments')}</div>
    <h2>Recruitment</h2><div class="grid-2">${tbl(m.recruitment.bySite, 'Site')}${tbl(m.recruitment.byChannel, 'How approached')}</div>
    <p style="font-size:12px">Deferred: ${m.recruitment.deferred} · Declined: ${m.recruitment.declined} (${m.recruitment.declineReasons} with a reason recorded) · Ended: ${m.enrolment.ended}</p>
    <h2>Contacts</h2><div class="stat-row">${box(m.contacts.total, 'Contacts')}${box(m.contacts.renters, 'Renters contacted')}${box(m.contacts.renterStarted, 'Started by the renter')}${box(m.contacts.caughtEarlyPct + '%', 'Issues caught early (' + m.contacts.caughtEarly + ' of ' + m.contacts.issueContacts + ')')}</div>
    <div class="grid-2">${tbl(m.contacts.byType, 'Type')}${tbl(m.contacts.byWho, 'Who started it')}</div><div class="grid-2">${tbl(m.contacts.issues, 'Issue raised')}${tbl(m.contacts.actions, 'What was done')}</div>
    <h2>Referrals & brokerage</h2><div class="stat-row">${box(m.referrals.total, 'Referrals')}${box(m.referrals.warm, 'Warm (introduced)')}${box(m.referrals.tookUpPct + '%', 'Took up')}${box('$' + m.referrals.brokerage.toFixed(2), 'Brokerage')}</div>${tbl(m.referrals.byService, 'Referred to')}
    <h2>Forms and tools completed</h2><p style="font-size:12px;color:#6b7280;margin-top:-6px">Of the ${C.consent.of} renters who opted in. Completed forms only; ${m.drafts} draft${m.drafts === 1 ? '' : 's'} still open.</p>
    <table><tr><th>Item</th><th>Renters</th><th>Rate</th></tr>${rate('Must-haves all done', C.mustHaves)}${rate('…within 6 weeks of opting in', C.mustHavesIn6Weeks)}${rate('First picture', C.firstPicture)}${rate('Consent recorded', C.consent)}${rate('Housing survey — early on', C.surveyEarly)}${rate('Housing survey — near the end', C.surveyEnd)}${rate('Journey plan 1', C.journey1)}${rate('Journey plan 2', C.journey2)}${rate('Journey plan 3', C.journey3)}${rate('End reflection', C.endReflection)}
    <tr><td>Practice reflections</td><td style="text-align:center">${C.practice.n}</td><td style="text-align:center">${C.practice.expected ? 'about ' + C.practice.expected + ' expected to date' : '—'}</td></tr></table>
    <h2>Housing survey (group results only)</h2>${['C1', 'C3'].map(w => { const s = m.survey[w];
      return `<h3>${w === 'C1' ? 'Early on' : 'Near the end'} — ${s.renters} renter${s.renters === 1 ? '' : 's'} with survey consent</h3>${s.hidden ? `<p style="font-size:12px;color:#6b7280">Shown once at least ${WG_HP.MIN_GROUP} renters have answered, so no one can be identified.</p>`
        : `<table><tr><th>#</th><th>Question</th><th>Answered</th><th>Most positive two answers (or Yes)</th></tr>${s.questions.map(q => `<tr><td>${q.n}</td><td>${sanitize(q.q)}</td><td style="text-align:center">${q.answered}</td><td style="text-align:center">${q.pct}%</td></tr>`).join('')}</table>`}`; }).join('')}
    <p style="font-size:11px;color:#6b7280;margin-top:12px">Renter IDs only — no names. Activity figures include every renter; survey results and the tracker downloads only use what each renter has consented to, from the date they consented.</p>`;
}
function hpReportsHTML() {
  const f = hpRepFilters(), m = WG_HP.metrics(hpRenters, hpRecords, f, hpToday(), hpPilotStart());
  const sel = (id, opts, cur, onch) => `<select id="${id}" onchange="${onch}">${opts.map(([v, l]) => `<option value="${sanitize(v)}" ${v === cur ? 'selected' : ''}>${sanitize(l)}</option>`).join('')}</select>`;
  return `<div class="card" id="hp-reports"><div class="card-header" style="flex-wrap:wrap;gap:8px"><div class="card-title">📊 Housing Pilot reports</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn btn-sm btn-primary" id="hp-print" onclick="hpPrintReport()">🖨️ Print / PDF</button></div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
      ${sel('hp-r-preset', [['week', 'This week'], ['month', 'This month'], ['quarter', 'This quarter'], ['year', 'This financial year'], ['all', 'All time'], ['custom', 'Custom dates…']], _hpRep.preset, "_hpRep.preset=this.value;hpRefresh()")}
      ${_hpRep.preset === 'custom' ? `<input type="date" id="hp-r-from" value="${sanitize(_hpRep.from)}" onchange="_hpRep.from=this.value;hpRefresh()"> to <input type="date" id="hp-r-to" value="${sanitize(_hpRep.to)}" onchange="_hpRep.to=this.value;hpRefresh()">` : ''}
      ${sel('hp-r-worker', [['', 'All workers'], ...hpWorkers().map(w => [w, w])], _hpRep.worker, "_hpRep.worker=this.value;hpRefresh()")}
      ${sel('hp-r-renter', [['', 'All renters'], ...hpLive().sort((a, b) => String(a.renterId).localeCompare(String(b.renterId))).map(r => [r.id, r.renterId])], _hpRep.renterId, "_hpRep.renterId=this.value;hpRefresh()")}
      <span style="font-size:12px;color:var(--muted)">${sanitize(f.from === '0000-01-01' ? '' : fmt(f.from + 'T00:00') + ' – ' + fmt(f.to + 'T00:00'))}</span>
    </div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:12px;padding:8px 10px;background:var(--bg);border-radius:8px">
      <strong style="font-size:12px">⬇️ Data tracker downloads (CSV, renter IDs only):</strong>
      ${Object.entries(WG_HP.TABS).map(([k, l]) => `<button class="btn btn-sm btn-outline" id="hp-csv-${k}" onclick="hpDownloadTab('${k}')">${sanitize(l)}</button>`).join('')}
    </div>
    <div class="hp-report-body report-preview">${hpReportBodyHTML(m, f)}</div></div>`;
}
function hpPrintReport() {
  const f = hpRepFilters(), m = WG_HP.metrics(hpRenters, hpRecords, f, hpToday(), hpPilotStart());
  audit('Housing Pilot: report printed', hpFilterLabel(f));
  openReport(reportHeader('Housing Pilot Report', hpFilterLabel(f)) + hpReportBodyHTML(m, f));
}
function hpDownloadTab(tab) {
  const f = hpRepFilters(), rows = WG_HP.trackerTab(tab, hpRenters, hpRecords, f);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([WG_HP.toCSV(rows)], { type: 'text/csv;charset=utf-8' }));
  a.download = `housing-pilot-${tab}-${hpToday()}.csv`; document.body.appendChild(a); a.click(); a.remove();
  audit('Housing Pilot: tracker downloaded', `${WG_HP.TABS[tab]} — ${rows.length - 1} rows — ${hpFilterLabel(f)}`);
  showToast(`⬇️ ${WG_HP.TABS[tab]}: ${rows.length - 1} row${rows.length === 2 ? '' : 's'}`);
}
