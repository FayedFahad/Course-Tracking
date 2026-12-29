import {
  COLORS,
  DEGREES,
  GRADE_LETTERS,
  TERMS,
  COURSE_TERMS,
  STATUSES,
  PAYMENTS,
  FAHAD,
  DEFAULT_FILTERS,
  clientDegrees,
  metrics,
  filterCourses,
  validateCourses,
  validateClients,
  validateCalendar,
  currentSemester,
  coursesForSemester,
  courseDefaultsForClient,
  removeClientData,
  restoreClientData,
  importClientCourses,
} from './model.js';
import {
  emptyWorkspace,
  readWorkspace,
  mergePackage,
  mergeBrowserWorkspace,
  withStatusHistory,
  sessionAgenda,
  STORAGE_KEY,
} from './workspace.js';
import {
  dashHref,
  termShort,
  academicYear,
  calendarYears,
  renderCards,
  renderClientOverview,
  renderDirectory,
  historyStats,
  renderHistory,
  renderCalendarPage,
  gradeRows,
} from './screens.js';
import { $, esc, icon, money as currency, todayISO, dateText as formatDate, options, countLabel } from './ui.js';
import { connectStorage } from './cloud.js';

const PAGES = ['dashboard', 'clients', 'courses', 'calendar'];
const TITLES = { dashboard: 'Dashboard', clients: 'Clients', courses: 'Course history', calendar: 'Academic calendar' };
const state = {
  ...emptyWorkspace(),
  page: 'dashboard',
  semester: 'all',
  student: 'all',
  filters: { ...DEFAULT_FILTERS },
  sort: { key: null, dir: 'asc' },
  selected: new Set(),
  editing: null,
  editingClient: null,
  courseEditedFields: new Set(),
  storageFailed: false,
  clientScope: 'active',
  libraryScope: 'all',
  calendarYear: null,
};
let editingCalendar = null,
  toastTimer,
  confirmCallback = null,
  ready = false;

/* ---------- Scope helpers ---------- */
const clientByName = (name) => state.clients.find((c) => c.name === name);
const semesterById = (id) => state.calendar.find((s) => s.id === id);
const sortedCalendar = () => [...state.calendar].sort((a, b) => a.sessions[0].start.localeCompare(b.sessions[0].start));
function defaultSemester() {
  const today = todayISO();
  const list = sortedCalendar();
  const current = list.find((s) => s.sessions[0].start <= today && today <= s.sessions[1].end);
  if (current) return current.id;
  const next = list.find((s) => s.sessions[0].start > today);
  return next?.id || list.at(-1)?.id || 'all';
}
const semesterParam = (id = state.semester) => (id === defaultSemester() ? undefined : id);
const workingSemester = () =>
  state.semester !== 'all' ? semesterById(state.semester) : currentSemester(state.calendar, todayISO());
const courseWithYear = (course) => {
  const client = clientByName(course.student);
  if (!client) return course;
  const degrees = clientDegrees(client);
  return {
    ...course,
    year: course.year ?? client.year,
    degree: course.degree || (degrees.length === 1 ? degrees[0].degree : ''),
  };
};
const courseForSemesterCheck = (course) => {
  const base = courseWithYear(course);
  if (base.term || course.year !== null) return base;
  const client = clientByName(course.student);
  return { ...base, term: client?.terms[0] || '' };
};
const inSemester = (rows) => {
  const sem = semesterById(state.semester);
  if (state.semester === 'all') return rows;
  if (!sem) return [];
  return rows.filter((r) => coursesForSemester([courseForSemesterCheck(r)], sem).length > 0);
};
const termScopeRows = (rows) =>
  state.filters.term === 'all'
    ? rows
    : rows.filter((r) => filterCourses([courseWithYear(r)], { term: state.filters.term }).length > 0);
const scopeRows = () =>
  inSemester(state.courses).filter((c) => state.student === 'all' || c.student === state.student);
const visibleCourses = () =>
  scopeRows().filter((r) => filterCourses([courseWithYear(r)], state.filters, state.student).length > 0);
function tabClients() {
  const sem = semesterById(state.semester);
  const rows = termScopeRows(inSemester(state.courses));
  const term = state.filters.term;
  const list =
    state.semester === 'all'
      ? state.clients.filter((c) => !c.archived)
      : state.clients.filter(
          (c) =>
            rows.some((r) => r.student === c.name) ||
            (!c.archived &&
              c.year === sem?.year &&
              (term !== 'all'
                ? c.terms.includes(term)
                : c.terms.some((t) => sem.sessions.some((s) => s.term === t))))
        );
  const selected = clientByName(state.student);
  if (selected && !list.includes(selected)) list.push(selected);
  return list;
}
const studentBadge = (name) =>
  `<span class="student-badge ${clientByName(name)?.color || 'teal'}">${esc(name)}</span>`;

function openDashboard(client = 'all', semester) {
  const target = dashHref({ client, semester: semester === undefined ? undefined : semesterParam(semester) });
  if (location.hash === target) route();
  else location.hash = target;
}
function semesterForCourse(course) {
  return (
    state.calendar.find(
      (s) => s.year === course.year && (s.name === course.term || s.sessions.some((x) => x.term === course.term))
    )?.id || 'all'
  );
}

/* ---------- Persistence ---------- */
function backupData() {
  const { clients, courses, calendar, imports } = state;
  return { version: 3, calendarSeedVersion: 2, imports, clients, courses, calendar };
}
function persist() {
  try {
    const data = readWorkspace(backupData());
    if (!storage.save(data)) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      storage.localStatus(true);
    }
    state.storageFailed = false;
    return true;
  } catch (error) {
    state.storageFailed = true;
    if (storage.local) storage.localStatus(false);
    toast('Could not save these edits. ' + error.message + ' Export a backup to keep them.', true);
    return false;
  }
}
function saveAndRender() {
  const saved = persist();
  renderAll();
  return saved;
}

/* ---------- Routing ---------- */
function resetFilters() {
  state.filters = { ...DEFAULT_FILTERS };
  state.selected.clear();
  $('#search').value = '';
  document.querySelectorAll('[data-filter]').forEach((select) => (select.value = 'all'));
}
function route(refresh = false) {
  if (!ready) return;
  const [raw, query] = location.hash.slice(1).split('?');
  const page = raw === 'records' ? 'dashboard' : raw;
  state.page = PAGES.includes(page) ? page : 'dashboard';
  if (!refresh) {
    const params = new URLSearchParams(query);
    state.student = clientByName(params.get('client'))?.name || 'all';
    const semester = params.get('semester');
    state.semester = semester === 'all' ? 'all' : semesterById(semester)?.id || defaultSemester();
    resetFilters();
    if (COURSE_TERMS.includes(params.get('term'))) state.filters.term = params.get('term');
  }
  if (state.student !== 'all' && !clientByName(state.student)) state.student = 'all';
  if (state.semester !== 'all' && !semesterById(state.semester)) state.semester = defaultSemester();
  document.querySelectorAll('[data-page]').forEach((section) => (section.hidden = section.dataset.page !== state.page));
  document.querySelectorAll('[data-nav]').forEach((a) => {
    if (a.dataset.nav === state.page) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  document.title =
    (state.page === 'dashboard' && state.student !== 'all' ? state.student : TITLES[state.page]) + ' · TrackPace';
  renderAll();
}

/* ---------- Rendering ---------- */
function renderAll() {
  if (!ready) return;
  $('#current-cgpa').textContent =
    metrics(state.courses.filter((c) => state.student === 'all' || c.student === state.student)).cgpa?.toFixed(2) || 'N/A';
  if (state.page === 'dashboard') renderDashboard();
  if (state.page === 'clients')
    $('#directory-list').innerHTML = renderDirectory(state, $('#client-search').value, state.clientScope);
  if (state.page === 'courses') {
    $('#history-stats').innerHTML = historyStats(state.courses);
    $('#history-list').innerHTML = renderHistory(state.courses, $('#library-search').value, state.libraryScope);
  }
  if (state.page === 'calendar') {
    const years = calendarYears(state.calendar);
    if (!years.includes(state.calendarYear)) {
      const anchor = semesterById(defaultSemester());
      state.calendarYear = anchor ? academicYear(anchor) : years.at(-1);
    }
    $('#calendar-page').innerHTML = renderCalendarPage(state.calendar, todayISO(), state.calendarYear);
  }
  syncSegmented('#client-scope', 'scope', state.clientScope);
  syncSegmented('#library-scope', 'scope', state.libraryScope);
}
function syncSegmented(selector, key, value) {
  document.querySelectorAll(selector + ' [data-' + key + ']').forEach((b) =>
    b.setAttribute('aria-pressed', String(b.dataset[key] === value))
  );
}

function dashboardSubtitle(today) {
  const { current, next } = sessionAgenda(state.calendar, today);
  const date = formatDate(today, { weekday: 'long', month: 'long', day: 'numeric' });
  if (current) return `${date} · ${current.season} ${current.year}, session ${current.term.slice(-1)} ends ${formatDate(current.end)}`;
  if (next) return `${date} · Between sessions. ${next.season} ${next.term.slice(-1)} starts ${formatDate(next.start)}`;
  return date;
}

function renderDashboard() {
  const today = todayISO();
  $('#dashboard-sub').textContent = dashboardSubtitle(today);
  $('#semester-selector').innerHTML =
    `<option value="all">All semesters</option>` +
    [...sortedCalendar()]
      .reverse()
      .map(
        (s) =>
          `<option value="${s.id}">${s.name} ${s.year}${s.sessions[0].start <= today && today <= s.sessions[1].end ? ' · now' : ''}</option>`
      )
      .join('');
  $('#semester-selector').value = state.semester;

  const inScope = termScopeRows(inSemester(state.courses));
  const clients = tabClients();
  const semester = semesterParam();
  const term = state.filters.term !== 'all' ? state.filters.term : undefined;
  $('#client-tabs').innerHTML =
    `<a class="tab" href="${esc(dashHref({ semester, term }))}"${state.student === 'all' ? ' aria-current="page"' : ''}>All courses <span class="count">${inScope.length}</span></a>` +
    clients
      .map(
        (c) =>
          `<a class="tab" href="${esc(dashHref({ client: c.name, semester, term }))}"${
            state.student === c.name ? ' aria-current="page"' : ''
          }><i class="dot ${c.color}" aria-hidden="true"></i>${esc(c.name)} <span class="count">${
            inScope.filter((r) => r.student === c.name).length
          }</span></a>`
      )
      .join('');

  const client = clientByName(state.student);
  $('#client-overview').hidden = !client;
  $('#client-overview').innerHTML = client
    ? renderClientOverview(client, state.courses.filter((c) => c.student === client.name))
    : '';
  const semObj = state.semester === 'all' ? null : semesterById(state.semester);
  $('#dashboard-cards').innerHTML = renderCards({
    rows: termScopeRows(scopeRows()),
    clients,
    selected: state.student,
    allCourses: state.courses,
    semester: semObj,
    semesterParam: semester,
    calendar: state.calendar,
    today,
  });

  const rows = scopeRows();
  const present = new Set(rows.map((r) => r.term || 'unset'));
  if (semObj) semObj.sessions.forEach((s) => present.add(s.term));
  if (state.filters.term !== 'all') present.add(state.filters.term);
  const showDegreeFilter =
    state.student !== 'all'
      ? clientDegrees(client).length > 1
      : clients.some((c) => clientDegrees(c).length > 1);
  $('#degree-filter-wrap').hidden = !showDegreeFilter;
  if (!showDegreeFilter && state.filters.degree !== 'all') state.filters.degree = 'all';
  const terms = [...COURSE_TERMS.filter((t) => present.has(t)), ...(present.has('unset') ? ['unset'] : [])];
  $('#term-chips').innerHTML = ['all', ...terms]
    .map(
      (t) =>
        `<button type="button" data-term="${t}" aria-pressed="${state.filters.term === t}">${
          t === 'all' ? 'All terms' : t === 'unset' ? 'Not set' : esc(termShort(t))
        }</button>`
    )
    .join('');
  document.querySelectorAll('[data-filter]').forEach((el) => (el.value = state.filters[el.dataset.filter]));
  renderResults();
}

const fieldConfig = {
  degree: { values: DEGREES, empty: 'Set degree', label: 'Degree' },
  term: { values: COURSE_TERMS, empty: 'Set term', label: 'Term' },
  status: { values: STATUSES, empty: 'Set status', label: 'Status' },
  grade: { values: GRADE_LETTERS, empty: 'Set grade', label: 'Grade' },
  paymentStatus: { values: PAYMENTS, empty: 'Set payment', label: 'Payment' },
  paidToFahad: { values: FAHAD, empty: 'Set', label: 'Paid to Fahad' },
};
function fieldSelect(course, field) {
  const config = fieldConfig[field];
  const client = clientByName(course.student);
  const degrees = clientDegrees(client);
  const value = field === 'degree' && degrees.length === 1 ? degrees[0].degree : course[field];
  const allowed = field === 'degree' && degrees.length > 1 ? degrees.map((d) => d.degree) : config.values;
  let tone = !value ? ' is-empty' : '';
  if (field === 'term' && value)
    tone += value.endsWith('-1') ? ' is-term-1' : value.endsWith('-2') ? ' is-term-2' : ' is-term';
  if (field === 'degree' && value) tone += ' is-term';
  if (field === 'status') {
    if (value === 'Completed') tone += ' is-good';
    else if (metrics([course]).inProgress) tone += ' is-warm';
    else if (value === 'Registered') tone += ' is-info';
    else if (value === 'Planned') tone += ' is-planned';
  }
  if (field === 'grade' && value) {
    if (value === 'A+' || value === 'A') tone += ' is-good';
    else if (value === 'A-') tone += ' is-grade';
    else if (value === 'B+' || value === 'B') tone += ' is-info';
    else tone += ' is-planned';
  }
  if (['paymentStatus', 'paidToFahad'].includes(field) && value) {
    if (['Paid', 'Paid in advance'].includes(value)) tone += ' is-good';
    else if (value === 'Unpaid') tone += ' is-danger';
    else tone += ' is-warm';
  }
  const label = `${config.label} for ${esc(course.course)}, ${esc(course.student)}`;
  return `<select class="field-select${tone}" data-id="${course.id}" data-field="${field}" aria-label="${label}"${
    field === 'degree' && degrees.length === 1 ? ' disabled' : ''
  }>${options(allowed, value, config.empty)}</select>`;
}
const amountInput = (course) =>
  `<span class="amount-control"><span aria-hidden="true">$</span><input class="amount-field" type="number" inputmode="decimal" min="0" max="100000000" step="0.01" value="${
    course.paymentAmount ?? ''
  }" placeholder="—" data-id="${course.id}" data-field="paymentAmount" aria-label="Payment amount for ${esc(course.course)}, ${esc(
    course.student
  )}"></span>`;
const actionButtons = (course) =>
  `<div class="row-actions"><button class="icon-button" data-edit="${course.id}" aria-label="Edit ${esc(course.course)}, ${esc(
    course.student
  )}" title="Edit">${icon('edit')}</button><button class="icon-button danger" data-delete="${course.id}" aria-label="Delete ${esc(
    course.course
  )}, ${esc(course.student)}" title="Delete">${icon('trash')}</button></div>`;

const SORT_ORDERS = {
  term: COURSE_TERMS,
  status: STATUSES,
  grade: GRADE_LETTERS,
  paymentStatus: PAYMENTS,
  paidToFahad: FAHAD,
};
function sortCourses(courses) {
  const { key, dir } = state.sort;
  if (!key) return courses;
  const factor = dir === 'asc' ? 1 : -1;
  const order = SORT_ORDERS[key];
  return [...courses].sort((a, b) => {
    const va = a[key], vb = b[key];
    const emptyA = va === '' || va == null, emptyB = vb === '' || vb == null;
    if (emptyA && emptyB) return 0;
    if (emptyA) return 1;
    if (emptyB) return -1;
    if (key === 'paymentAmount') return (va - vb) * factor;
    if (order) return (order.indexOf(va) - order.indexOf(vb)) * factor;
    return String(va).localeCompare(String(vb), undefined, { numeric: true, sensitivity: 'base' }) * factor;
  });
}
const SORT_COLUMNS = [
  ['course', 'Course', ''],
  ['student', 'Client', ''],
  ['term', 'Term', ''],
  ['status', 'Status', ''],
  ['grade', 'Grade', ''],
  ['paymentStatus', 'Payment', ''],
  ['paymentAmount', 'Amount', 'col-amount'],
  ['paidToFahad', 'To Fahad', ''],
];
function sortHeader([key, label, cls]) {
  const active = state.sort.key === key;
  const ariaSort = active ? (state.sort.dir === 'asc' ? 'ascending' : 'descending') : 'none';
  const dirClass = active ? ` is-${state.sort.dir}` : '';
  return `<th${cls ? ` class="${cls}"` : ''} aria-sort="${ariaSort}"><button type="button" class="sort-btn${dirClass}" data-sort="${key}"><span>${label}</span><svg class="sort-arrows" viewBox="0 0 10 14" aria-hidden="true"><path class="up" d="M5 1.5 8.5 5.5H1.5Z"/><path class="down" d="M5 12.5 1.5 8.5h7Z"/></svg></button></th>`;
}

function renderTable(courses) {
  const rows = sortCourses(courses);
  const all = rows.length && rows.every((c) => state.selected.has(c.id));
  return `<div class="table-panel"><table class="course-table"><thead><tr>
    <th class="col-select"><input type="checkbox" data-select-all aria-label="Select all visible courses"${all ? ' checked' : ''}></th>
    <th class="col-number">#</th>${SORT_COLUMNS.map(sortHeader).join('')}<th class="col-actions"><span class="sr-only">Actions</span></th>
  </tr></thead><tbody>${rows
    .map(
      (course, index) => `<tr class="${state.selected.has(course.id) ? 'is-selected' : ''}">
      <td class="col-select"><input type="checkbox" data-select="${course.id}" aria-label="Select ${esc(course.course)}, ${esc(
        course.student
      )}"${state.selected.has(course.id) ? ' checked' : ''}></td>
      <td class="col-number">${index + 1}</td>
      <td><button class="course-link" data-edit="${course.id}"><b>${esc(course.course)}</b>${
        course.title ? `<small>${esc(course.title)}</small>` : ''
      }</button></td>
      <td>${studentBadge(course.student)}</td>
      <td>${fieldSelect(course, 'term')}</td><td>${fieldSelect(course, 'status')}</td><td>${fieldSelect(course, 'grade')}</td>
      <td>${fieldSelect(course, 'paymentStatus')}</td><td class="col-amount">${amountInput(course)}</td>
      <td>${fieldSelect(course, 'paidToFahad')}</td><td class="col-actions">${actionButtons(course)}</td></tr>`
    )
    .join('')}</tbody></table></div>`;
}
const emptyState = (symbol, title, text, action, label) =>
  `<div class="empty-state">${icon(symbol)}<h2>${title}</h2><p>${text}</p>${
    action ? `<button class="button button-primary" data-action="${action}">${label}</button>` : ''
  }</div>`;

function renderResults() {
  const courses = visibleCourses();
  const scoped = scopeRows();
  const hasFilters = Object.keys(DEFAULT_FILTERS).some((f) => state.filters[f] !== DEFAULT_FILTERS[f]);
  $('#result-count').innerHTML = `Showing <b>${courses.length}</b> of ${scoped.length}`;
  $('#clear-filters').hidden = !hasFilters;
  const results = $('#course-results');
  if (!state.clients.length)
    results.innerHTML = emptyState('user', 'Add your first client', 'Set their degree, terms, year, and course rate, then add courses.', 'add-client', 'Add client');
  else if (!scoped.length && state.semester !== 'all')
    results.innerHTML = emptyState(
      'calendar',
      state.student === 'all' ? 'No courses in this semester' : `No courses for ${esc(state.student)} in this semester`,
      'Add a course here, or switch to All semesters to see every record.',
      'show-all-semesters',
      'Show all semesters'
    );
  else if (!courses.length)
    results.innerHTML = hasFilters
      ? emptyState('search', 'No matching courses', 'Try a different search or clear your filters.', 'clear-filters', 'Clear filters')
      : emptyState('book', 'No courses yet', 'Add a course to start tracking progress, grades, and payments.', 'add-course', 'Add course');
  else results.innerHTML = renderTable(courses);
  document.querySelectorAll('[data-select-all]').forEach((input) => {
    const ids = [...input.closest('table').querySelectorAll('[data-select]')].map((c) => c.dataset.select);
    const selected = ids.filter((id) => state.selected.has(id)).length;
    input.checked = selected === ids.length && selected > 0;
    input.indeterminate = selected > 0 && selected < ids.length;
  });
  $('#bulk-toolbar').hidden = state.selected.size === 0;
  $('#selection-count').textContent = state.selected.size + ' selected';
}

/* ---------- Feedback ---------- */
function toast(message, error = false, action = null) {
  if (state.storageFailed && !error) return;
  clearTimeout(toastTimer);
  const element = $('#toast');
  element.textContent = message;
  if (action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'toast-action';
    button.textContent = action.label;
    button.addEventListener('click', action.run, { once: true });
    element.append(button);
  }
  element.classList.toggle('is-error', error);
  element.hidden = false;
  toastTimer = setTimeout(() => (element.hidden = true), action ? 12000 : error ? 6500 : 3000);
}
function confirmAction(title, message, button, callback, destructive = false) {
  $('#confirm-title').textContent = title;
  $('#confirm-message').textContent = message;
  $('#confirm-action').textContent = button;
  $('#confirm-action').className = 'button ' + (destructive ? 'button-danger' : 'button-primary');
  confirmCallback = callback;
  $('#confirm-dialog').showModal();
  $('#confirm-dialog [data-close]').focus();
}

/* ---------- Controls ---------- */
function populateControls() {
  for (const [id, values, label] of [
    ['filter-status', STATUSES, 'All statuses'],
    ['filter-grade', GRADE_LETTERS, 'All grades'],
    ['filter-payment', PAYMENTS, 'All payments'],
    ['filter-fahad', FAHAD, 'All'],
    ['filter-degree', DEGREES, 'All degrees'],
  ])
    $('#' + id).innerHTML =
      `<option value="all">${label}</option>` +
      values.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('') +
      '<option value="unset">Not set</option>';
  populateClientOptions();
  for (const [id, values] of [
    ['course-term', COURSE_TERMS],
    ['course-status', STATUSES],
    ['course-grade', GRADE_LETTERS],
    ['course-payment', PAYMENTS],
    ['course-fahad', FAHAD],
    ['course-degree', DEGREES],
  ])
    $('#' + id).innerHTML = options(values);
  syncBulkControl();
  $('#grade-rows').innerHTML = gradeRows();
}
function syncBulkControl() {
  const field = $('#bulk-field').value;
  const select = $('#bulk-value');
  const num = $('#bulk-number');
  if (field === 'year' || field === 'paymentAmount') {
    select.hidden = true;
    num.hidden = false;
    num.value = '';
    if (field === 'year') {
      num.min = '2000';
      num.max = '2100';
      num.step = '1';
      num.placeholder = 'e.g. 2027';
    } else {
      num.min = '0';
      num.max = '100000000';
      num.step = '0.01';
      num.placeholder = 'e.g. 130';
    }
  } else {
    num.hidden = true;
    select.hidden = false;
    const list = {
      status: STATUSES,
      term: COURSE_TERMS,
      grade: GRADE_LETTERS,
      paymentStatus: PAYMENTS,
      paidToFahad: FAHAD,
      degree: DEGREES,
    }[field];
    select.innerHTML = options(list);
  }
}
function populateClientOptions() {
  const select = $('#course-student');
  const previous = select.value;
  select.innerHTML = state.clients
    .filter((c) => !c.archived || c.name === previous || c.name === state.student)
    .map((c) => `<option value="${esc(c.name)}">${esc(c.name)}</option>`)
    .join('');
  if (state.clients.some((c) => c.name === previous)) select.value = previous;
}

/* ---------- Course dialog ---------- */
function openCourse(id = null) {
  if (!state.clients.length) {
    openClient();
    toast('Add a client before adding a course.');
    return;
  }
  state.editing = id;
  state.courseEditedFields.clear();
  const form = $('#course-form');
  form.reset();
  $('#form-error').hidden = true;
  const course = id ? state.courses.find((item) => item.id === id) : null;
  populateClientOptions();
  if (course) {
    if (![...$('#course-student').options].some((o) => o.value === course.student))
      $('#course-student').insertAdjacentHTML('beforeend', `<option value="${esc(course.student)}">${esc(course.student)}</option>`);
    for (const field of ['course', 'title', 'instructor', 'student', 'term', 'status', 'grade', 'paymentStatus', 'paymentAmount', 'paidToFahad', 'year', 'degree'])
      form.elements.namedItem(field).value = course[field] ?? '';
  } else {
    if (state.student !== 'all') form.elements.namedItem('student').value = state.student;
    applyCourseClientDefaults(false);
  }
  updateCourseDegreeControl(course);
  updateCourseRateHint();
  $('#course-dialog-title').textContent = course ? 'Course details' : 'Add course';
  $('#course-submit').textContent = course ? 'Save changes' : 'Add course';
  $('#delete-current-course').hidden = !id;
  const history = $('#course-history');
  history.hidden = !id;
  history.innerHTML = id
    ? '<h3>Status history</h3>' +
      (course.history?.length
        ? '<ol>' +
          course.history
            .slice()
            .reverse()
            .map(
              (h) =>
                `<li><b>${esc(h.status || 'Status cleared')}</b><time datetime="${h.at}">${esc(new Date(h.at).toLocaleString())}</time></li>`
            )
            .join('') +
          '</ol>'
        : '<p>No dated status changes recorded.</p>')
    : '';
  $('#course-dialog').showModal();
  $('#course-code').focus();
}
function updateCourseDegreeControl(course = null) {
  const client = clientByName($('#course-student').value);
  const degrees = clientDegrees(client);
  const select = $('#course-degree');
  const hint = $('#course-degree-hint');
  if (degrees.length === 1) {
    select.innerHTML = `<option value="${esc(degrees[0].degree)}">${esc(degrees[0].degree)}’s</option>`;
    select.value = degrees[0].degree;
    select.disabled = true;
    hint.textContent = 'Assigned to the only degree on this client.';
  } else if (degrees.length > 1) {
    select.disabled = false;
    select.innerHTML = options(degrees.map((d) => d.degree), course?.degree || '', 'Select degree');
    if (!course) {
      const term = $('#course-term').value;
      const year = Number($('#course-year').value) || null;
      const matched = degrees.find((d) => d.terms.includes(term) && (d.year === null || year === null || d.year === year));
      if (matched) select.value = matched.degree;
    }
    hint.textContent = 'Client has multiple degrees; assign this course to one.';
  } else {
    select.disabled = false;
    select.innerHTML = options(DEGREES, course?.degree || '', 'Not set');
    hint.textContent = '';
  }
}
function updateCourseRateHint() {
  const client = clientByName($('#course-student').value);
  $('#course-rate-hint').textContent =
    client?.rate == null ? 'No default rate for this client.' : 'Client default: ' + currency(client.rate);
}
function applyCourseClientDefaults(preserveEdits = true) {
  const client = clientByName($('#course-student').value);
  if (!client) return;
  const semester = workingSemester();
  const today = todayISO();
  const session =
    semester?.sessions.find((s) => state.filters.term === s.term) ||
    semester?.sessions.find((s) => s.start <= today && today <= s.end) ||
    semester?.sessions.find((s) => s.start > today) ||
    semester?.sessions[0];
  const defaults = courseDefaultsForClient(client, session?.term || '');
  const values = {
    term: defaults.term || session?.term || '',
    year: defaults.year ?? semester?.year ?? Number(today.slice(0, 4)),
    paymentAmount: defaults.paymentAmount ?? '',
  };
  for (const [field, value] of Object.entries(values)) {
    const input = $('#course-form').elements.namedItem(field);
    if (!preserveEdits || !state.courseEditedFields.has(field)) input.value = value;
  }
}
$('#course-student').addEventListener('change', () => {
  if (!state.editing) applyCourseClientDefaults();
  updateCourseDegreeControl();
  updateCourseRateHint();
});
for (const eventName of ['input', 'change'])
  $('#course-form').addEventListener(eventName, (event) => {
    if (['term', 'year', 'paymentAmount'].includes(event.target.name)) state.courseEditedFields.add(event.target.name);
  });
$('#delete-current-course').onclick = () => {
  if (state.editing) deleteCourses([state.editing]);
};
function deleteCourses(ids) {
  confirmAction(
    ids.length === 1 ? 'Delete this course?' : 'Delete ' + ids.length + ' courses?',
    'The selected course records will be removed from your workspace. Export a backup first if you want to keep a copy.',
    'Delete',
    () => {
      if (ids.includes(state.editing)) {
        $('#course-dialog').close();
        state.editing = null;
      }
      state.courses = state.courses.filter((course) => !ids.includes(course.id));
      ids.forEach((id) => state.selected.delete(id));
      saveAndRender();
      toast(ids.length === 1 ? 'Course deleted' : ids.length + ' courses deleted');
    },
    true
  );
}
$('#course-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const raw = Object.fromEntries(new FormData(event.target));
  const client = clientByName(raw.student);
  const degrees = clientDegrees(client);
  const degree = degrees.length === 1 ? degrees[0].degree : raw.degree || '';
  const record = {
    ...raw,
    degree,
    id: state.editing || crypto.randomUUID(),
    course: raw.course.trim().replace(/\s+/g, ' '),
    credits: 3,
    paymentAmount: raw.paymentAmount === '' ? null : Number(raw.paymentAmount),
    year: raw.year === '' ? null : Number(raw.year),
  };
  try {
    const previous = state.courses.find((item) => item.id === state.editing);
    if (!previous && state.courses.length >= 5000) throw new Error('This tracker supports up to 5,000 course records.');
    const validated = validateCourses([withStatusHistory(previous, record)], state.clients)[0];
    const wasEditing = Boolean(state.editing);
    if (wasEditing) state.courses = state.courses.map((c) => (c.id === state.editing ? validated : c));
    else state.courses.push(validated);
    $('#course-dialog').close();
    saveAndRender();
    if (!wasEditing) openDashboard(validated.student, semesterForCourse(validated));
    toast(wasEditing ? 'Course updated' : 'Course added');
  } catch (error) {
    $('#form-error').textContent = error.message;
    $('#form-error').hidden = false;
  }
});

/* ---------- Client dialog ---------- */
function renderDegreeCard(entry, index, total) {
  return `<div class="degree-card" data-degree-index="${index}">
    <div class="degree-card-head">
      <label>Degree level
        <select class="deg-level">
          ${total === 1 ? '<option value="">Not set</option>' : ''}
          <option value="Bachelor"${entry.degree === 'Bachelor' ? ' selected' : ''}>Bachelor’s</option>
          <option value="Master"${entry.degree === 'Master' ? ' selected' : ''}>Master’s</option>
        </select>
      </label>
      <label>Year
        <input class="deg-year" type="number" min="2000" max="2100" step="1" placeholder="Not set" inputmode="numeric" value="${
          entry.year ?? ''
        }" />
      </label>
      <label>Rate ($)
        <input class="deg-rate" type="number" min="0" max="100000000" step="0.01" placeholder="e.g. 130" inputmode="decimal" value="${
          entry.rate ?? ''
        }" />
      </label>
      ${total > 1 ? `<button type="button" class="icon-button danger" data-remove-degree="${index}" aria-label="Remove degree" title="Remove degree">${icon('trash')}</button>` : ''}
    </div>
    <div class="chip-options">${TERMS.map(
      (term) =>
        `<label class="chip-option"><input type="checkbox" class="deg-term" value="${term}"${
          entry.terms.includes(term) ? ' checked' : ''
        }><span>${termShort(term)}</span></label>`
    ).join('')}</div>
  </div>`;
}
function readDegreeCards() {
  return [...document.querySelectorAll('#client-degrees .degree-card')].map((card) => ({
    degree: card.querySelector('.deg-level').value,
    year: card.querySelector('.deg-year').value === '' ? null : Number(card.querySelector('.deg-year').value),
    rate: card.querySelector('.deg-rate').value === '' ? null : Number(card.querySelector('.deg-rate').value),
    terms: [...card.querySelectorAll('.deg-term:checked')].map((cb) => cb.value),
  }));
}
function renderDegreeCards(list) {
  $('#client-degrees').innerHTML = list.map((d, i) => renderDegreeCard(d, i, list.length)).join('');
  $('#add-degree-btn').hidden = list.length >= DEGREES.length;
}
$('#add-degree-btn').addEventListener('click', () => {
  const current = readDegreeCards();
  const used = new Set(current.map((d) => d.degree));
  const nextLevel = DEGREES.find((d) => !used.has(d)) || 'Master';
  const semester = workingSemester();
  const today = todayISO();
  renderDegreeCards([...current, { degree: nextLevel, year: semester?.year ?? Number(today.slice(0, 4)), rate: null, terms: [] }]);
});
$('#client-degrees').addEventListener('click', (event) => {
  const btn = event.target.closest('[data-remove-degree]');
  if (!btn) return;
  const idx = Number(btn.dataset.removeDegree);
  const current = readDegreeCards().filter((_, i) => i !== idx);
  renderDegreeCards(current);
});

function openClient(name = null) {
  const client = name ? clientByName(name) : null;
  state.editingClient = client?.name || null;
  $('#client-form').reset();
  $('#client-error').hidden = true;
  const semester = workingSemester();
  const today = todayISO();
  const session = semester?.sessions.find((s) => s.start <= today && today <= s.end);
  const existingDegrees = client ? clientDegrees(client) : [];
  const initialDegrees = existingDegrees.length
    ? existingDegrees
    : [
        {
          degree: client?.degree || '',
          year: client ? (client.year ?? null) : (semester?.year ?? Number(today.slice(0, 4))),
          rate: client?.rate ?? null,
          terms: client ? client.terms : session ? [session.term] : [],
        },
      ];
  renderDegreeCards(initialDegrees);
  $('#client-name').value = client?.name || '';
  $('#client-title').textContent = client ? 'Edit client' : 'Add client';
  $('#client-submit').textContent = client ? 'Save client' : 'Add client';
  const preferred = client?.color || COLORS[state.clients.length % COLORS.length];
  $('#client-colors').innerHTML = COLORS.map(
    (color) =>
      `<label class="color-option ${color}" title="${color}"><input type="radio" name="color" value="${color}"${
        color === preferred ? ' checked' : ''
      }><span class="color-swatch"></span><span class="sr-only">${color}</span></label>`
  ).join('');
  $('#client-dialog').showModal();
  $('#client-name').focus();
}
$('#client-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    const name = String(form.get('name')).trim().replace(/\s+/g, ' ');
    const previous = state.editingClient;
    const existing = clientByName(previous);
    const rawDegrees = readDegreeCards();
    const isUnsetSingle = rawDegrees.length === 1 && rawDegrees[0].degree === '';
    const client = {
      ...(existing?.archived ? { archived: true } : {}),
      name,
      color: form.get('color'),
      ...(isUnsetSingle
        ? {
            degree: '',
            terms: rawDegrees[0].terms,
            year: rawDegrees[0].year,
            rate: rawDegrees[0].rate,
          }
        : {
            degrees: rawDegrees,
          }),
    };
    const clients = validateClients(
      previous ? state.clients.map((item) => (item.name === previous ? client : item)) : [...state.clients, client]
    );
    const savedClient = clients.find((c) => c.name === name);
    const savedDegrees = clientDegrees(savedClient);
    const soleDegree = savedDegrees.length === 1 ? savedDegrees[0].degree : '';
    const courses = validateCourses(
      state.courses.map((course) => {
        if (course.student !== previous) return course;
        const matchedDegree =
          savedDegrees.find((d) => d.terms.includes(course.term) && (d.year === null || course.year === null || d.year === course.year)) ||
          savedDegrees[0];
        return {
          ...course,
          student: name,
          degree: soleDegree || course.degree || matchedDegree?.degree || '',
          term: course.term || matchedDegree?.terms[0] || '',
          year: course.year ?? matchedDegree?.year ?? null,
          paymentAmount: course.paymentAmount ?? matchedDegree?.rate ?? null,
        };
      }),
      clients
    );
    state.clients = clients;
    state.courses = courses;
    state.selected.clear();
    $('#client-dialog').close();
    saveAndRender();
    populateClientOptions();
    openDashboard(name, previous ? state.semester : undefined);
    toast(previous ? 'Client updated' : 'Client added');
  } catch (error) {
    $('#client-error').textContent = error.message;
    $('#client-error').hidden = false;
  }
});
function deleteClient(name) {
  const client = clientByName(name);
  if (!client) return;
  const count = state.courses.filter((course) => course.student === name).length;
  confirmAction(
    'Delete ' + name + '?',
    count
      ? `This also removes ${countLabel(count, 'course record')} belonging to this client. You can undo right after deleting, or export a backup first.`
      : 'This removes the client from your tracker. You can undo right after deleting.',
    count ? 'Delete client & courses' : 'Delete client',
    () => {
      const previous = {
        client: structuredClone(client),
        courses: structuredClone(state.courses.filter((course) => course.student === name)),
      };
      const remaining = removeClientData(state.clients, state.courses, name);
      state.clients = remaining.clients;
      state.courses = remaining.courses;
      state.student = 'all';
      state.selected.clear();
      populateClientOptions();
      const saved = saveAndRender();
      location.hash = '#clients';
      if (saved)
        toast(name + ' deleted.', false, {
          label: 'Undo',
          run: () => {
            try {
              const restored = restoreClientData(state.clients, state.courses, previous.client, previous.courses);
              state.clients = restored.clients;
              state.courses = restored.courses;
              populateClientOptions();
              saveAndRender();
              openDashboard(previous.client.name, 'all');
              toast('Client restored.');
            } catch (error) {
              toast(error.message, true);
            }
          },
        });
    },
    true
  );
}

/* ---------- Calendar dialog ---------- */
function calendarLabels() {
  const name = $('#calendar-name').value;
  for (const n of [1, 2]) {
    $('#session-' + n + '-start-label').textContent = name + ' ' + n + ' starts';
    $('#session-' + n + '-end-label').textContent = name + ' ' + n + ' ends';
  }
}
function clearCalendarForm() {
  editingCalendar = null;
  $('#calendar-form').reset();
  $('#calendar-year').value = todayISO().slice(0, 4);
  $('#calendar-error').hidden = true;
  calendarLabels();
}
function renderCalendarList() {
  $('#calendar-list').innerHTML = state.calendar.length
    ? sortedCalendar()
        .reverse()
        .map(
          (s) =>
            `<div class="calendar-entry"><span><strong>${s.name} ${s.year}</strong><small>${formatDate(s.sessions[0].start)} – ${formatDate(
              s.sessions[1].end
            )}</small></span><div><button type="button" class="icon-button" data-calendar-edit="${s.id}" aria-label="Edit ${s.name} ${
              s.year
            }">${icon('edit')}</button><button type="button" class="icon-button danger" data-calendar-delete="${s.id}" aria-label="Delete ${
              s.name
            } ${s.year}">${icon('trash')}</button></div></div>`
        )
        .join('')
    : '<p class="calendar-empty">No dates yet. Set the start and end dates for both sessions below.</p>';
}
function openCalendar() {
  clearCalendarForm();
  renderCalendarList();
  $('#calendar-dialog').showModal();
}
function editCalendar(id) {
  const semester = semesterById(id);
  if (!semester) return;
  editingCalendar = id;
  $('#calendar-name').value = semester.name;
  $('#calendar-year').value = semester.year;
  const form = $('#calendar-form');
  form.elements.start1.value = semester.sessions[0].start;
  form.elements.end1.value = semester.sessions[0].end;
  form.elements.start2.value = semester.sessions[1].start;
  form.elements.end2.value = semester.sessions[1].end;
  $('#calendar-error').hidden = true;
  calendarLabels();
  $('#calendar-name').focus();
}
function deleteCalendar(id) {
  const semester = semesterById(id);
  confirmAction(
    `Remove ${semester.name} ${semester.year} dates?`,
    'This removes these calendar dates. Your courses and payments are kept.',
    'Remove dates',
    () => {
      state.calendar = state.calendar.filter((item) => item.id !== id);
      clearCalendarForm();
      renderCalendarList();
      saveAndRender();
      toast('Semester dates removed');
    },
    true
  );
}
$('#calendar-clear').addEventListener('click', clearCalendarForm);
$('#calendar-name').addEventListener('change', calendarLabels);
$('#calendar-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.target));
  const semester = {
    id: editingCalendar || crypto.randomUUID(),
    name: data.name,
    year: Number(data.year),
    sessions: [
      { term: data.name + '-1', start: data.start1, end: data.end1 },
      { term: data.name + '-2', start: data.start2, end: data.end2 },
    ],
  };
  try {
    const old = semesterById(editingCalendar);
    if (old)
      semester.sessions = semester.sessions.map((session, i) => {
        const prev = old.sessions[i];
        return prev.term === session.term && prev.start === session.start && prev.end === session.end
          ? { ...prev, ...session }
          : session;
      });
    state.calendar = validateCalendar([...state.calendar.filter((item) => item.id !== editingCalendar), semester]);
    clearCalendarForm();
    renderCalendarList();
    saveAndRender();
    toast('Semester dates saved');
  } catch (error) {
    $('#calendar-error').textContent = error.message;
    $('#calendar-error').hidden = false;
  }
});

/* ---------- Events ---------- */
document.addEventListener('click', (event) => {
  const menu = $('#workspace-menu');
  if (menu.open && (!menu.contains(event.target) || event.target.closest('.menu-panel button'))) menu.open = false;
  const button = event.target.closest('button');
  if (!button) return;
  const action = button.dataset.action;
  if (button.dataset.close) $('#' + button.dataset.close).close();
  if (button.dataset.sort) {
    const key = button.dataset.sort;
    if (state.sort.key !== key) state.sort = { key, dir: 'asc' };
    else if (state.sort.dir === 'asc') state.sort = { key, dir: 'desc' };
    else state.sort = { key: null, dir: 'asc' };
    renderResults();
    document.querySelector(`[data-sort="${key}"]`)?.focus({ preventScroll: true });
  }
  if (button.dataset.term) {
    state.filters.term = button.dataset.term;
    state.selected.clear();
    renderDashboard();
  }
  if (button.dataset.scope) {
    if (button.closest('#client-scope')) state.clientScope = button.dataset.scope;
    else state.libraryScope = button.dataset.scope;
    renderAll();
  }
  if (button.dataset.year) {
    state.calendarYear = Number(button.dataset.year);
    renderAll();
  }
  if (action === 'archive-client') {
    const client = clientByName(state.student);
    if (client) {
      client.archived = !client.archived;
      saveAndRender();
      toast(client.archived ? 'Client archived. Find them under Clients → Archived.' : 'Client restored');
    }
  }
  if (action === 'grade-scale') $('#grade-dialog').showModal();
  if (action === 'add-course') openCourse();
  if (action === 'add-client') openClient();
  if (action === 'edit-client') openClient(state.student);
  if (action === 'delete-client') deleteClient(state.student);
  if (action === 'calendar') openCalendar();
  if (action === 'show-all-semesters') openDashboard(state.student, 'all');
  if (action === 'clear-filters' || button.id === 'clear-filters') {
    resetFilters();
    renderDashboard();
  }
  if (button.dataset.calendarEdit) editCalendar(button.dataset.calendarEdit);
  if (button.dataset.calendarDelete) deleteCalendar(button.dataset.calendarDelete);
  if (button.dataset.edit) openCourse(button.dataset.edit);
  if (button.dataset.delete) deleteCourses([button.dataset.delete]);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && $('#workspace-menu').open) {
    $('#workspace-menu').open = false;
    $('#workspace-menu summary').focus();
  }
});
$('#search').addEventListener('input', (event) => {
  state.filters.search = event.target.value;
  state.selected.clear();
  renderResults();
});
document.querySelectorAll('[data-filter]').forEach((select) =>
  select.addEventListener('change', (event) => {
    state.filters[event.target.dataset.filter] = event.target.value || 'all';
    state.selected.clear();
    renderResults();
  })
);
$('#semester-selector').addEventListener('change', (event) => openDashboard(state.student, event.target.value));
$('#course-results').addEventListener('change', (event) => {
  const target = event.target;
  if (target.dataset.field) {
    const course = state.courses.find((item) => item.id === target.dataset.id);
    if (!course) return;
    if (target.dataset.field === 'paymentAmount') {
      if (!target.validity.valid) {
        target.reportValidity();
        target.value = course.paymentAmount ?? '';
        return;
      }
      course.paymentAmount = target.value === '' ? null : Math.round(Number(target.value) * 100) / 100;
    } else if (target.dataset.field === 'status') {
      Object.assign(course, withStatusHistory(course, { ...course, status: target.value }));
    } else course[target.dataset.field] = target.value;
    saveAndRender();
    document
      .querySelector(`[data-id="${target.dataset.id}"][data-field="${target.dataset.field}"]`)
      ?.focus({ preventScroll: true });
  }
  if (target.dataset.select) {
    if (target.checked) state.selected.add(target.dataset.select);
    else state.selected.delete(target.dataset.select);
    renderResults();
    document.querySelector(`[data-select="${target.dataset.select}"]`)?.focus({ preventScroll: true });
  }
  if (target.hasAttribute('data-select-all')) {
    const tableIndex = [...document.querySelectorAll('.course-table')].indexOf(target.closest('table'));
    const ids = [...target.closest('table').querySelectorAll('[data-select]')].map((input) => input.dataset.select);
    ids.forEach((id) => (target.checked ? state.selected.add(id) : state.selected.delete(id)));
    renderResults();
    document.querySelectorAll('[data-select-all]')[tableIndex]?.focus({ preventScroll: true });
  }
});
$('#clear-selection').addEventListener('click', () => {
  state.selected.clear();
  renderResults();
});
$('#bulk-field').addEventListener('change', syncBulkControl);
$('#apply-bulk').addEventListener('click', () => {
  const field = $('#bulk-field').value;
  let value;
  if (field === 'year' || field === 'paymentAmount') {
    const input = $('#bulk-number');
    if (input.value !== '' && !input.validity.valid) {
      input.reportValidity();
      return;
    }
    value =
      input.value === ''
        ? null
        : field === 'year'
          ? Number(input.value)
          : Math.round(Number(input.value) * 100) / 100;
  } else {
    value = $('#bulk-value').value;
  }
  state.courses.forEach((course) => {
    if (!state.selected.has(course.id)) return;
    if (field === 'status') Object.assign(course, withStatusHistory(course, { ...course, status: value }));
    else if (field === 'degree') {
      if (value) course.degree = value;
      else delete course.degree;
    } else course[field] = value;
  });
  const count = state.selected.size;
  state.selected.clear();
  saveAndRender();
  toast(countLabel(count, 'course') + ' updated');
});
$('#delete-bulk').addEventListener('click', () => deleteCourses([...state.selected]));
$('#confirm-action').addEventListener('click', () => {
  const callback = confirmCallback;
  $('#confirm-dialog').close();
  confirmCallback = null;
  callback?.();
});
$('#confirm-dialog').addEventListener('close', () => (confirmCallback = null));
for (const id of ['client-search', 'library-search']) $('#' + id).addEventListener('input', renderAll);
document.querySelectorAll('dialog').forEach((dialog) =>
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)
      dialog.close();
  })
);

/* ---------- Backups and imports ---------- */
function exportData(data, label = 'backup') {
  const blob = new Blob([JSON.stringify({ ...data, exportedAt: new Date().toISOString() }, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob),
    link = document.createElement('a');
  link.href = url;
  link.download = `course-ledger-${label}-${todayISO()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('#export-button').addEventListener('click', () => exportData(backupData()));
$('#import-button').addEventListener('click', () => $('#import-file').click());
function importCourseList(list) {
  const { client, added, updated, skipped } = importClientCourses(state.clients, state.courses, list);
  if (!added && !updated) {
    toast('No changes to courses for ' + client.name + '.');
    return;
  }
  confirmAction(
    'Import courses for ' + client.name + '?',
    `${added} new, ${updated} with details filled in, ${skipped} skipped.`,
    'Import courses',
    () => {
      try {
        const result = importClientCourses(state.clients, state.courses, list);
        state.clients = result.clients;
        state.courses = result.courses;
        if (saveAndRender()) {
          openDashboard(result.client.name, 'all');
          toast('Imported courses for ' + result.client.name);
        }
      } catch (error) {
        toast(error.message, true);
      }
    }
  );
}
$('#import-file').addEventListener('change', async (event) => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 5 * 1024 * 1024) throw new Error('Choose a backup smaller than 5 MB.');
    const parsed = JSON.parse(await file.text());
    if (parsed?.type === 'course-list' && parsed.version === 1) {
      importCourseList(parsed);
      return;
    }
    if (parsed?.type === 'tracker-records') {
      const merged = mergePackage(backupData(), parsed);
      confirmAction(
        'Import private records?',
        merged.courses.length - state.courses.length + ' course records will be added. Previously imported batches are skipped.',
        'Import records',
        () => {
          Object.assign(state, mergePackage(backupData(), parsed));
          resetFilters();
          saveAndRender();
          toast('Records imported');
        }
      );
      return;
    }
    const backup = readWorkspace(parsed);
    confirmAction(
      'Restore this backup?',
      `Replace the workspace with ${backup.clients.length} clients, ${backup.courses.length} course records, and its academic calendar. Export your current workspace first to keep a copy.`,
      'Restore backup',
      () => {
        Object.assign(state, backup, { student: 'all' });
        resetFilters();
        saveAndRender();
        location.hash = '#dashboard';
        toast('Backup restored');
      }
    );
  } catch (error) {
    toast(error instanceof SyntaxError ? 'This file is not valid JSON. Choose an exported tracker backup.' : error.message, true);
  }
});

/* ---------- Storage connection ---------- */
function browserImportId() {
  const key = 'course-ledger:import-id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = 'browser-' + crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}
function localSnapshot() {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved ? readWorkspace(JSON.parse(saved)) : null;
}
async function openLocal() {
  const data = localSnapshot() ?? emptyWorkspace();
  const response = await fetch('/local-records.json', { cache: 'no-store', headers: { 'X-Course-Preview': '1' } });
  if (response.status === 404) return data;
  if (!response.ok) throw new Error('Could not read the local records.');
  const merged = mergePackage(data, await response.json());
  if (merged.imports.length !== data.imports.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  return merged;
}
function lock() {
  ready = false;
  clearTimeout(toastTimer);
  $('#toast').hidden = true;
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  $('#app-shell').hidden = true;
  Object.assign(state, emptyWorkspace(), { student: 'all', semester: 'all', editing: null, editingClient: null, storageFailed: false });
  state.selected.clear();
  for (const id of [
    'dashboard-cards',
    'client-tabs',
    'client-overview',
    'term-chips',
    'directory-list',
    'history-list',
    'history-stats',
    'course-results',
    'course-history',
    'calendar-page',
    'course-student',
  ])
    $('#' + id).replaceChildren();
  $('#course-form').reset();
  $('#client-form').reset();
}
const storage = connectStorage({
  openLocal,
  close: lock,
  snapshot: backupData,
  exportDraft: exportData,
  confirmDiscard: (message) => window.confirm(message),
  apply(data, shared) {
    const wasReady = ready;
    Object.assign(state, data, { storageFailed: false });
    state.selected.clear();
    ready = true;
    populateControls();
    route(wasReady);
    let canMigrate = false;
    try {
      canMigrate = Boolean(shared && localStorage.getItem(STORAGE_KEY) && !data.imports.includes(browserImportId()));
    } catch {}
    $('#migration-notice').hidden = !canMigrate;
  },
});
$('#migrate-browser').onclick = () => {
  try {
    const local = localSnapshot();
    if (!local) return;
    const importId = browserImportId();
    confirmAction(
      'Import this browser’s records?',
      `${local.clients.length} clients and ${local.courses.length} course records will be merged. Matching record IDs use this browser’s values. Other cloud records are kept.`,
      'Import records',
      () => {
        try {
          Object.assign(state, mergeBrowserWorkspace(backupData(), local));
          if (!state.imports.includes(importId)) state.imports.push(importId);
          if (saveAndRender()) {
            $('#migration-notice').hidden = true;
            toast('Browser records merged');
          }
        } catch (error) {
          toast(error.message, true);
        }
      }
    );
  } catch (error) {
    toast(error.message, true);
  }
};
window.addEventListener('hashchange', () => {
  if (ready) {
    route();
    window.scrollTo(0, 0);
  }
});
let lastCalendarDay = todayISO();
function refreshDay() {
  const now = todayISO();
  if (ready && lastCalendarDay !== now) {
    lastCalendarDay = now;
    route(true);
  }
}
setInterval(refreshDay, 60000);
document.addEventListener('visibilitychange', refreshDay);
