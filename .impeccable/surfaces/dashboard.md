---
slug: dashboard
primaryTarget: index.html
relatedTargets:
  - app.js
  - styles.css
mode: operate
---

# Course workspace redesign

Scope: full interface redesign, including client navigation, overview, courses, payments, forms, calendars, and backups.

## Direction contract

THESIS: Put client work and earned balances in one readable workspace. Replace the compressed spreadsheet-like screen with clear navigation and a focused work area.

OWN-WORLD: The user selected a light workspace, dark forest sidebar, and crisp teal accents. Use self-hosted DM Sans, slate-green ink, white surfaces, restrained borders, and accessible state colors.

STORY: Select a client and semester, review both sessions, update courses, distinguish client payment from money received by Fahad, and record partial receipts without losing the carried balance.

FIRST VIEWPORT: A 248px dark client rail, white workspace bar, large page heading with add/record actions, a two-session timeline, compact summaries, and a substantial course work area. Mobile uses a drawer and readable cards.

FORM: Candidate 5, advisor workspace; seed:6b044634649760fc. The user's pinned palette and sidebar choice govern this code-led Operate build. The signature is the paired semester timeline with explicit date states.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Payment truth
Completed courses accrue the recorded course fee regardless of client-payment status. Each client has an optional default rate; course fees are snapshots. Payments received by Fahad can cover several courses, be partial, or leave credit. Carryover is cumulative per client across semesters. The intermediary is not named in the interface.

## Preserved contracts
Keep official calendar dates, existing course records and unknown years, cumulative CGPA, storage key, and backward-compatible backups. Do not assign example rates to real clients.
