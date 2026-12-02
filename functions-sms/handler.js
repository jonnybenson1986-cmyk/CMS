// The outbox handler, with Firestore/Auth/provider passed in (env) so it can
// be exercised end to end in tests without Firebase. index.js supplies the
// real ones.
const lib = require('./lib');

// env: { db, auth, handbookUrl, appUrl, monthlyBudget, costPerPart, provider, increment(n), send(to, body) }
async function handleOutbox(snap, teamId, env) {
  if (!snap) return null;
  const ref = snap.ref, db = env.db;
  const team = db.collection('teams').doc(teamId);

  // Claim it exactly once (events can be delivered more than once).
  const claimed = await db.runTransaction(async (tx) => {
    const cur = await tx.get(ref);
    if (!cur.exists || cur.get('status')) return false;
    tx.update(ref, { status: 'sending', claimedAt: new Date().toISOString() });
    return true;
  });
  if (!claimed) return null;

  const req = snap.data();
  const month = lib.budgetMonth();
  const usageRef = team.collection('smsUsage').doc(month);
  const result = await lib.processRequest(req, {
    teamId, handbookUrl: env.handbookUrl, appUrl: env.appUrl, monthlyBudget: env.monthlyBudget, costPerPart: env.costPerPart,
    getRequesterEmail: async (uid) => { try { return (await env.auth.getUser(String(uid || ''))).email || ''; } catch (_) { return ''; } },
    getStaffEmails: async () => {
      const d = await team.collection('staff').doc('list').get();
      return new Set(((d.exists && d.get('list')) || []).map(s => String(s.email || '').trim().toLowerCase()).filter(Boolean));
    },
    getClient: async (id) => { const d = await team.collection('clients').doc(String(id || '')).get(); return d.exists ? d.data() : null; },
    alreadySent: async (clientId, mobile) => {
      const q = await team.collection('smsOutbox').where('clientId', '==', clientId).where('status', '==', 'sent').where('toFull', '==', mobile).limit(1).get();
      if (!q.empty) return true;
      const c = await team.collection('clients').doc(clientId).get();
      return ((c.exists && c.get('handbookSent')) || []).some(h => h && h.toFull === mobile);
    },
    // Only sent texts carry sentAt, so a single-field range query (no custom index needed) counts them.
    sentInLastHour: async () => {
      const since = new Date(Date.now() - 3600 * 1000).toISOString();
      return (await team.collection('smsOutbox').where('sentAt', '>=', since).count().get()).data().count;
    },
    // Spend so far this month, kept on teams/{team}/smsUsage/{yyyy-mm} (staff can read it, only this code writes it).
    monthSpend: async () => { const u = await usageRef.get(); return u.exists ? Number(u.get('cost') || 0) : 0; },
    getIntakeForm: async (linkId) => {
      const q = await team.collection('intakeForms').where('linkId', '==', linkId).limit(1).get();
      if (q.empty) return null;
      const f = q.docs[0].data(), exp = f.expiresAt;
      return { clientId: f.clientId, status: f.status, expiresAtMs: exp && exp.toMillis ? exp.toMillis() : Date.parse(f.expiresAtIso || '') || 0 };
    },
    alreadySentLink: async (linkId) => !(await team.collection('smsOutbox').where('linkId', '==', linkId).where('status', '==', 'sent').limit(1).get()).empty,
    isOptedOut: async (mobile) => (await team.collection('smsOptOut').doc(mobile).get()).exists,
    send: env.send,
  });

  const now = new Date().toISOString();
  await ref.update(Object.assign({ status: result.status, reason: result.reason, to: result.to || '', toFull: result.toFull || '',
    providerId: result.providerId || '', processedAt: now }, result.status === 'sent' ? { sentAt: now, parts: result.parts, cost: result.cost, message: result.message || '' } : {}));
  if (result.status === 'sent') {
    // 15 minutes on the client's file for every text sent (id fixed by the text, so written once).
    // Not for a message to every client (Settings → Text all clients): that isn't work with the
    // client, and it would add a contact to every file, closed ones included.
    if (req.clientId && !req.broadcastId) {
      const outId = snap.id || ref.id;
      try { await team.collection('timelogs').doc('sms-' + outId).set(lib.textTimeLog(outId, req, now)); }
      catch (e) { console.warn('time entry for text not saved:', e && e.message); }
    }
    await usageRef.set({ month, sent: env.increment(1), parts: env.increment(result.parts), cost: env.increment(result.cost),
      budget: Number(env.monthlyBudget) || lib.DEFAULT_MONTHLY_BUDGET, costPerPart: Number(env.costPerPart) || lib.DEFAULT_COST_PER_PART, updatedAt: now }, { merge: true });
  } else if (/budget/i.test(result.reason)) {
    await usageRef.set({ month, budgetReachedAt: now, budget: Number(env.monthlyBudget) || lib.DEFAULT_MONTHLY_BUDGET }, { merge: true });
  }
  await team.collection('auditlog').add({
    ts: now, worker: req.requestedByName || 'system', role: '', page: 'cloud-function', server: true,
    action: req.kind === 'message' ? (req.broadcastId ? (result.status === 'sent' ? 'Text to all clients sent' : 'Text to all clients not sent') : (result.status === 'sent' ? 'Text message sent' : 'Text message not sent'))
      : (req.kind === 'intake' ? 'Intake form link' : 'Handbook') + (result.status === 'sent' ? ' texted (automatic)' : ' text not sent (automatic)'),
    detail: `${result.to ? result.to + ' — ' : ''}${result.status === 'sent' ? 'sent by ' + env.provider : result.reason}`,
    clientId: String(req.clientId || ''),
  });
  return result;
}
// ---- Replies: Twilio's webhook (receiveSms) ----------------------------------------
// env: { db, authToken, webhookUrl, provider }. req/res are Express-style.
// The team is ?team=<id> on the webhook URL (each team's Twilio number points at its own URL);
// Twilio's signature covers the whole URL, so it cannot be changed by anyone without the auth token.
const TWIML_EMPTY = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';
function signatureUrls(req, configured) {
  const orig = String(req.originalUrl || req.url || '/'), q = orig.includes('?') ? orig.slice(orig.indexOf('?')) : '';
  const host = (req.get && (req.get('x-forwarded-host') || req.get('host'))) || '';
  const urls = [];
  if (configured) urls.push(configured.includes('?') ? configured : configured.replace(/\/+$/, '') + q);
  if (host) urls.push('https://' + host + orig);
  return urls;
}
async function handleInbound(req, res, env) {
  const send = (code, body, type) => { res.status(code); if (type) res.set('Content-Type', type); return res.send(body); };
  if (req.method !== 'POST') return send(405, 'Method not allowed');
  const teamId = String((req.query && req.query.team) || 'worngundidj');
  if (!/^[a-z0-9]{2,24}$/.test(teamId)) return send(400, 'Bad team');
  // A team that linked Twilio in the CMS (Settings → Link Twilio) uses its own login and webhook address.
  const tw = env.teamCreds ? await env.teamCreds(teamId) : null;
  const provider = tw ? 'twilio' : env.provider, authToken = tw ? tw.authToken : env.authToken, webhookUrl = (tw && tw.webhookUrl) || env.webhookUrl;
  if (provider !== 'twilio') return send(404, 'Replies are only received with Twilio');
  const params = req.body && typeof req.body === 'object' ? req.body : {};
  if (!lib.validTwilioSignature(authToken, signatureUrls(req, webhookUrl), params, req.get && req.get('x-twilio-signature'))) return send(403, 'Bad signature');
  const team = env.db.collection('teams').doc(teamId);

  const got = await lib.processInbound(params, {
    // Texts we sent to that number (one equality filter, so no custom index is needed).
    lastTextTo: async (mobile) => (await team.collection('smsOutbox').where('toFull', '==', mobile).limit(50).get()).docs
      .map(d => ({ clientId: d.get('clientId'), at: d.get('sentAt') || d.get('processedAt') || '' })),
    clientHasMobile: async (id, mobile) => { const c = await team.collection('clients').doc(String(id)).get(); return c.exists && lib.auMobile(c.get('phone')) === mobile; },
    // Phone numbers are stored as typed, so they are compared after tidying. Only the phone and status are read.
    clientsWithMobile: async (mobile) => (await team.collection('clients').select('phone', 'status').get()).docs
      .filter(d => lib.auMobile(d.get('phone')) === mobile).map(d => ({ id: d.id, status: d.get('status') || 'active' })),
  });
  if (got.error) return send(400, got.error);

  const ref = team.collection('smsInbox').doc(got.id);
  if ((await ref.get()).exists) return send(200, TWIML_EMPTY, 'text/xml');      // Twilio retried: already kept
  await ref.set(got.doc);
  const mobile = lib.auMobile(got.doc.fromFull);
  if (mobile && got.doc.optOut === 'stop') await team.collection('smsOptOut').doc(mobile).set({ mobile, at: got.doc.receivedAt, via: 'Replied STOP', clientId: got.doc.clientId });
  if (mobile && got.doc.optOut === 'start') await team.collection('smsOptOut').doc(mobile).delete();
  // "YES" to a handbook or intake text: record that the client got the document.
  let acked = null;
  if (got.doc.ack && got.doc.clientId) {
    const sent = (await team.collection('smsOutbox').where('clientId', '==', got.doc.clientId).limit(200).get()).docs
      .map(d => ({ id: d.id, kind: d.get('kind'), status: d.get('status'), sentAt: d.get('sentAt') || '', ackAt: d.get('ackAt') || '' }));
    acked = lib.ackTarget(sent);
    if (acked) {
      await team.collection('smsOutbox').doc(acked.id).update({ ackAt: got.doc.receivedAt, ackReply: got.id });
      await ref.update({ ackFor: acked.id, ackKind: acked.kind });
    }
  }
  await team.collection('auditlog').add({
    ts: got.doc.receivedAt, worker: 'system', role: '', page: 'cloud-function', server: true,
    action: got.doc.optOut === 'stop' ? 'Text received - client replied STOP (texts switched off)' : got.doc.optOut === 'start' ? 'Text received - client replied START (texts back on)'
      : acked ? 'Text received - client confirmed receipt of the ' + (acked.kind === 'intake' ? 'intake form' : 'handbook') : 'Text received',
    detail: `${got.doc.from} - ${got.doc.clientId ? 'matched to the client (' + (got.doc.matchedBy === 'last-text' ? 'last text sent to this number' : 'phone number on file') + ')' : 'not matched to a client - waiting for a manager'}`,
    clientId: got.doc.clientId || '',
  });
  return send(200, TWIML_EMPTY, 'text/xml');       // an empty reply: Twilio sends nothing back to the client
}
// ---- Linking Twilio from the CMS: teams/{team}/smsLinkRequests (create-only for browsers) ----------
// The request carries the Account SID and Auth Token once; it is deleted as soon as it has been read.
// The login is kept in teams/{team}/smsPrivate/twilio, which no browser can read or write (rules). The
// CMS shows teams/{team}/smsLink/status, which holds nothing secret. Only a System Manager (staff
// directory) can link or unlink.
// env: { db, auth, fetch, webhookUrl }
async function twilioCredsFor(db, teamId) {
  const d = await db.collection('teams').doc(teamId).collection('smsPrivate').doc('twilio').get();
  const t = d.exists ? d.data() : null;
  return t && t.accountSid && t.authToken && t.from ? t : null;
}
async function handleLinkRequest(snap, teamId, env) {
  if (!snap) return null;
  const req = snap.data() || {}, db = env.db, team = db.collection('teams').doc(teamId);
  const statusRef = team.collection('smsLink').doc('status'), privRef = team.collection('smsPrivate').doc('twilio'), pendRef = team.collection('smsPrivate').doc('twilioPending');
  const now = new Date().toISOString(), by = String(req.requestedByName || '').slice(0, 120);
  const audit = (action, detail) => team.collection('auditlog').add({ ts: now, worker: by || 'system', role: '', page: 'cloud-function', server: true, action, detail, clientId: '' });
  try {
    let email = ''; try { email = String((await env.auth.getUser(String(req.requestedBy || ''))).email || '').toLowerCase(); } catch (_) {}
    const staff = await team.collection('staff').doc('list').get();
    const me = ((staff.exists && staff.get('list')) || []).find(s => String(s.email || '').trim().toLowerCase() === email);
    if (!email || !me || me.role !== 'sysmanager') {
      await statusRef.set({ lastError: 'Only the System Manager can link Twilio.', lastErrorAt: now }, { merge: true });
      return { state: 'error' };
    }
    if (req.action === 'unlink') {
      await privRef.delete(); await pendRef.delete();
      await statusRef.set({ linked: false, state: 'unlinked', by, at: now, account: '', from: '', numbers: [], lastError: '' });
      await audit('Twilio unlinked', 'Texts no longer go through the linked Twilio account');
      return { state: 'unlinked' };
    }
    let creds = { accountSid: req.accountSid, authToken: req.authToken, from: req.from };
    if (req.action === 'number') {
      const p = await pendRef.get();
      if (!p.exists) { await statusRef.set({ lastError: 'Link Twilio again (the details entered before have expired).', lastErrorAt: now }, { merge: true }); return { state: 'error' }; }
      creds = { accountSid: p.get('accountSid'), authToken: p.get('authToken'), from: req.from };
    }
    const r = await lib.linkTwilio(creds, { fetch: env.fetch, webhookUrl: env.webhookUrl, teamId });
    if (r.state === 'choose-number') {
      await pendRef.set({ accountSid: String(creds.accountSid).trim(), authToken: String(creds.authToken).trim(), at: now });
      await statusRef.set({ state: 'choose-number', numbers: r.numbers, by, at: now, lastError: '' }, { merge: true });
      return r;
    }
    if (r.state === 'error') {
      await statusRef.set({ lastError: r.error, lastErrorAt: now }, { merge: true });
      await audit('Twilio link failed', r.error.slice(0, 200));
      return r;
    }
    await privRef.set(Object.assign({}, r.private, { linkedBy: by }));
    await pendRef.delete();
    await statusRef.set(Object.assign({}, r.status, { by, lastError: '' }));
    await audit('Twilio linked', `Account ${r.status.account}, number ${r.status.from}${r.status.webhookSet ? ', replies come to the CMS' : ' — replies not set up: ' + r.status.webhookError}`);
    return r;
  } finally {
    try { await snap.ref.delete(); } catch (e) { console.warn('could not delete the link request', e.message); }   // the token never stays in the request
    // Requests made while this function wasn't running are never delivered to it (a trigger only fires for
    // documents created after it was deployed), so they would keep their token for ever. Remove any that are
    // older than a few minutes whenever a request does arrive.
    try {
      const cutoff = new Date(Date.now() - 5 * 60 * 1000).toISOString();
      const old = (await team.collection('smsLinkRequests').get()).docs.filter(d => d.id !== snap.id && String(d.get('requestedAt') || '') < cutoff);
      for (const d of old) await d.ref.delete();
      if (old.length) await audit('Old Twilio link requests removed', `${old.length} request${old.length === 1 ? '' : 's'} made before the text service was running`);
    } catch (e) { console.warn('could not tidy old link requests', e.message); }
  }
}
module.exports = { handleOutbox, handleInbound, handleLinkRequest, twilioCredsFor, signatureUrls, TWIML_EMPTY };
