# TrackPace interface — Architectural Ledger

TrackPace uses an **Architectural Ledger** visual system: a committed deep slate-teal shell (`#112a30` day / `#081316` night) over crisp architectural vellum (`#f4f7f6` day / `#0b1417` night), hairline borders, and action-only cobalt-teal (`#0f6b75` / `#38b2ac`) controls.

## Layout

A full-width sticky deep slate-teal navigation bar anchors the TrackPace **T›** brand mark, four primary destinations (**Dashboard**, **Clients**, **Courses**, **Calendar**), sync status, direct Day/Night toggle, and workspace menu.

**Dashboard** brings semester scope, client tabs, layout switcher (table, cards, client-grouped), four summary cards with uppercase micro-spec headers and live progress/settlement bars, inline filters, and editable course records into one working view.

**Clients** lists active and archived profiles with degree defaults. **Courses** aggregates all-time completions by course code. **Calendar** organizes UMPI YourPace sessions and deadlines by academic year.

## Typography and color

**Public Sans** serves as the single workhorse typeface across headings, card totals, navigation, tables, and forms, with `font-variant-numeric: tabular-nums` globally for aligned figures and dates. Semantic emerald (`#137a52` / `#52d198`), signal ochre (`#b86207` / `#f2aa52`), and danger (`#b8322a` / `#ff8278` with `--danger-ink`) tokens are defined in `styles.css` and applied pre-paint by `theme.js`.
