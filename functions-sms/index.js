// Worn Gundidj CMS — texts: the handbook, intake-form links and two-way texts with clients (Cloud Functions, codebase "sms").
//
// Deploy ONLY this codebase:   firebase deploy --only functions:sms
// (Never plain "--only functions" — the other codebase holds role functions
// that must not go live yet; see docs/SECURITY-DEPLOY.md.)  Setup: docs/SMS-SETUP.md.
//
// The app writes { kind:'handbook'|'intake', clientId, requestedBy, requestedByName,
// requestedAt, linkId? } to teams/{team}/smsOutbox. This function claims the request,
// decides from the client's own record whether to send (lib.js), sends it
// through the SMS provider, then writes the result back onto the same outbox
// document and to the audit log. Firestore rules stop browsers from changing
// an outbox document after creating it — only this code can.
//
// Linking Twilio from the CMS: linkTwilio takes a System Manager's Account SID + Auth Token (Settings →
// Link Twilio), checks them, sets the number's reply address and keeps them in teams/{team}/smsPrivate.
// Once linked, that team's texts and replies use it instead of SMS_PROVIDER and the SMS_* secrets.
//
// Replies (Twilio only): receiveSms is the webhook Twilio calls when a client texts the number back.
// It checks Twilio's signature, matches the number to a client and keeps the reply in
// teams/{team}/smsInbox (the CMS shows it on the client's file). STOP / START switch texts off / on.

const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret, defineString } = require('firebase-functions/params');
const admin = require('firebase-admin');
const lib = require('./lib');
const { handleOutbox, handleInbound, handleLinkRequest, twilioCredsFor } = require('./handler');

admin.initializeApp();
const REGION = 'australia-southeast1';          // same region as Firestore (Sydney)

const SMS_PROVIDER = defineString('SMS_PROVIDER', { default: 'clicksend' });
const HANDBOOK_URL = defineString('HANDBOOK_URL');  // short link: https://<your-cms-site>/hb  (netlify.toml)
const APP_URL = defineString('APP_URL', { default: '' });   // https://<your-cms-site> — intake links are APP_URL/i#<link>
// Spending cap: once this month's texts reach the budget, automatic texts stop
// until the 1st (Melbourne time) and the CMS hands them to the worker's phone.
const SMS_MONTHLY_BUDGET = defineString('SMS_MONTHLY_BUDGET', { default: '10' });    // AUD
const SMS_COST_PER_PART = defineString('SMS_COST_PER_PART', { default: '0.10' });    // AUD per SMS, incl. GST + carrier fee
const SMS_FROM = defineString('SMS_FROM', { default: '' });   // sender number or registered sender name (not needed once Twilio is linked in the CMS)
const SMS_USERNAME = defineSecret('SMS_USERNAME');
const SMS_API_KEY = defineSecret('SMS_API_KEY');
// The exact webhook URL set on the Twilio number (without ?team=…), e.g.
// https://australia-southeast1-<project>.cloudfunctions.net/receiveSms — Twilio signs this URL.
const SMS_WEBHOOK_URL = defineString('SMS_WEBHOOK_URL', { default: '' });
// receiveSms's own address, for linking Twilio from the CMS (2nd-gen functions answer on this address too).
function webhookBase() {
  if (SMS_WEBHOOK_URL.value()) return SMS_WEBHOOK_URL.value().replace(/\?.*$/, '');
  let project = process.env.GCLOUD_PROJECT || ''; try { project = project || JSON.parse(process.env.FIREBASE_CONFIG || '{}').projectId || ''; } catch (_) {}
  return project ? `https://${REGION}-${project}.cloudfunctions.net/receiveSms` : '';
}

exports.sendHandbookSms = onDocumentCreated(
  { document: 'teams/{teamId}/smsOutbox/{id}', region: REGION, secrets: [SMS_USERNAME, SMS_API_KEY], retry: false },
  async (event) => {
    // Twilio linked in the CMS (Settings → Link Twilio) for this team? Then texts go through it.
    const tw = await twilioCredsFor(admin.firestore(), event.params.teamId);
    const provider = tw ? 'twilio' : SMS_PROVIDER.value();
    const creds = tw ? { username: tw.accountSid, apiKey: tw.authToken, from: tw.from }
      : { username: SMS_USERNAME.value(), apiKey: SMS_API_KEY.value(), from: SMS_FROM.value() };
    return handleOutbox(event.data, event.params.teamId, {
      db: admin.firestore(), auth: admin.auth(), handbookUrl: HANDBOOK_URL.value(), provider,
      appUrl: APP_URL.value() || (() => { try { return new URL(HANDBOOK_URL.value()).origin; } catch (_) { return ''; } })(),
      monthlyBudget: Number(SMS_MONTHLY_BUDGET.value()), costPerPart: Number(SMS_COST_PER_PART.value()),
      increment: (n) => admin.firestore.FieldValue.increment(n),
      send: (to, body) => lib.sendViaProvider(provider, creds, to, body),
    });
  });

// Twilio → a client's reply. Public URL (Twilio must reach it); every request must carry a valid
// Twilio signature, which only Twilio (holding the auth token) can make.
exports.receiveSms = onRequest(
  // invoker 'public': Twilio must be able to call it. Every request still needs a valid Twilio signature.
  { region: REGION, secrets: [SMS_API_KEY], maxInstances: 5, invoker: 'public' },
  (req, res) => handleInbound(req, res, { db: admin.firestore(), authToken: SMS_API_KEY.value(), webhookUrl: SMS_WEBHOOK_URL.value(), provider: SMS_PROVIDER.value(),
    teamCreds: (teamId) => twilioCredsFor(admin.firestore(), teamId) })
    .catch((e) => { console.error('receiveSms', e); res.status(500).send('Error'); }));

// Settings → Link Twilio: a System Manager's Account SID + Auth Token, checked with Twilio and kept
// where no browser can read them (see handleLinkRequest).
exports.linkTwilio = onDocumentCreated(
  { document: 'teams/{teamId}/smsLinkRequests/{id}', region: REGION, retry: false },
  (event) => handleLinkRequest(event.data, event.params.teamId, { db: admin.firestore(), auth: admin.auth(), fetch, webhookUrl: webhookBase() }));
