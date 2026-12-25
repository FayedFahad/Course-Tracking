---
name: Course Status & Payments
description: Reference-based client, course, and payment dashboard.
colors:
  background: "#f7f9fc"
  surface: "#fff"
  surface-soft: "#f8fafc"
  ink: "#111c36"
  muted: "#62738e"
  border: "#dce5f1"
  line: "#edf1f7"
  primary: "#5038ed"
  primary-dark: "#4026d0"
  primary-soft: "#f0edff"
  focus: "#7561df"
  navigation-active: "#11182d"
  client-teal: "#0fae9c"
  client-indigo: "#6860f4"
  client-purple: "#a646ef"
  client-amber: "#e3970f"
  success: "#007a58"
  success-soft: "#edfff7"
  danger: "#b42336"
  danger-soft: "#fff3f4"
typography:
  headline:
    fontFamily: '"Segoe UI", Arial, sans-serif'
    fontSize: "18px"
    fontWeight: 650
    lineHeight: 1.25
    letterSpacing: "-.025em"
  metric:
    fontFamily: '"Segoe UI", Arial, sans-serif'
    fontSize: "25px"
    fontWeight: 650
    lineHeight: 1.35
  body:
    fontFamily: '"Segoe UI", Arial, sans-serif'
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: '"Segoe UI", Arial, sans-serif'
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.5
  button:
    fontFamily: '"Segoe UI", Arial, sans-serif'
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.4
rounded:
  control: "7px"
  panel: "12px"
  dialog: "16px"
  badge: "20px"
spacing:
  compact: "12px"
  panel: "16px"
  section: "24px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "7px 12px"
  button-primary-hover:
    backgroundColor: "{colors.primary-dark}"
  button-outline:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "7px 12px"
  summary-card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.panel}"
    padding: "{spacing.panel}"
  navigation-active:
    backgroundColor: "{colors.navigation-active}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
  dialog:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.dialog}"
    padding: "24px"
---

# Course Status & Payments design system

## Overview

Preserve the supplied dashboard and CGPA-dialog references: a cool light page, white panels, violet actions, client tabs, four summaries, compact filters, and editable course records. The interface serves repeated reading and editing.

## Colors

Use violet for primary actions, focus, and selected session emphasis. Client identity uses labeled teal, indigo, purple, or amber dots and badges. Completed and paid values use green; destructive actions and errors use red. Keep text labels alongside color.

White surfaces sit on the page background with 1px borders. Muted ink identifies supporting information. The selected client tab uses a dark navy background and white text.

## Typography

Use Segoe UI with Arial and sans-serif fallbacks. Metric values use 25px, page titles 18px, general text 14px, controls 12px, and compact metadata at least 11px. Payment figures, row numbers, counts, and metrics use tabular numerals. Grade values and the CGPA formula use monospace.

On mobile the page title is 15px and metric values are 23px. Keep all functional labels at least 11px. Table headings use uppercase; client and course names retain stored casing.

## Layout

The page has a 1440px maximum width and 48px side gutters. Gutters become 24px at 1150px and 16px at 600px.

The header contains brand/actions and a separate scrolling client-navigation row. Main content places the semester selector and its two session tiles above summaries, filters, and records.

Summary cards use four equal columns with 16px gaps, then two columns below 850px. Mobile retains two columns with 10px gaps and 12px padding. Desktop cards have a 232px minimum height and 16px padding.

Filters wrap, then stack below 850px. At 1100px the session tiles move to a separate row; mobile semester controls also occupy a full row. The course table keeps a 1100px minimum width and scrolls inside its panel. Course cards use three columns, two below 1150px, and one below 600px.

Dialogs fit the viewport and scroll internally. Default width is 500px; course, calendar, and client dialogs allow 560px; confirmation dialogs allow 420px.

## Elevation & Depth

Resting panels use borders. Small offset shadows identify the brand and selected view control. Dialogs use `0 20px 70px #0f172a30` with a dark translucent backdrop. Toasts use `0 5px 22px #0f172a20`.

## Shapes

Use 7px control corners, 12px panels, 16px dialogs, and pill-shaped client badges. Unset selects have dashed borders. Progress tracks are 5px high. Authored outline SVG icons normally measure 16px with a 1.65 stroke.

## Components

Primary buttons are white on violet, with a darker hover. Outline buttons use a pale border and soft hover. Destructive buttons use pale red. Standard buttons are at least 34px high; small buttons are 28px.

Inputs use pale backgrounds and 1px borders. General fields are at least 30px high; dialog fields are 38px. All controls keep visible violet keyboard outlines. CGPA icon-only mobile controls retain an accessible name.

Client tabs combine a name and count and scroll to keep the selected tab visible. The selected view control is white on its pale segmented container. Badges retain client names.

Session tiles show the session name, date range, and Ended, In session, or Upcoming status. The semester selector includes Current, each configured semester, and All semesters.

Course rows use fine separators, subtle hover, and violet selection. Edit controls restore keyboard focus after rendering. The grade dialog combines colored grade labels, a compact table, and an explanatory formula.

Dialogs translate upward 7px over .18s with `cubic-bezier(.16, 1, .3, 1)`. Progress widths transition over .3s. Reduced-motion preferences disable animation, transitions, and smooth scrolling.

## Do's and Don'ts

- Preserve the screenshot-based layout and restrained panel styling.
- Keep labels with client and course states.
- Keep table scrolling contained rather than compressing columns.
- Preserve keyboard focus and reduced-motion behavior.
- Leave unknown years, grades, and payments visibly unset.
