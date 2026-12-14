# Stag Hunt Architecture (the framework)

The short version of the design (draft 1.5, November 28, 2026). Read it before any design change.

## The idea
Many hunts on one network. A hunt is a group that shares deals (a Junto; a fund or angel group is a hunt too).
Hunts choose what to share with each other. The root principle is agency: Stag Hunt informs choices and never makes them.
Every feature must trace to a first principle in section 2 of the artifact. One that traces to none gets cut.

## Invariants (true in every hunt, at every size)
- I1 A member sees others' calls on a deal only after making their own.
- I2 A call is immutable once made.
- I3 Every deal has one person who vouches for the founders and handles intros.
- I4 Stag Hunt never holds, pools or moves money. Investors invest directly.
- I5 (changed Dec 3, 2026, Jonathan) Joining, sharing deals and making calls are free. Stag Hunt may sell optional
  products, such as data. Paying never changes what deals anyone sees or how calls count.
- I6 A deal is visible only to hunts it was shared with. Terms never leave them.
- I7 Only the person can share their own record or checks.
- I8 Stag Hunt suggests, never decides. Every choice can be declined, or undone where undoing breaks no lock.
- I9 No deal is ever shown publicly or advertised. Only signed-in members see deals.
  (Dec 7 to Dec 9, 2026) /picks and the Stag Hunt Weekly email showed public startups found in public sources, never
  deals members shared. Both are retired; the old address goes to Stag Hunt Data on Pricing.
- I15 Anyone can make an account. Nobody approves, nominates or invites people onto the network; admins can only remove.
- I16 A person sees deals only once cleared: a written statement that they're accredited and will keep deals confidential,
  and, for accounts made after sign-up opened, 30 days since that statement. Whoever brought a deal always sees it.
- I10 A founder decides who sees their deal. It leaves its home hunt only with the founder's yes.
- I11 Every number drawn from a record is stored and shown with its sample size n.
- I12 Nobody can change a locked call or confirmed outcome without it showing, the operator included.
- I13 Every person can download their own record at any time, in a form anyone can check.
- I14 The code is public, so anyone can check that these rules run as written.

Trust (added Nov 28; the core principle: no lying, cheating, stealing or deceiving on Stag Hunt)
- I17 A deal is sealed the moment it is shared: its company, website, round, terms and smallest check, who shared it,
  the server's time and the sharer's statement. Nobody sets the time. A later change to a sealed fact is allowed,
  to fix a mistake, but it is kept for good and shown on the deal.
- I18 Members share only deals they invest in themselves, and say so in writing each time they share.
- I19 Stag Hunt never gives out anyone's email address without that person's yes. Contact between members is double
  opt-in: the sharer sees a name and a note, and only an accept gives each the other's address.
- I20 A member's track record is for signed-in members only: never on a public page, in a public API, or anywhere a
  search engine can read it. Group-wide counts with no names are not a record.

## Access (section 7.1), one function decides every read
- cleared: an accredited statement, plus 30 days for accounts made after sign-up opened (I16). Admins are cleared.
- can_see: the person brought it, or they are cleared and the check fits, and the person is in the home hunt or a hunt it was shared with, and it is released to them.
- can_call: can_see, the deal is in review, and the person did not bring it.
- can_see_calls: can_see, and the person has made their own call or brought the deal.
- share to another hunt: needs the founder's yes (I10).
- share a deal: the investing statement (I18), then the seal (I17). A deal shared without both does not exist.
- contact the sharer: can_see, not the sharer, and neither has blocked the other. The sharer answers once (I19).
- blocked: a person never sees deals, calls, updates or notes from someone they blocked, in the app or in email.
  It hides things for them only; counts stay true and nobody else's view changes (I8).
The app, the API and the emails must all use the same rule.

## Build plan (each phase ships alone; the site keeps working between phases)
- 0 Live: one network, open sign-up, blind locked calls, check-size tiers, records (their share links were switched off Nov 28, I20), API keys, outcome confirmation, digest, hunts.
- 1 Proof: chained calls and outcomes, nightly fingerprint, record download (I12, I13). Built Nov 18.
- 2 Sharing: hunt settings (sharing, listing, joining), shares with the founder's yes, new access rules.
- 3 Sign-up: open sign-up and the investor statement built Nov 19. Still to do: suggested hunts.
- 4 Matching: founder needs, readable match score. Matching orders deals, it never hides them.
- 5 Learning: signals with sample size n, proxies, logged suggestions, one in ten picked at random.
- Trust, step one (Nov 28): sealed deals, the investing statement, double opt-in contact, no public records (I17 to I20). Built.
- Trust, step two (later): outcomes as dated events with a public source (a next round, an exit, a shutdown), confirmed
  by a member who did not share the deal, open to dispute, and chained on the ledger. Then a reputation line built from
  every deal a member shared, losers and "too early" included, shown with n (I11) and never as a count of deals posted.
  Waits for real outcomes and the lawyer.
- 6 Listing: public hunt pages. Existing groups and funds join.
Timing in the artifact: design by end of 2026, build after the holidays.

## Waiting on the lawyer (do not build past these)
Accreditation self-statement, whether sharing a deal counts as advertising a round, public hunt records,
pledges and syndicates, the Invest button (a company's own invest link on a deal), non-accredited members, and whether open sign-up with the statement and 30-day wait (I16) keeps rounds out of general solicitation under Rule 506(b).
Also: whether showing members how another member's shared deals performed (Trust, step two) raises adviser or advertising rules.

## Where the live site stands against it (Nov 20)
- Done: I1, I2, I3, I4, I5, I7, I9, outcome confirmation, records that follow the person.
- Done Nov 17: can_call. Nobody calls the deal they brought, and calls close when a deal leaves review.
- Hunts built Nov 17 (migration 0026): hunts, memberships, invites, a home hunt on every deal.
- Proof built Nov 18 (migration 0027): the ledger. Every call and outcome is chained by hash, triggers make it
  append only, a nightly job seals the day's fingerprint (public at /api/ledger/fingerprints, and in the weekly
  digest), members download their record at /api/me/ledger, and scripts/verify-record.mjs checks it.
  Not yet: committing fingerprints to this repository nightly (needs a GitHub token).
- Open sign-up built Nov 19 (I15): the first sign-in by email code, link or Google creates the account and puts it in
  the first hunt. Nominations, join requests and admin-added members are gone. A removed person stays out.
  Members see each other's names, not email addresses; admins still see emails.
  Nobody is approved by hand: the nightly job (letInWaiting) lets in anyone still waiting from before sign-up
  opened and emails them that they're in; signing up on their own closes the old request, so nobody hears twice.
- Joining is one sheet (showStatement in public/app.js): 1 name and optional check size (/api/me/basics),
  2 the investor statement, whose last promise is the house rules, Terms and Privacy Policy (it sets
  terms_accepted_at; wording version 2026-11-19b), 3 what happens next. Earlier members see only step 2.
- Not built: hunt settings, shares, signals, suggestions, matching, the outcome history table, knows_founders.
- Known gap: pledges still exist; the lawyer question on them is open.
- Investor statement built Nov 19 (migration 0028, I16): investor_statements is append only and keeps the exact wording
  each person agreed to. fits and fitsSql in src/index.js apply it to every deal list, page, email, application and export.
- Sharing, part one, built Nov 21 (not live until deployed): a deal is seen only in its home hunt (I6). One rule
  (inHunt and inHuntSql in src/index.js) decides the app, the API, the export, the new-deal email, the live
  notice and the Monday digest. A deal outside your hunts answers "not found", by direct link too.
  Admins follow the same rule and their own check size. The one exception: an admin can open a deal that carries
  a report, because the Terms promise a look within 24 hours. The monthly backup holds only the admin's own hunts.
  Roles (Nov 28): one admin and members, nothing else. Roles are not changed from the app. The App Review
  sample accounts are read-only and see only their sample hunt.
- Sharing, part two, built Nov 21 and switched off: a deal's bringer can share it to another hunt they are in,
  stating the founder's yes (I10; migration 0030, deal_shares; /api/deals/<id>/share and /unshare). It stays off
  until SHARING is set to "on" in wrangler.jsonc, which waits for the lawyer. With it off the table is never read,
  so the code is safe to deploy before the migration runs. No screen for it yet.
- Not built from Phase 2: hunt settings (sharing, listing, joining).
- Report and block built Nov 20 (migration 0029): reports (who reported what, and why; every admin is emailed and
  the Terms promise a look within 24 hours) and blocks (one row per person blocked). Deal emails and the Monday
  digest skip deals from people the reader blocked, the same as the app.
- Retired tables, kept only as history and never read: cohorts, nominations, objections. join_requests is read only
  by the nightly job, to close old requests.
  - Dec 13, 2026: a read-only count found no open join requests, so that nightly read can go in a later cleanup.
- The live site has no deals or calls yet, so the ledger is empty and no fingerprint has been sealed. The first
  one is sealed the night after the first call.
- Trust, step one, live Nov 28 (migration 0033, src/trust.js with tests):
  - deal_seals: one append-only row per deal, written when it is shared. Its hash rides on the sharer's own call in the
    ledger, so a seal is chained like every call (I12, I17). It has no link to deals, so a removed deal leaves its seal.
  - deals.investing_at: when the sharer made the investing statement (wording in INVESTING, src/trust.js). Sharing is
    refused without it (I18). Deals shared before Nov 28 have neither a seal nor a statement; none were added after the fact.
  - deal_edits: append only. Every later change to a sealed fact, with before, after, who and when, shown on the deal.
  - intros: note, status (waiting, accepted, declined; 'emailed' for requests from before) and answered_at. The request
    email carries no address; accept emails each the other's; decline tells the requester and shares nothing (I19).
    Requests are capped at 20 a day per member.
  - The public track-record link (/track, /api/track) answers not found, and new links can't be made (I20). Members can
    still download their own record (I13).
  - Dec 13, 2026: /track now redirects to /app#/history (Your record, sign-in needed), and /api/track is gone (Jonathan approved).
  - Not built yet: Trust, step two. Known gap against the principle: the Invest button and pledges, waiting on the lawyer.
