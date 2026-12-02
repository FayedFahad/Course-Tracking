# Course Tracker

A light workspace with a forest sidebar, teal actions, and self-hosted DM Sans. Tracks clients, courses, semesters, grades, and cumulative payments using plain HTML, CSS, and JavaScript.

## Run locally

Requires Node.js 20 or newer.

```sh
npm run dev
```

Open [localhost:5173](http://localhost:5173).

## Deploy to Vercel

Import this repository. The included vercel.json runs `npm run build` and serves `dist`. No environment variables or API keys are needed. The build copies public website files and assets only.

## Clients and courses

Use **Add a client** to set a name, color, and optional default rate per course. Edit clients using their sidebar pencil. New courses use the default rate and store an independent course fee. A changed rate preserves known course fees; the client form can explicitly fill missing fees. Completing a course with no fee captures the current client rate when available.

Table, card, and grouped layouts support search, filters, bulk status/year changes, and course editing. The original 36 courses remain intact: 12 each for ARMOND, STEVE, and MAC; none for THEO. Their unknown years, fees, grades, and other blank fields stay unknown. Use **All courses** or **Needs a year** to assign years.

## Semesters

The dashboard automatically selects the current semester using the Asia/Dhaka date and shows both sessions. Switch to a named semester or All semesters. Course membership requires a matching year and session. Course summaries follow the selection; sidebar counts, CGPA, and account balances remain cumulative.

| Semester | Session 1 | Session 2 |
| --- | --- | --- |
| Fall 2026 | Aug 31 – Oct 23 | Oct 26 – Dec 18 |
| Spring 2027 | Jan 11 – Mar 5 | Mar 8 – Apr 30 |
| Summer 2027 | May 10 – Jul 2 | Jul 6 – Aug 27 |

Dates come from the supplied UMPI YourPace calendar. Start means Courses Begin; end means Last Day to Submit Finals. Use the calendar button to edit dates or add future semesters. Dates are not extrapolated. Degree courses carry 3 credits.

## Payments

**Client payment** tracks whether the client has paid. **Paid to Fahad** is calculated from recorded receipts. Completed courses accrue their stored fees regardless of client-payment status.

Use **Record payment** for money received by Fahad. Receipts support partial amounts, dates, notes, editing, and removal. Three completed courses at $120 earn $360; a $300 receipt leaves $60 carried forward. Another completed $120 course raises the balance to $180. Overpayment stays credit for that client. One client's credit never offsets another client's debt.

Completed courses with unknown fees are flagged and excluded from earned totals until priced. Receipts can prioritize a course, with remaining money allocated across that client's completed courses. Deleting a course retains its receipts with the client.

## Data and backups

Records save in this browser, on this website. There is no login, server database, or device synchronization. Export a backup to move between localhost, Vercel, browsers, or devices.

Schema version 3 includes clients, rates, course fee snapshots, calendars, and receipts. Import replaces the local dataset after confirmation. Versions 1 and 2 remain supported: migration creates receipts only for legacy Paid to Fahad records with known positive amounts. Unknown receipt dates remain **Date not recorded**.

The seed names and courses are included in static source. DM Sans is served locally under the SIL Open Font License in assets/fonts/OFL.txt.

## Checks

```sh
npm run check
npm test
npm run build
```

Domain checks cover seeds, clients, rates, CGPA, calendars, year/session filters, fee snapshots, partial receipts, advances, separate client credit, cent arithmetic, validation, and legacy migration.

## Source

- index.html and styles.css: workspace, responsive layouts, forms, and dialogs.
- app.js: client/course workflows, local storage, semester selection, and receipts.
- model.js: validation, calendar, calculations, and payment allocation.
- server.mjs and build.mjs: local server and static build.
- vercel.json: deployment configuration.
- assets/fonts: self-hosted DM Sans and license.
