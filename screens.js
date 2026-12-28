import { metrics } from './model.js';
import { courseGroups, sessionAgenda } from './workspace.js';
import { esc, icon, countLabel, dateText, termLabel, periodLabel, initials } from './ui.js';

const href = (page, params = {}) =>
  '#' + page + (Object.keys(params).length ? '?' + new URLSearchParams(params) : '');
const arrowLink = (label, url) =>
  `<a class="arrow-link" href="${esc(url)}">${esc(label)} ${icon('arrow')}</a>`;
const tag = (label, tone = '') => `<span class="pill ${tone}">${esc(label)}</span>`;
const panelTitle = (title, action = '') => `<div class="panel-title"><h2>${esc(title)}</h2>${action}</div>`;
const sessionName = (s) => `${s.season} ${s.year} · Session ${s.term.slice(-1)}`;
const sessionHref = (s) => href('records', { semester: s.semester, term: s.term });
const daysApart = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const relative = (today, date) =>
  daysApart(today, date) === 0
    ? 'Today'
    : daysApart(today, date) === 1
      ? 'Tomorrow'
      : `In ${daysApart(today, date)} days`;

function stat(label, value, detail, symbol) {
  return `<article class="stat"><div class="stat-label">${icon(symbol)} ${esc(label)}</div><strong>${esc(value)}</strong><small>${esc(detail)}</small></article>`;
}
function dateTile(date) {
  return `<time class="date-tile" datetime="${date}"><small>${dateText(date, { month: 'short' })}</small><b>${Number(date.slice(-2))}</b></time>`;
}
function currentPanel(state, agenda, today) {
  const { current, previous, next } = agenda;
  const rows = current ? state.courses.filter((c) => c.year === current.year && c.term === current.term) : [];
  const stats = metrics(rows);
  let title = 'Between sessions',
    description = previous
      ? `${sessionName(previous)} ended ${dateText(previous.end)}.`
      : 'The first scheduled session is still ahead.';
  if (current) {
    title = `${current.season} ${current.year}`;
    description = `Session ${current.term.slice(-1)} · ${dateText(current.start)} – ${dateText(current.end)}`;
  } else if (!next && !previous) {
    title = 'Calendar is empty';
    description = 'Add semester dates to track your sessions.';
  }
  const sessionFoot = current
    ? `${countLabel(rows.length, 'course')} scheduled · ${stats.completed} completed`
    : next
      ? `${countLabel(daysApart(today, next.start), 'day')} until the next session`
      : 'No upcoming session on the calendar';
  const percent = current
    ? Math.min(
        100,
        Math.round(
          ((daysApart(current.start, today) + 1) / (daysApart(current.start, current.end) + 1)) * 100
        )
      )
    : 0;
  return `<article class="current-panel">
    <span class="topo" aria-hidden="true"></span><div class="current-content"><div class="hero-label"><span class="signal"></span> Current session</div>
    <h2>${esc(title)}</h2><p>${esc(description)}</p>${current ? `<div class="time-track" role="meter" aria-label="Session elapsed" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100"><i style="width:${percent}%"></i></div>` : ''}
    <div class="hero-foot"><span>${esc(sessionFoot)}</span>${arrowLink(current ? 'View courses' : 'Calendar', current ? sessionHref(current) : '#calendar')}</div></div></article>`;
}
function nextPanel(state, next) {
  if (!next)
    return `<article class="next-panel"><div class="section-label">${icon('calendar')} Up next</div><h2>No session scheduled</h2><p>Add the next semester when its dates are available.</p>${arrowLink('Open calendar', '#calendar')}</article>`;
  const rows = state.courses.filter((row) => row.year === next.year && row.term === next.term);
  return `<article class="next-panel"><div class="section-label">${icon('calendar')} Up next</div><div class="next-date">${dateTile(next.start)}<div><h2>${next.season} ${next.year}</h2><p>Session ${next.term.slice(-1)} · ${dateText(next.start)} – ${dateText(next.end)}</p></div></div><div class="next-foot"><span>${countLabel(rows.length, 'course')} scheduled</span>${arrowLink('View courses', sessionHref(next))}</div></article>`;
}
function workProgress(rows) {
  const data = metrics(rows);
  const buckets = [
    ['Completed', data.completed, 'done'],
    ['In progress', data.inProgress, 'active'],
    [
      'Planned or registered',
      rows.filter((r) => r.status === 'Planned' || r.status === 'Registered').length,
      'plan',
    ],
    ['Status unrecorded', rows.filter((r) => !r.status).length, 'unknown'],
  ];
  return `<article class="panel">${panelTitle('Course progress', arrowLink('Courses', '#courses'))}<div class="progress-caption"><strong>${data.completed}<small> / ${rows.length}</small></strong><span>records completed</span></div>
    <div class="stacked-bar" aria-hidden="true">${buckets
      .filter(([, value]) => value)
      .map(([, value, cls]) => `<i class="${cls}" style="flex:${value}"></i>`)
      .join('')}</div>
    <ul class="legend-list">${buckets.map(([label, value, cls]) => `<li><span><i class="legend-dot ${cls}"></i>${label}</span><strong>${value}</strong></li>`).join('')}</ul></article>`;
}
function agendaPanel(events, today) {
  const dates = new Map();
  for (const event of events) {
    const key = event.term + event.date;
    if (dates.has(key)) dates.get(key).label += ' · ' + event.label;
    else dates.set(key, { ...event });
  }
  const rows = [...dates.values()].slice(0, 4);
  return `<article class="panel">${panelTitle('Upcoming dates', arrowLink('Calendar', '#calendar'))}${rows.length ? `<ol class="agenda-list">${rows.map((e) => `<li>${dateTile(e.date)}<div><strong>${esc(e.label)}</strong><small>${esc(termLabel(e.term))} · ${e.year}</small></div><span>${relative(today, e.date)}</span></li>`).join('')}</ol>` : '<p class="quiet">No future dates recorded. Add a semester in Calendar.</p>'}</article>`;
}
function scheduledWork(state, agenda) {
  const sessions = [agenda.current, agenda.next].filter(Boolean);
  const periods = new Set(sessions.map((s) => s.season + s.year));
  const unscheduled = state.courses.filter((row) => periods.has(row.term + row.year));
  const lists = sessions
    .map((session) => {
      const rows = state.courses.filter((row) => row.year === session.year && row.term === session.term);
      if (!rows.length) return '';
      const items = rows
        .slice(0, 4)
        .map(
          (row) =>
            `<button class="work-row" data-edit="${row.id}"><b>${esc(row.course)}</b><span>${esc(row.student)}</span><small>${esc(row.status || 'Status unrecorded')}</small></button>`
        )
        .join('');
      return `<div class="work-group"><div class="panel-title"><h3>${esc(sessionName(session))}</h3>${arrowLink(countLabel(rows.length, 'record'), sessionHref(session))}</div>${items}</div>`;
    })
    .join('');
  const unassigned = [...periods]
    .map((period) => {
      const rows = unscheduled.filter((row) => row.term + row.year === period);
      if (!rows.length) return '';
      const { term, year } = rows[0],
        session = sessions.find((s) => s.season === term && s.year === year);
      return `<p class="unscheduled">${arrowLink(countLabel(rows.length, 'record') + ' in ' + term + ' ' + year + ' awaiting a session', href('records', { semester: session.semester, term }))}</p>`;
    })
    .join('');
  return lists || unassigned
    ? `<article class="panel work-panel">${panelTitle('Scheduled coursework')}${lists}${unassigned}</article>`
    : '';
}

export function renderDashboard(state, today) {
  const agenda = sessionAgenda(state.calendar, today);
  const data = metrics(state.courses);
  const groups = courseGroups(state.courses);
  const repeats = groups.filter((group) => group.completed > 1).length;
  return `<div class="hero-grid">${currentPanel(state, agenda, today)}${nextPanel(state, agenda.next)}</div>
    <div class="stats-strip">${stat('Clients', state.clients.length, `${state.clients.filter((c) => c.archived).length} archived`, 'users')}${stat('Course records', data.total, `${groups.length} distinct courses`, 'book')}${stat('Completions', data.completed, `${groups.filter((g) => g.completed).length} distinct courses completed`, 'check')}${stat('Repeated courses', repeats, 'Completed more than once', 'repeat')}</div>
    <div class="dashboard-grid">${agendaPanel(agenda.events, today)}${workProgress(state.courses)}</div>${scheduledWork(state, agenda)}`;
}

export function renderDirectory(state, query, filter) {
  const entries = state.clients
    .filter(
      (c) =>
        c.name.toLowerCase().includes(query.trim().toLowerCase()) &&
        (filter === 'all' || (filter === 'archived') === Boolean(c.archived))
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  return entries.length
    ? entries
        .map((client) => {
          const rows = state.courses.filter((c) => c.student === client.name);
          const data = metrics(rows);
          const periods = [
            ...new Set(rows.filter((c) => c.term && c.year).map((c) => `${c.term.split('-')[0]} ${c.year}`)),
          ];
          return `<a class="client-row" href="${esc(href('records', { client: client.name }))}">
      <span class="avatar ${client.color}">${esc(initials(client.name))}</span><span class="client-row-name"><b>${esc(client.name)}</b><small>${esc(periods.join(' · ') || (client.degree ? client.degree + '’s degree' : 'Semester unassigned'))}</small></span>
      ${client.archived ? tag('Archived') : ''}<span class="client-count">${countLabel(rows.length, 'record')}</span><span class="client-done">${data.completed} completed</span>${icon('arrow')}</a>`;
        })
        .join('')
    : `<div class="blank"><h3>${state.clients.length ? 'No matching clients' : 'Your client directory is empty'}</h3><p>${state.clients.length ? 'Adjust your search or archive filter.' : 'Add a client to start keeping course records.'}</p></div>`;
}
export function historyStats(courses) {
  const groups = courseGroups(courses);
  const done = groups.reduce((n, g) => n + g.completed, 0);
  return `<div class="stats-strip three">${stat('Total completions', done, 'Across all clients and semesters', 'check')}${stat('Distinct courses completed', groups.filter((g) => g.completed).length, 'Each course code counted once', 'book')}${stat('Repeated completions', done - groups.filter((g) => g.completed).length, 'Completions after the first per code', 'repeat')}</div>`;
}
export function renderHistory(courses, query, mode) {
  const text = query.trim().toLowerCase();
  const groups = courseGroups(courses).filter(
    (g) =>
      (mode !== 'repeated' || g.completed > 1) &&
      (mode !== 'completed' || g.completed > 0) &&
      (!text ||
        [g.code, g.key, g.title, ...g.clients, ...g.rows.map((r) => r.title)]
          .join(' ')
          .toLowerCase()
          .includes(text))
  );
  if (!groups.length)
    return '<div class="blank"><h3>No matching courses</h3><p>Try another filter or add a course record.</p></div>';
  return groups
    .map(
      (g) =>
        `<details class="history-row"><summary><span class="code-mark">${icon('book')}</span><span class="history-name"><b>${esc(g.code)}</b><small>${esc(g.title || 'Title unrecorded')}</small></span><span class="history-fig">${g.rows.length}<small>records</small></span><span class="history-fig">${g.clients.size}<small>clients</small></span><span class="completed-chip ${g.completed > 1 ? 'repeated' : ''}">${g.completed > 1 ? icon('repeat') : ''}${g.completed} completed</span>${icon('chevron')}</summary><div class="attempts">${g.rows.map((row) => `<div class="attempt"><a href="${esc(href('records', { client: row.student }))}">${esc(row.student)}</a><span>${esc(periodLabel(row))}</span><span>${esc(row.status || 'Status unrecorded')}${row.grade ? ' · ' + esc(row.grade) : ''}</span><button data-edit="${row.id}" class="text-button">Details ${icon('arrow')}</button></div>`).join('')}</div></details>`
    )
    .join('');
}
export function renderCalendarPage(calendar, today) {
  const { current, next } = sessionAgenda(calendar, today);
  const sorted = [...calendar].sort(
    (a, b) => b.year - a.year || a.sessions[0].start.localeCompare(b.sessions[0].start)
  );
  return (
    sorted
      .map(
        (s) =>
          `<article class="calendar-card"><header><span class="section-label">${s.year}</span><h2>${s.name}</h2></header>${s.sessions
            .map((session) => {
              const active = current?.term === session.term && current.year === s.year;
              const upcoming = next?.term === session.term && next.year === s.year;
              return `<div class="calendar-line"><div><b>Session ${session.term.slice(-1)}</b><small>${dateText(session.start)} – ${dateText(session.end)}</small></div>${active ? tag('Current', 'positive') : upcoming ? tag('Up next', 'warm') : ''}${arrowLink('Records', sessionHref({ ...session, semester: s.id }))}</div>`;
            })
            .join('')}</article>`
      )
      .join('') ||
    '<div class="blank"><h3>No academic dates yet</h3><button class="text-button" data-action="calendar">Add a semester</button></div>'
  );
}
