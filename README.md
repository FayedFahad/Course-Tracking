# Course Status & Payments

A responsive client, course, grade, and payment dashboard based on your supplied screenshots. Built with plain HTML, CSS, and JavaScript, with no external packages or API keys.

## Run locally

```sh
npm run dev
```

Open [localhost:5173](http://localhost:5173). Node.js 20 or newer is required.

## Deploy to Vercel

Import this repository into Vercel. The included `vercel.json` sets the framework to Other, runs `npm run build`, and deploys `dist`. No environment variables are required. See [Vercel project configuration](https://vercel.com/docs/project-configuration) for the configuration reference.

```sh
npm run build
```

Only the five public website files are copied to `dist`; documentation, tests, and local tooling are excluded.

## Clients and courses

Use **Add Client** to create a client, then add courses from that client's tab. Course details can be edited directly in the table or through the edit form. Table, card, and grouped views are available, along with search, filtering, bulk status updates, and deletion.

Client setup includes Bachelor’s or Master’s degree level, any combination of terms (Fall-1, Fall-2, Spring-1, Spring-2, Summer-1, Summer-2), a default year, and rate per course. Select multiple terms with the checkboxes when adding or editing a client. Each course still has one term: new courses prefer the selected semester’s session when it is among the client’s terms, otherwise the first selected term in calendar-year order. Their rates can be overridden in the course form or directly in the course list. Editing a client’s settings applies to future courses and keeps existing courses intact. Older single-term client profiles migrate automatically.

Select a client’s tab to see their settings and the **Edit Client** and **Delete Client** actions. Renaming a client updates their course ownership. Deleting a client also removes their courses after a confirmation showing the count; **Undo** is available in the notification for 12 seconds. Deleting the final client leaves an empty tracker ready for a new client.

The tracker starts with 36 reference courses and Renee’s 18 courses. When an existing browser first loads this release, it adds Renee’s list to her profile and fills in missing details on matching courses. Click a course code to see the course name and instructor in **Course Details**.

The supplied records have no year and appear under **All semesters** until you assign a year and session.

## Semester dashboard

The dashboard remembers the selected client and semester in this browser. On a first visit, it opens **Current** when that view has courses and **All semesters** when saved courses are outside the current semester. **Current** uses the Asia/Dhaka date. Choose a named semester to view its courses and both sessions, or **All semesters** to include records with unknown years.

Totals, completion, progress, payments, client counts, and course results follow the selected semester. Client CGPA remains cumulative across all graded degree courses. Each course is 3 credits; the five-grade scale matches your reference.

The supplied **2026–2027 UMPI YourPace Academic Calendar** provides these dates:

| Semester | Session 1 | Session 2 |
| --- | --- | --- |
| Fall 2026 | Aug 31 – Oct 23, 2026 | Oct 26 – Dec 18, 2026 |
| Spring 2027 | Jan 11 – Mar 5, 2027 | Mar 8 – Apr 30, 2027 |
| Summer 2027 | May 10 – Jul 2, 2027 | Jul 6 – Aug 27, 2027 |

Start dates are **Courses Begin**; end dates are **Last Day to Submit Finals**. Use **Semester dates** to add future calendars or edit dates. During a gap between semesters, choose a semester manually. Dates after Summer 2027 must be added rather than extrapolated.

## Data and backups

Changes are saved in localStorage in the current browser on the current website. There is no server database, login, or device synchronization.

Export a JSON backup before clearing browser data, and to move records from localhost to your Vercel URL or another device. **Import JSON** replaces the records, clients, and calendar when you select a full backup and confirm. Older version 1 backups are supported. A course-list JSON file adds courses to its client and fills in missing course details.

Unknown amounts stay blank. Payment totals sum entered amounts. Fully settled totals include Paid and Paid in advance. Partial payments retain their label but are excluded from the fully settled total because this version does not record a separate partial amount.

The initial client and course list is included in the static site source and is visible to visitors who can access the deployed website.

## Checks

```sh
npm run check
npm test
npm run build
```

Domain checks cover seed records, client settings and deletion, course rate overrides, backup round trips, CGPA rounding, payment calculations, year filters, calendar boundaries, invalid dates, overlapping semesters, and switching between official semesters.

## Source

- `index.html` — layout, forms, and dialogs
- `styles.css` — reference styling and responsive layouts
- `app.js` — interface, local saving, clients, and semester selection
- `model.js` — reference records, official calendar, calculations, and validation
- `server.mjs` — local development server
- `build.mjs` — static production build
- `vercel.json` — deployment settings and response headers
