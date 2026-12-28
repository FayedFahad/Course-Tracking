export const COLORS = ['teal', 'indigo', 'purple', 'amber'];
export { DEFAULT_CALENDAR } from './calendar.js';
export const GRADES = [
  { letter: 'A', value: 4, color: 'green' }, { letter: 'A-', value: 3.67, color: 'teal' },
  { letter: 'B+', value: 3.33, color: 'blue' }, { letter: 'B', value: 3, color: 'indigo' },
  { letter: 'B-', value: 2.67, color: 'purple' }
];
export const TERMS = ['Spring-1', 'Spring-2', 'Summer-1', 'Summer-2', 'Fall-1', 'Fall-2'];
export const SEASONS = ['Spring', 'Summer', 'Fall'];
export const COURSE_TERMS = [...TERMS, ...SEASONS];
export const GRADE_LETTERS = ['A+', ...GRADES.map(grade => grade.letter)];
export const DEGREES = ['Bachelor', 'Master'];
export const STATUSES = ['M1', 'M2', 'M3', 'M4', 'M5', 'Draft', 'Final', 'In Progress', 'Completed', 'Planned', 'Registered'];
export const PAYMENTS = ['Paid', 'Paid in advance', 'Pending', 'Unpaid', 'Partial'];
export const FAHAD = ['Paid', 'Unpaid'];
export const DEFAULT_FILTERS = { search: '', term: 'all', year: 'all', status: 'all', grade: 'all', paymentStatus: 'all', paidToFahad: 'all', degree: 'all' };
const ACTIVE_STATUSES = new Set(['M1', 'M2', 'M3', 'M4', 'M5', 'Draft', 'Final', 'In Progress']);
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
const validYear = value => Number.isInteger(value) && value >= 2000 && value <= 2100;
const cents = value => Math.round((value + Number.EPSILON) * 100);
const normalizeTerm = value => typeof value === 'string' ? value.trim().replace(/^(Spring|Summer|Fall)[\s-]+([12])$/i, (_, season, session) => season[0].toUpperCase() + season.slice(1).toLowerCase() + '-' + session) : value;

export function clientDegrees(client) {
  if (client?.degrees?.length) return client.degrees;
  if (client?.degree) return [{ degree: client.degree, terms: client.terms ?? [], year: client.year ?? null, rate: client.rate ?? null }];
  return [];
}

function validateDegreeEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid client degree.');
  const degree = raw.degree ?? '';
  if (!DEGREES.includes(degree)) throw new Error('Choose Bachelor or Master for each degree.');
  if (raw.terms !== undefined && !Array.isArray(raw.terms)) throw new Error('Degree terms must be a list.');
  const selected = (raw.terms ?? []).map(normalizeTerm);
  if (selected.some(term => !TERMS.includes(term))) throw new Error('Choose valid terms for each degree.');
  const terms = TERMS.filter(term => selected.includes(term));
  const year = raw.year ?? null;
  if (year !== null && !validYear(year)) throw new Error('Degree years must be whole numbers between 2000 and 2100, or left unset.');
  const rate = raw.rate ?? null;
  if (rate !== null && (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0 || rate > 100000000)) throw new Error('Degree rates must be between 0 and 100,000,000, or left unset.');
  return { degree, terms, year, rate: rate === null ? null : cents(rate) / 100 };
}

export function validateClients(input) {
  if (!Array.isArray(input) || input.length > 200) throw new Error('Keep up to 200 clients.');
  const names = new Set();
  return input.map(raw => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('The backup contains an invalid client.');
    const name = typeof raw?.name === 'string' ? raw.name.trim() : '';
    const key = name.toLowerCase();
    if (!name || name.length > 60) throw new Error('Client names must be between 1 and 60 characters.');
    if (key === 'all') throw new Error('Choose a more specific client name than “All”; it is reserved for the client filter.');
    if (names.has(key)) throw new Error('A client with this name already exists.');
    if (!COLORS.includes(raw.color)) throw new Error('Choose an available client color.');
    if (raw.archived !== undefined && typeof raw.archived !== 'boolean') throw new Error('Invalid client archive setting.');
    names.add(key);

    if (raw.degrees !== undefined) {
      if (!Array.isArray(raw.degrees) || raw.degrees.length > 10) throw new Error('Client degrees must be a list of up to 10 degrees.');
      const degrees = raw.degrees.map(validateDegreeEntry);
      const seenLevels = new Set();
      for (let i = 0; i < degrees.length; i++) {
        if (seenLevels.has(degrees[i].degree)) throw new Error('A client can only have one ' + degrees[i].degree + ' degree entry.');
        seenLevels.add(degrees[i].degree);
        for (let j = i + 1; j < degrees.length; j++) {
          if (degrees[i].year === degrees[j].year && degrees[i].terms.some(t => degrees[j].terms.includes(t))) {
            throw new Error('A client cannot take concurrent degrees in the same term.');
          }
        }
      }
      if (degrees.length) {
        const unionTerms = TERMS.filter(term => degrees.some(d => d.terms.includes(term)));
        return {
          name, color: raw.color, terms: unionTerms, year: degrees[0].year, rate: degrees[0].rate,
          degree: degrees[0].degree, degrees, ...(raw.archived ? { archived: true } : {})
        };
      }
    }

    let selectedTerms;
    if (raw.terms === undefined) {
      const legacyTerm = normalizeTerm(raw.term ?? '');
      if (legacyTerm !== '' && !TERMS.includes(legacyTerm)) throw new Error('Choose valid client terms, or leave them unset.');
      selectedTerms = legacyTerm === '' ? [] : [legacyTerm];
    } else {
      if (!Array.isArray(raw.terms)) throw new Error('Client terms must be a list of available terms.');
      selectedTerms = raw.terms.map(normalizeTerm);
      if (selectedTerms.some(term => !TERMS.includes(term))) throw new Error('Choose valid client terms, or leave them unset.');
    }
    const terms = TERMS.filter(term => selectedTerms.includes(term));
    const year = raw.year ?? null;
    if (year !== null && !validYear(year)) throw new Error('Client years must be whole numbers between 2000 and 2100, or left unset.');
    const rate = raw.rate ?? null;
    if (rate !== null && (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0 || rate > 100000000)) throw new Error('Client rates must be between 0 and 100,000,000, or left unset.');
    const degree = raw.degree ?? '';
    if (degree !== '' && !DEGREES.includes(degree)) throw new Error('Choose Bachelor or Master, or leave the degree unset.');
    return { name, color: raw.color, terms, year, rate: rate === null ? null : cents(rate) / 100, degree, ...(raw.archived ? { archived: true } : {}) };
  });
}

export function courseDefaultsForClient(client, preferredTerm = '') {
  const [validated] = validateClients([client]);
  const preferred = normalizeTerm(preferredTerm);
  const match = validated.degrees?.find(d => d.terms.includes(preferred));
  const term = validated.terms.includes(preferred) ? preferred : validated.terms[0] || '';
  return { term, year: match ? match.year : validated.year, paymentAmount: match ? match.rate : validated.rate };
}

export function removeClientData(clients, courses, name) {
  const validatedClients = validateClients(clients);
  const validatedCourses = validateCourses(courses, validatedClients);
  const key = typeof name === 'string' ? name.trim().toLowerCase() : '';
  const client = validatedClients.find(item => item.name.toLowerCase() === key);
  if (!client) throw new Error('This client does not exist.');
  const remainingClients = validatedClients.filter(item => item.name !== client.name);
  const remainingCourses = validatedCourses.filter(item => item.student !== client.name);
  return { clients: remainingClients, courses: validateCourses(remainingCourses, remainingClients) };
}

export function restoreClientData(clients, courses, deletedClient, deletedCourses) {
  const currentClients = validateClients(clients);
  const currentCourses = validateCourses(courses, currentClients);
  const [client] = validateClients([deletedClient]);
  if (currentClients.some(item => item.name.toLowerCase() === client.name.toLowerCase())) throw new Error('A client with this name already exists. Rename it before undoing this deletion.');
  const restoredCourses = validateCourses(deletedCourses, [client]);
  const currentIds = new Set(currentCourses.map(course => course.id));
  if (restoredCourses.some(course => currentIds.has(course.id))) throw new Error('A course with a restored ID already exists. Resolve the conflict before undoing this deletion.');
  const restoredClients = validateClients([...currentClients, client]);
  return { clients: restoredClients, courses: validateCourses([...currentCourses, ...restoredCourses], restoredClients) };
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
    if (query && ![course.course, course.title, course.student].join(' ').toLowerCase().includes(query)) return false;
    if (filters.year !== 'all' && (filters.year === 'unset' ? course.year != null : String(course.year) !== String(filters.year))) return false;
    return ['term', 'status', 'grade', 'paymentStatus', 'paidToFahad', 'degree'].every(field => {
      const value = field === 'term' ? normalizeTerm(filters[field]) : filters[field];
      const actual = field === 'term' ? normalizeTerm(course[field]) : course[field];
      return !value || value === 'all' || (value === 'unset' ? !actual : actual === value);
    });
  });
}

export function validateCourses(input, clients) {
  if (!Array.isArray(input) || input.length > 5000) throw new Error('The backup must contain up to 5,000 courses.');
  const clientNames = new Map(validateClients(clients).map(client => [client.name.toLowerCase(), client.name]));
  const ids = new Set();
  return input.map(raw => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('The backup contains an invalid course.');
    if (!validId(raw.id) || ids.has(raw.id)) throw new Error('Every course needs a unique, valid ID.');
    ids.add(raw.id);
    const course = typeof raw.course === 'string' ? raw.course.trim() : '';
    if (!course || course.length > 60) throw new Error('Course IDs must be between 1 and 60 characters.');
    const title = raw.title ?? '';
    const instructor = raw.instructor ?? '';
    if (typeof title !== 'string' || title.trim().length > 160) throw new Error('Course names must be 160 characters or fewer.');
    if (typeof instructor !== 'string' || instructor.trim().length > 120) throw new Error('Instructor names must be 120 characters or fewer.');
    const student = typeof raw.student === 'string' ? clientNames.get(raw.student.trim().toLowerCase()) : undefined;
    if (!student) throw new Error('A course has an unknown client. Add the client before importing their courses.');
    const term = normalizeTerm(raw.term);
    for (const [field, options] of Object.entries({ term: COURSE_TERMS, status: STATUSES, grade: GRADE_LETTERS, paymentStatus: PAYMENTS, paidToFahad: FAHAD })) {
      const value = field === 'term' ? term : raw[field];
      if (value !== '' && !options.includes(value)) throw new Error('A course has an invalid ' + field + '.');
    }
    const year = raw.year ?? null;
    if (year !== null && !validYear(year)) throw new Error('Course years must be whole numbers between 2000 and 2100, or left unset.');
    if (raw.paymentAmount !== null && (typeof raw.paymentAmount !== 'number' || !Number.isFinite(raw.paymentAmount) || raw.paymentAmount < 0 || raw.paymentAmount > 100000000)) throw new Error('Payment amounts must be between 0 and 100,000,000.');
    if (raw.credits !== undefined && raw.credits !== 3) throw new Error('This tracker supports 3-credit degree courses.');
    let history;
    if (raw.history !== undefined) {
      if (!Array.isArray(raw.history)) throw new Error('Course history must be a list.');
      history = raw.history.map(entry => {
        if (!entry || typeof entry.at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(entry.at) || !Number.isFinite(Date.parse(entry.at)) || !['', ...STATUSES].includes(entry.status)) throw new Error('Invalid course history entry.');
        return { at: entry.at, status: entry.status };
      });
    }
    const degree = raw.degree ?? '';
    if (degree !== '' && !DEGREES.includes(degree)) throw new Error('A course has an invalid degree.');
    return { ...(history?.length ? { history } : {}), ...(degree ? { degree } : {}), id: raw.id, course, title: title.trim(), instructor: instructor.trim(), student, credits: 3, term, year, status: raw.status, grade: raw.grade, paymentStatus: raw.paymentStatus, paymentAmount: raw.paymentAmount === null ? null : cents(raw.paymentAmount) / 100, paidToFahad: raw.paidToFahad };
  });
}

export function importClientCourses(clients, courses, list) {
  const [importedClient] = validateClients([list.client]);
  const client = clients.find(item => item.name.toLowerCase() === importedClient.name.toLowerCase()) ?? importedClient;
  const updatedClients = clients.includes(client) ? clients : validateClients([...clients, client]);
  const incoming = validateCourses(list.courses, [client]);
  const updatedCourses = validateCourses(courses, updatedClients);
  const existingIds = new Set(updatedCourses.map(course => course.id));

  const normalizeCode = code => code.replace(/\s+/g, '').toLowerCase();
  let added = 0, updated = 0, skipped = 0;
  for (const course of incoming) {
    const matching = updatedCourses.filter(existing =>
      existing.student === client.name &&
      normalizeCode(existing.course) === normalizeCode(course.course) &&
      (course.year === null || existing.year === course.year) &&
      (!course.term || existing.term === course.term)
    );
    if (!matching.length && !existingIds.has(course.id)) {
      updatedCourses.push(course);
      added++;
    } else if (matching.length === 1 && (
      (!matching[0].title && course.title) || (!matching[0].instructor && course.instructor)
    )) {
      matching[0].title ||= course.title;
      matching[0].instructor ||= course.instructor;
      updated++;
    } else {
      skipped++;
    }
  }
  return { clients: updatedClients, courses: validateCourses(updatedCourses, updatedClients), client, added, updated, skipped };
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
      const result = { term: session.term, start: session.start, end: session.end };
      if (session.endLabel === 'Classes end' || session.endLabel === 'Finals due') result.endLabel = session.endLabel;
      if (session.milestones !== undefined) {
        if (!Array.isArray(session.milestones) || session.milestones.length > 40) throw new Error('Invalid session deadlines.');
        result.milestones = session.milestones.map(event => {
          if (typeof event?.label !== 'string' || !event.label.trim() || event.label.length > 80 || !validDate(event.date) || event.date < session.start || event.date > session.end) throw new Error('Invalid session deadline.');
          return { label: event.label.trim(), date: event.date };
        });
      }
      return result;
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
  return courses.filter(course => course.year === semester.year && (course.term === semester.name || semester.sessions.some(session => session.term === course.term)));
}
