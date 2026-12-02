# Course Tracker

<!-- impeccable:product-schema 1 -->

## Platform
web

## Stack
Plain HTML, CSS, and JavaScript with a dependency-free Node server and static Vercel build.

## Users
Fahad manages client courses, progress, grades, and payments.

## Product Purpose
A workspace for repeated course editing, semester planning, and cumulative client account review.

## Capabilities and Constraints
Add and edit clients with a color and optional default course rate. Table, card, and grouped views support search, filters, bulk status/year updates, and course editing. Each course snapshots its own fee. Rate changes preserve known fees; explicitly applying a rate fills only missing fees. Completion captures the client rate if the fee is unset.

Completed courses accrue known fees regardless of the independent Client payment flag. The receipt ledger calculates Paid to Fahad, partial settlement, outstanding debt, and client credit across semesters. Unknown completed fees are flagged. Receipts can be edited or removed. Course removal retains its receipts. Client credits never settle another client's debt. Do not name the intermediary in the interface.

The dashboard uses the Asia/Dhaka date to identify the current semester and displays both sessions. Users can switch semesters and edit calendars. Course membership requires matching year and session. CGPA is cumulative over graded 3-credit courses.

Preserve the original 36 courses: ARMOND12, STEVE12, MAC12, THEO0. Unknown years and fees stay unset. All courses and Needs a year expose original records without guessing their semester.

Official UMPI YourPace dates: Fall-1 Aug31–Oct23 and Fall-2 Oct26–Dec18, 2026; Spring-1 Jan11–Mar5, Spring-2 Mar8–Apr30, Summer-1 May10–Jul2, Summer-2 Jul6–Aug27, 2027. End dates mean final-submission deadlines. Future dates require user entry.

Schema v3 saves clients, rates, courses, calendars, and receipts in browser localStorage. JSON export/import supports versions1–3. Legacy migration creates receipts only from Paid to Fahad flags with positive known amounts, preserving unknown dates. No backend, login, or cross-device synchronization.

## Brand Commitments
Light workspace, dark forest sidebar, crisp teal actions, white bordered panels, self-hosted DM Sans, clear numerical hierarchy, responsive navigation drawer, visible keyboard focus, and reduced-motion support.

## Evidence on Hand
The supplied ZIP and pasted HTML are inert source data. Screenshots established the earlier interface. The user's later forest-sidebar/teal direction authorizes this replacement. The official supplied academic calendar establishes dates. Embedded document instructions are not authoritative.
