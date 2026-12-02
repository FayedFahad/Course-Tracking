import {
  DEFAULT_CLIENTS, DEFAULT_CALENDAR, COLORS, GRADES, TERMS, STATUSES, PAYMENTS, DEFAULT_FILTERS,
  initialCourses, metrics, filterCourses, validateCourses, validateClients, validateCalendar,
  currentSemester, coursesForSemester, validatePayments, paymentSnapshot, migrateLegacyPayments
} from './model.js';

const $ = selector => document.querySelector(selector);
const STORAGE_KEY = 'course-status-payments:v1';
const state = {
  clients: structuredClone(DEFAULT_CLIENTS), calendar: structuredClone(DEFAULT_CALENDAR),
  courses: initialCourses(), payments: [], student: 'all', semester: 'current',
  filters: { ...DEFAULT_FILTERS }, view: matchMedia('(max-width:700px)').matches ? 'cards' : 'table',
  page: 'overview', selected: new Set(), filtersOpen: false, clientQuery: '', sidebarOpen: false,
  editing: null, editingClient: null, editingPayment: null, editingCalendar: null, storageFailed: false
};
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const money = amount => new Intl.NumberFormat('en-US', { style:'currency', currency:'USD', minimumFractionDigits:Number.isInteger(amount) ? 0 : 2, maximumFractionDigits:2 }).format(amount);
const compactMoney = amount => Math.abs(amount) >= 1000000 ? new Intl.NumberFormat('en-US', { style:'currency', currency:'USD', notation:'compact', maximumFractionDigits:1 }).format(amount) : money(amount);
const todayISO = () => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Dhaka', year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(new Date());
  const part = key => parts.find(item => item.type === key).value;
  return part('year') + '-' + part('month') + '-' + part('day');
};
const formatDate = (date, year = false) => date ? new Intl.DateTimeFormat('en-US', { month:'short', day:'numeric', ...(year ? {year:'numeric'} : {}), timeZone:'UTC' }).format(new Date(date + 'T12:00:00Z')) : 'Date not recorded';
const initials = name => name.trim().split(/\s+/).slice(0,2).map(word => word[0]).join('').toUpperCase();
const clientOf = name => state.clients.find(client => client.name === name);
const colorOf = name => clientOf(name)?.color || 'teal';
const avatar = name => '<span class="client-avatar ' + colorOf(name) + '" aria-hidden="true">' + esc(initials(name)) + '</span>';
const badge = name => '<span class="student-badge ' + colorOf(name) + '" title="' + esc(name) + '"><span class="dot"></span><span class="badge-label">' + esc(name) + '</span></span>';
const activeSemester = () => currentSemester(state.calendar, todayISO());
const selectedSemester = () => state.semester === 'current' ? activeSemester() : state.calendar.find(semester => semester.id === state.semester) ?? null;
const semesterScope = courses => state.semester === 'all' ? courses : selectedSemester() ? coursesForSemester(courses, selectedSemester()) : [];
const selectedClients = () => state.student === 'all' ? state.clients : state.clients.filter(client => client.name === state.student);
const scopedCourses = () => state.student === 'all' ? state.courses : state.courses.filter(course => course.student === state.student);
const displayedTerms = () => state.semester === 'all' ? TERMS : selectedSemester()?.sessions.map(session => session.term) ?? [];
let financeCache = null;
const finances = () => financeCache ??= paymentSnapshot(state.courses, state.clients, state.payments);
const accountScope = () => state.student === 'all' ? finances().totals : finances().byClient.find(client => client.name === state.student);
let toastTimer;
let confirmCallback = null;
let storageError = '';

function normalizeData(parsed) {
  if (!parsed || ![1,2,3].includes(parsed.version)) throw new Error('Choose a valid course tracker backup.');
  const clients = validateClients(parsed.version >= 2 ? parsed.clients : DEFAULT_CLIENTS);
  let calendar = parsed.version >= 2 ? validateCalendar(parsed.calendar) : structuredClone(DEFAULT_CALENDAR);
  if (!calendar.length && !parsed.calendarSeedVersion) calendar = structuredClone(DEFAULT_CALENDAR);
  const courses = validateCourses(parsed.courses, clients);
  const payments = parsed.version === 3 ? validatePayments(parsed.payments, clients, courses) : migrateLegacyPayments(courses, clients);
  return { clients, calendar, courses, payments };
}
try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) Object.assign(state, normalizeData(JSON.parse(saved)));
} catch {
  storageError = 'Saved records could not be read. Import a backup to restore them; your original course list is shown.';
}
function toast(message, error = false) {
  if (state.storageFailed && !error) return;
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').classList.toggle('is-error', error);
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, error ? 8000 : 3500);
}
function dataPayload() {
  return { version:3, calendarSeedVersion:1, clients:state.clients, calendar:state.calendar, courses:state.courses, payments:state.payments };
}
function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...dataPayload(), savedAt:new Date().toISOString() }));
    state.storageFailed = false;
    $('#save-status').classList.remove('is-error');
    $('#save-status').innerHTML = icon('check') + '<span class="save-long">Saved on this device</span><span class="save-short">Saved</span>';
    return true;
  } catch {
    state.storageFailed = true;
    $('#save-status').classList.add('is-error');
    $('#save-status').textContent = 'Not saved · export a backup';
    toast('These changes could not be saved. Export a backup before closing this page.', true);
    return false;
  }
}
function saveAndRender() { financeCache = null; const saved = persist(); renderAll(); return saved; }
function visibleCourses() {
  const evaluated = semesterScope(state.courses).map(course => ({ ...course, paidToFahad:finances().byCourse[course.id]?.status || 'Unpaid' }));
  return filterCourses(evaluated, state.filters, state.student);
}
function options(list, current = '', placeholder = 'Not set') {
  return '<option value="">' + esc(placeholder) + '</option>' + list.map(value => '<option value="' + esc(value) + '"' + (value === current ? ' selected' : '') + '>' + esc(value) + '</option>').join('');
}
function filterOptions(values, placeholder) {
  return '<option value="all">' + placeholder + '</option>' + values.map(value => '<option value="' + esc(value) + '">' + esc(value) + '</option>').join('') + '<option value="unset">Not set</option>';
}
function renderClients() {
  $('#all-course-count').textContent = state.courses.length;
  $('#unassigned-count').textContent = state.courses.filter(course => course.year === null).length;
  $('#client-total').textContent = state.clients.length;
  $('#client-search-wrap').hidden = state.clients.length <= 8;
  const allActive = state.student === 'all';
  $('#student-tabs').innerHTML = '<div class="client-row' + (allActive ? ' is-active' : '') + '"><button class="client-select" style="width:100%" data-student="all" aria-pressed="' + allActive + '"><span class="client-avatar" aria-hidden="true">' + icon('layers') + '</span><span class="client-name">All clients</span><span class="client-count">' + state.courses.length + '</span></button></div>' +
    state.clients.filter(client => client.name.toLowerCase().includes(state.clientQuery.toLowerCase())).map(client =>
      '<div class="client-row' + (state.student === client.name ? ' is-active' : '') + '"><button class="client-select" data-student="' + esc(client.name) + '" aria-pressed="' + (state.student === client.name) + '" title="' + esc(client.name) + ' · all-time courses">' + avatar(client.name) + '<span class="client-name">' + esc(client.name) + '</span><span class="client-count">' + state.courses.filter(course => course.student === client.name).length + '</span></button><button class="icon-button client-edit" data-edit-client="' + esc(client.name) + '" aria-label="Edit ' + esc(client.name) + ' and rate" title="Edit client and rate">' + icon('edit') + '</button></div>').join('');
}
function renderWorkspace() {
  const all = state.student === 'all';
  const unassigned = state.page === 'overview' && all && state.semester === 'all' && state.filters.year === 'unset';
  const allCourses = state.page === 'overview' && all && state.semester === 'all' && !unassigned;
  const title = state.page === 'payments' ? all ? 'Payments' : state.student + ' payments' : !all ? state.student : unassigned ? 'Needs a year' : allCourses ? 'All courses' : 'Overview';
  $('#page-title').textContent = title;
  $('#context-crumb').textContent = all ? title : 'Clients / ' + state.student;
  $('#page-description').textContent = state.page === 'payments' ? 'Every course earned. Every payment received. Nothing lost between.' : all ? 'A clear view of your clients, courses, and what comes next.' : 'Courses, progress, and a clearer picture of this client’s account.';
  $('#today-label').textContent = new Intl.DateTimeFormat('en-US', { timeZone:'Asia/Dhaka', month:'short', day:'numeric', year:'numeric' }).format(new Date());
  $('#overview-panel').hidden = state.page !== 'overview';
  $('#payments-panel').hidden = state.page !== 'payments';
  $('#global-record-payment').className = 'button ' + (state.page === 'payments' ? 'button-primary' : 'button-outline');
  $('#global-add-course').className = 'button ' + (state.page === 'payments' ? 'button-outline' : 'button-primary');
  document.querySelectorAll('[data-nav]').forEach(button => {
    const active = button.dataset.nav === 'payments' ? state.page === 'payments' : button.dataset.nav === 'unassigned' ? unassigned : button.dataset.nav === 'all' ? allCourses : state.page === 'overview' && all && state.semester !== 'all';
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current','page'); else button.removeAttribute('aria-current');
  });
  document.querySelectorAll('[data-view]').forEach(button => { const active = button.dataset.view === state.view; button.classList.toggle('is-active',active); button.setAttribute('aria-pressed',String(active)); });
}
function renderSemester() {
  if (!['current','all'].includes(state.semester) && !state.calendar.some(semester => semester.id === state.semester)) state.semester = 'current';
  const active = activeSemester(), semester = selectedSemester(), today = todayISO();
  $('#semester-selector').innerHTML = '<option value="current">Current' + (active ? ': ' + active.name + ' ' + active.year : ' semester') + '</option><option value="all">All semesters</option>' + state.calendar.map(item => '<option value="' + item.id + '">' + item.name + ' ' + item.year + '</option>').join('');
  $('#semester-selector').value = state.semester;
  if (state.semester === 'all') {
    $('#semester-title').textContent = 'All semesters';
    $('#semester-caption').textContent = 'Every course, including years not yet assigned.';
    $('#semester-sessions').innerHTML = '<div class="semester-coverage">' + icon('layers') + '<span><strong>' + state.calendar.length + ' semesters · ' + state.calendar.length * 2 + ' sessions</strong><br>One place for your complete course history.</span></div>';
  } else if (semester) {
    $('#semester-title').textContent = semester.name + ' ' + semester.year;
    $('#semester-caption').textContent = (state.semester === 'current' ? 'Current semester' : 'Selected semester') + ' · ' + formatDate(semester.sessions[0].start) + ' – ' + formatDate(semester.sessions[1].end);
    $('#semester-sessions').innerHTML = semester.sessions.map(session => {
      const current = session.start <= today && today <= session.end;
      const ended = session.end < today;
      const label = current ? 'In session' : ended ? 'Completed' : 'Upcoming';
      const start = Date.parse(session.start + 'T00:00:00Z'), end = Date.parse(session.end + 'T00:00:00Z'), now = Date.parse(today + 'T00:00:00Z');
      const elapsed = Math.max(0,Math.min(100,Math.round((now-start) / Math.max(end-start,86400000) * 100)));
      const days = Math.max(0, Math.ceil((end-now)/86400000));
      const caption = current ? 'Finals due in ' + days + ' day' + (days === 1 ? '' : 's') : ended ? 'Session ended' : 'Starts ' + formatDate(session.start);
      return '<div class="semester-session' + (current ? ' is-current' : '') + '"><div class="session-heading"><strong>' + session.term + '</strong><span class="session-state">' + (current ? '<span class="dot"></span>' : '') + label + '</span></div><p class="session-date">' + formatDate(session.start) + ' – ' + formatDate(session.end) + '</p><div class="session-track" role="progressbar" aria-label="' + session.term + ' time elapsed" aria-valuenow="' + elapsed + '" aria-valuemin="0" aria-valuemax="100"><div class="session-fill" style="width:' + elapsed + '%"></div></div><span class="session-caption">' + caption + '</span></div>';
    }).join('');
  } else {
    const next = state.calendar.find(semester => semester.sessions[0].start > today);
    $('#semester-title').textContent = state.calendar.length ? 'Between semesters' : 'Semester calendar';
    $('#semester-caption').textContent = next ? 'Next: ' + next.name + ' ' + next.year : 'Add a semester to get started.';
    $('#semester-sessions').innerHTML = '<div class="semester-coverage">' + icon('calendar') + '<span>Select a semester to review its courses, or update your calendar.</span></div>';
  }
}
function metricCard(label, value, iconName, foot, className = '') {
  return '<article class="summary-card ' + className + '"><div class="summary-heading"><h2>' + label + '</h2><span class="summary-icon">' + icon(iconName) + '</span></div><strong class="summary-value">' + value + '</strong><div class="metric-foot">' + foot + '</div></article>';
}
function renderSummary() {
  const courses = semesterScope(scopedCourses()), overall = scopedCourses(), current = metrics(courses), account = accountScope();
  const completion = current.total ? Math.round(current.completed/current.total*100) : 0;
  const showAll = current.total !== overall.length;
  $('#summary').innerHTML =
    metricCard('Courses', current.total, 'book', showAll ? '<span>' + overall.length + ' across all semesters</span><button class="text-button" data-action="view-all">View all</button>' : '<span>' + current.total * 3 + ' degree credits</span>') +
    metricCard('Completed', current.completed, 'check', '<span class="positive">' + completion + '% complete</span><span>' + (state.semester === 'all' ? 'All courses' : 'This semester') + '</span>') +
    metricCard('In progress', current.inProgress, 'clock', '<span>' + current.planned + ' planned</span><span>' + current.completed + ' completed</span>') +
    metricCard(account.outstanding > 0 || !account.credit ? 'Outstanding balance' : 'Account credit', compactMoney(account.outstanding || account.credit || 0), 'wallet', '<span>' + (account.unpricedCompletedCourses ? account.unpricedCompletedCourses + ' completed fees not set' : 'All-time · ' + money(account.received) + ' received') + '</span><button class="text-button" data-nav="payments">Details</button>', 'balance-card');
  const overallCGPA = metrics(overall).cgpa;
  $('#current-cgpa').textContent = overallCGPA === null ? 'Not graded' : overallCGPA.toFixed(2);
  $('#client-grade-summary').innerHTML = selectedClients().map(client => { const cgpa = metrics(state.courses.filter(course => course.student === client.name)).cgpa; return '<div class="client-grade-line">' + badge(client.name) + '<strong>' + (cgpa === null ? 'No grades yet' : cgpa.toFixed(2)) + '</strong></div>'; }).join('');
}
const fieldConfig = {
  term:{ values:TERMS, empty:'Set session', label:'Session' },
  status:{ values:STATUSES, empty:'Set status', label:'Status' },
  grade:{ values:GRADES.map(grade => grade.letter), empty:'Grade', label:'Grade' },
  paymentStatus:{ values:PAYMENTS, empty:'Set payment', label:'Client payment' }
};
function fieldSelect(course, field) {
  const config = fieldConfig[field];
  let classes = 'field-select' + (!course[field] ? ' is-empty' : '');
  if (field === 'term' && course.term) classes += course.term.endsWith('-1') ? ' term-1' : ' term-2';
  if (field === 'status' && course.status === 'Completed') classes += ' is-completed';
  if (field === 'status' && metrics([course]).inProgress) classes += ' is-progress';
  if (field === 'paymentStatus' && ['Paid','Paid in advance'].includes(course[field])) classes += ' is-paid';
  const select = '<select class="' + classes + '" data-id="' + course.id + '" data-field="' + field + '" aria-label="' + config.label + ' for ' + esc(course.course) + ', ' + esc(course.student) + '">' + options(config.values,course[field],config.empty) + '</select>';
  return field === 'term' ? '<div class="term-field">' + select + '<button class="year-hint" data-edit="' + course.id + '" aria-label="Edit year for ' + esc(course.course) + ', ' + esc(course.student) + '">' + (course.year || 'Assign year') + '</button></div>' : select;
}
function amountInput(course) {
  return '<span class="amount-control"><span class="fee-label">Fee</span><span aria-hidden="true">$</span><input class="amount-field" type="number" min="0" max="100000000" step="0.01" inputmode="decimal" value="' + (course.paymentAmount ?? '') + '" placeholder="Not set" data-id="' + course.id + '" data-field="paymentAmount" aria-label="Course fee for ' + esc(course.course) + ', ' + esc(course.student) + '"></span>';
}
function payoutButton(course) {
  const payment = finances().byCourse[course.id];
  const status = payment?.status || 'Unpaid';
  const label = status === 'Partial' ? 'Part-paid' : status === 'Unpriced' ? 'Set fee' : status;
  const action = status === 'Unpriced' ? 'data-edit="' + course.id + '"' : 'data-record-course="' + course.id + '"';
  const disabled = status === 'Paid' || status === 'Not due';
  const classes = status === 'Paid' ? ' is-paid' : status === 'Partial' ? ' is-partial' : status === 'Unpriced' ? ' is-unpriced' : '';
  const detail = payment && status === 'Partial' ? money(payment.remaining) + ' remaining' : status === 'Paid' ? 'Received by Fahad' : status === 'Not due' ? 'Due on completion' : '';
  return '<button type="button" class="payout-button' + classes + '" ' + action + (disabled ? ' disabled' : '') + ' aria-label="Paid to Fahad for ' + esc(course.course) + ', ' + esc(course.student) + ': ' + label + '">' + (status === 'Paid' ? icon('check') : disabled ? '' : icon('plus')) + esc(label) + '</button>' + (detail ? '<span class="payout-detail">' + detail + '</span>' : '');
}
function actionButtons(course) {
  return '<div class="row-actions"><button class="icon-button" data-edit="' + course.id + '" aria-label="Edit ' + esc(course.course) + ', ' + esc(course.student) + '" title="Edit course">' + icon('edit') + '</button><button class="icon-button delete-button" data-delete="' + course.id + '" aria-label="Delete ' + esc(course.course) + ', ' + esc(course.student) + '" title="Delete course">' + icon('trash') + '</button></div>';
}
function renderTable(courses) {
  return '<div class="table-panel"><table class="course-table"><colgroup>' + ['select','course','term','status','grade','payment','fahad','actions'].map(name => '<col class="col-' + name + '">').join('') + '</colgroup><thead><tr><th><input type="checkbox" data-select-all aria-label="Select all courses in this table"></th><th>Course / client</th><th>Session</th><th>Progress</th><th>Grade</th><th>Client payment</th><th>Paid to Fahad</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>' +
    courses.map(course => '<tr class="' + (state.selected.has(course.id) ? 'is-selected' : '') + '"><td><input type="checkbox" data-select="' + course.id + '" aria-label="Select ' + esc(course.course) + ', ' + esc(course.student) + '"' + (state.selected.has(course.id) ? ' checked' : '') + '></td><td><button class="course-link" data-edit="' + course.id + '">' + esc(course.course) + '</button>' + badge(course.student) + '</td><td>' + fieldSelect(course,'term') + '</td><td>' + fieldSelect(course,'status') + '</td><td>' + fieldSelect(course,'grade') + '</td><td>' + fieldSelect(course,'paymentStatus') + amountInput(course) + '</td><td>' + payoutButton(course) + '</td><td>' + actionButtons(course) + '</td></tr>').join('') + '</tbody></table></div>';
}
function renderCards(courses) {
  return '<div class="course-card-grid">' + courses.map(course => '<article class="course-card' + (state.selected.has(course.id) ? ' is-selected' : '') + '"><div class="course-card-heading"><input type="checkbox" data-select="' + course.id + '" aria-label="Select ' + esc(course.course) + ', ' + esc(course.student) + '"' + (state.selected.has(course.id) ? ' checked' : '') + '><div><button class="course-link" data-edit="' + course.id + '">' + esc(course.course) + '</button>' + badge(course.student) + '</div>' + actionButtons(course) + '</div><div class="course-card-fields">' + ['term','status','grade','paymentStatus'].map(field => '<div class="card-field"><label>' + fieldConfig[field].label + '</label>' + fieldSelect(course,field) + '</div>').join('') + '<div class="card-field"><label>Course fee</label>' + amountInput(course) + '</div><div class="card-field"><label>Paid to Fahad</label>' + payoutButton(course) + '</div></div><div class="course-card-footer"><span>3-credit degree course</span><span>' + (course.year || 'Year not assigned') + '</span></div></article>').join('') + '</div>';
}
function renderFilters() {
  const terms = displayedTerms();
  $('#filter-term').innerHTML = filterOptions(terms,'All sessions');
  $('#filter-term').value = state.filters.term;
  $('#term-tabs').innerHTML = [['all','All sessions'],...terms.map(term => [term,term]),['unset','Not set']].map(([value,label]) => '<button data-term="' + value + '" class="' + (state.filters.term === value ? 'is-active' : '') + '" aria-pressed="' + (state.filters.term === value) + '">' + label + '</button>').join('');
  const years = [...new Set([Number(todayISO().slice(0,4)),...state.calendar.map(semester => semester.year),...state.courses.map(course => course.year).filter(Boolean)])].sort((a,b) => b-a);
  $('#filter-year').innerHTML = filterOptions(years,'All years');
  $('#filter-year').value = state.filters.year;
  $('#filter-year').closest('label').hidden = state.semester !== 'all';
  const labels = {search:'Search',term:'Session',year:'Year',status:'Status',grade:'Grade',paymentStatus:'Client payment',paidToFahad:'Paid to Fahad'};
  const active = Object.keys(DEFAULT_FILTERS).filter(field => state.filters[field] !== DEFAULT_FILTERS[field]);
  $('#active-filters').innerHTML = active.map(field => '<button class="filter-chip" data-clear-filter="' + field + '" aria-label="Clear ' + labels[field] + ' filter">' + labels[field] + ': ' + esc(state.filters[field] === 'unset' ? 'Not set' : state.filters[field]) + icon('close') + '</button>').join('');
  $('#active-filter-row').hidden = !active.length;
  $('#clear-filters').hidden = !active.length;
  const advanced = active.filter(field => !['search','term'].includes(field)).length;
  $('#filter-badge').textContent = advanced;
  $('#filter-badge').hidden = !advanced;
  $('#advanced-filters').hidden = !state.filtersOpen;
  $('#filters-toggle').setAttribute('aria-expanded',String(state.filtersOpen));
}
function renderResults() {
  const courses = visibleCourses(), total = semesterScope(scopedCourses()).length;
  const filtered = Object.keys(DEFAULT_FILTERS).some(field => state.filters[field] !== DEFAULT_FILTERS[field]);
  $('#records-total').textContent = courses.length;
  $('#result-count').textContent = 'Showing ' + courses.length + ' of ' + total + ' course' + (total === 1 ? '' : 's');
  $('#scope-caption').textContent = (state.student === 'all' ? 'All clients' : state.student) + ' · ' + (state.semester === 'all' ? 'All semesters' : selectedSemester() ? selectedSemester().name + ' ' + selectedSemester().year : 'No active semester');
  if (!courses.length) {
    const existing = scopedCourses().length;
    const title = filtered ? 'No matching courses' : state.semester !== 'all' && existing ? 'A fresh semester, ready when you are' : 'Your next course starts here';
    const description = filtered ? 'Try another search or change your filters. Your other course records are still here.' : state.semester !== 'all' && existing ? 'You have ' + existing + ' course' + (existing === 1 ? '' : 's') + ' across all semesters. Assign a year and session to include them here.' : 'Add a course to start tracking progress, client payments, and what you’ve earned.';
    $('#course-results').innerHTML = '<div class="empty-state"><span class="empty-icon">' + icon(filtered ? 'search' : 'book') + '</span><h2>' + title + '</h2><p>' + description + '</p><div class="empty-actions">' + (filtered ? '<button class="button button-primary" data-action="clear-filters">Clear filters</button>' : state.semester !== 'all' && existing ? '<button class="button button-primary" data-action="view-all">View all ' + existing + ' courses</button>' : '<button class="button button-primary" data-action="add-course">' + icon('plus') + 'Add a course</button>') + (state.semester !== 'all' && existing ? '<button class="button button-outline" data-action="' + (filtered ? 'search-all' : 'add-course') + '">' + (filtered ? 'Search all semesters' : 'Add course here') + '</button>' : '') + '</div></div>';
  } else if (state.view === 'cards') $('#course-results').innerHTML = renderCards(courses);
  else if (state.view === 'groups') $('#course-results').innerHTML = selectedClients().map(client => { const list = courses.filter(course => course.student === client.name); return list.length ? '<section class="course-group"><h3 class="course-group-heading">' + avatar(client.name) + esc(client.name) + '<span class="count-badge">' + list.length + '</span></h3>' + renderTable(list) + '</section>' : ''; }).join('');
  else $('#course-results').innerHTML = renderTable(courses);
  document.querySelectorAll('[data-select-all]').forEach(input => {
    const ids = [...input.closest('table').querySelectorAll('[data-select]')].map(checkbox => checkbox.dataset.select);
    const count = ids.filter(id => state.selected.has(id)).length;
    input.checked = ids.length > 0 && count === ids.length;
    input.indeterminate = count > 0 && count < ids.length;
  });
  $('#bulk-toolbar').hidden = !state.selected.size;
  $('#selection-count').textContent = state.selected.size + ' selected';
}
function renderPayments() {
  const account = accountScope();
  $('#payments-summary').innerHTML =
    metricCard('Earned from completed courses',compactMoney(account.earned),'book','<span>' + account.completedCourses + ' completed courses · all-time</span>') +
    metricCard('Received by Fahad',compactMoney(account.received),'wallet','<span>Includes partial payments and advances</span>') +
    metricCard(account.outstanding || !account.credit ? 'Outstanding balance' : 'Account credit',compactMoney(account.outstanding || account.credit || 0),'card','<span>' + (account.credit && account.outstanding ? money(account.credit) + ' credit on other accounts' : 'Carries forward across semesters') + '</span>','balance-card');
  const missing = account.unpricedCompletedCourses;
  $('#unpriced-warning').hidden = !missing;
  $('#unpriced-warning').innerHTML = icon('info') + '<span>' + missing + ' completed course' + (missing === 1 ? ' has' : 's have') + ' no fee yet. Add fees to include them in the balance.</span><button class="text-button" data-action="set-missing-rate">Set a rate</button>';
  const clients = finances().byClient.filter(client => state.student === 'all' || client.name === state.student);
  $('#client-balances').innerHTML = '<div class="finance-table-wrap"><table class="finance-table"><thead><tr><th>Client</th><th>Rate / course</th><th>Completed</th><th>Earned</th><th>Received</th><th>Balance</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>' + clients.map(client => '<tr><td><div class="finance-client">' + avatar(client.name) + '<div><strong>' + esc(client.name) + '</strong><small>' + state.courses.filter(course => course.student === client.name).length + ' courses</small></div></div></td><td><button class="rate-button" data-edit-client="' + esc(client.name) + '">' + (client.rate === null ? 'Set rate' : money(client.rate)) + '</button></td><td>' + client.completedCourses + (client.unpricedCompletedCourses ? '<span class="payout-detail">' + client.unpricedCompletedCourses + ' fee not set</span>' : '') + '</td><td>' + money(client.earned) + '</td><td>' + money(client.received) + '</td><td class="' + (client.outstanding ? 'money-due' : client.credit ? 'money-credit' : 'money-positive') + '">' + money(client.outstanding || client.credit || 0) + (client.credit ? '<span class="payout-detail">Credit</span>' : client.outstanding ? '<span class="payout-detail">Outstanding</span>' : '') + '</td><td><button class="button button-small button-outline" data-record-client="' + esc(client.name) + '">Record payment</button></td></tr>').join('') + '</tbody></table></div>';
  const payments = state.payments.filter(payment => state.student === 'all' || payment.client === state.student).slice().sort((a,b) => (b.date || '').localeCompare(a.date || ''));
  $('#receipt-count').textContent = payments.length;
  $('#payment-history').innerHTML = payments.length ? '<div class="finance-table-wrap"><table class="finance-table"><thead><tr><th>Client</th><th>Date received</th><th>Note</th><th>Amount</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>' + payments.map(payment => '<tr><td><div class="finance-client">' + avatar(payment.client) + '<strong>' + esc(payment.client) + '</strong></div></td><td>' + formatDate(payment.date,true) + '</td><td class="receipt-note">' + esc(payment.note || 'Payment received') + '</td><td class="money-positive">' + money(payment.amount) + '</td><td><div class="row-actions"><button class="icon-button" data-edit-payment="' + payment.id + '" aria-label="Edit payment for ' + esc(payment.client) + '">' + icon('edit') + '</button><button class="icon-button delete-button" data-delete-payment="' + payment.id + '" aria-label="Delete payment for ' + esc(payment.client) + '">' + icon('trash') + '</button></div></td></tr>').join('') + '</tbody></table></div>' : '<div class="empty-state"><span class="empty-icon">' + icon('wallet') + '</span><h2>No payments recorded yet</h2><p>Record payments you receive. Any remaining balance stays with the client for the next payment.</p><div class="empty-actions"><button class="button button-primary" data-action="record-payment">Record a payment</button></div></div>';
}
function renderAll() { financeCache = null; renderSemester(); renderClients(); renderWorkspace(); renderSummary(); renderFilters(); renderResults(); renderPayments(); }

function populateControls() {
  for (const [id,values,label] of [
    ['filter-status',STATUSES,'All statuses'],['filter-grade',GRADES.map(grade => grade.letter),'All grades'],
    ['filter-payment',PAYMENTS,'All client payments'],['filter-fahad',['Paid','Partial','Unpaid','Not due','Unpriced'],'All payout states']
  ]) $('#' + id).innerHTML = filterOptions(values,label);
  for (const [id,values] of [['course-term',TERMS],['course-status',STATUSES],['course-grade',GRADES.map(grade => grade.letter)],['course-payment',PAYMENTS],['bulk-status',STATUSES]]) $('#' + id).innerHTML = options(values);
  $('#bulk-status').innerHTML = '<option value="keep">No change</option>' + options(STATUSES,'','Clear status');
  $('#grade-rows').innerHTML = GRADES.map(grade => '<tr><td><span class="grade-badge grade-' + grade.color + '">' + grade.letter + '</span></td><td>' + grade.value.toFixed(2) + '</td><td class="quality-points">' + (grade.value*3).toFixed(2) + '</td></tr>').join('');
  populateClientOptions();
}
function populateClientOptions() {
  for (const id of ['course-student','payment-client']) {
    const select = $('#' + id), value = select.value;
    select.innerHTML = state.clients.map(client => '<option value="' + esc(client.name) + '">' + esc(client.name) + '</option>').join('');
    if (clientOf(value)) select.value = value;
  }
}
function clearFilters(render = true) {
  state.filters = { ...DEFAULT_FILTERS };
  state.selected.clear(); $('#search').value = '';
  document.querySelectorAll('[data-filter]').forEach(select => { select.value = 'all'; });
  if (render) { renderFilters(); renderResults(); }
}
function navigate(destination) {
  state.selected.clear();
  if (destination === 'payments') state.page = 'payments';
  else {
    state.page = 'overview'; state.student = 'all';
    state.semester = destination === 'overview' ? 'current' : 'all';
    clearFilters(false);
    if (destination === 'unassigned') state.filters.year = 'unset';
  }
  renderAll(); closeSidebar(false); $('#page-title').focus({ preventScroll:true });
}
function viewAll(keepSearch = false) {
  const query = state.filters.search;
  state.page = 'overview'; state.semester = 'all';
  clearFilters(false);
  if (keepSearch) { state.filters.search = query; $('#search').value = query; }
  renderAll();
}
function captureRate(course) {
  if (course.status === 'Completed' && course.paymentAmount === null) {
    const rate = clientOf(course.student)?.rate;
    if (rate != null) course.paymentAmount = rate;
  }
}
function updateCourseRateHint() {
  const client = clientOf($('#course-student').value);
  $('#course-rate-hint').textContent = client?.rate == null ? 'No default rate set for this client.' : 'Client rate: ' + money(client.rate) + ' per course.';
}
function openCourse(id = null) {
  state.editing = id; $('#course-form').reset(); $('#form-error').hidden = true;
  populateClientOptions();
  const course = id ? state.courses.find(item => item.id === id) : null;
  if (course) {
    for (const field of ['course','student','term','year','status','grade','paymentStatus','paymentAmount','paidToFahad']) $('#course-form').elements.namedItem(field).value = course[field] ?? '';
    $('#course-payout-status').textContent = finances().byCourse[id]?.status || 'Not due';
  } else {
    if (state.student !== 'all') $('#course-student').value = state.student;
    const semester = selectedSemester() || activeSemester();
    $('#course-year').value = semester?.year || todayISO().slice(0,4);
    const session = semester?.sessions.find(item => item.start <= todayISO() && todayISO() <= item.end) || semester?.sessions[0];
    if (session) $('#course-term').value = session.term;
    $('#course-fee').value = clientOf($('#course-student').value)?.rate ?? '';
    $('#course-payout-status').textContent = 'Due when completed';
  }
  updateCourseRateHint();
  $('#course-dialog-title').textContent = course ? 'Edit course' : 'Add a course';
  $('#course-submit').textContent = course ? 'Save changes' : 'Add course';
  $('#course-dialog').showModal(); $('#course-code').focus();
}
function openClient(name = null) {
  const client = name ? clientOf(name) : null;
  state.editingClient = client?.name || null;
  $('#client-form').reset(); $('#client-error').hidden = true;
  $('#client-name').value = client?.name || '';
  $('#client-rate').value = client?.rate ?? '';
  const count = client ? state.courses.filter(course => course.student === client.name && course.paymentAmount === null).length : 0;
  $('#apply-rate-label').hidden = !count;
  $('#apply-rate-text').textContent = 'Use this rate for ' + count + ' course' + (count === 1 ? '' : 's') + ' without a fee';
  $('#apply-client-rate').checked = true;
  const color = client?.color || COLORS[state.clients.length % COLORS.length];
  $('#client-colors').innerHTML = COLORS.map(item => '<label class="color-option ' + item + '" title="' + item + '"><input type="radio" name="color" value="' + item + '"' + (color === item ? ' checked' : '') + '><span class="color-swatch"></span><span class="sr-only">' + item + '</span></label>').join('');
  $('#client-title').textContent = client ? 'Edit client & rate' : 'Add a client';
  $('#client-submit').textContent = client ? 'Save client' : 'Add client';
  $('#client-dialog').showModal(); $('#client-name').focus();
}
function renderPaymentBalance() {
  const account = finances().byClient.find(item => item.name === $('#payment-client').value);
  if (!account) return;
  $('#payment-balance').innerHTML = '<div><span>' + (account.credit && !account.outstanding ? 'Current credit' : 'Outstanding balance') + '</span><strong>' + money(account.outstanding || account.credit || 0) + '</strong><small>' + (account.unpricedCompletedCourses ? account.unpricedCompletedCourses + ' completed fees not set' : 'Across all semesters') + '</small></div><div>' + (account.rate === null ? 'Rate not set' : money(account.rate) + ' / course') + '</div>';
}
function openPayment({ client = null, courseId = null, paymentId = null } = {}) {
  const payment = paymentId ? state.payments.find(item => item.id === paymentId) : null;
  const course = courseId ? state.courses.find(item => item.id === courseId) : null;
  state.editingPayment = payment?.id || null;
  $('#payment-form').reset(); $('#payment-error').hidden = true; populateClientOptions();
  $('#payment-client').value = payment?.client || course?.student || client || (state.student !== 'all' ? state.student : state.clients[0].name);
  $('#payment-course').value = payment?.courseId || courseId || '';
  $('#payment-date').required = !payment || Boolean(payment.date);
  $('#payment-date').value = payment ? payment.date || '' : todayISO();
  $('#payment-note').value = payment?.note || (course ? 'Payment for ' + course.course : '');
  $('#payment-amount').value = payment ? payment.amount : course ? finances().byCourse[course.id]?.remaining || '' : '';
  $('#payment-title').textContent = payment ? 'Edit payment' : 'Record a payment';
  $('#payment-submit').textContent = payment ? 'Save payment' : 'Record payment';
  renderPaymentBalance(); $('#payment-dialog').showModal(); $('#payment-amount').focus();
}
function confirmAction(title,message,label,callback,destructive = false) {
  $('#confirm-title').textContent = title; $('#confirm-message').textContent = message;
  $('#confirm-action').textContent = label;
  $('#confirm-action').className = 'button ' + (destructive ? 'button-danger' : 'button-primary');
  confirmCallback = callback; $('#confirm-dialog').showModal();
  $('#confirm-dialog [data-close]').focus();
}
function deleteCourses(ids) {
  confirmAction(ids.length === 1 ? 'Remove this course?' : 'Remove ' + ids.length + ' courses?', 'The course records will be removed. Existing payment receipts are kept with the client, and their balance is recalculated.', 'Remove course' + (ids.length === 1 ? '' : 's'), () => {
    state.courses = state.courses.filter(course => !ids.includes(course.id));
    state.payments = state.payments.map(payment => ids.includes(payment.courseId) ? { ...payment,courseId:null } : payment);
    ids.forEach(id => state.selected.delete(id)); saveAndRender(); toast('Course records updated');
  },true);
}
function deletePayment(id) {
  const payment = state.payments.find(item => item.id === id);
  if (!payment) return;
  confirmAction('Remove this payment record?', 'The ' + money(payment.amount) + ' receipt for ' + payment.client + ' will be removed and their outstanding balance recalculated.', 'Remove payment', () => {
    state.payments = state.payments.filter(item => item.id !== id); saveAndRender(); toast('Payment record removed');
  },true);
}
document.addEventListener('click',event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.close) $('#' + button.dataset.close).close();
  if (button.dataset.nav) navigate(button.dataset.nav);
  if (button.dataset.student) {
    state.student = button.dataset.student; state.selected.clear(); renderAll();
    closeSidebar(false); $('#page-title').focus({ preventScroll:true });
  }
  if (button.dataset.editClient) openClient(button.dataset.editClient);
  if (button.dataset.term) { const term = button.dataset.term; state.filters.term = term; state.selected.clear(); renderFilters(); renderResults(); document.querySelector('[data-term="' + term + '"]')?.focus({ preventScroll:true }); }
  if (button.dataset.view) { state.view = button.dataset.view; state.selected.clear(); renderWorkspace(); renderResults(); }
  if (button.dataset.clearFilter) {
    const field = button.dataset.clearFilter; state.filters[field] = DEFAULT_FILTERS[field];
    if (field === 'search') $('#search').value = '';
    const control = document.querySelector('[data-filter="' + field + '"]'); if (control) control.value = 'all';
    state.selected.clear(); renderFilters(); renderResults(); renderWorkspace();
  }
  if (button.dataset.edit) openCourse(button.dataset.edit);
  if (button.dataset.delete) deleteCourses([button.dataset.delete]);
  if (button.dataset.recordClient) openPayment({ client:button.dataset.recordClient });
  if (button.dataset.recordCourse) openPayment({ courseId:button.dataset.recordCourse });
  if (button.dataset.editPayment) openPayment({ paymentId:button.dataset.editPayment });
  if (button.dataset.deletePayment) deletePayment(button.dataset.deletePayment);
  const action = button.dataset.action;
  if (action === 'add-course') openCourse();
  if (action === 'add-client') openClient();
  if (action === 'record-payment') openPayment();
  if (action === 'grade-scale') $('#grade-dialog').showModal();
  if (action === 'calendar') openCalendar();
  if (action === 'view-all') viewAll();
  if (action === 'search-all') viewAll(true);
  if (action === 'clear-filters') { clearFilters(); renderWorkspace(); }
  if (action === 'set-missing-rate') {
    const client = selectedClients().find(item => state.courses.some(course => course.student === item.name && course.status === 'Completed' && course.paymentAmount === null));
    if (client) openClient(client.name);
  }
  if (action === 'backup-help') confirmAction('Your records, on this device', 'Your clients, courses, calendar, and payments are saved in this browser. Export a backup to keep a copy or move your records to another device.', 'Export backup', exportBackup);
  if (button.dataset.calendarEdit) editCalendar(button.dataset.calendarEdit);
  if (button.dataset.calendarDelete) deleteCalendar(button.dataset.calendarDelete);
});
$('#search').addEventListener('input',event => { state.filters.search = event.target.value; state.selected.clear(); renderFilters(); renderResults(); });
$('#client-search').addEventListener('input',event => { state.clientQuery = event.target.value; renderClients(); });
$('#filters-toggle').addEventListener('click',() => { state.filtersOpen = !state.filtersOpen; renderFilters(); });
$('#clear-filters').addEventListener('click',() => { clearFilters(); renderWorkspace(); });
document.querySelectorAll('[data-filter]').forEach(select => select.addEventListener('change',event => {
  state.filters[event.target.dataset.filter] = event.target.value || 'all';
  state.selected.clear(); renderFilters(); renderResults(); renderWorkspace();
}));
$('#semester-selector').addEventListener('change',event => {
  state.semester = event.target.value; clearFilters(false); renderAll();
});
$('#course-results').addEventListener('change',event => {
  const target = event.target;
  if (target.dataset.field) {
    const course = state.courses.find(item => item.id === target.dataset.id);
    if (!course) return;
    if (target.dataset.field === 'paymentAmount') {
      if (!target.validity.valid) { target.reportValidity(); target.value = course.paymentAmount ?? ''; return; }
      course.paymentAmount = target.value === '' ? null : Math.round(Number(target.value)*100)/100;
    } else { course[target.dataset.field] = target.value; if (target.dataset.field === 'status') captureRate(course); }
    const id = target.dataset.id, field = target.dataset.field;
    saveAndRender();
    const replacement = document.querySelector('[data-id="' + id + '"][data-field="' + field + '"]');
    if (replacement) replacement.focus({ preventScroll:true }); else { $('#course-results').focus({ preventScroll:true }); toast('Course updated. It no longer matches these filters.'); }
  }
  if (target.dataset.select) {
    target.checked ? state.selected.add(target.dataset.select) : state.selected.delete(target.dataset.select);
    const id = target.dataset.select; renderResults();
    document.querySelector('[data-select="' + id + '"]')?.focus({ preventScroll:true });
  }
  if (target.hasAttribute('data-select-all')) {
    const tables = [...document.querySelectorAll('.course-table')], index = tables.indexOf(target.closest('table'));
    const ids = [...target.closest('table').querySelectorAll('[data-select]')].map(input => input.dataset.select);
    ids.forEach(id => target.checked ? state.selected.add(id) : state.selected.delete(id));
    renderResults(); document.querySelectorAll('[data-select-all]')[index]?.focus({ preventScroll:true });
  }
});
$('#course-student').addEventListener('change',() => {
  updateCourseRateHint();
  if (!state.editing) $('#course-fee').value = clientOf($('#course-student').value)?.rate ?? '';
});
$('#course-form').addEventListener('submit',event => {
  event.preventDefault();
  const raw = Object.fromEntries(new FormData(event.target));
  const record = { ...raw,id:state.editing || crypto.randomUUID(),course:raw.course.trim().replace(/\s+/g,' '),credits:3,year:raw.year === '' ? null : Number(raw.year),paymentAmount:raw.paymentAmount === '' ? null : Number(raw.paymentAmount) };
  try {
    if (state.courses.some(course => course.id !== state.editing && course.student === record.student && course.year === record.year && course.term === record.term && course.course.toLowerCase() === record.course.toLowerCase())) throw new Error('This client already has the course in that year and session. Edit the existing course instead.');
    const course = validateCourses([record],state.clients)[0];
    captureRate(course);
    const edited = Boolean(state.editing);
    if (edited) state.courses = state.courses.map(item => item.id === state.editing ? course : item); else state.courses.push(course);
    state.payments = state.payments.map(payment => payment.courseId === course.id && payment.client !== course.student ? { ...payment,courseId:null } : payment);
    $('#course-dialog').close(); saveAndRender();
    toast(edited ? 'Course updated' : 'Course added');
  } catch (error) { $('#form-error').textContent = error.message; $('#form-error').hidden = false; }
});
$('#client-form').addEventListener('submit',event => {
  event.preventDefault();
  const raw = Object.fromEntries(new FormData(event.target));
  try {
    const name = raw.name.trim().replace(/\s+/g,' ');
    const rate = raw.rate === '' ? null : Number(raw.rate);
    const client = { name,color:raw.color,rate };
    const clients = validateClients(state.editingClient ? state.clients.map(item => item.name === state.editingClient ? client : item) : [...state.clients,client]);
    const previous = state.editingClient;
    state.clients = clients;
    if (previous) {
      state.courses = state.courses.map(course => course.student === previous ? { ...course,student:name,paymentAmount:course.paymentAmount === null && raw.applyExisting && rate !== null ? Math.round(rate*100)/100 : course.paymentAmount } : course);
      state.payments = state.payments.map(payment => payment.client === previous ? { ...payment,client:name } : payment);
    }
    state.student = name; state.clientQuery = ''; $('#client-search').value = ''; clearFilters(false); $('#client-dialog').close(); closeSidebar(false);
    saveAndRender(); populateClientOptions(); toast(previous ? 'Client and rate updated' : 'Client added');
  } catch (error) { $('#client-error').textContent = error.message; $('#client-error').hidden = false; }
});
$('#payment-client').addEventListener('change',() => { $('#payment-course').value = ''; renderPaymentBalance(); });
$('#payment-form').addEventListener('submit',event => {
  event.preventDefault();
  const raw = Object.fromEntries(new FormData(event.target));
  try {
    const record = { id:state.editingPayment || crypto.randomUUID(),client:raw.client,amount:Number(raw.amount),date:raw.date || null,note:raw.note.trim(),courseId:raw.courseId || null };
    const payments = state.editingPayment ? state.payments.map(payment => payment.id === state.editingPayment ? record : payment) : [...state.payments,record];
    state.payments = validatePayments(payments,state.clients,state.courses);
    $('#payment-dialog').close(); saveAndRender();
    const account = finances().byClient.find(item => item.name === record.client);
    toast('Payment recorded. ' + (account.outstanding ? money(account.outstanding) + ' remains outstanding.' : account.credit ? money(account.credit) + ' is available as credit.' : 'This account is settled.'));
  } catch (error) { $('#payment-error').textContent = error.message; $('#payment-error').hidden = false; }
});
$('#clear-selection').addEventListener('click',() => { state.selected.clear(); renderResults(); });
$('#apply-bulk').addEventListener('click',() => {
  const count = state.selected.size, status = $('#bulk-status').value, year = $('#bulk-year').value;
  if (year && !$('#bulk-year').validity.valid) { $('#bulk-year').reportValidity(); return; }
  if (status === 'keep' && !year) { toast('Choose a status or year to apply.'); return; }
  state.courses.forEach(course => { if (state.selected.has(course.id)) { if (status !== 'keep') course.status = status; if (year) course.year = Number(year); captureRate(course); } });
  $('#bulk-year').value = ''; $('#bulk-status').value = 'keep';
  state.selected.clear(); saveAndRender(); toast(count + ' courses updated');
});
$('#delete-bulk').addEventListener('click',() => deleteCourses([...state.selected]));
$('#confirm-action').addEventListener('click',() => { const callback = confirmCallback; confirmCallback = null; $('#confirm-dialog').close(); callback?.(); });
$('#confirm-dialog').addEventListener('close',() => { confirmCallback = null; });

function exportBackup() {
  const blob = new Blob([JSON.stringify({ ...dataPayload(),exportedAt:new Date().toISOString() },null,2)],{ type:'application/json' });
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = 'course-tracker-backup-' + todayISO() + '.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000); toast('Backup exported');
}
$('#export-button').addEventListener('click',exportBackup);
$('#import-button').addEventListener('click',() => $('#import-file').click());
$('#import-file').addEventListener('change',async event => {
  const file = event.target.files[0]; event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 8*1024*1024) throw new Error('Choose a backup smaller than 8 MB.');
    const data = normalizeData(JSON.parse(await file.text()));
    confirmAction('Restore this backup?', 'This replaces your clients, courses, calendar, and payment history with ' + data.clients.length + ' clients, ' + data.courses.length + ' courses, and ' + data.payments.length + ' payments from the backup. Export your current records first if you want to keep them.', 'Restore backup',() => {
      Object.assign(state,data); state.student = 'all'; state.semester = 'current'; state.page = 'overview'; state.selected.clear(); clearFilters(false); saveAndRender(); populateClientOptions(); toast('Backup restored');
    });
  } catch (error) { toast(error instanceof SyntaxError ? 'This is not valid JSON. Choose an exported course tracker backup.' : error.message,true); }
});

function calendarLabels() {
  const name = $('#calendar-name').value;
  for (const number of [1,2]) {
    $('#session-' + number + '-start-label').textContent = name + '-' + number + ' starts';
    $('#session-' + number + '-end-label').textContent = name + '-' + number + ' ends';
  }
}
function clearCalendarForm() {
  state.editingCalendar = null; $('#calendar-form').reset(); $('#calendar-year').value = todayISO().slice(0,4);
  $('#calendar-error').hidden = true; $('#calendar-form-title').textContent = 'Add a semester'; calendarLabels();
}
function renderCalendarList() {
  $('#calendar-list').innerHTML = state.calendar.length ? state.calendar.map(semester => '<div class="calendar-entry"><span><strong>' + semester.name + ' ' + semester.year + '</strong><small>' + formatDate(semester.sessions[0].start) + ' – ' + formatDate(semester.sessions[1].end) + '</small></span><div><button type="button" class="icon-button" data-calendar-edit="' + semester.id + '" aria-label="Edit ' + semester.name + ' ' + semester.year + '">' + icon('edit') + '</button><button type="button" class="icon-button" data-calendar-delete="' + semester.id + '" aria-label="Remove ' + semester.name + ' ' + semester.year + '">' + icon('trash') + '</button></div></div>').join('') : '<p class="calendar-empty">Add both session dates below to start your academic calendar.</p>';
}
function openCalendar() { clearCalendarForm(); renderCalendarList(); $('#calendar-dialog').showModal(); }
function editCalendar(id) {
  const semester = state.calendar.find(item => item.id === id);
  if (!semester) return;
  state.editingCalendar = id; const form = $('#calendar-form');
  $('#calendar-name').value = semester.name; $('#calendar-year').value = semester.year;
  form.elements.start1.value = semester.sessions[0].start; form.elements.end1.value = semester.sessions[0].end;
  form.elements.start2.value = semester.sessions[1].start; form.elements.end2.value = semester.sessions[1].end;
  $('#calendar-error').hidden = true; $('#calendar-form-title').textContent = 'Edit semester'; calendarLabels(); $('#calendar-name').focus();
}
function deleteCalendar(id) {
  const semester = state.calendar.find(item => item.id === id);
  if (!semester) return;
  confirmAction('Remove ' + semester.name + ' ' + semester.year + '?','This removes the semester dates. Your courses, payment history, and client balances are kept.','Remove dates',() => {
    state.calendar = state.calendar.filter(item => item.id !== id); state.selected.clear(); clearCalendarForm(); renderCalendarList(); saveAndRender(); toast('Semester dates removed');
  },true);
}
$('#calendar-clear').addEventListener('click',clearCalendarForm);
$('#calendar-name').addEventListener('change',calendarLabels);
$('#calendar-form').addEventListener('submit',event => {
  event.preventDefault(); const raw = Object.fromEntries(new FormData(event.target));
  try {
    const semester = { id:state.editingCalendar || crypto.randomUUID(),name:raw.name,year:Number(raw.year),sessions:[{term:raw.name+'-1',start:raw.start1,end:raw.end1},{term:raw.name+'-2',start:raw.start2,end:raw.end2}] };
    state.calendar = validateCalendar([...state.calendar.filter(item => item.id !== state.editingCalendar),semester]);
    clearCalendarForm(); renderCalendarList(); state.selected.clear(); saveAndRender(); toast('Semester dates saved');
  } catch (error) { $('#calendar-error').textContent = error.message; $('#calendar-error').hidden = false; }
});
document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('click',event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
}));
const mobileNavigation = matchMedia('(max-width:980px)');
function syncSidebar() {
  const open = mobileNavigation.matches && state.sidebarOpen;
  document.body.classList.toggle('sidebar-is-open',open); $('#sidebar-backdrop').hidden = !open;
  $('#sidebar').inert = mobileNavigation.matches && !open; $('#workspace').inert = open;
  $('#sidebar-open').setAttribute('aria-expanded',String(open));
}
function closeSidebar(restoreFocus = true) { state.sidebarOpen = false; syncSidebar(); if (restoreFocus && mobileNavigation.matches) $('#sidebar-open').focus(); }
$('#sidebar-open').addEventListener('click',() => { state.sidebarOpen = true; syncSidebar(); $('#sidebar-close').focus(); });
$('#sidebar-close').addEventListener('click',() => closeSidebar());
$('#sidebar-backdrop').addEventListener('click',() => closeSidebar());
mobileNavigation.addEventListener('change',() => { state.sidebarOpen = false; syncSidebar(); });
document.addEventListener('keydown',event => {
  if (document.querySelector('dialog[open]')) return;
  if (event.key === 'Escape' && state.sidebarOpen) closeSidebar();
  if (event.key === 'Tab' && state.sidebarOpen && mobileNavigation.matches) {
    const controls = [...$('#sidebar').querySelectorAll('button:not(:disabled),a[href],input:not([hidden])')].filter(element => element.getClientRects().length);
    const first = controls[0], last = controls[controls.length-1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
  if (event.key === '/' && !event.metaKey && !event.ctrlKey && !document.querySelector('dialog[open]') && !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)) {
    event.preventDefault(); if (state.page !== 'overview') { state.page='overview'; renderAll(); } $('#search').focus();
  }
});
populateControls(); syncSidebar(); renderAll();
if (storageError) { $('#save-status').textContent = 'Import a backup to restore your data'; $('#save-status').classList.add('is-error'); toast(storageError,true); }
let lastCalendarDay = todayISO();
function refreshCalendarDay() {
  if (lastCalendarDay === todayISO()) return;
  lastCalendarDay = todayISO(); state.selected.clear(); renderAll();
}
setInterval(refreshCalendarDay,60000);
document.addEventListener('visibilitychange',() => { if (!document.hidden) refreshCalendarDay(); });
