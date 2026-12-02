export const COLORS = ['teal', 'indigo', 'purple', 'amber'];
export const DEFAULT_CLIENTS = [
  { name: 'ARMOND', color: 'teal', rate:null }, { name: 'STEVE', color: 'indigo', rate:null },
  { name: 'MAC', color: 'purple', rate:null }, { name: 'THEO', color: 'amber', rate:null }
];
// Session starts and final-submission deadlines from the supplied UMPI 2026–2027 YourPace calendar.
export const DEFAULT_CALENDAR = [
  {
    "id": "fall-2026",
    "name": "Fall",
    "year": 2026,
    "sessions": [
      {
        "term": "Fall-1",
        "start": "2026-08-31",
        "end": "2026-10-23"
      },
      {
        "term": "Fall-2",
        "start": "2026-10-26",
        "end": "2026-12-18"
      }
    ]
  },
  {
    "id": "spring-2027",
    "name": "Spring",
    "year": 2027,
    "sessions": [
      {
        "term": "Spring-1",
        "start": "2027-01-11",
        "end": "2027-03-05"
      },
      {
        "term": "Spring-2",
        "start": "2027-03-08",
        "end": "2027-04-30"
      }
    ]
  },
  {
    "id": "summer-2027",
    "name": "Summer",
    "year": 2027,
    "sessions": [
      {
        "term": "Summer-1",
        "start": "2027-05-10",
        "end": "2027-07-02"
      },
      {
        "term": "Summer-2",
        "start": "2027-07-06",
        "end": "2027-08-27"
      }
    ]
  }
];
export const GRADES = [
  { letter: 'A', value: 4, color: 'green' }, { letter: 'A-', value: 3.67, color: 'teal' },
  { letter: 'B+', value: 3.33, color: 'blue' }, { letter: 'B', value: 3, color: 'indigo' },
  { letter: 'B-', value: 2.67, color: 'purple' }
];
export const TERMS = ['Spring-1', 'Spring-2', 'Summer-1', 'Summer-2', 'Fall-1', 'Fall-2'];
export const STATUSES = ['M1', 'M2', 'M3', 'M4', 'M5', 'Draft', 'Final', 'In Progress', 'Completed', 'Planned', 'Registered'];
export const PAYMENTS = ['Paid', 'Paid in advance', 'Pending', 'Unpaid', 'Partial'];
export const FAHAD = ['Paid', 'Unpaid'];
export const DEFAULT_FILTERS = { search: '', term: 'all', year: 'all', status: 'all', grade: 'all', paymentStatus: 'all', paidToFahad: 'all' };
const ACTIVE_STATUSES = new Set(['M1', 'M2', 'M3', 'M4', 'M5', 'Draft', 'Final', 'In Progress']);
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
const validYear = value => Number.isInteger(value) && value >= 2000 && value <= 2100;
const cents = value => Math.round((value + Number.EPSILON) * 100);
const normalizeTerm = value => typeof value === 'string' ? value.trim().replace(/^(Spring|Summer|Fall)\s+([12])$/, '$1-$2') : value;

export function validateClients(input) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 200) throw new Error('Keep between 1 and 200 clients.');
  const names = new Set();
  return input.map(raw => {
    const name = typeof raw?.name === 'string' ? raw.name.trim() : '';
    const key = name.toLowerCase();
    if (!name || name.length > 60) throw new Error('Client names must be between 1 and 60 characters.');
    if (key === 'all') throw new Error('Choose a more specific client name than “All”; it is reserved for the client filter.');
    if (names.has(key)) throw new Error('A client with this name already exists.');
    if (!COLORS.includes(raw.color)) throw new Error('Choose an available client color.');
    names.add(key);
    const rate = raw.rate ?? null;
    if (rate !== null && (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0 || rate > 100000000)) throw new Error('Client rates must be between 0 and 100,000,000, or left unset.');
    return { name, color:raw.color, rate:rate === null ? null : cents(rate)/100 };
  });
}

export function initialCourses() {
  const ols = ['OLS 500', 'OLS 510', 'OLS 520', 'OLS 530', 'OLS 540', 'OLS 550', 'OLS 600', 'OLS 610', 'OLS 620', 'OLS 630', 'OLS 640', 'OLS 650'];
  const bus = ['BUS 501', 'BUS 502', 'BUS 503', 'BUS 504', 'BUS 505', 'BUS 506', 'BUS 691', 'BUS 692', 'BUS 693', 'BUS 694', 'BUS 695', 'BUS 696'];
  return DEFAULT_CLIENTS.flatMap(({ name }) => (name === 'THEO' ? [] : name === 'MAC' ? bus : ols).map((course, index) => ({
    id: name.toLowerCase() + '-' + course.toLowerCase().replace(' ', '-'),
    course, student: name, credits: 3, year: null,
    term: index === 1 ? 'Spring-1' : index === 2 ? 'Spring-2' : '',
    status: '', grade: '', paymentStatus: '', paymentAmount: null, paidToFahad: ''
  })));
}

export function metrics(courses) {
  const graded = courses.filter(course => GRADES.some(grade => grade.letter === course.grade));
  const gradeHundredths = graded.reduce((sum, course) => sum + Math.round(GRADES.find(grade => grade.letter === course.grade).value * 100), 0);
  const sumAmounts = list => list.reduce((sum, course) => sum + cents(course.paymentAmount ?? 0), 0) / 100;
  const totalAmount = sumAmounts(courses);
  const paidAmount = sumAmounts(courses.filter(course => ['Paid', 'Paid in advance'].includes(course.paymentStatus)));
  const fahadAmount = sumAmounts(courses.filter(course => course.paidToFahad === 'Paid'));
  return {
    total: courses.length, completed: courses.filter(course => course.status === 'Completed').length,
    inProgress: courses.filter(course => ACTIVE_STATUSES.has(course.status)).length,
    planned: courses.filter(course => course.status === 'Planned').length,
    cgpa: graded.length ? Math.round(gradeHundredths / graded.length) / 100 : null,
    graded: graded.length, qualityPoints: gradeHundredths * 3 / 100,
    totalAmount, paidAmount, fahadAmount,
    settleRate: totalAmount ? Math.round(paidAmount / totalAmount * 100) : 0,
    fahadRate: totalAmount ? Math.round(fahadAmount / totalAmount * 100) : 0
  };
}

export function filterCourses(courses, inputFilters = DEFAULT_FILTERS, student = 'all') {
  const filters = { ...DEFAULT_FILTERS, ...inputFilters };
  const query = String(filters.search ?? '').trim().toLowerCase();
  return courses.filter(course => {
    if (student !== 'all' && course.student !== student) return false;
    if (query && !(course.course + ' ' + course.student).toLowerCase().includes(query)) return false;
    if (filters.year !== 'all' && (filters.year === 'unset' ? course.year != null : String(course.year) !== String(filters.year))) return false;
    return ['term', 'status', 'grade', 'paymentStatus', 'paidToFahad'].every(field => {
      const value = field === 'term' ? normalizeTerm(filters[field]) : filters[field];
      const actual = field === 'term' ? normalizeTerm(course[field]) : course[field];
      return !value || value === 'all' || (value === 'unset' ? !actual : actual === value);
    });
  });
}

export function validateCourses(input, clients = DEFAULT_CLIENTS) {
  if (!Array.isArray(input) || input.length > 5000) throw new Error('The backup must contain up to 5,000 courses.');
  const clientNames = new Map(validateClients(clients).map(client => [client.name.toLowerCase(), client.name]));
  const ids = new Set();
  return input.map(raw => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('The backup contains an invalid course.');
    if (!validId(raw.id) || ids.has(raw.id)) throw new Error('Every course needs a unique, valid ID.');
    ids.add(raw.id);
    const course = typeof raw.course === 'string' ? raw.course.trim() : '';
    if (!course || course.length > 60) throw new Error('Course IDs must be between 1 and 60 characters.');
    const student = typeof raw.student === 'string' ? clientNames.get(raw.student.trim().toLowerCase()) : undefined;
    if (!student) throw new Error('A course has an unknown client. Add the client before importing their courses.');
    const term = normalizeTerm(raw.term);
    for (const [field, options] of Object.entries({ term: TERMS, status: STATUSES, grade: GRADES.map(grade => grade.letter), paymentStatus: PAYMENTS, paidToFahad: FAHAD })) {
      const value = field === 'term' ? term : raw[field];
      if (value !== '' && !options.includes(value)) throw new Error('A course has an invalid ' + field + '.');
    }
    const year = raw.year ?? null;
    if (year !== null && !validYear(year)) throw new Error('Course years must be whole numbers between 2000 and 2100, or left unset.');
    if (raw.paymentAmount !== null && (typeof raw.paymentAmount !== 'number' || !Number.isFinite(raw.paymentAmount) || raw.paymentAmount < 0 || raw.paymentAmount > 100000000)) throw new Error('Payment amounts must be between 0 and 100,000,000.');
    if (raw.credits !== undefined && raw.credits !== 3) throw new Error('This tracker supports 3-credit degree courses.');
    return { id: raw.id, course, student, credits: 3, term, year, status: raw.status, grade: raw.grade, paymentStatus: raw.paymentStatus, paymentAmount: raw.paymentAmount === null ? null : cents(raw.paymentAmount) / 100, paidToFahad: raw.paidToFahad };
  });
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateCalendar(input) {
  if (!Array.isArray(input) || input.length > 303) throw new Error('The calendar must contain up to 303 semesters.');
  const ids = new Set(), names = new Set();
  const calendar = input.map(raw => {
    if (!raw || !validId(raw.id) || ids.has(raw.id)) throw new Error('Every semester needs a unique, valid ID.');
    if (!['Spring', 'Summer', 'Fall'].includes(raw.name) || !validYear(raw.year)) throw new Error('Each semester needs a season and a year between 2000 and 2100.');
    const key = raw.name + '-' + raw.year;
    if (names.has(key)) throw new Error('This semester is already in your calendar. Edit its dates instead.');
    ids.add(raw.id); names.add(key);
    if (!Array.isArray(raw.sessions) || raw.sessions.length !== 2) throw new Error('Each semester needs exactly two sessions.');
    const sessions = raw.sessions.map((session, index) => {
      if (!session || session.term !== raw.name + '-' + (index + 1)) throw new Error('Sessions must be labeled and ordered as ' + raw.name + '-1 and ' + raw.name + '-2.');
      if (!validDate(session.start) || !validDate(session.end)) throw new Error('Session dates must be real dates in YYYY-MM-DD format.');
      if (session.start > session.end) throw new Error('A session must end on or after its start date.');
      return { term: session.term, start: session.start, end: session.end };
    });
    if (sessions[0].end >= sessions[1].start) throw new Error('The second session must start after the first session ends.');
    return { id: raw.id, name: raw.name, year: raw.year, sessions };
  }).sort((a, b) => a.sessions[0].start.localeCompare(b.sessions[0].start));
  for (let index = 1; index < calendar.length; index++) {
    if (calendar[index - 1].sessions[1].end >= calendar[index].sessions[0].start) throw new Error('Semester date ranges must not overlap.');
  }
  return calendar;
}

export function currentSemester(calendar, today) {
  if (!validDate(today)) throw new Error('Provide today as a real YYYY-MM-DD date.');
  return validateCalendar(calendar).find(semester => semester.sessions[0].start <= today && today <= semester.sessions[1].end) ?? null;
}


export function coursesForSemester(courses, semester) {
  return courses.filter(course => course.year === semester.year && semester.sessions.some(session => session.term === course.term));
}


export function validatePayments(input, clients = DEFAULT_CLIENTS, courses = []) {
  if (!Array.isArray(input) || input.length > 10000) throw new Error('Keep up to 10,000 payment receipts.');
  const clientList = validateClients(clients);
  const names = new Map(clientList.map(client => [client.name.toLowerCase(), client.name]));
  const courseMap = new Map(validateCourses(courses, clientList).map(course => [course.id, course]));
  const ids = new Set();
  return input.map(raw => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('The backup contains an invalid payment receipt.');
    if (typeof raw.id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(raw.id) || ids.has(raw.id)) throw new Error('Every payment receipt needs a unique, valid ID.');
    ids.add(raw.id);
    const client = typeof raw.client === 'string' ? names.get(raw.client.trim().toLowerCase()) : undefined;
    if (!client) throw new Error('A payment receipt has an unknown client.');
    if (typeof raw.amount !== 'number' || !Number.isFinite(raw.amount) || raw.amount <= 0 || raw.amount > 100000000 || cents(raw.amount) < 1) throw new Error('Payment receipt amounts must be between 0.01 and 100,000,000.');
    const date = raw.date ?? null, note = raw.note ?? '';
    if (date !== null && !validDate(date)) throw new Error('Payment dates must be real dates in YYYY-MM-DD format, or left unset.');
    if (typeof note !== 'string' || note.trim().length > 300) throw new Error('Payment notes must be text up to 300 characters.');
    const courseId = raw.courseId === '' ? null : raw.courseId ?? null;
    if (courseId !== null) {
      if (!validId(courseId) || !courseMap.has(courseId)) throw new Error('A payment receipt refers to an unknown course.');
      if (courseMap.get(courseId).student !== client) throw new Error('A payment receipt must belong to the same client as its selected course.');
    }
    return { id:raw.id, client, amount:cents(raw.amount)/100, date, note:note.trim(), courseId };
  });
}

// Calculate the complete ledger before applying any display filters.
export function paymentSnapshot(courses, clients = DEFAULT_CLIENTS, payments = []) {
  const clientList = validateClients(clients);
  const courseList = validateCourses(courses, clientList);
  const receipts = validatePayments(payments, clientList, courseList);
  const byCourse = Object.fromEntries(courseList.map(course => [course.id, {
    fee:course.paymentAmount, earned:0, received:0,
    remaining:course.paymentAmount === null ? null : 0, status:'Not due'
  }]));
  const accounts = new Map(clientList.map(client => [client.name, {
    name:client.name, rate:client.rate, completedCourses:0,
    unpricedCompletedCourses:0, earned:0, received:0, clientPaidCourses:0, eligible:[]
  }]));
  const allocation = new Map();
  for (const course of courseList) {
    const account = accounts.get(course.student);
    if (['Paid','Paid in advance'].includes(course.paymentStatus)) account.clientPaidCourses++;
    if (course.status !== 'Completed') continue;
    account.completedCourses++;
    if (course.paymentAmount === null) {
      account.unpricedCompletedCourses++;
      byCourse[course.id].status = 'Unpriced';
      continue;
    }
    const fee = cents(course.paymentAmount);
    account.earned += fee; account.eligible.push(course.id);
    allocation.set(course.id, { fee, received:0 });
  }
  const ordered = receipts.map((payment,index) => ({ ...payment,index }))
    .sort((a,b) => (a.date ?? '').localeCompare(b.date ?? '') || a.index-b.index);
  for (const payment of ordered) {
    const account = accounts.get(payment.client);
    let remaining = cents(payment.amount);
    account.received += remaining;
    const target = payment.courseId && allocation.has(payment.courseId) ? payment.courseId : null;
    const order = target ? [target,...account.eligible.filter(id => id !== target)] : account.eligible;
    for (const id of order) {
      if (!remaining) break;
      const course = allocation.get(id);
      const applied = Math.min(remaining,course.fee-course.received);
      course.received += applied; remaining -= applied;
    }
  }
  for (const [id,course] of allocation) {
    const remaining = course.fee-course.received;
    byCourse[id] = { fee:course.fee/100, earned:course.fee/100,
      received:course.received/100, remaining:remaining/100,
      status:remaining === 0 ? 'Paid' : course.received > 0 ? 'Partial' : 'Unpaid' };
  }
  const byClient = [...accounts.values()].map(account => {
    const balance = account.earned-account.received;
    return { name:account.name, rate:account.rate,
      completedCourses:account.completedCourses, unpricedCompletedCourses:account.unpricedCompletedCourses,
      earned:account.earned/100, received:account.received/100, balance:balance/100,
      outstanding:Math.max(balance,0)/100, credit:Math.max(-balance,0)/100, clientPaidCourses:account.clientPaidCourses };
  });
  const sum = [...accounts.values()].reduce((total,account) => {
    const balance = account.earned-account.received;
    total.earned += account.earned; total.received += account.received;
    total.outstanding += Math.max(balance,0); total.credit += Math.max(-balance,0);
    total.completedCourses += account.completedCourses;
    total.unpricedCompletedCourses += account.unpricedCompletedCourses;
    total.clientPaidCourses += account.clientPaidCourses;
    return total;
  }, { earned:0, received:0, outstanding:0, credit:0, completedCourses:0, unpricedCompletedCourses:0, clientPaidCourses:0 });
  return { totals:{ earned:sum.earned/100, received:sum.received/100,
    balance:(sum.earned-sum.received)/100, outstanding:sum.outstanding/100, credit:sum.credit/100,
    unpricedCompletedCourses:sum.unpricedCompletedCourses, completedCourses:sum.completedCourses,
    clientPaidCourses:sum.clientPaidCourses }, byClient, byCourse };
}

// Only migrate v1/v2 records. Never invent missing payment amounts or dates.
export function migrateLegacyPayments(courses, clients = DEFAULT_CLIENTS, existing = []) {
  const clientList = validateClients(clients);
  const courseList = validateCourses(courses,clientList);
  const payments = validatePayments(existing,clientList,courseList);
  const ids = new Set(payments.map(payment => payment.id));
  for (const course of courseList) {
    const id = 'legacy-' + course.id;
    if (course.paidToFahad !== 'Paid' || course.paymentAmount === null || course.paymentAmount <= 0 || ids.has(id)) continue;
    payments.push({ id, client:course.student, amount:course.paymentAmount, date:null,
      note:'Imported from the previous Paid to Fahad flag for ' + course.course + '. The original payment date was not recorded.', courseId:course.id });
    ids.add(id);
  }
  return validatePayments(payments,clientList,courseList);
}
