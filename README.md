# Course Ledger

Course Ledger tracks UMPI YourPace clients, courses, grades, and payments across devices. The production website uses Supabase Auth and a private Postgres workspace. The same account opens the same records on a computer or phone.

## Using the tracker

- **Dashboard** shows the current session, the next scheduled session, their course records, upcoming deadlines, and all-time progress. Dates use Asia/Dhaka. Gaps between sessions are shown explicitly.
- **Clients** lists current and archived profiles. Open a name to see all semesters, including records without a term. Add and edit client details here. Archive keeps the client’s record history. Deleting a client removes their course records after confirmation.
- **Courses → Course history** groups all attempts by course code, across clients and semesters. Expand a code to see each client, term, grade, and status. Choose **Completed more than once** to see repeated completions.
- **Individual records** supports adding, editing, and deleting attempts, including multiple attempts at the same course. The table, cards, grouped layout, filters, grade scale, payments, bulk actions, and backups are available here. Course details include a dated log of status changes made in the tracker.
- **Calendar** includes the 18 sessions in the three supplied academic calendars, from fall 2024 through summer 2027. The first calendar uses the last day of classes. Later calendars use the final-submission deadline. **Manage dates** supports editing and adding semesters.

A course assigned to a semester with an unknown session appears under that semester and **All semesters**. Completion totals count records marked **Completed**. Importing the supplied Word tables marks rows with a final grade as completed. A+ is retained as written. The grade scale provided for this tracker gives no numeric value for A+, so those rows are excluded from CGPA. The five mapped grades carry the original values for three-credit courses. Unknown grades and payments stay blank.

## Account and backups

Open the [tracker](https://course-tracking-lemon.vercel.app). For the first visit, create an account with the email assigned to the workspace, confirm the email, and sign in. Each browser remembers its session. Database access rules restrict the workspace to its verified owner.

Cloud saves use a revision number. If another device has already saved, the tracker lets you export the edits from this tab and load the latest cloud copy. Keep dated copies using **Export backup**. **Import records** can restore a full backup or merge a private records package. Restoring a full backup asks for confirmation. Older browser records can be merged after sign-in in their original browser and web address.

## Run and deploy

Use Node.js 22 or later.

```sh
npm ci
npm run dev
npm run check
npm test
npm run build
```

Open [localhost:5173](http://localhost:5173). The development server listens on loopback. Its device-only preview can read the private import at `.private/course-ledger-records.json`. Use **Connect account** to open the synced workspace. The production build contains only the frontend and its fonts.

Vercel builds `dist` using `npm run build`. The production project is `course-tracking`. The public Supabase URL and publishable browser key are in `cloud-config.js`. Database setup is in `supabase/migrations/`. The database stores each owner’s clients, attempts, and calendar in one revisioned snapshot. Private imports are released for a matching email after Auth confirmation. The local `.private/` and `imports/` directories are excluded from Git and Vercel uploads.

For a new deployment, set the Supabase Auth Site URL to the production origin for confirmation and password-reset links. [Supabase redirect settings](https://supabase.com/docs/guides/auth/redirect-urls)
