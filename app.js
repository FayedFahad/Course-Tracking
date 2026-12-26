import { DEFAULT_CLIENTS, DEFAULT_CALENDAR, COLORS, GRADES, TERMS, STATUSES, PAYMENTS, FAHAD, DEFAULT_FILTERS, initialCourses, metrics, filterCourses, validateCourses, validateClients, validateCalendar, currentSemester, coursesForSemester, courseDefaultsForClient, removeClientData, restoreClientData, importClientCourses, applyCourseSeed } from './model.js';

const $ = selector => document.querySelector(selector);
const STORAGE_KEY = 'course-status-payments:v1';
const VIEW_STORAGE_KEY = 'course-status-payments:view';
const state = { clients: DEFAULT_CLIENTS.map(client => ({ ...client })), calendar: structuredClone(DEFAULT_CALENDAR), semester: 'current', courses: initialCourses(), courseSeedVersion: 0, student: 'all', filters: { ...DEFAULT_FILTERS }, view: 'table', selected: new Set(), editing: null, editingClient: null, courseEditedFields: new Set(), storageFailed: false };
let STUDENTS = state.clients;
const todayISO = () => { const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()); const get = key => parts.find(part => part.type === key).value; return get('year') + '-' + get('month') + '-' + get('day'); };
const activeSemester = () => currentSemester(state.calendar, todayISO());
const selectedSemester = () => state.semester === 'current' ? activeSemester() : state.calendar.find(semester => semester.id === state.semester) ?? null;
const semesterScope = courses => state.semester === 'all' ? courses : selectedSemester() ? coursesForSemester(courses, selectedSemester()) : [];
const displayedTerms = () => state.semester === 'all' ? TERMS : selectedSemester()?.sessions.map(session => session.term) ?? [];
let editingCalendar = null;
const currency = amount => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 }).format(amount);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const studentColor = name => STUDENTS.find(student => student.name === name)?.color || 'teal';
const studentName = name => '<span class="student-name ' + studentColor(name) + '"><span class="dot"></span>' + esc(name) + '</span>';
const studentBadge = name => '<span class="student-badge ' + studentColor(name) + '"><span class="dot"></span>' + esc(name) + '</span>';
let toastTimer;
let confirmCallback = null;
let storageError = '';
let courseSeedError = '';
let courseSeedApplied = false;

function readBackup(parsed, versionError) {
  if (![1, 2].includes(parsed?.version)) throw new Error(versionError);
  const clients = parsed.version === 2 ? validateClients(parsed.clients) : structuredClone(DEFAULT_CLIENTS);
  let calendar = parsed.version === 2 ? validateCalendar(parsed.calendar) : structuredClone(DEFAULT_CALENDAR);
  if (!calendar.length && !parsed.calendarSeedVersion) calendar = structuredClone(DEFAULT_CALENDAR);
  return { clients, calendar, courses: validateCourses(parsed.courses, clients), courseSeedVersion: parsed.courseSeedVersion ?? 0 };
}

try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) Object.assign(state, readBackup(JSON.parse(saved), 'Unsupported data version'));
} catch {
  storageError = 'Saved data could not be loaded. The original courses are shown; import a backup to restore your changes.';
}

if (!storageError) {
  try {
    const { seededClient, ...data } = applyCourseSeed(state.clients, state.courses, state.courseSeedVersion);
    courseSeedApplied = state.courseSeedVersion !== data.courseSeedVersion;
    Object.assign(state, data);
    if (seededClient) {
      state.student = seededClient;
      state.semester = 'all';
    }
  } catch (error) {
    courseSeedError = 'Renee’s courses could not be added. ' + error.message;
  }
}
STUDENTS = state.clients;

function toast(message, error = false, action = null) {
  if (state.storageFailed && !error) return;
  clearTimeout(toastTimer);
  const element = $('#toast');
  element.textContent = message;
  if (action) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'toast-action'; button.textContent = action.label;
    button.addEventListener('click', action.run, { once: true }); element.append(button);
  }
  element.classList.toggle('is-error', error);
  element.hidden = false;
  toastTimer = setTimeout(() => { element.hidden = true; }, action ? 12000 : error ? 6500 : 3000);
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...backupData(), savedAt: new Date().toISOString() }));
    $('#save-status').innerHTML = '<span class="save-dot"></span>Changes saved in this browser';
    state.storageFailed = false;
    return true;
  } catch {
    state.storageFailed = true;
    $('#save-status').textContent = 'Not saved — export a backup to keep your changes';
    toast('Your browser could not save these changes. Export a backup before closing the page.', true);
    return false;
  }
}

function scopedCourses() {
  return state.courses.filter(course => state.student === 'all' || course.student === state.student);
}

function validSemesterSelection(value) {
  return value === 'current' || value === 'all' || state.calendar.some(semester => semester.id === value);
}

function defaultSemesterSelection() {
  const courses = scopedCourses();
  const semester = activeSemester();
  return courses.length && (!semester || !coursesForSemester(courses, semester).length) ? 'all' : 'current';
}

function restoreDashboardView() {
  let savedView;
  try {
    savedView = JSON.parse(localStorage.getItem(VIEW_STORAGE_KEY));
  } catch {
    // Course data can still load if view preferences are unavailable.
  }
  if (savedView?.student === 'all' || state.clients.some(client => client.name === savedView?.student)) {
    state.student = savedView.student;
  }
  state.semester = validSemesterSelection(savedView?.semester) ? savedView.semester : defaultSemesterSelection();
}

function saveDashboardView() {
  try {
    const { student, semester } = state;
    localStorage.setItem(VIEW_STORAGE_KEY, JSON.stringify({ student, semester }));
  } catch {
    // View preferences are optional when browser storage is unavailable.
  }
}

function visibleCourses() { return filterCourses(semesterScope(state.courses), state.filters, state.student); }

function options(list, current = '', placeholder = 'Not set') {
  return '<option value="">' + esc(placeholder) + '</option>' + list.map(value => '<option value="' + esc(value) + '"' + (value === current ? ' selected' : '') + '>' + esc(value) + '</option>').join('');
}

function renderTabs() {
  const periodCourses = semesterScope(state.courses);
  $('#student-tabs').innerHTML = '<button class="student-tab' + (state.student === 'all' ? ' is-active' : '') + '" data-student="all" aria-pressed="' + (state.student === 'all') + '">All Courses (' + periodCourses.length + ')</button>' +
    STUDENTS.map(student => '<button class="student-tab' + (state.student === student.name ? ' is-active' : '') + '" data-student="' + esc(student.name) + '" aria-pressed="' + (state.student === student.name) + '">' + icon('user') + esc(student.name) + '<span class="tab-count">' + periodCourses.filter(course => course.student === student.name).length + '</span></button>').join('');
  const tabs = $('#student-tabs');
  const selected = tabs.querySelector('.is-active');
  if (selected && selected.offsetLeft + selected.offsetWidth > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = selected.offsetLeft + selected.offsetWidth - tabs.clientWidth;
  if (selected && selected.offsetLeft < tabs.scrollLeft) tabs.scrollLeft = selected.offsetLeft;
}

function termProgress(courses, type) {
  const terms = displayedTerms();
  if (!terms.length) return '<p class="calendar-prompt">No semester is in session. Select another semester to see its courses.</p>';
  return terms.map((term, index) => {
    const all = courses.filter(course => course.term === term);
    const complete = all.filter(course => course.status === 'Completed').length;
    const active = metrics(all).inProgress;
    const count = type === 'completed' ? complete : active;
    const percent = all.length ? Math.round(count / all.length * 100) : 0;
    return '<div class="' + (index ? 'spring-2' : 'spring-1') + '"><div class="term-progress-heading"><span class="term-label ' + (index ? 'spring-2' : '') + '"><span class="dot"></span>' + term + '</span><span class="term-numbers"><strong>' + count + '/' + all.length + '</strong><span class="percent-badge">' + (type === 'completed' ? percent + '%' : 'in progress') + '</span></span></div><div class="progress-track"><div class="progress-fill" style="width:' + percent + '%"></div></div></div>';
  }).join('');
}

function renderSummary() {
  const courses = scopedCourses();
  const semester = selectedSemester();
  const semesterCourses = semesterScope(courses);
  const summary = metrics(courses);
  const current = metrics(semesterCourses);
  const displayedStudents = STUDENTS.filter(student => state.student === 'all' || state.student === student.name);
  const percent = current.total ? Math.round(current.completed / current.total * 100) : 0;
  $('#summary').innerHTML = '<article class="summary-card"><div class="summary-heading"><h2>Degree Courses</h2><button class="scale-link" data-action="grade-scale">' + icon('calc') + 'Grade Scale</button></div><div class="summary-value-row"><strong class="summary-value">' + current.total + '</strong><span class="summary-sub">' + (state.semester === 'all' ? 'All semesters' : summary.total + ' in total') + '</span></div><div class="student-summary">' +
    displayedStudents.map(student => {
      const value = metrics(courses.filter(course => course.student === student.name)).cgpa;
      return '<div class="student-summary-line">' + studentName(student.name) + (value === null ? '<span class="no-grades">No grades</span>' : '<strong class="payment-figures">' + value.toFixed(2) + ' CGPA</strong>') + '</div>';
    }).join('') + '</div></article>' +
    '<article class="summary-card"><div class="summary-heading"><h2>Completed Courses</h2><span class="summary-icon tone-green">' + icon('check') + '</span></div><div class="summary-value-row"><strong class="summary-value green">' + current.completed + '</strong><span class="metric-tag">' + percent + (state.semester === 'all' ? '% degree' : '% semester') + '</span></div><div class="term-summary">' + termProgress(semesterCourses, 'completed') + '</div></article>' +
    '<article class="summary-card"><div class="summary-heading"><h2>In Progress <span class="heading-term">' + (state.semester === 'all' ? 'All terms' : semester ? esc(semester.name) : 'Semester') + '</span></h2><span class="summary-icon tone-amber">' + icon('clock') + '</span></div><div class="summary-value-row"><strong class="summary-value amber">' + current.inProgress + '</strong><span class="summary-sub">' + current.planned + ' planned</span></div><div class="term-summary">' + termProgress(semesterCourses, 'progress') + '</div></article>' +
    '<article class="summary-card"><div class="summary-heading"><h2>Paid Settle Rate</h2><span class="summary-icon tone-payment">' + icon('card') + '</span></div><div class="summary-value-row"><div class="payment-total"><strong class="summary-value">' + currency(current.paidAmount) + '</strong><small>/ ' + currency(current.totalAmount) + '</small></div><span class="summary-sub">' + (state.semester === 'all' ? 'TOTAL' : 'SEMESTER') + '</span></div><div class="payment-breakdown"><span><span class="dot"></span> Paid to Fahad</span><span class="payment-figures">' + currency(current.fahadAmount) + ' / ' + currency(current.totalAmount) + ' <span class="percent-badge">' + current.fahadRate + '%</span></span></div><div class="student-summary">' +
    displayedStudents.map(student => {
      const value = metrics(semesterCourses.filter(course => course.student === student.name));
      return '<div class="student-summary-line">' + studentName(student.name) + '<span class="payment-figures"><strong>' + currency(value.paidAmount) + '</strong> / ' + currency(value.totalAmount) + '</span></div>';
    }).join('') + '</div></article>';
  $('#current-cgpa').textContent = summary.cgpa === null ? 'N/A' : summary.cgpa.toFixed(2) + ' (' + (state.student === 'all' ? 'all clients' : state.student) + ')';
}

function renderTermTabs() {
  const terms = displayedTerms();
  $('#filter-term').innerHTML = '<option value="all">All Sessions</option>' + terms.map(term => '<option value="' + term + '">' + term + '</option>').join('') + '<option value="unset">Not Set</option>';
  $('#filter-term').value = state.filters.term;
  $('#term-tabs').innerHTML = [['all', 'All Terms'], ...terms.map(term => [term, term]), ['unset', 'Not Set']].map(([value, label]) => '<button data-term="' + value + '" class="' + (state.filters.term === value ? 'is-active' : '') + '" aria-pressed="' + (state.filters.term === value) + '">' + label + '</button>').join('');
}

const fieldConfig = {
  term: { values: TERMS, empty: '+ Select Term', label: 'Term' },
  status: { values: STATUSES, empty: '+ Set Status', label: 'Status' },
  grade: { values: GRADES.map(grade => grade.letter), empty: '+ Set Grade', label: 'Grade' },
  paymentStatus: { values: PAYMENTS, empty: '+ Set Payment', label: 'Payment' },
  paidToFahad: { values: FAHAD, empty: '+ Set Status', label: 'Paid to Fahad' }
};

function fieldSelect(course, field) {
  const config = fieldConfig[field];
  let className = 'field-select' + (!course[field] ? ' is-empty' : '');
  if (field === 'term' && course.term) className += course.term.endsWith('-1') ? ' term-1' : ' term-2';
  if (field === 'status' && course.status === 'Completed') className += ' is-completed';
  if (field === 'status' && metrics([course]).inProgress) className += ' is-progress';
  if (['paymentStatus', 'paidToFahad'].includes(field) && ['Paid', 'Paid in advance'].includes(course[field])) className += ' is-paid';
  const select = '<select class="' + className + '" data-id="' + course.id + '" data-field="' + field + '" aria-label="' + config.label + ' for ' + esc(course.course) + ', ' + esc(course.student) + '">' + options(config.values, course[field], config.empty) + '</select>';
  return field === 'term' ? '<div class="term-field">' + select + '<button class="year-hint" data-edit="' + course.id + '" aria-label="Edit year for ' + esc(course.course) + '">' + (course.year || 'Set year') + '</button></div>' : select;
}

function amountInput(course) {
  return '<span class="amount-control"><span aria-hidden="true">$</span><input class="amount-field" type="number" inputmode="decimal" min="0" max="100000000" step="0.01" value="' + (course.paymentAmount ?? '') + '" placeholder="Set amount" data-id="' + course.id + '" data-field="paymentAmount" aria-label="Payment amount for ' + esc(course.course) + ', ' + esc(course.student) + '"></span>';
}
function actionButtons(course) {
  return '<div class="row-actions"><button class="icon-button" data-edit="' + course.id + '" aria-label="Edit ' + esc(course.course) + ', ' + esc(course.student) + '" title="Edit course">' + icon('edit') + '</button><button class="icon-button delete-button" data-delete="' + course.id + '" aria-label="Delete ' + esc(course.course) + ', ' + esc(course.student) + '" title="Delete course">' + icon('trash') + '</button></div>';
}

function renderTable(courses) {
  return '<div class="table-panel"><table class="course-table"><colgroup>' + ['select', 'number', 'course', 'student', 'term', 'status', 'grade', 'payment', 'amount', 'fahad', 'actions'].map(name => '<col class="col-' + name + '">').join('') + '</colgroup><thead><tr><th><input class="header-checkbox" type="checkbox" data-select-all aria-label="Select all visible courses"' + (courses.length && courses.every(course => state.selected.has(course.id)) ? ' checked' : '') + '></th><th>#</th><th>Course</th><th>Client</th><th>Term</th><th>Status</th><th>Grade</th><th>Payment</th><th>Payment<br>Amount</th><th>Paid to Fahad</th><th>Actions</th></tr></thead><tbody>' +
    courses.map(course => '<tr class="' + (state.selected.has(course.id) ? 'is-selected' : '') + '"><td><div class="row-select">' + icon('grip') + '<input type="checkbox" data-select="' + course.id + '" aria-label="Select ' + esc(course.course) + ', ' + esc(course.student) + '"' + (state.selected.has(course.id) ? ' checked' : '') + '></div></td><td class="row-number">' + (state.courses.indexOf(course) + 1) + '</td><td><button class="course-link" data-edit="' + course.id + '">' + esc(course.course) + '</button></td><td>' + studentBadge(course.student) + '</td><td>' + fieldSelect(course, 'term') + '</td><td>' + fieldSelect(course, 'status') + '</td><td>' + fieldSelect(course, 'grade') + '</td><td>' + fieldSelect(course, 'paymentStatus') + '</td><td>' + amountInput(course) + '</td><td>' + fieldSelect(course, 'paidToFahad') + '</td><td>' + actionButtons(course) + '</td></tr>').join('') + '</tbody></table></div>';
}

function renderCards(courses) {
  return '<div class="course-card-grid">' + courses.map(course => '<article class="course-card"><div class="course-card-heading"><button class="course-link" data-edit="' + course.id + '">' + esc(course.course) + '</button>' + studentBadge(course.student) + '</div><div class="course-card-fields">' +
    ['term', 'status', 'grade', 'paymentStatus', 'paidToFahad'].map(field => '<div class="card-field"><label>' + fieldConfig[field].label + '</label>' + fieldSelect(course, field) + '</div>').join('') + '<div class="card-field"><label>Payment amount</label>' + amountInput(course) + '</div></div><div class="course-card-footer"><span>3-credit degree course</span>' + actionButtons(course) + '</div></article>').join('') + '</div>';
}

function renderResults() {
  const courses = visibleCourses();
  const allClientCourses = scopedCourses();
  const semesterCount = semesterScope(allClientCourses).length;
  $('#result-count').textContent = 'Showing ' + courses.length + ' of ' + semesterCount;
  $('#clear-filters').hidden = Object.keys(DEFAULT_FILTERS).every(field => state.filters[field] === DEFAULT_FILTERS[field]);
  if (!semesterCount && allClientCourses.length) {
    const count = allClientCourses.length;
    $('#course-results').innerHTML = '<div class="empty-state">' + icon('book') + '<h2>No courses in this semester</h2><p>' + count + (count === 1 ? ' saved course is' : ' saved courses are') + ' available under All semesters.</p><button class="button button-primary" data-action="show-all-semesters">Show all semesters</button></div>';
  } else if (!courses.length) {
    const hasFilters = !$('#clear-filters').hidden;
    $('#course-results').innerHTML = !state.clients.length ? '<div class="empty-state">' + icon('user') + '<h2>Add your first client</h2><p>Choose their degree, term, year, and course rate, then start adding courses.</p><button class="button button-primary" data-action="add-client">Add Client</button></div>' : '<div class="empty-state">' + icon(hasFilters ? 'search' : 'book') + '<h2>' + (hasFilters ? 'No matching courses' : state.student === 'all' ? state.semester === 'all' ? 'Your tracker starts here' : 'No courses in this semester yet' : 'No courses for ' + esc(state.student) + ' in this semester') + '</h2><p>' + (hasFilters ? 'Try a different search or clear your filters.' : state.semester === 'all' ? 'Add a course to start tracking progress, grades, and payments.' : 'Add a course here, or select All semesters to see every record.') + '</p><button class="button button-primary" data-action="' + (hasFilters ? 'clear-filters' : 'add-course') + '">' + (hasFilters ? 'Clear filters' : 'Add Course') + '</button></div>';
  } else if (state.view === 'cards') {
    $('#course-results').innerHTML = renderCards(courses);
  } else if (state.view === 'groups') {
    $('#course-results').innerHTML = STUDENTS.map(student => {
      const group = courses.filter(course => course.student === student.name);
      return group.length ? '<section class="course-group"><h2 class="course-group-heading">' + studentName(student.name) + '<span class="tab-count">' + group.length + ' courses</span></h2>' + renderTable(group) + '</section>' : '';
    }).join('');
  } else {
    $('#course-results').innerHTML = renderTable(courses);
  }
  document.querySelectorAll('[data-select-all]').forEach(input => {
    const tableIds = [...input.closest('table').querySelectorAll('[data-select]')].map(checkbox => checkbox.dataset.select);
    const selected = tableIds.filter(id => state.selected.has(id)).length;
    input.checked = selected === tableIds.length && selected > 0;
    input.indeterminate = selected > 0 && selected < tableIds.length;
  });
  $('#bulk-toolbar').hidden = state.selected.size === 0;
  $('#selection-count').textContent = state.selected.size + ' selected';
}

function renderClientOverview() {
  const client = state.clients.find(item => item.name === state.student);
  const panel = $('#client-overview');
  panel.hidden = !client;
  if (!client) { panel.innerHTML = ''; return; }
  const count = scopedCourses().length;
  const degree = client.degree === 'Bachelor' ? 'Bachelor’s' : client.degree === 'Master' ? 'Master’s' : 'Not set';
  panel.innerHTML = '<div class="client-overview-heading"><div><h2>' + esc(client.name) + '</h2><p>' + count + ' course' + (count === 1 ? '' : 's') + ' across all semesters</p></div><div class="client-overview-actions"><button class="button button-outline" data-action="edit-client">' + icon('edit') + 'Edit Client</button><button class="button button-danger" data-action="delete-client">' + icon('trash') + 'Delete Client</button></div></div><dl class="client-settings"><div><dt>Degree level</dt><dd>' + degree + '</dd></div><div><dt>Terms</dt><dd>' + esc(client.terms.join(', ') || 'Not set') + '</dd></div><div><dt>Default year</dt><dd>' + (client.year ?? 'Not set') + '</dd></div><div><dt>Rate per course</dt><dd>' + (client.rate == null ? 'Not set' : currency(client.rate)) + '</dd></div></dl>';
}
function renderAll() { renderSemester(); renderTabs(); renderClientOverview(); renderSummary(); renderTermTabs(); renderYearOptions(); renderResults(); }
function saveAndRender() { const saved = persist(); renderAll(); saveDashboardView(); return saved; }

function populateControls() {
  for (const [id, values, label] of [
    ['filter-status', STATUSES, 'All Statuses'], ['filter-grade', GRADES.map(grade => grade.letter), 'All Grades'],
    ['filter-payment', PAYMENTS, 'All Payments'], ['filter-fahad', FAHAD, 'All Fahad']
  ]) {    $('#' + id).innerHTML = '<option value="all">' + label + '</option>' + values.map(value => '<option value="' + esc(value) + '">' + esc(value) + '</option>').join('') + '<option value="unset">Not Set</option>';
  }
  populateClientOptions();
  for (const [id, values] of [['course-term', TERMS], ['course-status', STATUSES], ['course-grade', GRADES.map(grade => grade.letter)], ['course-payment', PAYMENTS], ['course-fahad', FAHAD], ['bulk-status', STATUSES]]) {
    $('#' + id).innerHTML = options(values);
  }
  $('#filter-term').innerHTML = '<option value="all">All Sessions</option>' + TERMS.map(term => '<option value="' + term + '">' + term + '</option>').join('') + '<option value="unset">Not Set</option>';
  $('#grade-rows').innerHTML = GRADES.map(grade => '<tr><td><span class="grade-badge grade-' + grade.color + '">' + grade.letter + '</span></td><td class="grade-value">' + grade.value.toFixed(2) + '</td><td class="quality-points">' + (grade.value * 3).toFixed(2) + '</td></tr>').join('');
}

function openCourse(id = null) {
  if (!state.clients.length) { openClient(); toast('Add a client before adding a course.'); return; }
  state.editing = id;
  state.courseEditedFields.clear();
  const form = $('#course-form');
  form.reset();
  $('#form-error').hidden = true;
  populateClientOptions();

  const course = id ? state.courses.find(item => item.id === id) : null;
  if (course) {
    for (const field of ['course', 'title', 'instructor', 'student', 'term', 'status', 'grade', 'paymentStatus', 'paymentAmount', 'paidToFahad', 'year']) form.elements.namedItem(field).value = course[field] ?? '';
  } else {
    if (state.student !== 'all') form.elements.namedItem('student').value = state.student;
    applyCourseClientDefaults(false);
  }
  updateCourseRateHint();
  $('#course-dialog-title').textContent = course ? 'Course Details' : 'Add Course';
  $('#course-submit').textContent = course ? 'Save Changes' : 'Add Course';
  $('#course-dialog').showModal();
  $('#course-code').focus();
}
function updateCourseRateHint() {
  const client = state.clients.find(item => item.name === $('#course-student').value);
  $('#course-rate-hint').textContent = client?.rate == null ? 'No default rate set. Enter a rate for this course.' : 'Client default: ' + currency(client.rate) + '. You can override it for this course.';
}
function applyCourseClientDefaults(preserveEdits = true) {
  const client = state.clients.find(item => item.name === $('#course-student').value);
  if (!client) return;
  const semester = selectedSemester() || activeSemester();
  const session = semester?.sessions.find(item => item.start <= todayISO() && todayISO() <= item.end) || semester?.sessions[0];
  const defaults = courseDefaultsForClient(client, session?.term || '');
  const values = { term: defaults.term || session?.term || '', year: defaults.year ?? semester?.year ?? Number(todayISO().slice(0,4)), paymentAmount: defaults.paymentAmount ?? '' };
  for (const [field,value] of Object.entries(values)) {
    const input = $('#course-form').elements.namedItem(field);
    if (!preserveEdits || !state.courseEditedFields.has(field)) input.value = value;
  }
}
$('#course-student').addEventListener('change', () => { if (!state.editing) applyCourseClientDefaults(); updateCourseRateHint(); });
for (const eventName of ['input', 'change']) $('#course-form').addEventListener(eventName, event => {
  if (['term', 'year', 'paymentAmount'].includes(event.target.name)) state.courseEditedFields.add(event.target.name);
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

function deleteCourses(ids) {
  confirmAction(ids.length === 1 ? 'Delete this course?' : 'Delete ' + ids.length + ' courses?', 'The selected course records will be removed from this browser. Export a backup first if you want to keep a copy.', 'Delete', () => {
    state.courses = state.courses.filter(course => !ids.includes(course.id));
    ids.forEach(id => state.selected.delete(id));
    saveAndRender();
    toast(ids.length === 1 ? 'Course deleted' : ids.length + ' courses deleted');
  }, true);
}

function clearFilters() {
  state.filters = { ...DEFAULT_FILTERS };
  state.selected.clear();
  $('#search').value = '';
  document.querySelectorAll('[data-filter]').forEach(select => { select.value = 'all'; });
  renderTermTabs();
  renderResults();
}

function changeSemester(selection) {
  state.semester = selection;
  clearFilters();
  renderAll();
  saveDashboardView();
}

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.close) $('#' + button.dataset.close).close();
  if (button.dataset.student) {
    state.student = button.dataset.student;
    state.selected.clear();
    renderAll();
    saveDashboardView();
  }
  if (button.dataset.term) {
    state.filters.term = button.dataset.term;
    $('#filter-term').value = button.dataset.term;
    state.selected.clear();
    renderTermTabs(); renderResults();
  }
  if (button.dataset.view) {
    state.view = button.dataset.view;
    document.querySelectorAll('[data-view]').forEach(view => { view.classList.toggle('is-active', view === button); view.setAttribute('aria-pressed', String(view === button)); });
    renderResults();
  }
  if (button.dataset.action === 'grade-scale') $('#grade-dialog').showModal();
  if (button.dataset.action === 'add-course') openCourse();
  if (button.dataset.action === 'add-client') openClient();
  if (button.dataset.action === 'edit-client') openClient(state.student);
  if (button.dataset.action === 'delete-client') deleteClient(state.student);
  if (button.dataset.action === 'calendar') openCalendar();
  if (button.dataset.action === 'show-all-semesters') {
    changeSemester('all');
    $('#course-results').focus();
  }
  if (button.dataset.calendarEdit) editCalendar(button.dataset.calendarEdit);
  if (button.dataset.calendarDelete) deleteCalendar(button.dataset.calendarDelete);
  if (button.dataset.action === 'clear-filters' || button.id === 'clear-filters') clearFilters();
  if (button.dataset.edit) openCourse(button.dataset.edit);
  if (button.dataset.delete) deleteCourses([button.dataset.delete]);
});

$('#search').addEventListener('input', event => { state.filters.search = event.target.value; state.selected.clear(); renderResults(); });
document.querySelectorAll('[data-filter]').forEach(select => select.addEventListener('change', event => {
  state.filters[event.target.dataset.filter] = event.target.value || 'all';
  state.selected.clear(); renderTermTabs(); renderResults();
}));

$('#course-results').addEventListener('change', event => {
  const target = event.target;
  if (target.dataset.field) {
    const course = state.courses.find(item => item.id === target.dataset.id);
    if (!course) return;
    if (target.dataset.field === 'paymentAmount') {
      if (!target.validity.valid) { target.reportValidity(); target.value = course.paymentAmount ?? ''; return; }
      course.paymentAmount = target.value === '' ? null : Math.round(Number(target.value) * 100) / 100;
    } else course[target.dataset.field] = target.value;
    saveAndRender();
    const replacement = document.querySelector('[data-id="' + target.dataset.id + '"][data-field="' + target.dataset.field + '"]');
    if (replacement) replacement.focus({ preventScroll: true });
  }
  if (target.dataset.select) {
    if (target.checked) state.selected.add(target.dataset.select); else state.selected.delete(target.dataset.select);
    renderResults();
    document.querySelector('[data-select="' + target.dataset.select + '"]')?.focus({ preventScroll: true });
  }
  if (target.hasAttribute('data-select-all')) {
    const tableIndex = [...document.querySelectorAll('.course-table')].indexOf(target.closest('table'));
    const ids = [...target.closest('table').querySelectorAll('[data-select]')].map(input => input.dataset.select);
    ids.forEach(id => target.checked ? state.selected.add(id) : state.selected.delete(id));
    renderResults();
    document.querySelectorAll('[data-select-all]')[tableIndex]?.focus({ preventScroll: true });
  }
});

$('#course-form').addEventListener('submit', event => {
  event.preventDefault();
  const raw = Object.fromEntries(new FormData(event.target));
  const record = {
    ...raw, id: state.editing || crypto.randomUUID(), course: raw.course.trim().replace(/\s+/g, ' '),
    credits: 3, paymentAmount: raw.paymentAmount === '' ? null : Number(raw.paymentAmount), year: raw.year === '' ? null : Number(raw.year)
  };
  const duplicate = state.courses.find(course => course.id !== state.editing && course.student === record.student && course.year === record.year && course.term === record.term && course.course.toLowerCase() === record.course.toLowerCase());
  try {
    if (duplicate) throw new Error(record.student + ' already has this course in the same year and session. Edit the existing record instead.');
    const validated = validateCourses([record], state.clients)[0];
    if (state.editing) state.courses = state.courses.map(course => course.id === state.editing ? validated : course);
    else {
      state.courses.push(validated); state.student = validated.student;
      state.semester = state.calendar.find(item => item.year === validated.year && item.sessions.some(session => session.term === validated.term))?.id || 'all';
      clearFilters();
    }
    const wasEditing = Boolean(state.editing);
    $('#course-dialog').close();
    saveAndRender();
    toast(wasEditing ? 'Course updated' : 'Course added');
  } catch (error) {
    $('#form-error').textContent = error.message;
    $('#form-error').hidden = false;
  }
});

$('#clear-selection').addEventListener('click', () => { state.selected.clear(); renderResults(); });
$('#apply-bulk').addEventListener('click', () => {
  const value = $('#bulk-status').value;
  state.courses.forEach(course => { if (state.selected.has(course.id)) course.status = value; });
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
$('#confirm-dialog').addEventListener('close', () => { confirmCallback = null; });

function backupData() {
  const { courseSeedVersion, clients, calendar, courses } = state;
  return { version: 2, calendarSeedVersion: 1, courseSeedVersion, clients, calendar, courses };
}

$('#export-button').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ ...backupData(), exportedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'course-tracker-backup-' + new Date().toISOString().slice(0, 10) + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Backup exported');
});
$('#import-button').addEventListener('click', () => $('#import-file').click());
function importCourseList(list) {
  const { client, added, updated, skipped } = importClientCourses(state.clients, state.courses, list);
  if (!added && !updated) { toast('No changes to courses for ' + client.name + '.'); return; }
  const summary = added + ' new, ' + updated + ' with details filled in, ' + skipped + ' skipped.';
  confirmAction('Import courses for ' + client.name + '?', summary, 'Import Courses', () => {
    try {
      const result = importClientCourses(state.clients, state.courses, list);
      state.clients = result.clients; STUDENTS = state.clients; state.courses = result.courses;
      state.student = result.client.name; state.semester = 'all';
      clearFilters();
      if (saveAndRender()) toast('Imported courses for ' + result.client.name);
    } catch (error) {
      toast(error.message, true);
    }
  });
}

$('#import-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 5 * 1024 * 1024) throw new Error('Choose a backup smaller than 5 MB.');
    const parsed = JSON.parse(await file.text());
    if (parsed?.type === 'course-list' && parsed.version === 1) { importCourseList(parsed); return; }
    const backup = readBackup(parsed, 'Choose a course tracker JSON backup.');
    const { seededClient, ...data } = applyCourseSeed(backup.clients, backup.courses, backup.courseSeedVersion);
    confirmAction('Import ' + data.clients.length + ' clients and ' + data.courses.length + ' courses?', 'This replaces the ' + state.clients.length + ' clients and ' + state.courses.length + ' courses currently saved in this browser, including client settings and calendar dates. Export your current records first if you want to keep them.', 'Import Backup', () => {
      Object.assign(state, data, { calendar: backup.calendar, student: seededClient ?? 'all', semester: seededClient ? 'all' : 'current' });
      STUDENTS = state.clients;
      state.selected.clear();
      clearFilters(); saveAndRender();
      toast('Backup imported');
    });
  } catch (error) {
    toast(error instanceof SyntaxError ? 'This file is not valid JSON. Choose an exported course tracker backup.' : error.message, true);
  }
});

document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
}));

function populateClientOptions() {
  const select = $('#course-student');
  const previous = select.value;
  select.innerHTML = STUDENTS.map(client => '<option value="' + esc(client.name) + '">' + esc(client.name) + '</option>').join('');
  if (STUDENTS.some(client => client.name === previous)) select.value = previous;
}

function renderYearOptions() {
  const years = [...new Set([Number(todayISO().slice(0, 4)), ...state.calendar.map(item => item.year), ...state.courses.map(course => course.year).filter(Boolean)])].sort((a, b) => b - a);
  $('#filter-year').innerHTML = '<option value="all">All Years</option>' + years.map(year => '<option value="' + year + '">' + year + '</option>').join('') + '<option value="unset">Not Set</option>';
  $('#filter-year').value = state.filters.year;
  $('#filter-year').closest('label').hidden = state.semester !== 'all';
}

function formatDate(iso) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));
}

function renderSemester() {
  if (!validSemesterSelection(state.semester)) state.semester = defaultSemesterSelection();
  const active = activeSemester();
  const semester = selectedSemester();
  $('#semester-selector').innerHTML = '<option value="current">Current' + (active ? ': ' + active.name + ' ' + active.year : ' semester') + '</option><option value="all">All semesters</option>' + state.calendar.map(item => '<option value="' + item.id + '">' + item.name + ' ' + item.year + '</option>').join('');
  $('#semester-selector').value = state.semester;
  const today = todayISO();
  if (state.semester === 'all') {
    $('#semester-title').textContent = 'All semesters';
    $('#semester-caption').textContent = 'Courses across every academic semester';
    $('#semester-sessions').innerHTML = '';
  } else if (semester) {
    $('#semester-title').textContent = semester.name + ' ' + semester.year;
    $('#semester-caption').textContent = (state.semester === 'current' ? 'Current semester · ' : 'Selected semester · ') + formatDate(semester.sessions[0].start) + ' – ' + formatDate(semester.sessions[1].end);
    $('#semester-sessions').innerHTML = semester.sessions.map(session => {
      const current = session.start <= today && today <= session.end;
      const label = current ? 'In session' : session.end < today ? 'Ended' : 'Upcoming';
      return '<div class="semester-session' + (current ? ' is-current' : '') + '"><div><strong>' + session.term + '</strong><span>' + formatDate(session.start) + ' – ' + formatDate(session.end) + '</span></div><span class="session-state">' + label + '</span></div>';
    }).join('');
  } else {
    const next = state.calendar.filter(item => item.sessions[0].start > today).sort((a, b) => a.sessions[0].start.localeCompare(b.sessions[0].start))[0];
    $('#semester-title').textContent = state.calendar.length ? 'Between semesters' : 'Semester calendar';
    $('#semester-caption').textContent = next ? 'Next: ' + next.name + ' ' + next.year + ' · starts ' + formatDate(next.sessions[0].start) : state.calendar.length ? 'No semester is in session today.' : 'Add your academic dates to show the current semester.';
    $('#semester-sessions').innerHTML = '';
  }
}

function openClient(name = null) {
  const client = name ? state.clients.find(item => item.name === name) : null;
  state.editingClient = client?.name || null;
  $('#client-form').reset();
  $('#client-error').hidden = true;
  const semester = selectedSemester() || activeSemester();
  const session = semester?.sessions.find(item => item.start <= todayISO() && todayISO() <= item.end);
  const selectedTerms = client ? client.terms : session ? [session.term] : [];
  $('#client-terms').innerHTML = TERMS.map(term => '<label class="client-term-option"><input type="checkbox" name="terms" value="' + term + '"' + (selectedTerms.includes(term) ? ' checked' : '') + '><span>' + term + '</span></label>').join('');
  $('#client-name').value = client?.name || '';
  $('#client-degree').value = client?.degree || '';
  $('#client-year').value = client ? client.year ?? '' : semester?.year ?? Number(todayISO().slice(0,4));
  $('#client-rate').value = client?.rate ?? '';
  $('#client-title').textContent = client ? 'Edit Client' : 'Add Client';
  $('#client-submit').textContent = client ? 'Save Client' : 'Add Client';
  const preferred = client?.color || COLORS[state.clients.length % COLORS.length];
  $('#client-colors').innerHTML = COLORS.map(color => '<label class="color-option ' + color + '" title="' + color + '"><input type="radio" name="color" value="' + color + '"' + (color === preferred ? ' checked' : '') + '><span class="color-swatch"></span><span class="sr-only">' + color + '</span></label>').join('');
  $('#client-dialog').showModal();
  $('#client-name').focus();
}

$('#client-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    const name = String(form.get('name')).trim().replace(/\s+/g, ' ');
    const previous = state.editingClient;
    const client = { name, color: form.get('color'), terms: form.getAll('terms'), year: form.get('year') === '' ? null : Number(form.get('year')), rate: form.get('rate') === '' ? null : Number(form.get('rate')), degree: form.get('degree') };
    const clients = validateClients(previous ? state.clients.map(item => item.name === previous ? client : item) : [...state.clients, client]);
    const courses = validateCourses(state.courses.map(course => course.student === previous ? { ...course, student: name } : course), clients);
    state.clients = clients; state.courses = courses; STUDENTS = state.clients;
    state.student = name;
    state.selected.clear();
    if (!previous) state.semester = client.terms.length ? state.calendar.find(item => item.year === client.year && client.terms.every(term => item.sessions.some(session => session.term === term)))?.id || 'all' : 'all';
    clearFilters();
    $('#client-dialog').close();
    saveAndRender();
    populateClientOptions();
    toast(previous ? 'Client updated. Existing course rates were kept.' : 'Client added');
  } catch (error) {
    $('#client-error').textContent = error.message;
    $('#client-error').hidden = false;
  }
});
function deleteClient(name) {
  const client = state.clients.find(item => item.name === name);
  if (!client) return;
  const count = state.courses.filter(course => course.student === name).length;
  confirmAction('Delete ' + name + '?', count ? 'This also removes ' + count + ' course record' + (count === 1 ? '' : 's') + ' belonging to this client. Other clients and their courses are kept. You can undo immediately after deleting, or export a backup first to keep a copy.' : 'This removes the client from your tracker. You can undo immediately after deleting.', count ? 'Delete Client & Courses' : 'Delete Client', () => {
    const previous = { client: structuredClone(client), courses: structuredClone(state.courses.filter(course => course.student === name)), semester: state.semester };
    const remaining = removeClientData(state.clients, state.courses, name);
    state.clients = remaining.clients; state.courses = remaining.courses; STUDENTS = state.clients;
    state.student = 'all'; state.selected.clear(); clearFilters(); populateClientOptions();
    const saved = saveAndRender();
    if (saved) toast(name + ' deleted' + (count ? ' with ' + count + ' course' + (count === 1 ? '' : 's') : '') + '.', false, { label: 'Undo', run: () => {
      try {
        const restored = restoreClientData(state.clients, state.courses, previous.client, previous.courses);
        state.clients = restored.clients; state.courses = restored.courses; state.student = previous.client.name; state.semester = previous.semester;
        STUDENTS = state.clients; state.selected.clear(); clearFilters(); populateClientOptions(); saveAndRender(); toast('Client restored.');
      } catch (error) { toast(error.message, true); }
    }});
  }, true);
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
  $('#calendar-list').innerHTML = state.calendar.length ? state.calendar.map(semester => '<div class="calendar-entry"><span><strong>' + semester.name + ' ' + semester.year + '</strong><small>' + formatDate(semester.sessions[0].start) + ' – ' + formatDate(semester.sessions[1].end) + '</small></span><div><button type="button" class="icon-button" data-calendar-edit="' + semester.id + '" aria-label="Edit ' + semester.name + ' ' + semester.year + '">' + icon('edit') + '</button><button type="button" class="icon-button" data-calendar-delete="' + semester.id + '" aria-label="Delete ' + semester.name + ' ' + semester.year + '">' + icon('trash') + '</button></div></div>').join('') : '<p class="calendar-empty">No dates added yet. Set the start and end dates for both sessions below.</p>';
}
function openCalendar() {
  clearCalendarForm(); renderCalendarList();
  $('#calendar-dialog').showModal();
}
function editCalendar(id) {
  const semester = state.calendar.find(item => item.id === id);
  if (!semester) return;
  editingCalendar = id;
  $('#calendar-name').value = semester.name;
  $('#calendar-year').value = semester.year;
  const form = $('#calendar-form');
  form.elements.start1.value = semester.sessions[0].start; form.elements.end1.value = semester.sessions[0].end;
  form.elements.start2.value = semester.sessions[1].start; form.elements.end2.value = semester.sessions[1].end;
  $('#calendar-error').hidden = true;
  calendarLabels();
  $('#calendar-name').focus();
}
function deleteCalendar(id) {
  const semester = state.calendar.find(item => item.id === id);
  confirmAction('Remove ' + semester.name + ' dates?', 'This removes these calendar dates. Your courses and payments are kept.', 'Remove Dates', () => {
    state.calendar = state.calendar.filter(item => item.id !== id);
    clearCalendarForm(); renderCalendarList(); saveAndRender();
    toast('Semester dates removed');
  }, true);
}
$('#calendar-clear').addEventListener('click', clearCalendarForm);
$('#calendar-name').addEventListener('change', calendarLabels);
$('#calendar-form').addEventListener('submit', event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.target));
  const semester = {
    id: editingCalendar || crypto.randomUUID(), name: data.name, year: Number(data.year),
    sessions: [
      { term: data.name + '-1', start: data.start1, end: data.end1 },
      { term: data.name + '-2', start: data.start2, end: data.end2 }
    ]
  };
  try {
    const existing = state.calendar.filter(item => item.id !== editingCalendar);
    state.calendar = validateCalendar([...existing, semester]);
    clearCalendarForm(); renderCalendarList(); saveAndRender();
    toast('Semester dates saved');
  } catch (error) {
    $('#calendar-error').textContent = error.message;    $('#calendar-error').hidden = false;
  }
});

if (state.semester !== 'all') restoreDashboardView();
populateControls();
renderAll();
if (storageError) {
  $('#save-status').textContent = 'Saved data unavailable — use Import JSON to restore';
  toast(storageError, true);
} else if (courseSeedError) {
  toast(courseSeedError, true);
} else if (courseSeedApplied) {
  persist();
  saveDashboardView();
}

let lastCalendarDay = todayISO();
function refreshCalendarDay() {
  if (lastCalendarDay === todayISO()) return;
  lastCalendarDay = todayISO(); renderAll();
}
setInterval(refreshCalendarDay, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshCalendarDay(); });
$('#semester-selector').addEventListener('change', event => changeSemester(event.target.value));
