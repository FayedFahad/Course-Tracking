import { metrics, GRADES, clientDegrees } from './model.js';
import { courseGroups, sessionAgenda } from './workspace.js';
import { esc, icon, countLabel, dateText, periodLabel, initials, money } from './ui.js';

const SEASON_ORDER = { Spring: 0, Summer: 1, Fall: 2 };
export const daysApart = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);
const relative = (today, date) => {
  const days = daysApart(today, date);
  return days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
};
const dot = (color = 'neutral') => `<i class="dot ${esc(color)}" aria-hidden="true"></i>`;
const plain = (value) => (value ? money(value) : '$0');

/** Build a dashboard link. `semester` undefined keeps the default semester. */
export function dashHref({ client, semester, term } = {}) {
  const params = new URLSearchParams();
  if (client && client !== 'all') params.set('client', client);
  if (semester) params.set('semester', semester);
  if (term) params.set('term', term);
  return '#dashboard' + (params.size ? '?' + params : '');
}
export const termShort = (term) =>
  !term ? 'No term' : term.includes('-') ? term.replace('-', ' ') : `${term} · no session`;
export const academicYear = (semester) => (semester.name === 'Fall' ? semester.year : semester.year - 1);

function card(title, symbol, tone, figure, body, extra = '') {
  return `<article class="card">
    <header class="card-head"><h2>${title}${extra}</h2><span class="card-icon ${tone}">${icon(symbol)}</span></header>
    <div class="card-figure">${figure}</div>
    <div class="card-body">${body}</div>
  </article>`;
}
function list(items, empty) {
  return items.length ? `<ul class="card-list">${items.join('')}</ul>` : `<p class="card-empty">${esc(empty)}</p>`;
}
const more = (count, noun) =>
  count > 0 ? `<li class="card-more">+${countLabel(count, noun)} more</li>` : '';
function bar(label, right, percent, tone = '') {
  return `<li class="bar-row ${tone}">
    <div class="bar-label"><span>${label}</span><span class="bar-value">${right}</span></div>
    <div class="bar" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, percent))}%"></i></div>
  </li>`;
}

function periodGroups(rows, semester) {
  const groups = new Map();
  for (const row of rows) {
    if (!row.term) continue;
    let key, label, order;
    if (semester) {
      key = row.term;
      label = termShort(row.term);
      const index = semester.sessions.findIndex((s) => s.term === row.term);
      order = index >= 0 ? index : 5;
    } else {
      const season = row.term.split('-')[0];
      key = row.year ? season + row.year : '';
      if (!key) continue;
      label = `${season} ${row.year}`;
      order = -(row.year * 10 + (SEASON_ORDER[season] ?? 0));
    }
    if (!groups.has(key)) groups.set(key, { key, label, order, total: 0, done: 0 });
    const group = groups.get(key);
    group.total++;
    if (row.status === 'Completed') group.done++;
  }
  return [...groups.values()].sort((a, b) => a.order - b.order);
}

function sessionRows(semester, agenda) {
  if (semester)
    return semester.sessions.map((s) => ({ ...s, season: semester.name, year: semester.year, semester: semester.id }));
  return [agenda.current || agenda.previous, agenda.next].filter(Boolean);
}
function sessionRow(session, today) {
  const label = `${session.season} ${session.term.slice(-1)}`;
  const range = `${dateText(session.start)} – ${dateText(session.end)}`;
  if (today < session.start)
    return bar(
      `${esc(label)} <small>${range}</small>`,
      `<span class="chip">Starts ${dateText(session.start)}</span>`,
      0,
      'is-upcoming'
    );
  if (today > session.end)
    return bar(`${esc(label)} <small>${range}</small>`, `<span class="chip muted">Ended ${dateText(session.end)}</span>`, 100, 'is-ended');
  const left = daysApart(today, session.end);
  const weeks = Math.floor(left / 7);
  const remaining =
    left === 0 ? 'Ends today' : weeks >= 1 ? `${countLabel(weeks, 'week')} · ${countLabel(left, 'day')} left` : `${countLabel(left, 'day')} left`;
  const elapsed = pct(daysApart(session.start, today) + 1, daysApart(session.start, session.end) + 1);
  return bar(`${esc(label)} <small>${range}</small>`, `<span class="chip accent">${remaining}</span>`, elapsed, 'is-current');
}
function nextDate(agenda, today) {
  const event = agenda.events[0];
  if (!event) return '<p class="next-date">No future dates on the calendar.</p>';
  const labels = agenda.events.filter((e) => e.date === event.date && e.term === event.term).map((e) => e.label);
  return `<p class="next-date">${icon('calendar')}<span><b>${esc([...new Set(labels)].join(' · '))}</b> ${esc(
    termShort(event.term)
  )} · ${dateText(event.date)}</span><em>${relative(today, event.date)}</em></p>`;
}

/**
 * The four overview cards. `rows` are the courses in the current tab and semester,
 * `clients` the clients shown in the tab bar, `allCourses` every record (for CGPA).
 */
export function renderCards({ rows, clients, selected, allCourses, semester, semesterParam, calendar, today }) {
  const data = metrics(rows);
  const agenda = sessionAgenda(calendar, today);
  const single = selected !== 'all' ? clients.find((c) => c.name === selected) : null;
  const tabHref = (name) => dashHref({ client: name, semester: semesterParam });
  const byClient = (name) => rows.filter((row) => row.student === name);
  const shown = clients.filter((c) => byClient(c.name).length).slice(0, 4);
  const hidden = clients.filter((c) => byClient(c.name).length).length - shown.length;

  // 1 · Degree courses and CGPA
  let degreeBody;
  if (single) {
    const clientRows = allCourses.filter((row) => row.student === single.name);
    const all = metrics(clientRows);
    const aPlus = clientRows.filter((row) => row.grade === 'A+').length;
    const degrees = clientDegrees(single);
    const degreeItems =
      degrees.length > 1
        ? degrees.map((d) => {
            const dRows = clientRows.filter((r) => r.degree === d.degree);
            const dMetrics = metrics(dRows);
            return `<li><span>${esc(d.degree)}’s <small>(${dRows.length})</small></span><span class="badge">${
              dMetrics.cgpa == null ? 'Not graded' : dMetrics.cgpa.toFixed(2) + ' CGPA'
            }</span></li>`;
          })
        : [
            `<li><span>Cumulative GPA</span><span class="badge">${all.cgpa?.toFixed(2) ?? 'Not graded'}</span></li>`,
            `<li><span>Graded courses</span><b>${all.graded}${aPlus ? ` <small>+ ${aPlus} A+</small>` : ''} <small>of ${clientRows.length}</small></b></li>`,
            `<li><span>Credits completed</span><b>${all.completed * 3}</b></li>`,
          ];
    degreeBody = list(degreeItems, '');
  } else {
    degreeBody = list(
      [
        ...shown.map((client) => {
          const cgpa = metrics(allCourses.filter((row) => row.student === client.name)).cgpa;
          return `<li><a href="${esc(tabHref(client.name))}">${dot(client.color)}${esc(client.name)}</a><span class="badge">${
            cgpa == null ? 'Not graded' : cgpa.toFixed(2) + ' CGPA'
          }</span></li>`;
        }),
        more(hidden, 'client'),
      ],
      'No courses in this view yet.'
    );
  }
  const clientCount = clients.filter((c) => byClient(c.name).length).length;
  const singleDegrees = single ? clientDegrees(single) : [];
  const singleNote = singleDegrees.length > 1
    ? singleDegrees.map((d) => d.degree + '’s').join(' · ')
    : singleDegrees.length === 1
      ? singleDegrees[0].degree + '’s degree'
      : 'Degree not set';
  const degree = card(
    'Degree courses',
    'book',
    'accent',
    `<strong>${data.total}</strong><span class="card-note">${
      single ? esc(singleNote) : countLabel(clientCount, 'client')
    }</span>`,
    degreeBody
  );

  // 2 · Completion by session or semester
  const groups = periodGroups(rows, semester);
  const completed = card(
    'Completed',
    'check',
    'good',
    `<strong class="good">${data.completed}</strong><span class="chip good">${pct(data.completed, data.total)}% of ${data.total}</span>`,
    list(
      [
        ...groups
          .slice(0, 3)
          .map((g) => {
            const tone = g.key.endsWith('-1') ? 'term-1' : g.key.endsWith('-2') ? 'term-2' : '';
            return bar(
              `${tone ? dot(tone) : ''}${esc(g.label)}`,
              `<b>${g.done}</b>/${g.total} <em>${pct(g.done, g.total)}%</em>`,
              pct(g.done, g.total),
              tone
            );
          }),
        more(groups.length - 3, 'period'),
      ],
      'Nothing recorded yet.'
    )
  );

  // 3 · In progress, session timing, next important date
  const sessions = sessionRows(semester, agenda);
  const live = sessions.find((s) => s.start <= today && today <= s.end);
  const planned = rows.filter((row) => row.status === 'Planned' || row.status === 'Registered').length;
  const progress = card(
    'In progress',
    'clock',
    'warm',
    `<strong class="warm">${data.inProgress}</strong><span class="card-note">${planned} planned</span>`,
    list(sessions.map((s) => sessionRow(s, today)), 'No sessions on the calendar.') + nextDate(agenda, today),
    live ? ` <span class="chip warm">${esc(live.season)} ${live.term.slice(-1)}</span>` : ''
  );

  // 4 · Payments
  const paymentItems = shown.map((client) => {
    const m = metrics(byClient(client.name));
    return `<li><a href="${esc(tabHref(client.name))}">${dot(client.color)}${esc(client.name)}</a><span class="money"><b>${plain(
      m.paidAmount
    )}</b> / ${plain(m.totalAmount)}</span></li>`;
  });
  const fahadRate = pct(data.fahadAmount, data.paidAmount);
  const payments = card(
    'Payments settled',
    'card',
    'good',
    `<strong class="money-figure">${plain(data.paidAmount)}</strong><span class="card-note">of ${plain(data.totalAmount)} · ${data.settleRate}%</span>`,
    `<div class="fahad-row">${dot('good')}<span>Paid to Fahad</span><span class="money"><b>${plain(data.fahadAmount)}</b> / ${plain(
      data.paidAmount
    )}</span><span class="chip good">${fahadRate}%</span></div>` +
      (single
        ? list(
            [
              `<li><span>Rate per course</span><b>${single.rate == null ? 'Not set' : money(single.rate)}</b></li>`,
              `<li><span>Outstanding</span><b>${plain(data.totalAmount - data.paidAmount)}</b></li>`,
            ],
            ''
          )
        : list([...paymentItems, more(hidden, 'client')], data.totalAmount ? '' : 'No course rates recorded yet.'))
  );
  return degree + completed + progress + payments;
}

export function renderClientOverview(client, rows) {
  const degrees = clientDegrees(client);
  const facts =
    degrees.length > 1
      ? degrees.map((d) => {
          const parts = [d.degree + '’s'];
          if (d.terms.length) parts.push(d.terms.map(termShort).join(', '));
          if (d.year) parts.push(d.year);
          if (d.rate != null) parts.push(money(d.rate));
          return parts.join(' · ');
        })
      : [
          degrees[0]?.degree ? degrees[0].degree + '’s' : 'Degree not set',
          client.terms.length ? client.terms.map(termShort).join(', ') : 'Terms not set',
          client.year ?? 'Year not set',
          client.rate == null ? 'Rate not set' : money(client.rate) + ' per course',
        ];
  return `<span class="avatar ${client.color}" aria-hidden="true">${esc(initials(client.name))}</span>
    <div class="client-overview-text"><h2>${esc(client.name)}${client.archived ? ' <span class="chip muted">Archived</span>' : ''}</h2>
    <p>${facts.map(esc).join(degrees.length > 1 ? ' | ' : ' · ')} · ${countLabel(rows.length, 'course')} on record</p></div>
    <div class="client-overview-actions">
      <button class="button button-outline button-small" data-action="edit-client">${icon('edit')}Edit</button>
      <button class="button button-outline button-small" data-action="archive-client">${icon('archive')}${client.archived ? 'Restore' : 'Archive'}</button>
      <button class="button button-ghost-danger button-small" data-action="delete-client">${icon('trash')}Delete</button>
    </div>`;
}

export function renderDirectory(state, query, filter) {
  const text = query.trim().toLowerCase();
  const entries = state.clients
    .filter(
      (c) =>
        c.name.toLowerCase().includes(text) && (filter === 'all' || (filter === 'archived') === Boolean(c.archived))
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  if (!entries.length)
    return `<div class="blank"><h3>${state.clients.length ? 'No matching clients' : 'Your client directory is empty'}</h3><p>${
      state.clients.length ? 'Adjust your search or switch the filter.' : 'Add a client to start keeping course records.'
    }</p></div>`;
  return entries
    .map((client) => {
      const rows = state.courses.filter((c) => c.student === client.name);
      const data = metrics(rows);
      const periods = [
        ...new Set(rows.filter((c) => c.term && c.year).map((c) => `${c.term.split('-')[0]} ${c.year}`)),
      ];
      return `<a class="client-row" href="${esc(dashHref({ client: client.name, semester: 'all' }))}">
      <span class="avatar ${client.color}" aria-hidden="true">${esc(initials(client.name))}</span>
      <span class="client-row-name"><b>${esc(client.name)}</b><small>${esc(
        periods.join(' · ') || (client.degree ? client.degree + '’s degree' : 'No semester assigned')
      )}</small></span>
      ${client.archived ? '<span class="chip muted">Archived</span>' : '<span></span>'}
      <span class="client-fig"><b>${rows.length}</b> ${rows.length === 1 ? 'course' : 'courses'}</span>
      <span class="client-fig"><b>${data.completed}</b> completed</span>
      <span class="client-fig"><b>${data.cgpa?.toFixed(2) ?? '—'}</b> CGPA</span>
      ${icon('arrow')}</a>`;
    })
    .join('');
}

export function historyStats(courses) {
  const groups = courseGroups(courses);
  const done = groups.reduce((n, g) => n + g.completed, 0);
  const distinct = groups.filter((g) => g.completed).length;
  const stat = (value, label, detail) =>
    `<div class="summary-stat"><strong>${value}</strong><span>${label}</span><small>${detail}</small></div>`;
  return `<div class="summary-strip">${stat(done, 'Total completions', 'Every completed attempt, all clients')}${stat(
    distinct,
    'Distinct courses',
    'Each course code counted once'
  )}${stat(done - distinct, 'Repeat completions', 'Completions after the first per code')}</div>`;
}

export function renderHistory(courses, query, mode) {
  const text = query.trim().toLowerCase();
  const groups = courseGroups(courses).filter(
    (g) =>
      (mode !== 'repeated' || g.completed > 1) &&
      (mode !== 'completed' || g.completed > 0) &&
      (!text ||
        [g.code, g.key, g.title, ...g.clients, ...g.rows.map((r) => r.title)].join(' ').toLowerCase().includes(text))
  );
  if (!groups.length) return '<div class="blank"><h3>No matching courses</h3><p>Try another filter or search.</p></div>';
  return groups
    .map(
      (g) => `<details class="history-row"><summary>
        <span class="history-name"><b>${esc(g.code)}</b><small>${esc(g.title || 'Title not recorded')}</small></span>
        <span class="history-fig"><b>${g.rows.length}</b> ${g.rows.length === 1 ? 'attempt' : 'attempts'}</span>
        <span class="history-fig"><b>${g.clients.size}</b> ${g.clients.size === 1 ? 'client' : 'clients'}</span>
        <span class="chip ${g.completed > 1 ? 'accent' : g.completed ? 'good' : 'muted'}">${g.completed > 1 ? icon('repeat') : ''}${g.completed} completed</span>
        ${icon('chevron')}</summary>
        <div class="attempts">${g.rows
          .map(
            (row) =>
              `<div class="attempt"><a href="${esc(dashHref({ client: row.student, semester: 'all' }))}">${esc(row.student)}</a><span>${esc(
                periodLabel(row)
              )}</span><span>${esc(row.status || 'No status')}${row.grade ? ' · ' + esc(row.grade) : ''}</span><button data-edit="${
                row.id
              }" class="text-button">Details</button></div>`
          )
          .join('')}</div></details>`
    )
    .join('');
}

export function calendarYears(calendar) {
  return [...new Set(calendar.map(academicYear))].sort((a, b) => a - b);
}

export function renderCalendarPage(calendar, today, year) {
  const years = calendarYears(calendar);
  if (!years.length)
    return '<div class="blank"><h3>No academic dates yet</h3><button class="text-button" data-action="calendar">Add a semester</button></div>';
  const { current, next } = sessionAgenda(calendar, today);
  const semesters = calendar.filter((s) => academicYear(s) === year);
  const tabs = `<div class="segmented year-tabs" role="group" aria-label="Academic year">${years
    .map((y) => `<button type="button" data-year="${y}" aria-pressed="${y === year}">${y}–${String(y + 1).slice(-2)}</button>`)
    .join('')}</div>`;
  const body = semesters
    .map((s) => {
      const sessions = s.sessions
        .map((session) => {
          const isCurrent = current?.term === session.term && current.year === s.year;
          const isNext = next?.term === session.term && next.year === s.year;
          const events = [
            { label: 'Session begins', date: session.start },
            ...(session.milestones ?? []),
            { label: session.endLabel || 'Session ends', date: session.end },
          ].sort((a, b) => a.date.localeCompare(b.date));
          const upcoming = events.find((e) => e.date >= today);
          return `<div class="session-block ${isCurrent ? 'is-current' : ''}">
            <header><h3>Session ${session.term.slice(-1)}</h3>${isCurrent ? '<span class="chip accent">Current</span>' : isNext ? '<span class="chip warm">Up next</span>' : ''}
            <a class="text-button" href="${esc(dashHref({ semester: s.id, term: session.term }))}">Courses ${icon('arrow')}</a></header>
            <ol class="event-list">${events
              .map(
                (e) =>
                  `<li class="${e.date < today ? 'is-past' : ''} ${e === upcoming ? 'is-next' : ''}"><time datetime="${e.date}">${dateText(
                    e.date,
                    { month: 'short', day: 'numeric', weekday: 'short' }
                  )}</time><span>${esc(e.label)}</span>${e === upcoming ? `<em>${relative(today, e.date)}</em>` : ''}</li>`
              )
              .join('')}</ol></div>`;
        })
        .join('');
      return `<article class="semester-card"><h2>${s.name} ${s.year}</h2><div class="session-pair">${sessions}</div></article>`;
    })
    .join('');
  return tabs + `<div class="semester-grid">${body}</div>`;
}

export const gradeRows = () =>
  GRADES.map(
    (g) =>
      `<tr><td><span class="grade-badge grade-${g.color}">${g.letter}</span></td><td>${g.value.toFixed(2)}</td><td>${(
        g.value * 3
      ).toFixed(2)}</td></tr>`
  ).join('');

