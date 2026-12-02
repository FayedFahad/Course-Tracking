---
name: Course Tracker
description: Client courses and cumulative payments in a light workspace with forest navigation.
colors:
  background: "#f5f7f7"
  surface: "#fff"
  surface-soft: "#f7f9f9"
  ink: "#18332f"
  muted: "#637571"
  border: "#e0e8e5"
  line: "#edf1ef"
  primary: "#087f6b"
  primary-dark: "#066653"
  primary-soft: "#e7f5f0"
  rail: "#133b34"
  rail-ink: "#e3f0eb"
  rail-muted: "#a0bdb4"
  rail-selected: "#285348"
  focus: "#0d8b77"
  balance: "#0e7962"
  danger: "#b13d49"
typography:
  headline:
    fontFamily: '"DM Sans", "Segoe UI", Arial, sans-serif'
    fontSize: "32px"
    fontWeight: 650
    lineHeight: 1.2
    letterSpacing: "-.035em"
  metric:
    fontFamily: '"DM Sans", "Segoe UI", Arial, sans-serif'
    fontSize: "33px"
    fontWeight: 600
    lineHeight: 1.25
  body:
    fontFamily: '"DM Sans", "Segoe UI", Arial, sans-serif'
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  table:
    fontFamily: '"DM Sans", "Segoe UI", Arial, sans-serif'
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: '"DM Sans", "Segoe UI", Arial, sans-serif'
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  badge: "5px"
  control: "8px"
  course-card: "12px"
  panel: "14px"
  dialog: "18px"
spacing:
  small: "8px"
  regular: "16px"
  panel: "24px"
  workspace: "34px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
    padding: "10px 16px"
  navigation-active:
    backgroundColor: "{colors.rail-selected}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
  summary-card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.panel}"
    padding: "21px 20px 18px"
  balance-card:
    backgroundColor: "{colors.balance}"
    textColor: "{colors.surface}"
    rounded: "{rounded.panel}"
  dialog:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.dialog}"
    padding: "28px"
---

# Course Tracker design system

## Overview
A forest navigation rail anchors the light workspace. Teal marks actions and the cumulative balance. White panels and clear headings support repeated reading and editing.

## Colors
Primary teal serves actions, focus, and selection. Forest owns persistent navigation. White panels sit over a pale green-gray background with fine borders. Client identities use labeled teal, indigo, purple, and amber treatments. Completed and settled states use green; progress uses amber; errors use red. Always retain text labels.

## Typography
Self-hosted variable DM Sans400–700 uses font-display:swap and system fallbacks. Headlines32px, metrics33px, section headings20px, table13px, metadata12px. Wide metrics37px, compact31px, mobile29–31px. Mobile body14px and form fields16px. Monetary figures use tabular numerals.

## Layout
Fixed248px sidebar,220px below1240px;260px drawer below980px. Main content has34px horizontal gutters,24px compact,18px mobile, and1700px maximum width. The topbar carries context and save status.

Overview stacks semester dates, four summaries, and records. Mobile summaries use two columns. Payments uses three summaries, one column on mobile. Course cards use three/two/one columns. Advanced filters collapse when idle. Table minimum widths1010px for courses and790px for finances scroll inside their panels.

Dialogs fit the viewport and scroll internally. Default540px, course/calendar620px, client520px, confirmation430px. Forms become one column below380px.

## Elevation & Depth
Resting surfaces use borders. Selected view shadow:0 1px 3px #143c3612. Dialog shadow:0 24px 80px #142c292b; backdrop:#102c316e. Toast shadow:0 7px 28px #122f2829.

## Shapes
Controls8px, course cards12px, panels14px, dialogs18px, client badges5px. Avatars are softly rounded squares. Unset inline fields use dashed borders. Outline SVG icons normally use20px dimensions and1.7px strokes.

## Components
Navigation groups destinations and clients. Active rows use lighter forest. A drawer provides narrow-screen navigation and keyboard focus containment.

Buttons are at least42px high; mobile primary actions44px. White fields use thin borders and visible teal focus rings. Financial state is derived from receipts and displayed with labels. The balance card explicitly states all-time scope.

Course/client identity shares one column. Client payment and Paid to Fahad remain separate. Unpriced completed work shows a warning. Unknown values stay unset.

Dialogs arrive from10px below over.2s; drawer moves over.23s using cubic-bezier(.16,1,.3,1). Reduced-motion preferences disable animation, transitions, and smooth scrolling.

## Do's and Don'ts
- Preserve the forest rail, white panels, and teal actions.
- Keep account balances cumulative and visibly labeled.
- Contain table scrolling and preserve keyboard focus.
- Keep labels alongside color and unknown fields visibly unset.
- Never manufacture receipts from client-payment flags.
