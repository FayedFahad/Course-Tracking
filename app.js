import {
  COLORS,
  GRADES,
  GRADE_LETTERS,
  TERMS,
  COURSE_TERMS,
  STATUSES,
  PAYMENTS,
  FAHAD,
  DEFAULT_FILTERS,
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
  STORAGE_KEY,
} from './workspace.js';
import {
  renderDashboard,
  renderDirectory,
  historyStats,
  renderHistory,
  renderCalendarPage,
} from './screens.js';
import {
  $,
  esc,
  icon,
  money as currency,
  todayISO,
  dateText as formatDate,
  options,
  countLabel,
} from './ui.js';
import { connectStorage } from './cloud.js';

const state = {
  ...emptyWorkspace(),
  page: 'dashboard',
  semester: 'all',
  student: 'all',
  filters: { ...DEFAULT_FILTERS },
  view: 'table',
  selected: new Set(),
  editing: null,
  editingClient: null,
  courseEditedFields: new Set(),
  storageFailed: false,
};
const activeSemester = () => currentSemester(state.calendar, todayISO());
const selectedSemester = () =>
  state.semester === 'current' ? activeSemester() : state.calendar.find((item) => item.id === state.semester);
const semesterScope = (rows) =>
  state.semester === 'all' ? rows : selectedSemester() ? coursesForSemester(rows, selectedSemester()) : [];
const scopedCourses = () =>
  state.courses.filter((c) => state.student === 'all' || c.student === state.student);
const visibleCourses = () => filterCourses(semesterScope(state.courses), state.filters, state.student);
const studentBadge = (name) =>
  `<span class="student-badge ${state.clients.find((c) => c.name === name)?.color || 'teal'}">${esc(name)}</span>`;
const studentName = studentBadge;
const titles = {
  dashboard: 'Dashboard',
  clients: 'Client directory',
  courses: 'Courses',
  records: 'Course records',
  calendar: 'Academic calendar',
};
let editingCalendar = null,
  toastTimer,
  confirmCallback = null,
  ready = false;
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
function resetFilters() {
  state.filters = { ...DEFAULT_FILTERS };
  state.selected.clear();
  $('#search').value = '';
  document.querySelectorAll('[data-filter]').forEach((select) => {
    select.value = 'all';
  });
}
function route(refresh = false) {
  if (!ready) return;
  const [page, query] = location.hash.slice(1).split('?');
  state.page = Object.hasOwn(titles, page) ? page : 'dashboard';
  if (!refresh) {
    const params = new URLSearchParams(query);
    state.student = state.clients.find((c) => c.name === params.get('client'))?.name || 'all';
    state.semester =
      state.calendar.find((s) => s.id === params.get('semester'))?.id ||
      (params.get('semester') === 'current' ? 'current' : 'all');
    resetFilters();
    if (COURSE_TERMS.includes(params.get('term'))) state.filters.term = params.get('term');
  }
  if (state.student !== 'all' && !state.clients.some((c) => c.name === state.student)) state.student = 'all';
  if (!['all', 'current'].includes(state.semester) && !selectedSemester()) state.semester = 'all';
  document.querySelectorAll('[data-page]').forEach((section) => {
    section.hidden = section.dataset.page !== state.page;
  });
  const nav = state.page === 'records' ? (state.student === 'all' ? 'courses' : 'clients') : state.page;
  document.querySelectorAll('[data-nav]').forEach((a) => {
    if (a.dataset.nav === nav) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  $('#page-title').textContent =
    state.page === 'records' && state.student !== 'all' ? state.student : titles[state.page];
  $('#page-kicker').textContent =
    state.page === 'dashboard'
      ? formatDate(todayISO(), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
      : {
          clients: 'All semesters',
          courses: 'All-time course history',
          records: 'Course records',
          calendar: 'UMPI · YourPace',
        }[state.page];
  const button = $('#page-action');
  button.dataset.action =
    state.page === 'clients' ? 'add-client' : state.page === 'calendar' ? 'calendar' : 'add-course';
  button.querySelector('span').textContent =
    state.page === 'clients' ? 'Add client' : state.page === 'calendar' ? 'Manage dates' : 'Add course';
  document.title = $('#page-title').textContent + ' · Course Ledger';
  renderAll();
}
function openRecords(client = 'all', semester = 'all') {
  const params = new URLSearchParams();
  if (client !== 'all') params.set('client', client);
  if (semester !== 'all') params.set('semester', semester);
  const target = '#records' + (params.size ? '?' + params : '');
  if (location.hash === target) route();
  else location.hash = target;
}
function renderAll() {
  if (!ready) return;
  $('#current-cgpa').textContent = metrics(scopedCourses()).cgpa?.toFixed(2) || 'N/A';
  if (state.page === 'dashboard') $('#dashboard-page').innerHTML = renderDashboard(state, todayISO());
  if (state.page === 'clients')
    $('#directory-list').innerHTML = renderDirectory(
      state,
      $('#client-search').value,
      $('#client-scope').value
    );
  if (state.page === 'courses') {
    $('#history-stats').innerHTML = historyStats(state.courses);
    $('#history-list').innerHTML = renderHistory(
      state.courses,
      $('#library-search').value,
      $('#library-scope').value
    );
  }
  if (state.page === 'calendar')
    $('#calendar-page').innerHTML = renderCalendarPage(state.calendar, todayISO());
  if (state.page === 'records') {
    renderClientOverview();
    renderYearOptions();
    $('#record-client').innerHTML =
      '<option value="all">All clients</option>' +
      state.clients.map((c) => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('');
    $('#record-client').value = state.student;
    $('#semester-selector').innerHTML =
      '<option value="all">All semesters</option><option value="current">Current semester</option>' +
      [...state.calendar]
        .reverse()
        .map((s) => `<option value="${s.id}">${s.name} ${s.year}</option>`)
        .join('');
    $('#semester-selector').value = state.semester;
    $('#filter-term').value = state.filters.term;
    const m = metrics(semesterScope(scopedCourses()));
    $('#record-metrics').innerHTML =
      `<span><b>${m.completed}</b> completed</span><span><b>${m.inProgress}</b> in progress</span><span><b>${currency(m.paidAmount)} / ${currency(m.totalAmount)}</b> settled</span><span><b>${currency(m.fahadAmount)}</b> paid to Fahad</span>`;
    renderResults();
  }
}
function saveAndRender() {
  const saved = persist();
  renderAll();
  return saved;
}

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
  toastTimer = setTimeout(
    () => {
      element.hidden = true;
    },
    action ? 12000 : error ? 6500 : 3000
  );
}

const fieldConfig = {
  term: { values: COURSE_TERMS, empty: '+ Select Term', label: 'Term' },
  status: { values: STATUSES, empty: '+ Set Status', label: 'Status' },
  grade: { values: GRADE_LETTERS, empty: '+ Set Grade', label: 'Grade' },
  paymentStatus: { values: PAYMENTS, empty: '+ Set Payment', label: 'Payment' },
  paidToFahad: { values: FAHAD, empty: '+ Set Status', label: 'Paid to Fahad' },
};

function fieldSelect(course, field) {
  const config = fieldConfig[field];
  let className = 'field-select' + (!course[field] ? ' is-empty' : '');
  if (field === 'term' && course.term) className += course.term.endsWith('-1') ? ' term-1' : ' term-2';
  if (field === 'status' && course.status === 'Completed') className += ' is-completed';
  if (field === 'status' && metrics([course]).inProgress) className += ' is-progress';
  if (['paymentStatus', 'paidToFahad'].includes(field) && ['Paid', 'Paid in advance'].includes(course[field]))
    className += ' is-paid';
  const select =
    '<select class="' +
    className +
    '" data-id="' +
    course.id +
    '" data-field="' +
    field +
    '" aria-label="' +
    config.label +
    ' for ' +
    esc(course.course) +
    ', ' +
    esc(course.student) +
    '">' +
    options(config.values, course[field], config.empty) +
    '</select>';
  return field === 'term'
    ? '<div class="term-field">' +
        select +
        '<button class="year-hint" data-edit="' +
        course.id +
        '" aria-label="Edit year for ' +
        esc(course.course) +
        '">' +
        (course.year || 'Set year') +
        '</button></div>'
    : select;
}

function amountInput(course) {
  return (
    '<span class="amount-control"><span aria-hidden="true">$</span><input class="amount-field" type="number" inputmode="decimal" min="0" max="100000000" step="0.01" value="' +
    (course.paymentAmount ?? '') +
    '" placeholder="Set amount" data-id="' +
    course.id +
    '" data-field="paymentAmount" aria-label="Payment amount for ' +
    esc(course.course) +
    ', ' +
    esc(course.student) +
    '"></span>'
  );
}
function actionButtons(course) {
  return (
    '<div class="row-actions"><button class="icon-button" data-edit="' +
    course.id +
    '" aria-label="Edit ' +
    esc(course.course) +
    ', ' +
    esc(course.student) +
    '" title="Edit course">' +
    icon('edit') +
    '</button><button class="icon-button delete-button" data-delete="' +
    course.id +
    '" aria-label="Delete ' +
    esc(course.course) +
    ', ' +
    esc(course.student) +
    '" title="Delete course">' +
    icon('trash') +
    '</button></div>'
  );
}

function renderTable(courses) {
  return (
    '<div class="table-panel"><table class="course-table"><colgroup>' +
    [
      'select',
      'number',
      'course',
      'student',
      'term',
      'status',
      'grade',
      'payment',
      'amount',
      'fahad',
      'actions',
    ]
      .map((name) => '<col class="col-' + name + '">')
      .join('') +
    '</colgroup><thead><tr><th><input class="header-checkbox" type="checkbox" data-select-all aria-label="Select all visible courses"' +
    (courses.length && courses.every((course) => state.selected.has(course.id)) ? ' checked' : '') +
    '></th><th>#</th><th>Course</th><th>Client</th><th>Term</th><th>Status</th><th>Grade</th><th>Payment</th><th>Payment<br>Amount</th><th>Paid to Fahad</th><th>Actions</th></tr></thead><tbody>' +
    courses
      .map(
        (course) =>
          '<tr class="' +
          (state.selected.has(course.id) ? 'is-selected' : '') +
          '"><td><div class="row-select">' +
          icon('grip') +
          '<input type="checkbox" data-select="' +
          course.id +
          '" aria-label="Select ' +
          esc(course.course) +
          ', ' +
          esc(course.student) +
          '"' +
          (state.selected.has(course.id) ? ' checked' : '') +
          '></div></td><td class="row-number">' +
          (state.courses.indexOf(course) + 1) +
          '</td><td><button class="course-link" data-edit="' +
          course.id +
          '">' +
          esc(course.course) +
          '</button></td><td>' +
          studentBadge(course.student) +
          '</td><td>' +
          fieldSelect(course, 'term') +
          '</td><td>' +
          fieldSelect(course, 'status') +
          '</td><td>' +
          fieldSelect(course, 'grade') +
          '</td><td>' +
          fieldSelect(course, 'paymentStatus') +
          '</td><td>' +
          amountInput(course) +
          '</td><td>' +
          fieldSelect(course, 'paidToFahad') +
          '</td><td>' +
          actionButtons(course) +
          '</td></tr>'
      )
      .join('') +
    '</tbody></table></div>'
  );
}

function renderCards(courses) {
  return (
    '<div class="course-card-grid">' +
    courses
      .map(
        (course) =>
          '<article class="course-card"><div class="course-card-heading"><button class="course-link" data-edit="' +
          course.id +
          '">' +
          esc(course.course) +
          '</button>' +
          studentBadge(course.student) +
          '</div><div class="course-card-fields">' +
          ['term', 'status', 'grade', 'paymentStatus', 'paidToFahad']
            .map(
              (field) =>
                '<div class="card-field"><label>' +
                fieldConfig[field].label +
                '</label>' +
                fieldSelect(course, field) +
                '</div>'
            )
            .join('') +
          '<div class="card-field"><label>Payment amount</label>' +
          amountInput(course) +
          '</div></div><div class="course-card-footer"><span>3-credit degree course</span>' +
          actionButtons(course) +
          '</div></article>'
      )
      .join('') +
    '</div>'
  );
}

function renderResults() {
  const courses = visibleCourses();
  const allClientCourses = scopedCourses();
  const semesterCount = semesterScope(allClientCourses).length;
  $('#result-count').textContent = 'Showing ' + courses.length + ' of ' + semesterCount;
  $('#clear-filters').hidden = Object.keys(DEFAULT_FILTERS).every(
    (field) => state.filters[field] === DEFAULT_FILTERS[field]
  );
  if (!semesterCount && allClientCourses.length) {
    const count = allClientCourses.length;
    $('#course-results').innerHTML =
      '<div class="empty-state">' +
      icon('book') +
      '<h2>No courses in this semester</h2><p>' +
      count +
      (count === 1 ? ' saved course is' : ' saved courses are') +
      ' available under All semesters.</p><button class="button button-primary" data-action="show-all-semesters">Show all semesters</button></div>';
  } else if (!courses.length) {
    const hasFilters = !$('#clear-filters').hidden;
    $('#course-results').innerHTML = !state.clients.length
      ? '<div class="empty-state">' +
        icon('user') +
        '<h2>Add your first client</h2><p>Choose their degree, term, year, and course rate, then start adding courses.</p><button class="button button-primary" data-action="add-client">Add Client</button></div>'
      : '<div class="empty-state">' +
        icon(hasFilters ? 'search' : 'book') +
        '<h2>' +
        (hasFilters
          ? 'No matching courses'
          : state.student === 'all'
            ? state.semester === 'all'
              ? 'Your tracker starts here'
              : 'No courses in this semester yet'
            : 'No courses for ' + esc(state.student) + ' in this semester') +
        '</h2><p>' +
        (hasFilters
          ? 'Try a different search or clear your filters.'
          : state.semester === 'all'
            ? 'Add a course to start tracking progress, grades, and payments.'
            : 'Add a course here, or select All semesters to see every record.') +
        '</p><button class="button button-primary" data-action="' +
        (hasFilters ? 'clear-filters' : 'add-course') +
        '">' +
        (hasFilters ? 'Clear filters' : 'Add Course') +
        '</button></div>';
  } else if (state.view === 'cards') {
    $('#course-results').innerHTML = renderCards(courses);
  } else if (state.view === 'groups') {
    $('#course-results').innerHTML = state.clients
      .map((student) => {
        const group = courses.filter((course) => course.student === student.name);
        return group.length
          ? '<section class="course-group"><h2 class="course-group-heading">' +
              studentName(student.name) +
              '<span class="tab-count">' +
              group.length +
              ' courses</span></h2>' +
              renderTable(group) +
              '</section>'
          : '';
      })
      .join('');
  } else {
    $('#course-results').innerHTML = renderTable(courses);
  }
  document.querySelectorAll('[data-select-all]').forEach((input) => {
    const tableIds = [...input.closest('table').querySelectorAll('[data-select]')].map(
      (checkbox) => checkbox.dataset.select
    );
    const selected = tableIds.filter((id) => state.selected.has(id)).length;
    input.checked = selected === tableIds.length && selected > 0;
    input.indeterminate = selected > 0 && selected < tableIds.length;
  });
  $('#bulk-toolbar').hidden = state.selected.size === 0;
  $('#selection-count').textContent = state.selected.size + ' selected';
}

function renderClientOverview() {
  const client = state.clients.find((item) => item.name === state.student);
  const panel = $('#client-overview');
  panel.hidden = !client;
  if (!client) {
    panel.innerHTML = '';
    return;
  }
  const count = scopedCourses().length;
  const degree =
    client.degree === 'Bachelor' ? 'Bachelor’s' : client.degree === 'Master' ? 'Master’s' : 'Not set';
  panel.innerHTML =
    '<div class="client-overview-heading"><div><h2>' +
    esc(client.name) +
    (client.archived ? ' · Archived' : '') +
    '</h2><p>' +
    count +
    ' course' +
    (count === 1 ? '' : 's') +
    ' across all semesters</p></div><div class="client-overview-actions"><button class="button button-outline" data-action="edit-client">' +
    icon('edit') +
    'Edit client</button><button class="button button-outline" data-action="archive-client">' +
    (client.archived ? 'Restore client' : 'Archive client') +
    '</button><button class="button button-danger" data-action="delete-client">' +
    icon('trash') +
    'Delete Client</button></div></div><dl class="client-settings"><div><dt>Degree level</dt><dd>' +
    degree +
    '</dd></div><div><dt>Terms</dt><dd>' +
    esc(client.terms.join(', ') || 'Not set') +
    '</dd></div><div><dt>Default year</dt><dd>' +
    (client.year ?? 'Not set') +
    '</dd></div><div><dt>Rate per course</dt><dd>' +
    (client.rate == null ? 'Not set' : currency(client.rate)) +
    '</dd></div><div><dt>Cumulative GPA</dt><dd>' +
    (metrics(scopedCourses()).cgpa?.toFixed(2) || 'Not graded') +
    '</dd></div></dl>';
}
function populateControls() {
  for (const [id, values, label] of [
    ['filter-status', STATUSES, 'All Statuses'],
    ['filter-grade', GRADE_LETTERS, 'All Grades'],
    ['filter-payment', PAYMENTS, 'All Payments'],
    ['filter-fahad', FAHAD, 'All Fahad'],
  ]) {
    $('#' + id).innerHTML =
      '<option value="all">' +
      label +
      '</option>' +
      values.map((value) => '<option value="' + esc(value) + '">' + esc(value) + '</option>').join('') +
      '<option value="unset">Not Set</option>';
  }
  populateClientOptions();
  for (const [id, values] of [
    ['course-term', COURSE_TERMS],
    ['course-status', STATUSES],
    ['course-grade', GRADE_LETTERS],
    ['course-payment', PAYMENTS],
    ['course-fahad', FAHAD],
    ['bulk-status', STATUSES],
  ]) {
    $('#' + id).innerHTML = options(values);
  }
  $('#filter-term').innerHTML =
    '<option value="all">All Sessions</option>' +
    COURSE_TERMS.map((term) => '<option value="' + term + '">' + term + '</option>').join('') +
    '<option value="unset">Not Set</option>';
  $('#grade-rows').innerHTML = GRADES.map(
    (grade) =>
      '<tr><td><span class="grade-badge grade-' +
      grade.color +
      '">' +
      grade.letter +
      '</span></td><td class="grade-value">' +
      grade.value.toFixed(2) +
      '</td><td class="quality-points">' +
      (grade.value * 3).toFixed(2) +
      '</td></tr>'
  ).join('');
}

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
  populateClientOptions();

  const course = id ? state.courses.find((item) => item.id === id) : null;
  if (course) {
    for (const field of [
      'course',
      'title',
      'instructor',
      'student',
      'term',
      'status',
      'grade',
      'paymentStatus',
      'paymentAmount',
      'paidToFahad',
      'year',
    ])
      form.elements.namedItem(field).value = course[field] ?? '';
  } else {
    if (state.student !== 'all') form.elements.namedItem('student').value = state.student;
    applyCourseClientDefaults(false);
  }
  updateCourseRateHint();
  $('#course-dialog-title').textContent = course ? 'Course Details' : 'Add Course';
  $('#course-submit').textContent = course ? 'Save Changes' : 'Add Course';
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
                '<li><b>' +
                esc(h.status || 'Status cleared') +
                '</b> <time datetime="' +
                h.at +
                '">' +
                esc(new Date(h.at).toLocaleString()) +
                '</time></li>'
            )
            .join('') +
          '</ol>'
        : '<p>No dated status changes recorded.</p>')
    : '';
  $('#course-dialog').showModal();
  $('#course-code').focus();
}
function updateCourseRateHint() {
  const client = state.clients.find((item) => item.name === $('#course-student').value);
  $('#course-rate-hint').textContent =
    client?.rate == null
      ? 'No default rate set. Enter a rate for this course.'
      : 'Client default: ' + currency(client.rate) + '. You can override it for this course.';
}
function applyCourseClientDefaults(preserveEdits = true) {
  const client = state.clients.find((item) => item.name === $('#course-student').value);
  if (!client) return;
  const semester = selectedSemester() || activeSemester();
  const session =
    semester?.sessions.find((item) => state.filters.term === item.term) ||
    semester?.sessions.find((item) => item.start <= todayISO() && todayISO() <= item.end) ||
    semester?.sessions[0];
  const defaults = courseDefaultsForClient(client, session?.term || '');
  const values = {
    term: defaults.term || session?.term || '',
    year: defaults.year ?? semester?.year ?? Number(todayISO().slice(0, 4)),
    paymentAmount: defaults.paymentAmount ?? '',
  };
  for (const [field, value] of Object.entries(values)) {
    const input = $('#course-form').elements.namedItem(field);
    if (!preserveEdits || !state.courseEditedFields.has(field)) input.value = value;
  }
}
$('#course-student').addEventListener('change', () => {
  if (!state.editing) applyCourseClientDefaults();
  updateCourseRateHint();
});
for (const eventName of ['input', 'change'])
  $('#course-form').addEventListener(eventName, (event) => {
    if (['term', 'year', 'paymentAmount'].includes(event.target.name))
      state.courseEditedFields.add(event.target.name);
  });
function confirmAction(title, message, button, callback, destructive = false) {
  $('#confirm-title').textContent = title;
  $('#confirm-message').textContent = message;
  $('#confirm-action').textContent = button;
  $('#confirm-action').className = 'button ' + (destructive ? 'button-danger' : 'button-primary');
  confirmCallback = callback;
  $('#confirm-dialog').showModal();
  $('#confirm-dialog [data-close]').focus();
}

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

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.close) $('#' + button.dataset.close).close();
  if (button.dataset.action === 'archive-client') {
    const client = state.clients.find((c) => c.name === state.student);
    if (client) {
      client.archived = !client.archived;
      saveAndRender();
      toast(
        client.archived ? 'Client archived. Course history is available in the directory.' : 'Client restored'
      );
    }
  }
  if (button.dataset.view) {
    state.view = button.dataset.view;
    document.querySelectorAll('[data-view]').forEach((view) => {
      view.classList.toggle('is-active', view === button);
      view.setAttribute('aria-pressed', String(view === button));
    });
    renderResults();
  }
  if (button.dataset.action === 'grade-scale') $('#grade-dialog').showModal();
  if (button.dataset.action === 'add-course') openCourse();
  if (button.dataset.action === 'add-client') openClient();
  if (button.dataset.action === 'edit-client') openClient(state.student);
  if (button.dataset.action === 'delete-client') deleteClient(state.student);
  if (button.dataset.action === 'calendar') openCalendar();
  if (button.dataset.action === 'show-all-semesters') {
    openRecords(state.student);
    $('#course-results').focus();
  }
  if (button.dataset.calendarEdit) editCalendar(button.dataset.calendarEdit);
  if (button.dataset.calendarDelete) deleteCalendar(button.dataset.calendarDelete);
  if (button.dataset.action === 'clear-filters' || button.id === 'clear-filters') {
    resetFilters();
    renderAll();
  }
  if (button.dataset.edit) openCourse(button.dataset.edit);
  if (button.dataset.delete) deleteCourses([button.dataset.delete]);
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
    const replacement = document.querySelector(
      '[data-id="' + target.dataset.id + '"][data-field="' + target.dataset.field + '"]'
    );
    if (replacement) replacement.focus({ preventScroll: true });
  }
  if (target.dataset.select) {
    if (target.checked) state.selected.add(target.dataset.select);
    else state.selected.delete(target.dataset.select);
    renderResults();
    document.querySelector('[data-select="' + target.dataset.select + '"]')?.focus({ preventScroll: true });
  }
  if (target.hasAttribute('data-select-all')) {
    const tableIndex = [...document.querySelectorAll('.course-table')].indexOf(target.closest('table'));
    const ids = [...target.closest('table').querySelectorAll('[data-select]')].map(
      (input) => input.dataset.select
    );
    ids.forEach((id) => (target.checked ? state.selected.add(id) : state.selected.delete(id)));
    renderResults();
    document.querySelectorAll('[data-select-all]')[tableIndex]?.focus({ preventScroll: true });
  }
});

$('#course-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const raw = Object.fromEntries(new FormData(event.target));
  const record = {
    ...raw,
    id: state.editing || crypto.randomUUID(),
    course: raw.course.trim().replace(/\s+/g, ' '),
    credits: 3,
    paymentAmount: raw.paymentAmount === '' ? null : Number(raw.paymentAmount),
    year: raw.year === '' ? null : Number(raw.year),
  };
  try {
    const previous = state.courses.find((item) => item.id === state.editing);
    if (!previous && state.courses.length >= 5000)
      throw new Error('This tracker supports up to 5,000 course records.');
    const validated = validateCourses([withStatusHistory(previous, record)], state.clients)[0];
    if (state.editing)
      state.courses = state.courses.map((course) => (course.id === state.editing ? validated : course));
    else {
      state.courses.push(validated);
      state.student = validated.student;
      state.semester =
        state.calendar.find(
          (item) =>
            item.year === validated.year && item.sessions.some((session) => session.term === validated.term)
        )?.id || 'all';
      resetFilters();
    }
    const wasEditing = Boolean(state.editing);
    $('#course-dialog').close();
    saveAndRender();
    if (!wasEditing) openRecords(validated.student, state.semester);
    toast(wasEditing ? 'Course updated' : 'Course added');
  } catch (error) {
    $('#form-error').textContent = error.message;
    $('#form-error').hidden = false;
  }
});

$('#clear-selection').addEventListener('click', () => {
  state.selected.clear();
  renderResults();
});
$('#apply-bulk').addEventListener('click', () => {
  const value = $('#bulk-status').value;
  state.courses.forEach((course) => {
    if (state.selected.has(course.id))
      Object.assign(course, withStatusHistory(course, { ...course, status: value }));
  });
  const count = state.selected.size;
  state.selected.clear();
  saveAndRender();
  toast(count + ' courses updated');
});
$('#delete-bulk').addEventListener('click', () => deleteCourses([...state.selected]));
$('#confirm-action').addEventListener('click', () => {
  const callback = confirmCallback;
  $('#confirm-dialog').close();
  confirmCallback = null;
  callback?.();
});
$('#confirm-dialog').addEventListener('close', () => {
  confirmCallback = null;
});

$('#export-button').addEventListener('click', () => exportData(backupData()));
$('#import-button').addEventListener('click', () => $('#import-file').click());
function importCourseList(list) {
  const { client, added, updated, skipped } = importClientCourses(state.clients, state.courses, list);
  if (!added && !updated) {
    toast('No changes to courses for ' + client.name + '.');
    return;
  }
  const summary = added + ' new, ' + updated + ' with details filled in, ' + skipped + ' skipped.';
  confirmAction('Import courses for ' + client.name + '?', summary, 'Import Courses', () => {
    try {
      const result = importClientCourses(state.clients, state.courses, list);
      state.clients = result.clients;
      state.courses = result.courses;
      state.student = result.client.name;
      state.semester = 'all';
      resetFilters();
      if (saveAndRender()) {
        openRecords(result.client.name);
        toast('Imported courses for ' + result.client.name);
      }
    } catch (error) {
      toast(error.message, true);
    }
  });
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
        merged.courses.length -
          state.courses.length +
          ' course records will be added. Previously imported batches are skipped.',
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
      'Replace the workspace with ' +
        backup.clients.length +
        ' clients, ' +
        backup.courses.length +
        ' course records, and its academic calendar. Export your current workspace first to keep a copy.',
      'Restore backup',
      () => {
        Object.assign(state, backup, { student: 'all', semester: 'all' });
        resetFilters();
        saveAndRender();
        location.hash = '#dashboard';
        toast('Backup restored');
      }
    );
  } catch (error) {
    toast(
      error instanceof SyntaxError
        ? 'This file is not valid JSON. Choose an exported course tracker backup.'
        : error.message,
      true
    );
  }
});

document.querySelectorAll('dialog').forEach((dialog) =>
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      dialog.close();
  })
);

function populateClientOptions() {
  const select = $('#course-student');
  const previous = select.value;
  select.innerHTML = state.clients
    .map((client) => '<option value="' + esc(client.name) + '">' + esc(client.name) + '</option>')
    .join('');
  if (state.clients.some((client) => client.name === previous)) select.value = previous;
}

function renderYearOptions() {
  const years = [
    ...new Set([
      Number(todayISO().slice(0, 4)),
      ...state.calendar.map((item) => item.year),
      ...state.courses.map((course) => course.year).filter(Boolean),
    ]),
  ].sort((a, b) => b - a);
  $('#filter-year').innerHTML =
    '<option value="all">All Years</option>' +
    years.map((year) => '<option value="' + year + '">' + year + '</option>').join('') +
    '<option value="unset">Not Set</option>';
  $('#filter-year').value = state.filters.year;
  $('#filter-year').closest('label').hidden = state.semester !== 'all';
}

function openClient(name = null) {
  const client = name ? state.clients.find((item) => item.name === name) : null;
  state.editingClient = client?.name || null;
  $('#client-form').reset();
  $('#client-error').hidden = true;
  const semester = selectedSemester() || activeSemester();
  const session = semester?.sessions.find((item) => item.start <= todayISO() && todayISO() <= item.end);
  const selectedTerms = client ? client.terms : session ? [session.term] : [];
  $('#client-terms').innerHTML = TERMS.map(
    (term) =>
      '<label class="client-term-option"><input type="checkbox" name="terms" value="' +
      term +
      '"' +
      (selectedTerms.includes(term) ? ' checked' : '') +
      '><span>' +
      term +
      '</span></label>'
  ).join('');
  $('#client-name').value = client?.name || '';
  $('#client-degree').value = client?.degree || '';
  $('#client-year').value = client ? (client.year ?? '') : (semester?.year ?? Number(todayISO().slice(0, 4)));
  $('#client-rate').value = client?.rate ?? '';
  $('#client-title').textContent = client ? 'Edit Client' : 'Add Client';
  $('#client-submit').textContent = client ? 'Save Client' : 'Add Client';
  const preferred = client?.color || COLORS[state.clients.length % COLORS.length];
  $('#client-colors').innerHTML = COLORS.map(
    (color) =>
      '<label class="color-option ' +
      color +
      '" title="' +
      color +
      '"><input type="radio" name="color" value="' +
      color +
      '"' +
      (color === preferred ? ' checked' : '') +
      '><span class="color-swatch"></span><span class="sr-only">' +
      color +
      '</span></label>'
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
    const existingClient = state.clients.find((item) => item.name === previous);
    const client = {
      ...(existingClient?.archived ? { archived: true } : {}),
      name,
      color: form.get('color'),
      terms: form.getAll('terms'),
      year: form.get('year') === '' ? null : Number(form.get('year')),
      rate: form.get('rate') === '' ? null : Number(form.get('rate')),
      degree: form.get('degree'),
    };
    const clients = validateClients(
      previous
        ? state.clients.map((item) => (item.name === previous ? client : item))
        : [...state.clients, client]
    );
    const courses = validateCourses(
      state.courses.map((course) => (course.student === previous ? { ...course, student: name } : course)),
      clients
    );
    state.clients = clients;
    state.courses = courses;
    state.student = name;
    state.selected.clear();
    if (!previous)
      state.semester = client.terms.length
        ? state.calendar.find(
            (item) =>
              item.year === client.year &&
              client.terms.every((term) => item.sessions.some((session) => session.term === term))
          )?.id || 'all'
        : 'all';
    resetFilters();
    $('#client-dialog').close();
    saveAndRender();
    populateClientOptions();
    openRecords(name);
    toast(previous ? 'Client updated' : 'Client added');
  } catch (error) {
    $('#client-error').textContent = error.message;
    $('#client-error').hidden = false;
  }
});
function deleteClient(name) {
  const client = state.clients.find((item) => item.name === name);
  if (!client) return;
  const count = state.courses.filter((course) => course.student === name).length;
  confirmAction(
    'Delete ' + name + '?',
    count
      ? 'This also removes ' +
          count +
          ' course record' +
          (count === 1 ? '' : 's') +
          ' belonging to this client. Other clients and their courses are kept. You can undo immediately after deleting, or export a backup first to keep a copy.'
      : 'This removes the client from your tracker. You can undo immediately after deleting.',
    count ? 'Delete Client & Courses' : 'Delete Client',
    () => {
      const previous = {
        client: structuredClone(client),
        courses: structuredClone(state.courses.filter((course) => course.student === name)),
        semester: state.semester,
      };
      const remaining = removeClientData(state.clients, state.courses, name);
      state.clients = remaining.clients;
      state.courses = remaining.courses;
      state.student = 'all';
      state.selected.clear();
      resetFilters();
      populateClientOptions();
      const saved = saveAndRender();
      location.hash = '#clients';
      if (saved)
        toast(
          name + ' deleted' + (count ? ' with ' + count + ' course' + (count === 1 ? '' : 's') : '') + '.',
          false,
          {
            label: 'Undo',
            run: () => {
              try {
                const restored = restoreClientData(
                  state.clients,
                  state.courses,
                  previous.client,
                  previous.courses
                );
                state.clients = restored.clients;
                state.courses = restored.courses;
                state.student = previous.client.name;
                state.semester = previous.semester;
                state.selected.clear();
                resetFilters();
                populateClientOptions();
                saveAndRender();
                openRecords(previous.client.name);
                toast('Client restored.');
              } catch (error) {
                toast(error.message, true);
              }
            },
          }
        );
    },
    true
  );
}

function calendarLabels() {
  const name = $('#calendar-name').value;
  for (const number of [1, 2]) {
    $('#session-' + number + '-start-label').textContent = name + '-' + number + ' starts';
    $('#session-' + number + '-end-label').textContent = name + '-' + number + ' ends';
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
    ? state.calendar
        .map(
          (semester) =>
            '<div class="calendar-entry"><span><strong>' +
            semester.name +
            ' ' +
            semester.year +
            '</strong><small>' +
            formatDate(semester.sessions[0].start) +
            ' – ' +
            formatDate(semester.sessions[1].end) +
            '</small></span><div><button type="button" class="icon-button" data-calendar-edit="' +
            semester.id +
            '" aria-label="Edit ' +
            semester.name +
            ' ' +
            semester.year +
            '">' +
            icon('edit') +
            '</button><button type="button" class="icon-button" data-calendar-delete="' +
            semester.id +
            '" aria-label="Delete ' +
            semester.name +
            ' ' +
            semester.year +
            '">' +
            icon('trash') +
            '</button></div></div>'
        )
        .join('')
    : '<p class="calendar-empty">No dates added yet. Set the start and end dates for both sessions below.</p>';
}
function openCalendar() {
  clearCalendarForm();
  renderCalendarList();
  $('#calendar-dialog').showModal();
}
function editCalendar(id) {
  const semester = state.calendar.find((item) => item.id === id);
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
  const semester = state.calendar.find((item) => item.id === id);
  confirmAction(
    'Remove ' + semester.name + ' dates?',
    'This removes these calendar dates. Your courses and payments are kept.',
    'Remove Dates',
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
    const old = state.calendar.find((item) => item.id === editingCalendar);
    if (old)
      semester.sessions = semester.sessions.map((session, i) => {
        const previous = old.sessions[i];
        if (
          previous.term === session.term &&
          previous.start === session.start &&
          previous.end === session.end
        )
          return { ...previous, ...session };
        return session;
      });
    const existing = state.calendar.filter((item) => item.id !== editingCalendar);
    state.calendar = validateCalendar([...existing, semester]);
    clearCalendarForm();
    renderCalendarList();
    saveAndRender();
    toast('Semester dates saved');
  } catch (error) {
    $('#calendar-error').textContent = error.message;
    $('#calendar-error').hidden = false;
  }
});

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
  const response = await fetch('/local-records.json', {
    cache: 'no-store',
    headers: { 'X-Course-Preview': '1' },
  });
  if (response.status === 404) return data;
  if (!response.ok) throw new Error('Could not read the local records.');
  const merged = mergePackage(data, await response.json());
  if (merged.imports.length !== data.imports.length)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  return merged;
}
function lock() {
  ready = false;
  clearTimeout(toastTimer);
  $('#toast').hidden = true;
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  $('#app-shell').hidden = true;
  Object.assign(state, emptyWorkspace(), {
    student: 'all',
    semester: 'all',
    editing: null,
    editingClient: null,
    storageFailed: false,
  });
  state.selected.clear();
  for (const id of [
    'dashboard-page',
    'directory-list',
    'history-list',
    'history-stats',
    'client-overview',
    'course-results',
    'course-history',
    'calendar-page',
    'record-client',
    'course-student',
    'account-info',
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
  apply(data, owner) {
    const wasReady = ready;
    Object.assign(state, data, { storageFailed: false });
    state.selected.clear();
    ready = true;
    populateControls();
    if (wasReady)
      document.querySelectorAll('[data-filter]').forEach((el) => {
        el.value = state.filters[el.dataset.filter];
      });
    route(wasReady);
    let canMigrate = false;
    try {
      canMigrate = Boolean(
        owner && localStorage.getItem(STORAGE_KEY) && !data.imports.includes(browserImportId())
      );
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
for (const id of ['client-search', 'client-scope', 'library-search', 'library-scope'])
  $('#' + id).addEventListener(id.endsWith('search') ? 'input' : 'change', renderAll);
$('#record-client').onchange = (event) => openRecords(event.target.value, state.semester);
$('#semester-selector').onchange = (event) => openRecords(state.student, event.target.value);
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
