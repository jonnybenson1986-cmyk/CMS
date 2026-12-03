// Worn Gundidj CMS — Housing Pilot: the forms, the consent rules, the schedule, the figures and the
// tracker exports. The screens are in index.html ("HOUSING PILOT").
//
// Source: "Pilot Evaluation Tools – Early Stages, draft for Worn Gundidj" (2 Dec 2026) — Tools 1–5,
// Forms 1–4 — and "Pilot Evaluation Data Tracker – Draft v0.1" (its tabs and dropdown lists).
//
// The Housing Pilot is kept apart from the rest of the CMS: its own collections (hpRenters, hpRecords,
// hpConfig), no case notes, no logged time, nothing counted toward SEWB episodes of care.
//
// Ground rules from the pack, built in here:
//   • Renters never fill anything in — the caseworker records afterwards.
//   • Nothing a renter says is used for the evaluation until consent is recorded; after a change of
//     mind, nothing from then on is used (evaluationRows / consentAt below).
//   • The survey is only used where the renter agreed to it; COPL records only where they agreed.
//   • Anything that leaves the renter's profile uses the renter ID (WG-01…), never a name.
//   • Survey results are only reported for the group, never one renter (MIN_GROUP).
(function (root) {
  'use strict';

  // ---- choices (the tracker's "Dropdown options" sheet) ---------------------------------------
  const C = {
    site: ['Warrnambool', 'Portland', 'Other'],
    channel: ['DFFH letter', 'WG client referral', 'COPL officer', 'Word of mouth', 'Self-referral'],
    firstResponse: ['Not yet contacted', 'No response', 'Interested', 'Not interested'],
    decision: ['Opted in', 'Deferred', 'Declined'],
    evalConsent: ['Yes, all', 'Yes, part', 'Not yet', 'No'],
    action: ['Advice', 'Advocacy with COPL', 'Referral', 'Brokerage', 'None needed'],
    who: ['Renter', 'Caseworker', 'COPL', 'Other service'],
    issue: ['Rent or arrears', 'Repairs', 'Centrelink', 'Household change', 'Family', 'Health', 'Other', 'None'],
    early: ['Yes, before a problem', 'Partly', 'No, already a problem', 'Not an issue contact'],
    type: ['Home visit', 'Phone', 'Text', 'Office', 'Drop-in', 'Joint visit with COPL', 'Other'],
    warm: ['Warm (introduced)', 'Cold (details given)'],
    referredTo: ['SEWB', 'Financial counselling', 'ATAR', 'Family violence', 'AOD', 'Health', 'Legal', 'Other'],
    followed: ['Took up', 'Waiting', "Didn't take up", 'Unknown'],
    consultation: ['C1 (baseline)', 'C3 (end)'],
    tenancy: ['Active', 'Ended', 'Transferred'],
    extract: ['Baseline', 'Quarterly', 'Final'],
    ynl: ['Yes', 'No', 'Later'],
    hearBack: ['In person', 'Phone', 'Letter', 'Not needed'],
    survey: ['Done', 'Declined', 'Later'],
    touchpoint: ['Journey plan 1 (baseline)', 'Journey plan 2 (review)', 'Journey plan 3 (end)'],
    progress: ['Met', 'Part', 'Not yet', 'Changed'],
    enrolment: ['Active', 'Ended'],
  };

  // ---- Tool 2 / Form 3: the 15 Public Housing Renter Survey questions -------------------------
  const SCALES = {
    agree: ['Strongly agree', 'Agree', 'Neither', 'Disagree', 'Strongly disagree'],
    satisfied: ['Very satisfied', 'Satisfied', 'Neither', 'Dissatisfied', 'Very dissatisfied'],
    comfortable: ['Very comfortable', 'Comfortable', 'Neither', 'Uncomfortable', 'Very uncomfortable'],
    health: ['Excellent', 'Very good', 'Good', 'Fair', 'Poor'],
    yesno: ['Yes', 'No'],
  };
  const NOT_ANSWERED = ['Don’t know', 'Prefer not to say', 'Skipped'];
  // code = the column in the tracker's PHRS tab (to confirm with Housing Insights before first use)
  const PHRS = [
    { n: 1, code: 'F3', scale: 'comfortable', q: 'How comfortable would you feel telling your housing officer about your cultural background?' },
    { n: 2, code: 'F4a', scale: 'agree', q: 'My home supports my connection to family' },
    { n: 3, code: 'F4b', scale: 'agree', q: 'My home supports my connection to Country' },
    { n: 4, code: 'F4c', scale: 'agree', q: 'My home supports me taking part in cultural practices or traditions' },
    { n: 5, code: 'G1b', scale: 'satisfied', q: 'How satisfied are you that your views are taken into account by the housing office?' },
    { n: 6, code: 'B3', scale: 'agree', q: 'I know how to give feedback or make a complaint about my home' },
    { n: 7, code: 'B5c', scale: 'agree', q: 'It would be easy for me to ask for a repair' },
    { n: 8, code: 'B5(B)', scale: 'yesno', q: 'In the last 12 months, have you asked for a repair to your home?' },
    { n: 9, code: 'G1a', scale: 'satisfied', q: 'How satisfied are you with the service from the housing office?' },
    { n: 10, code: 'G1c', scale: 'satisfied', q: 'How satisfied are you with how repairs and maintenance are handled?' },
    { n: 11, code: 'B2b', scale: 'agree', q: 'My housing situation is stable and secure' },
    { n: 12, code: 'B0a', scale: 'agree', q: 'I am happy with my home' },
    { n: 13, code: 'C1', scale: 'health', q: 'In general, would you say your health is…' },
    { n: 14, code: 'C2a', scale: 'satisfied', q: 'How satisfied are you with your standard of living?' },
    { n: 15, code: 'F1a', scale: 'agree', q: 'I feel like I belong in my community' },
  ];
  const phrsKey = q => 'q' + q.n;

  // ---- Tool 1 Part 2: the six areas (shown as prompts on the reflection record) ---------------
  const AREAS = [
    { key: 'outcome', label: 'What a good outcome looks like for them', why: 'Their own measure of whether the Pilot worked.', ideas: ['“If this all goes really well, a year from now, what would be different?”', '“What would make you say it was worth doing?”', '“What does a strong, settled life in this home look like for you?”'], lookFor: 'The two or three things that matter most to them, in their words; anything they want help with now; hopes that come out sideways.' },
    { key: 'story', label: 'Their story with housing so far', why: 'A “before” picture of the relationship with the housing office.', ideas: ['“How have things been with the housing office over the years?”', '“Any times that stand out, good or bad?”', '“What would you want to be different about how housing deals with you?”'], lookFor: 'Trust or wariness; feeling respected or not; being heard or brushed off; whether they’d feel OK telling the housing office they’re Aboriginal.' },
    { key: 'raised', label: 'How problems get raised', why: 'The Pilot’s main idea: renters who feel safe raise problems earlier.', ideas: ['“When something goes wrong with the house or the rent, what do you usually do? Who do you tell?”', '“Have there been times you didn’t raise something because it didn’t seem worth it, or didn’t feel safe?”'], lookFor: 'Problems left until urgent; who they trust to tell; things behind rent trouble that aren’t their doing.' },
    { key: 'underneath', label: 'What’s going on underneath', why: 'Shows where support and referrals could make a difference.', ideas: ['Usually better noticed than asked. Let it come up.'], lookFor: 'Health, money and cost of living, family pressures, kinship obligations, Centrelink; services they have, which let them down, what’s missing.' },
    { key: 'home', label: 'Home, family, community, culture and Country', why: 'Wellbeing and connection, beyond the tenancy itself.', ideas: ['Body: “How’s your health going, and does anything about the house affect that?”', 'Mind: “Do you feel settled here, or on edge?”', 'Family: “Does this place work for your family, and whoever needs to be here?”', 'Community: “Do you feel connected to people around here?”', 'Culture: “Does this house make culture easier, or harder?”', 'Country: “Does living here keep you connected to Country, or take you further from it?”'], lookFor: 'How the home works for family and visitors; settled or unsettled; connection to community and Country; pride in the home.' },
    { key: 'nowhoped', label: 'Now and hoped-for (if done)', why: 'A shared marker to come back to, without scores (optional).', ideas: ['For the two or three things that matter most, mark where it feels now and where they’d like it to be. Words instead of a drawing are fine.'], lookFor: 'Whether this suits them at all — for some it will feel like a form, so let it go.' },
    { key: 'copl', label: 'Working with COPL', why: '', ideas: [], lookFor: '' },
    { key: 'else', label: 'Anything else, or surprising', why: '', ideas: [], lookFor: '' },
  ];
  const MUST_HAVES = [
    { key: 'm1', label: 'Pilot explained (what it is, and isn’t)' },
    { key: 'm2', label: 'Their choice made clear' },
    { key: 'm3', label: 'Their decision found out' },
    { key: 'm4', label: 'Evaluation explained' },
    { key: 'm5', label: 'Consent recorded' },
    { key: 'm6', label: 'Housing survey questions offered' },
  ];

  // ---- the forms ------------------------------------------------------------------------------
  // A field: { key, label, type, options, required, help, show(a), min, max }
  // types: section, note, date, text, textarea, select, radio, checks, number, money, check, pair
  const sec = (label, help) => ({ type: 'section', label, help });
  const FORMS = {
    consent: {
      title: 'Consent record', tool: 'Form 1', icon: '✍️', perRenter: true,
      intro: 'Fill in afterwards and keep on the file. If they say no, keep working with them exactly as you would anyway and record only their decision. If they change their mind later, note the date — nothing they’ve shared is used from then on, unless they say it can be.',
      fields: [
        { key: 'date', label: 'Date', type: 'date', required: true },
        { key: 'notes', label: 'Notes from our conversations can be used in the evaluation (no names)', type: 'radio', options: C.ynl, required: true },
        { key: 'survey', label: 'OK to be offered the housing survey questions', type: 'radio', options: C.ynl, required: true },
        { key: 'copl', label: 'Worn Gundidj can use COPL records about rent, repairs and tenancy (no names)', type: 'radio', options: C.ynl, required: true },
        { key: 'caseStudy', label: 'OK to be approached later about being a case study (separate consent then)', type: 'radio', options: C.ynl, required: true },
        { key: 'photos', label: 'OK for photos or stories about the home to be used (separate consent each time)', type: 'radio', options: C.ynl, required: true },
        { key: 'hearBack', label: 'How they’d like to hear back about what we learned', type: 'radio', options: C.hearBack },
        { key: 'support', label: 'Anyone they’d like with them for the longer conversations', type: 'text' },
        { key: 'concerns', label: 'Anything they said about concerns or conditions', type: 'textarea' },
        sec('If they change their mind later'),
        { key: 'withdrawnDate', label: 'Date they changed their mind (nothing they share is used from this date)', type: 'date' },
        { key: 'withdrawnNotes', label: 'What they said', type: 'textarea', show: a => !!a.withdrawnDate },
      ],
    },
    reflection: {
      title: 'Reflection record (contact)', tool: 'Form 2', icon: '💬', perRenter: true,
      intro: 'After a conversation, ideally the same day, jot down what you heard and noticed. Fill in only what came up — blank rows are expected, and a line or two is plenty. Every contact goes here, including quick phone calls.',
      fields: [
        sec('About this contact'),
        { key: 'date', label: 'Date', type: 'date', required: true },
        { key: 'how', label: 'How', type: 'select', options: C.type, required: true },
        { key: 'who', label: 'Who got in touch', type: 'select', options: C.who, required: true },
        { key: 'musts', label: 'Must-haves covered this time', type: 'checks', options: MUST_HAVES.map(m => m.label), keys: MUST_HAVES.map(m => m.key) },
        { key: 'decision', label: 'Their decision', type: 'select', options: ['Joined', 'Still thinking', 'Not joining'], show: a => (a.musts || []).includes('m3') },
        { key: 'surveyOffer', label: 'Survey questions', type: 'radio', options: C.survey, show: a => (a.musts || []).includes('m6') },
        sec('What I heard and noticed', 'Their words where you can. The prompts are just ideas.'),
        ...AREAS.map(ar => ({ key: ar.key, label: ar.label, type: 'pair', area: ar })),
        sec('What happened'),
        { key: 'issues', label: 'Any issue raised', type: 'checks', options: C.issue },
        { key: 'early', label: 'Was it caught early?', type: 'select', options: C.early },
        { key: 'actions', label: 'What I did', type: 'checks', options: C.action },
        { key: 'referralTo', label: 'Referred to', type: 'text', show: a => (a.actions || []).includes('Referral'), help: 'Add a Referral record too, so it’s tracked.' },
        { key: 'brokerage', label: 'Brokerage ($)', type: 'money', show: a => (a.actions || []).includes('Brokerage') },
        { key: 'next', label: 'To pick up next time', type: 'textarea' },
        sec('First proper conversation only'),
        { key: 'first', label: 'This was our first proper conversation — record first impressions', type: 'check' },
        { key: 'imp1', label: 'How are things for them right now, in the home and around it?', type: 'textarea', show: a => !!a.first },
        { key: 'imp2', label: 'How did they seem about the housing office: open, wary, angry, resigned?', type: 'textarea', show: a => !!a.first },
        { key: 'imp3', label: 'What do you think would make the biggest difference for them?', type: 'textarea', show: a => !!a.first },
        { key: 'imp4', label: 'How did the conversation feel, and what helped or got in the way?', type: 'textarea', show: a => !!a.first },
        sec('First picture'),
        { key: 'firstPicture', label: 'I have a first picture: the must-haves are done and I have a sense of most areas (let Eddie know the renter ID and date)', type: 'check' },
      ],
    },
    phrs: {
      title: 'Housing survey questions', tool: 'Form 3', icon: '📋', perRenter: true,
      intro: 'Offer once there’s some trust, not at the doorstep: “Homes Victoria asks all renters a few questions every year. Can I ask you some of the same ones, so we can see if things are better for people in this Pilot?” About 10 minutes. Ask close to the wording, tick the closest answer, and don’t push for a choice — “Don’t know”, “Prefer not to say” and skipping are always fine.',
      fields: [
        { key: 'consultation', label: 'When', type: 'radio', options: C.consultation, required: true },
        { key: 'date', label: 'Date', type: 'date', required: true },
        ...PHRS.map(q => ({ key: phrsKey(q), label: q.n + '. ' + q.q, type: 'radio', options: SCALES[q.scale].concat(NOT_ANSWERED), code: q.code })),
        { key: 'said', label: 'Anything they said about their answers', type: 'textarea' },
      ],
    },
    journey: {
      title: 'Healing journey plan — evaluation page', tool: 'Form 4', icon: '🧭', perRenter: true,
      intro: 'A short add-on page after each of the three journey plan conversations, so the evaluation can track change without altering the practice tool. Journey plan 1 within the first 6 weeks, 2 in months 6–8, 3 in months 9–11.',
      fields: [
        { key: 'touchpoint', label: 'Touchpoint', type: 'radio', options: C.touchpoint, required: true },
        { key: 'date', label: 'Date', type: 'date', required: true },
        sec('Up to three things that matter most (their words)', 'At journey plans 2 and 3: the same three, or note changes.'),
        ...[1, 2, 3].flatMap(i => [
          { key: 't' + i, label: 'Thing ' + i, type: 'text' },
          { key: 't' + i + 'now', label: 'Where it feels like now (journey path marker, or words)', type: 'text', show: a => !!a['t' + i] },
          { key: 't' + i + 'hoped', label: 'Where they’d like it to be', type: 'text', show: a => !!a['t' + i] },
        ]),
        sec('Goals'),
        ...['short', 'medium', 'long'].flatMap(g => [
          { key: 'goal_' + g, label: g[0].toUpperCase() + g.slice(1) + '-term goal', type: 'text' },
          { key: 'goal_' + g + '_progress', label: 'Progress', type: 'radio', options: C.progress, show: a => !!a['goal_' + g] && !/^Journey plan 1/.test(a.touchpoint || '') },
        ]),
        sec('Since last time', 'Journey plans 2 and 3.'),
        { key: 'helped', label: 'What helped (Worn Gundidj, COPL, other services, family, self)', type: 'textarea', show: a => !/^Journey plan 1/.test(a.touchpoint || '') },
        { key: 'inway', label: 'What got in the way', type: 'textarea', show: a => !/^Journey plan 1/.test(a.touchpoint || '') },
        { key: 'ripple', label: 'Anything changed that wasn’t a goal (surprises, ripple effects on family)', type: 'textarea', show: a => !/^Journey plan 1/.test(a.touchpoint || '') },
        { key: 'summary', label: 'Their own summary in one sentence: “Things are…”', type: 'text' },
      ],
    },
    referral: {
      title: 'Referral', tool: 'Tracker: Referrals', icon: '🔗', perRenter: true,
      fields: [
        { key: 'date', label: 'Date', type: 'date', required: true },
        { key: 'to', label: 'Referred to', type: 'select', options: C.referredTo, required: true },
        { key: 'toOther', label: 'Which service', type: 'text', show: a => a.to === 'Other' },
        { key: 'warm', label: 'Warm or cold', type: 'radio', options: C.warm, required: true },
        { key: 'followed', label: 'Followed up?', type: 'select', options: C.followed },
        { key: 'brokerage', label: 'Brokerage ($)', type: 'money' },
        { key: 'notes', label: 'Notes (no names)', type: 'textarea' },
      ],
    },
    admin: {
      title: 'Housing office (COPL) data', tool: 'Tracker: Admin data', icon: '🏢', perRenter: true,
      intro: 'From COPL each quarter, through the separate data request. Only used where the renter agreed Worn Gundidj can use their COPL records.',
      fields: [
        { key: 'extract', label: 'Extract', type: 'radio', options: C.extract, required: true },
        { key: 'date', label: 'Extract date', type: 'date', required: true },
        { key: 'arrears', label: 'Arrears balance ($)', type: 'money' },
        { key: 'arrearsEpisodes', label: 'Arrears episodes in period', type: 'number' },
        { key: 'longestArrears', label: 'Longest arrears episode (days)', type: 'number' },
        { key: 'rentReview', label: 'Last rent review', type: 'date' },
        { key: 'notices', label: 'Notices issued', type: 'number' },
        { key: 'vcat', label: 'VCAT applications', type: 'number' },
        { key: 'repairsReq', label: 'Repairs requested', type: 'number' },
        { key: 'repairsDone', label: 'Repairs completed', type: 'number' },
        { key: 'tenancy', label: 'Tenancy status', type: 'select', options: C.tenancy },
        { key: 'adults', label: 'Adults', type: 'number' },
        { key: 'children', label: 'Children', type: 'number' },
        { key: 'tenancyStart', label: 'Tenancy start', type: 'date' },
      ],
    },
    endref: {
      title: 'End reflection', tool: 'Tool 4b', icon: '🔭', perRenter: true,
      intro: 'Near the end of the Pilot. Look back at your first impressions in the reflection record first. Can be a yarn with Eddie instead of writing.',
      fields: [
        { key: 'date', label: 'Date', type: 'date', required: true },
        { key: 'e1', label: 'Looking back at your first impressions: what’s different now?', type: 'textarea', required: true },
        { key: 'e2', label: 'What changed that the renter might not mention?', type: 'textarea' },
        { key: 'e3', label: 'What do you think made the difference, and what didn’t help?', type: 'textarea' },
        { key: 'e4', label: 'What would need to be in place for this to keep going after the Pilot?', type: 'textarea' },
      ],
    },
    practice: {
      title: 'Practice reflection', tool: 'Tool 4a', icon: '🪞', perRenter: false,
      intro: 'Whole caseload, about 30 minutes with Eddie — fortnightly for months 0–3, then monthly. No renter names.',
      fields: [
        { key: 'date', label: 'Date', type: 'date', required: true },
        { key: 'with', label: 'Who was there', type: 'text' },
        { key: 'p1', label: '1. What’s working well with renters at the moment? An example.', type: 'textarea' },
        { key: 'p2', label: '2. What’s been hard? An example.', type: 'textarea' },
        { key: 'p3', label: '3. Anything you caught early that would usually have become a bigger problem?', type: 'textarea' },
        { key: 'p4', label: '4. How is working with COPL going: information flow, joint visits, response times?', type: 'textarea' },
        { key: 'p5', label: '5. Any gaps in referral pathways or services?', type: 'textarea' },
        { key: 'p6', label: '6. Anything you’ve changed in how you work, and why?', type: 'textarea' },
        { key: 'p7', label: '7. How are you going yourself: caseload, travel, wellbeing?', type: 'textarea' },
      ],
    },
  };
  const KINDS = Object.keys(FORMS);
  const STATUSES = ['draft', 'completed'];

  // ---- small helpers --------------------------------------------------------------------------
  const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && !isNaN(Date.parse(v));
  const ms = d => Date.parse(String(d).slice(0, 10) + 'T00:00:00');
  const live = list => (list || []).filter(r => r && !r._deleted);
  const done = list => live(list).filter(r => r.status === 'completed');
  const forRenter = (records, renterId) => live(records).filter(r => r.renterId === renterId);
  const byDate = (a, b) => String(a.answers && a.answers.date || '').localeCompare(String(b.answers && b.answers.date || '')) || String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  const visible = (f, a) => f.type !== 'section' && f.type !== 'note' && (!f.show || f.show(a || {}));

  // Next renter ID: WG-01, WG-02… (never reuses a number, even after a renter ends).
  function nextRenterId(renters, prefix) {
    prefix = prefix || 'WG-';
    const n = live(renters).map(r => String(r.renterId || '')).filter(id => id.startsWith(prefix)).map(id => parseInt(id.slice(prefix.length), 10)).filter(Number.isFinite);
    const next = (n.length ? Math.max(...n) : 0) + 1;
    return prefix + String(next).padStart(2, '0');
  }

  // Check a form. Drafts may be partial; completing needs every required field (that's showing).
  // → [] when fine, else a list of problems.
  function validate(kind, answers, status) {
    const f = FORMS[kind]; if (!f) return ['Unknown form'];
    const a = answers || {}, out = [];
    f.fields.forEach(fl => {
      if (!visible(fl, a)) return;
      const v = a[fl.key];
      const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
      if (status === 'completed' && fl.required && empty) out.push(fl.label + ' is required');
      if (empty) return;
      if (fl.type === 'date' && !isDate(v)) out.push(fl.label + ': not a valid date');
      if ((fl.type === 'money' || fl.type === 'number') && !(Number.isFinite(Number(v)) && Number(v) >= 0)) out.push(fl.label + ': must be a number, 0 or more');
      if (fl.type === 'number' && Number.isFinite(Number(v)) && !Number.isInteger(Number(v))) out.push(fl.label + ': must be a whole number');
      if ((fl.type === 'select' || fl.type === 'radio') && !fl.options.includes(v)) out.push(fl.label + ': not one of the choices');
    });
    if (kind === 'consent' && a.withdrawnDate && a.date && isDate(a.withdrawnDate) && isDate(a.date) && a.withdrawnDate < a.date) out.push('The change-of-mind date is before the consent date');
    return out;
  }
  // Drop answers for fields that aren't showing (e.g. impressions after unticking "first conversation").
  function tidy(kind, answers) {
    const f = FORMS[kind], a = Object.assign({}, answers || {}), out = {};
    f.fields.forEach(fl => { if (visible(fl, a) && a[fl.key] !== undefined && a[fl.key] !== '') out[fl.key] = a[fl.key]; });
    return out;
  }

  // ---- consent --------------------------------------------------------------------------------
  // The renter's consent as at a date: the latest COMPLETED consent record dated on or before it.
  // A change-of-mind date on that record (on or before the date) means everything is off.
  function consentAt(records, renterId, date) {
    const d = String(date || '9999-12-31').slice(0, 10);
    const c = done(records).filter(r => r.kind === 'consent' && r.renterId === renterId && isDate(r.answers.date) && r.answers.date <= d).sort(byDate).pop();
    const none = { recorded: false, notes: false, survey: false, copl: false, withdrawn: false, record: null };
    if (!c) return none;
    const a = c.answers;
    if (a.withdrawnDate && a.withdrawnDate <= d) return Object.assign(none, { recorded: true, withdrawn: true, record: c });
    return { recorded: true, notes: a.notes === 'Yes', survey: a.survey === 'Yes', copl: a.copl === 'Yes', withdrawn: false, record: c };
  }
  // The tracker's "Evaluation consent" column.
  function evalConsentLabel(records, renterId, date) {
    const c = consentAt(records, renterId, date);
    if (!c.recorded) return 'Not yet';
    if (c.withdrawn) return 'No';
    const a = c.record.answers, keys = ['notes', 'survey', 'copl', 'caseStudy', 'photos'];
    const yes = keys.filter(k => a[k] === 'Yes').length, no = keys.filter(k => a[k] === 'No').length;
    return yes === keys.length ? 'Yes, all' : yes ? 'Yes, part' : no === keys.length ? 'No' : 'Not yet';
  }

  // ---- the must-haves and what's due -------------------------------------------------------------
  function mustHaves(records, renterId) {
    const got = {};
    done(records).filter(r => r.kind === 'reflection' && r.renterId === renterId).forEach(r => (r.answers.musts || []).forEach(k => { if (!got[k]) got[k] = r.answers.date; }));
    if (!got.m5) { const c = done(records).find(r => r.kind === 'consent' && r.renterId === renterId); if (c) got.m5 = c.answers.date; }
    if (!got.m6) { const p = done(records).find(r => r.kind === 'phrs' && r.renterId === renterId); if (p) got.m6 = p.answers.date; }
    return MUST_HAVES.map(m => ({ key: m.key, label: m.label, done: !!got[m.key], date: got[m.key] || '' }));
  }
  const addDays = (d, n) => { const t = new Date(ms(d) + n * 864e5); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };
  const addMonths = (d, n) => { const t = new Date(ms(d)); t.setMonth(t.getMonth() + n); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };
  // What's due for one renter. start = the renter's opt-in (decision) date, or the date approached.
  // pilotStart = the Pilot's start date (journey plans 2 and 3, the end survey and end reflection).
  function due(renter, records, pilotStart, today) {
    const out = [], t = String(today || '').slice(0, 10);
    if (!renter || renter.decision !== 'Opted in') return out;
    const start = isDate(renter.decisionDate) ? renter.decisionDate : isDate(renter.dateApproached) ? renter.dateApproached : null;
    const mine = done(records).filter(r => r.renterId === renter.id);
    const has = (kind, test) => mine.some(r => r.kind === kind && (!test || test(r.answers)));
    const add = (label, from, by, ok) => out.push({ label, from, by, done: ok, state: ok ? 'done' : (by && t > by) ? 'overdue' : (from && t < from) ? 'later' : 'due' });
    const six = start ? addDays(start, 42) : '';
    add('Must-haves done', start, six, mustHaves(records, renter.id).every(m => m.done));
    add('First picture', start, six, has('reflection', a => !!a.firstPicture));
    add('Consent recorded', start, six, has('consent'));
    add('Journey plan 1 (baseline)', start, six, has('journey', a => /^Journey plan 1/.test(a.touchpoint)));
    const cNow = consentAt(records, renter.id, t);
    const surveyDeclined = cNow.recorded && !cNow.survey;          // they said no (or later) to the survey: not counted as missing
    add('Housing survey — early on', start, six, has('phrs', a => /^C1/.test(a.consultation)) || surveyDeclined);
    if (isDate(pilotStart)) {
      add('Journey plan 2 (review)', addMonths(pilotStart, 6), addMonths(pilotStart, 8), has('journey', a => /^Journey plan 2/.test(a.touchpoint)));
      add('Journey plan 3 (end)', addMonths(pilotStart, 9), addMonths(pilotStart, 11), has('journey', a => /^Journey plan 3/.test(a.touchpoint)));
      add('Housing survey — near the end', addMonths(pilotStart, 9), addMonths(pilotStart, 11), has('phrs', a => /^C3/.test(a.consultation)));
      add('End reflection', addMonths(pilotStart, 9), addMonths(pilotStart, 11), has('endref'));
    }
    return out;
  }
  // Practice reflections expected by a date: fortnightly for months 0–3, then monthly.
  function practiceExpected(pilotStart, today) {
    if (!isDate(pilotStart) || !today || today < pilotStart) return 0;
    const m3 = addMonths(pilotStart, 3);
    if (today <= m3) return Math.floor((ms(today) - ms(pilotStart)) / (14 * 864e5)) + 1;
    const first = Math.floor((ms(m3) - ms(pilotStart)) / (14 * 864e5)) + 1;
    let n = 0; for (let d = addMonths(m3, 1); d <= today; d = addMonths(d, 1)) n++;
    return first + n;
  }

  // ---- date ranges --------------------------------------------------------------------------------
  // preset: week | month | quarter | year (financial year) | all | custom → { from, to } (inclusive)
  function range(preset, today, from, to) {
    const t = String(today).slice(0, 10), d = new Date(ms(t)), iso = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
    if (preset === 'week') { const s = new Date(d); s.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return { from: iso(s), to: t, label: 'This week' }; }
    if (preset === 'month') return { from: t.slice(0, 8) + '01', to: t, label: 'This month' };
    if (preset === 'quarter') { const q = Math.floor(d.getMonth() / 3) * 3; return { from: iso(new Date(d.getFullYear(), q, 1)), to: t, label: 'This quarter' }; }
    if (preset === 'year') { const y = d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1; return { from: y + '-07-01', to: t, label: 'This financial year' }; }
    if (preset === 'custom' && isDate(from) && isDate(to)) return { from, to, label: from + ' to ' + to };
    return { from: '0000-01-01', to: '9999-12-31', label: 'All time' };
  }

  // ---- figures ----------------------------------------------------------------------------------
  // filters: { from, to, worker, renterId }. Operational figures (activity) include everyone; the
  // survey summary only uses answers given with survey consent, and hides any group under MIN_GROUP.
  const MIN_GROUP = 5;
  function metrics(renters, records, filters, today, pilotStart) {
    filters = filters || {};
    const from = filters.from || '0000-01-01', to = filters.to || '9999-12-31';
    let R = live(renters);
    if (filters.renterId) R = R.filter(r => r.id === filters.renterId);
    if (filters.worker) R = R.filter(r => r.worker === filters.worker);
    const ids = new Set(R.map(r => r.id));
    const inRange = d => isDate(d) && d >= from && d <= to;
    // practice reflections (whole caseload) follow the worker filter by who wrote them, and drop out when one renter is picked
    const recs = done(records).filter(r => r.renterId ? ids.has(r.renterId) : (!filters.renterId && (!filters.worker || r.createdBy === filters.worker)));
    const appr = R.filter(r => !isDate(r.dateApproached) || inRange(r.dateApproached));
    const count = (list, k) => { const o = {}; list.forEach(x => { const v = typeof k === 'function' ? k(x) : x[k]; [].concat(v || []).forEach(y => { o[y] = (o[y] || 0) + 1; }); }); return o; };
    const contacts = recs.filter(r => r.kind === 'reflection' && r.renterId && inRange(r.answers.date));
    const issueContacts = contacts.filter(r => (r.answers.issues || []).some(i => i !== 'None'));
    const early = issueContacts.filter(r => r.answers.early === 'Yes, before a problem').length;
    const referrals = recs.filter(r => r.kind === 'referral' && inRange(r.answers.date));
    const brokerage = recs.filter(r => (r.kind === 'referral' || r.kind === 'reflection') && inRange(r.answers.date)).reduce((s, r) => s + (Number(r.answers.brokerage) || 0), 0);
    const optedIn = R.filter(r => r.decision === 'Opted in');
    const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
    const rate = test => { const n = optedIn.filter(test).length; return { n, of: optedIn.length, pct: pct(n, optedIn.length) }; };
    const has = (r, kind, t) => done(records).some(x => x.renterId === r.id && x.kind === kind && (!t || t(x.answers)));
    // the survey: group answers per question, early on and near the end, consented only
    const survey = {};
    ['C1', 'C3'].forEach(when => {
      const rows = recs.filter(r => r.kind === 'phrs' && r.renterId && String(r.answers.consultation).startsWith(when) && inRange(r.answers.date) && consentAt(records, r.renterId, r.answers.date).survey);
      const people = new Set(rows.map(r => r.renterId)).size;
      survey[when] = { renters: people, hidden: people < MIN_GROUP, questions: people < MIN_GROUP ? [] : PHRS.map(q => {
        const ans = rows.map(r => r.answers[phrsKey(q)]).filter(v => v && !NOT_ANSWERED.includes(v));
        const top2 = q.scale === 'yesno' ? ans.filter(v => v === 'Yes').length : ans.filter(v => SCALES[q.scale].indexOf(v) <= 1).length;
        return { n: q.n, code: q.code, q: q.q, answered: ans.length, positive: top2, pct: pct(top2, ans.length) };
      }) };
    });
    return {
      renters: R.length,
      recruitment: { approached: appr.length, interested: appr.filter(r => r.firstResponse === 'Interested').length, optedIn: appr.filter(r => r.decision === 'Opted in').length,
        deferred: appr.filter(r => r.decision === 'Deferred').length, declined: appr.filter(r => r.decision === 'Declined').length,
        consented: appr.filter(r => /^Yes/.test(evalConsentLabel(records, r.id))).length,
        bySite: count(appr, 'site'), byChannel: count(appr, 'channel'), declineReasons: appr.filter(r => r.decision === 'Declined' && r.reason).length },
      enrolment: { active: optedIn.filter(r => (r.enrolment || 'Active') === 'Active').length, ended: optedIn.filter(r => r.enrolment === 'Ended').length },
      contacts: { total: contacts.length, renters: new Set(contacts.map(r => r.renterId)).size, byType: count(contacts, r => r.answers.how), byWho: count(contacts, r => r.answers.who),
        renterStarted: contacts.filter(r => r.answers.who === 'Renter').length, issues: count(issueContacts, r => r.answers.issues.filter(i => i !== 'None')),
        issueContacts: issueContacts.length, caughtEarly: early, caughtEarlyPct: pct(early, issueContacts.length), actions: count(contacts, r => r.answers.actions) },
      referrals: { total: referrals.length, warm: referrals.filter(r => /^Warm/.test(r.answers.warm)).length, tookUp: referrals.filter(r => r.answers.followed === 'Took up').length,
        tookUpPct: pct(referrals.filter(r => r.answers.followed === 'Took up').length, referrals.length), byService: count(referrals, r => r.answers.to), brokerage: Math.round(brokerage * 100) / 100 },
      completion: {
        mustHaves: rate(r => mustHaves(records, r.id).every(m => m.done)),
        mustHavesIn6Weeks: rate(r => { const s = isDate(r.decisionDate) ? r.decisionDate : r.dateApproached; const m = mustHaves(records, r.id); return isDate(s) && m.every(x => x.done && x.date <= addDays(s, 42)); }),
        firstPicture: rate(r => has(r, 'reflection', a => !!a.firstPicture)),
        consent: rate(r => has(r, 'consent')),
        surveyEarly: rate(r => has(r, 'phrs', a => /^C1/.test(a.consultation))),
        surveyEnd: rate(r => has(r, 'phrs', a => /^C3/.test(a.consultation))),
        journey1: rate(r => has(r, 'journey', a => /^Journey plan 1/.test(a.touchpoint))),
        journey2: rate(r => has(r, 'journey', a => /^Journey plan 2/.test(a.touchpoint))),
        journey3: rate(r => has(r, 'journey', a => /^Journey plan 3/.test(a.touchpoint))),
        endReflection: rate(r => has(r, 'endref')),
        practice: { n: recs.filter(r => r.kind === 'practice' && inRange(r.answers.date)).length, expected: practiceExpected(pilotStart, today) },
      },
      drafts: live(records).filter(r => r.status === 'draft' && (!r.renterId || ids.has(r.renterId))).length,
      survey,
    };
  }

  // ---- the tracker exports (one CSV per tab, the same columns as the spreadsheet) --------------
  // De-identified: renter ID, never the name. Evaluation rows only where consent allowed them.
  function trackerTab(tab, renters, records, filters) {
    filters = filters || {};
    const from = filters.from || '0000-01-01', to = filters.to || '9999-12-31';
    const inRange = d => isDate(d) && d >= from && d <= to;
    const R = live(renters).filter(r => (!filters.renterId || r.id === filters.renterId) && (!filters.worker || r.worker === filters.worker));
    const rid = new Map(R.map(r => [r.id, r.renterId]));
    const recs = done(records).filter(r => rid.has(r.renterId));
    const sorted = list => list.sort((a, b) => String(a.answers.date).localeCompare(String(b.answers.date)) || String(rid.get(a.renterId)).localeCompare(String(rid.get(b.renterId))));
    if (tab === 'recruitment') {
      return [['Renter ID', 'Site', 'Approach channel', 'First response', 'Opt-in decision', 'Date approached', 'Decision date', 'Evaluation consent', 'Consultation 1 done', 'Reason given (if declined or deferred)']]
        .concat(R.filter(r => !isDate(r.dateApproached) || inRange(r.dateApproached)).sort((a, b) => String(a.renterId).localeCompare(String(b.renterId))).map(r => [
          r.renterId, r.site || '', r.channel || '', r.firstResponse || '', r.decision || '', r.dateApproached || '', r.decisionDate || '', evalConsentLabel(records, r.id),
          done(records).some(x => x.renterId === r.id && x.kind === 'reflection' && x.answers.firstPicture) ? 'Yes' : 'No', /^(Declined|Deferred)$/.test(r.decision || '') ? (r.reason || '') : '']));
    }
    if (tab === 'contacts') {
      return [['Date', 'Renter ID', 'Who started it', 'Caught early?', 'Type', 'Main issue', 'Action', 'Notes (no names)']]
        .concat(sorted(recs.filter(r => r.kind === 'reflection' && inRange(r.answers.date) && consentAt(records, r.renterId, r.answers.date).notes)).map(r => {
          const a = r.answers, iss = (a.issues || []).filter(i => i !== 'None');
          return [a.date, rid.get(r.renterId), a.who === 'Caseworker' ? 'Caseworker' : a.who || '', a.early || '', a.how || '', iss[0] || ((a.issues || []).includes('None') ? 'None' : ''), (a.actions || []).join('; '), a.next || ''];
        }));
    }
    if (tab === 'referrals') {
      return [['Date', 'Renter ID', 'Referred to', 'Warm or cold', 'Followed up?', 'Brokerage ($)', 'Notes (no names)']]
        .concat(sorted(recs.filter(r => r.kind === 'referral' && inRange(r.answers.date) && consentAt(records, r.renterId, r.answers.date).notes)).map(r => {
          const a = r.answers; return [a.date, rid.get(r.renterId), a.to === 'Other' && a.toOther ? 'Other: ' + a.toOther : a.to || '', a.warm || '', a.followed || '', a.brokerage === undefined ? '' : String(a.brokerage), a.notes || ''];
        }));
    }
    if (tab === 'phrs') {
      const code = v => v === 'Don’t know' ? 'DK' : v === 'Prefer not to say' ? 'PNS' : v === 'Skipped' ? '' : (v || '');
      return [['Renter ID', 'Consultation', 'Date'].concat(PHRS.map(q => q.code), ["Renter's words / notes"])]
        .concat(sorted(recs.filter(r => r.kind === 'phrs' && inRange(r.answers.date) && consentAt(records, r.renterId, r.answers.date).survey)).map(r => {
          const a = r.answers; return [rid.get(r.renterId), a.consultation || '', a.date].concat(PHRS.map(q => code(a[phrsKey(q)])), [a.said || '']);
        }));
    }
    if (tab === 'admin') {
      return [['Renter ID', 'Extract', 'Extract date', 'Arrears balance ($)', 'Arrears episodes in period', 'Longest arrears episode (days)', 'Last rent review', 'Notices issued', 'VCAT applications', 'Repairs requested', 'Repairs completed', 'Tenancy status', 'Adults', 'Children', 'Tenancy start']]
        .concat(sorted(recs.filter(r => r.kind === 'admin' && inRange(r.answers.date) && consentAt(records, r.renterId, r.answers.date).copl)).map(r => {
          const a = r.answers, s = v => v === undefined || v === null ? '' : String(v);
          return [rid.get(r.renterId), a.extract || '', a.date, s(a.arrears), s(a.arrearsEpisodes), s(a.longestArrears), s(a.rentReview), s(a.notices), s(a.vcat), s(a.repairsReq), s(a.repairsDone), s(a.tenancy), s(a.adults), s(a.children), s(a.tenancyStart)];
        }));
    }
    return [];
  }
  const TABS = { recruitment: 'Recruitment', contacts: 'Contacts', referrals: 'Referrals', phrs: 'PHRS', admin: 'Admin data' };
  // CSV text, Excel-friendly; cells that look like formulas are made safe.
  function toCSV(rows) {
    const cell = v => { let x = (v === undefined || v === null ? '' : v).toString(); if (/^[=+\-@\t\r]/.test(x)) x = "'" + x; return '"' + x.replace(/"/g, '""') + '"'; };
    return '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n');
  }

  root.WG_HP = { C, SCALES, NOT_ANSWERED, PHRS, AREAS, MUST_HAVES, FORMS, KINDS, STATUSES, MIN_GROUP, TABS,
    isDate, live, done, forRenter, byDate, visible, nextRenterId, validate, tidy, consentAt, evalConsentLabel, mustHaves, due, practiceExpected,
    addDays, addMonths, range, metrics, trackerTab, toCSV };
})(typeof window !== 'undefined' ? window : globalThis);
