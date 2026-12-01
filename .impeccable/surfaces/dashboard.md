# Dashboard surface

Mode: Operate.
Entry: index.html.

Primary tasks: select a client and semester, read course/payment progress, update records, add clients and courses.

Direction: preserve the user's supplied light dashboard reference and grade-scale dialog. First viewport contains brand/actions, client tabs, current or selected semester with both sessions, four summary cards, then filters and records.

Signature behavior: switching semesters updates the two session labels, client counts, summary metrics, and course results together; CGPA remains cumulative.

States: current, selected, and all semesters; unknown course years; empty results; unconfigured or between-semester dates; dialog validation and local-save errors.

Constraints: local initial website, Vercel deployment by the user, browser-local records and JSON backups.
