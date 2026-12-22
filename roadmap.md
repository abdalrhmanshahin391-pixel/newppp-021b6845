# Roadmap

- [x] Paddle declined uzywa.com (Dec 17 2026); Paddle removed from the site (Dec 19 2026).
- [ ] Dodo Payments in test mode: hosted checkout, plan changes, Emith top-ups, verified webhook, billing in Settings. Owner adds the Dodo secrets, sends the plans to Dodo, registers the webhook and tests a purchase; going live waits on the owner.

- [x] Apply uploaded Uzywa plan prices, shared daily voice budgets, monthly request quotas and private usage storage
- [x] Verify Uzywa plan values and access grants against the connected database (10 checks passed; 5 billing/voice regressions passed)

- [x] Apply approved idle savings: public startup snapshot, safe announcement reads, activity-only presence and sign-in-only device checks
- [x] Verify 51 focused regressions and public preview startup/focus: zero database calls, no runtime errors
- [ ] Authenticated idle/login verification — blocked: test-account permission declined and no matching requester account
- [ ] Production idle savings measurement — blocked: changes must be published first, then comparable usage records collected; full Chromium/WebKit CI not run locally

- [x] Restrict checkout to debit/credit cards and hide optional business tax-ID controls
- [x] Refine checkout and home typography/content
- [x] Diagnose and fix blank-page reliability and first-load performance
- [x] Add safe manual plan grants with expiry, audit history, revocation, and paid-plan fallback
- [ ] Verify payments, access limits, metadata, and desktop/mobile behavior

- [x] Recover the three saved homepage pictures and replace stale fallbacks
- [x] Verify restored homepage images on fresh visits and reloads (all images loaded; no browser errors)
- [ ] Authenticated homepage verification — blocked: no matching managed account/session; public artwork verified without login

- [x] Apply uploaded Emith top-ups and call-board request accounting (Cloud-compatible plain account UUIDs and tool-managed transactions)
- [x] Verify live plan limits, pack values and private access; 292 isolated PostgreSQL checks and 43 related regressions passed
- [x] Apply and verify variable-quantity Emith top-ups (1–20 pack steps per payment); 302 isolated database checks and 7 pricing/unit tests passed
- [x] Permanently clear English and German lesson content and guides, reset taught cursors, and verify zero remaining rows; books, path stops and stored files preserved
- [x] Apply german-a1-all-in-one.sql: path levels, book «Deutsch A1 – Uzywa» with 81 published study lessons, 17 unit headings, 29 words stops; verified live counts. Word audio still to be made per stop; word-audio storage still private

- [x] Apply the four German level files separately (A1 unit 18 + A2, B1, B2, C1): 396 published study lessons across five books (86/70/80/80/80), 80 unit headings, 154 words stops; verified live counts. Word audio still to be made per stop; word-audio storage still private

- [x] Apply uploaded news inbox and German medical books scripts: two published welcome messages, private picture bucket and 37 published German medical books verified; 17 focused tests and isolated inbox permissions passed; library search verified. Authenticated inbox and reader checks remain unrun because no requester session is available.
