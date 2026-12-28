# Course Ledger interface

The workspace defaults to a light day canvas (`#f4f5f8`) with white cards, indigo accents, and semantic green/amber status pills, paired with a persistent dark night mode (`#0f1219`).

## Layout

A sticky top navigation bar holds the brand, four primary destinations (**Dashboard**, **Clients**, **Courses**, **Calendar**), a sync status indicator, a direct Day/Night mode toggle, and the workspace menu (account, export, import).

**Dashboard** combines the client tabs, view switcher (table, cards, client-grouped), four summary cards (Degree courses, Completed, In progress, Payments settled), inline filter bar, and editable course table in one view scoped by semester and client.

**Clients** lists active and archived client profiles. **Courses** shows all-time completion totals and expandable course-code history. **Calendar** organizes UMPI YourPace sessions and deadlines by academic year.

## Typography and color

Space Grotesk is used for page titles, card figures, and section headings. Public Sans is used for navigation, tables, dates, and form controls. Both fonts are packaged locally. Core light and dark color tokens are defined in `styles.css` and applied before paint by `theme.js`.
