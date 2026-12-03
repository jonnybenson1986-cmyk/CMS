# Browser tests

End-to-end checks of the CMS in a real Chromium, against `fakecloud.js` — a
stand-in for Firebase that holds only made-up data (no real client data, no
network). The site is served from `site/`.

```bash
node tests/browser/smoke.cjs            # every page and client-file section opens
node tests/browser/regression.cjs       # counting rules, Log Session, second worker
node tests/browser/familyviolence.cjs   # Family Violence session type → SEWB
node tests/browser/datahealth.cjs       # Data Health score, scorecard, document types
node tests/browser/email.cjs            # Email page: inbox, read, reply, send (Microsoft Graph is stubbed)
node tests/browser/privacy.cjs          # privacy: sign-out clean-up, audit trail, voice notice, retention, notices
node tests/browser/vprintake.cjs        # VPR screening at intake, automatic add, alerts to managers and supervisors
node tests/browser/forms.cjs            # the client's forms on a phone: signing, consent form, intake signature
node tests/browser/consent.cjs          # consent forms in the CMS: send, check and file, print, intake signature
node tests/browser/vpr.cjs              # Vulnerable Persons Register: screening, auto add/remove, Admin page
node tests/browser/msalpopup.cjs         # Microsoft sign-in windows open straight from a click (a stand-in pop-up blocker)
node tests/browser/coi.cjs              # conflict of interest: declaring on a file, the register, how it is managed, who sees it
node tests/browser/fullscreen.cjs       # client profile and Log Session: Full screen / Normal size, remembered per window
node tests/browser/reports.cjs          # reports: the Key Worker rule (current key worker only; workers see their own clients)
node tests/browser/texts.cjs           # two-way texts (Twilio): the Texts section, sending, replies, STOP, alerts, unmatched texts
node tests/browser/teamlogo.cjs        # the Spare team shows no Worn Gundidj logo (sidebar, sign-in, print, client pages)
node tests/browser/removeworker.cjs    # Settings → Remove a worker's name: worker list, joint sessions, assigned files, time (if ticked)
node tests/browser/mensgroup-eoc.cjs   # Men's Group sessions count toward SEWB episodes of care (retrospective)
node tests/browser/kpitotal.cjs        # Annual KPI: total of completed episodes including partial (Reports, funding report, Dashboard)
node tests/browser/eocall.cjs          # every program counts toward SEWB episodes of care, from 1 July 2026; KPI is SEWB alone
node tests/browser/textdocs.cjs        # documents by text: intake form from the Texts tab, 15 min logged per text, reply-YES receipt
node tests/browser/broadcast.cjs       # Settings → Text all clients: who gets it, {name}, attached file link, rounds, no time logged
node tests/browser/addresslist.cjs     # Settings → Client names & addresses: filters, view, print, CSV, audit
node tests/browser/housingpilot.cjs    # Housing Pilot: renters, profile, every form (draft → completed), consent, reports, CSVs, kept apart
node tests/browser/cmsemail.cjs        # handbook / intake / consent / feedback emails sent from the CMS with the time logged
node tests/browser/twiliolink.cjs      # Settings → Link Twilio: the login goes once to the text service, never shown or kept
node tests/browser/coreplus.cjs        # CorePlus import: month- or day-first dates (worked out per file), time, case notes, SEWB episodes
node tests/browser/mensgroup.cjs        # Men's Group page: session notes from the Session Log, filters, links both ways
node tests/browser/teams.cjs            # teams: each team kept apart, switching, the owner's Teams card, the lock
node --test tests/unit/data-health.test.js   # the scoring engine on its own (no browser)
node --test tests/unit/vpr.test.js           # the VPR rules on their own (no browser)
node --test tests/unit/teams.test.js         # team ids, device storage per team, the team inside a form link
```

Needs Playwright (`npm i -g playwright` or a local install) and its Chromium
(set `CHROME_PATH` to use another one). Each file prints PASS/FAIL lines and a
`RESULT: n/m passed` summary.

`fixtures-old-completeness.js` is the previous hard-coded "items missing" check,
kept only so `datahealth.cjs` can prove the schema-driven version gives the same
answers.
