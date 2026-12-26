import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_CLIENTS, DEFAULT_CALENDAR, coursesForSemester, DEFAULT_FILTERS, initialCourses, metrics, filterCourses, validateClients, validateCourses, validateCalendar, currentSemester, TERMS, DEGREES, courseDefaultsForClient, removeClientData, restoreClientData, importClientCourses, applyCourseSeed } from '../model.js';

const course = overrides => ({ ...initialCourses()[0], ...overrides });
const sampleCalendar = () => [{
  id: 'synthetic-fall', name: 'Fall', year: 2026,
  sessions: [
    { term: 'Fall-1', start: '2026-09-01', end: '2026-10-20' },
    { term: 'Fall-2', start: '2026-11-01', end: '2026-12-20' }
  ]
}];

test('reference records preserve all 36 courses and unknown years and amounts', () => {
  const courses = initialCourses();
  assert.equal(courses.length, 36);
  assert.deepEqual(DEFAULT_CLIENTS.map(client => courses.filter(item => item.student === client.name).length), [12, 12, 12, 0]);
  assert.ok(courses.every(item => item.year === null && item.paymentAmount === null));
  assert.equal(courses.filter(item => item.term === 'Spring-1').length, 3);
  assert.equal(courses.filter(item => item.term === 'Spring-2').length, 3);
});

test('Renee’s course list seeds new trackers and merges into an existing profile only once', () => {
  const baseline = initialCourses();
  const fresh = applyCourseSeed(DEFAULT_CLIENTS, baseline);
  assert.equal(fresh.seededClient, 'Renee');
  assert.deepEqual(fresh.courses.slice(0, baseline.length), baseline);
  const newCourses = fresh.courses.slice(baseline.length);
  assert.equal(newCourses.length, 18);
  assert.ok(newCourses.every(item => item.student === 'Renee' && item.title && !item.term && item.year === null));
  assert.deepEqual(newCourses.filter(item => !item.instructor).map(item => item.course), ['BUS 441', 'BUS 442']);

  const clients = validateClients([...DEFAULT_CLIENTS, { name: 'rEnEe', color: 'purple', rate: 120 }]);
  const savedCourse = course({ id: 'saved-bus-321', student: 'rEnEe', course: 'BUS 321', year: 2027, term: 'Spring-1', grade: 'A', paymentAmount: 120 });
  const upgraded = applyCourseSeed(clients, [...baseline, savedCourse]);
  assert.equal(upgraded.seededClient, 'rEnEe');
  assert.deepEqual(upgraded.clients, clients);
  assert.equal(upgraded.courses.length, baseline.length + 18);
  assert.deepEqual(upgraded.courses[baseline.length], {
    ...savedCourse, title: 'Human Resource Management', instructor: 'Jono A Anzalone'
  });

  const afterDeletion = upgraded.courses.filter(item => item.id !== savedCourse.id);
  const reopened = applyCourseSeed(upgraded.clients, afterDeletion, upgraded.courseSeedVersion);
  assert.equal(reopened.seededClient, null);
  assert.deepEqual(reopened.courses, afterDeletion);
});

test('new clients can receive courses without changing a fixed client list', () => {
  const clients = validateClients([...DEFAULT_CLIENTS, { name: 'New Client', color: 'teal' }]);
  const result = validateCourses([course({ student: 'new client' })], clients);
  assert.equal(result[0].student, 'New Client');
});

test('client names are unique without regard to capitalization', () => {
  assert.throws(() => validateClients([...DEFAULT_CLIENTS, { name: ' armond ', color: 'teal' }]), /already exists/);
  assert.throws(() => validateClients([{ name: 'All', color: 'teal' }]), /reserved/);
});

test('legacy term names migrate without guessing their year', () => {
  const [result] = validateCourses([course({ term: 'Spring 1', year: undefined })]);
  assert.equal(result.term, 'Spring-1');
  assert.equal(result.year, null);
});

test('course details survive validation, while older backups open with blank details', () => {
  const { title, instructor, ...legacy } = course({});
  assert.deepEqual(validateCourses([legacy]), [course({})]);
  const record = course({ title: 'Course Name', instructor: 'Instructor Name' });
  assert.deepEqual(validateCourses(JSON.parse(JSON.stringify([record]))), [record]);
  assert.deepEqual(filterCourses([record], { search: 'Course Name' }), [record]);
  assert.throws(() => validateCourses([course({ instructor: 12 })]), /Instructor names/);
});

test('importing a course list adds new records and fills only missing details on existing courses', () => {
  const [client] = validateClients([{ name: 'Existing', color: 'purple', rate: 120 }]);
  const records = [
    course({ student: client.name, course: 'BUS 320', id: 'saved-320', instructor: 'Saved Instructor', year: 2027, term: 'Spring-1', grade: 'A', paymentAmount: 120 }),
    course({ student: client.name, course: 'BUS 340', id: 'old-340', year: 2026 }),
    course({ student: client.name, course: 'BUS 340', id: 'new-340', year: 2027 })
  ];
  const list = {
    client: { name: 'existing', color: 'teal' },
    courses: [
      course({ student: 'existing', course: 'bus320', id: 'import-320', title: 'Course 320', instructor: 'Other Instructor', term: '' }),
      course({ student: 'existing', course: 'BUS 330', id: 'import-330', instructor: 'New Instructor', term: '' }),
      course({ student: 'existing', course: 'BUS 340', id: 'import-340', instructor: 'Unknown Session', term: '' })
    ]
  };
  const imported = importClientCourses([client], records, list);
  assert.deepEqual(imported.clients, [client]);
  assert.deepEqual(imported.courses, [
    { ...records[0], title: 'Course 320' },
    records[1],
    records[2],
    { ...list.courses[1], student: 'Existing' }
  ]);
  assert.equal(imported.added, 1);
  assert.equal(imported.updated, 1);
  assert.equal(imported.skipped, 1);
  assert.equal(records[0].title, '');
  const repeated = importClientCourses(imported.clients, imported.courses, list);
  assert.deepEqual(repeated.courses, imported.courses);
  assert.equal(repeated.added + repeated.updated, 0);
});

test('CGPA rounds half values correctly instead of losing a hundredth', () => {
  assert.equal(metrics([course({ grade: 'A' }), course({ grade: 'B-' })]).cgpa, 3.34);
  assert.equal(metrics([course({ grade: 'A' }), course({ grade: 'A-' })]).cgpa, 3.84);
  assert.equal(metrics([course({ grade: 'B+' })]).qualityPoints, 9.99);
  assert.equal(metrics(initialCourses()).cgpa, null);
});

test('payments use entered amounts and count only fully settled records', () => {
  const result = metrics([
    course({ paymentAmount: 0.1, paymentStatus: 'Paid', paidToFahad: 'Paid' }),
    course({ paymentAmount: 0.2, paymentStatus: 'Paid in advance' }),
    course({ paymentAmount: 10, paymentStatus: 'Partial' }),
    course({ paymentAmount: null })
  ]);
  assert.equal(result.totalAmount, 10.3);
  assert.equal(result.paidAmount, 0.3);
  assert.equal(result.fahadAmount, 0.1);
});

test('active milestone and draft statuses count as in progress', () => {
  assert.equal(metrics(['M1', 'Draft', 'Final', 'In Progress', 'Completed'].map(status => course({ status }))).inProgress, 4);
});

test('year and session filters exclude courses with unknown or different years', () => {
  const courses = [course({ year: 2026, term: 'Fall-1' }), course({ year: 2027, term: 'Fall-1' }), course({ year: null, term: 'Fall-1' })];
  assert.equal(filterCourses(courses, { ...DEFAULT_FILTERS, year: '2026', term: 'Fall-1' }).length, 1);
  assert.equal(filterCourses(courses, { ...DEFAULT_FILTERS, year: 'unset' }).length, 1);
});

test('semester selection includes both sessions, their boundaries, and the gap', () => {
  const calendar = sampleCalendar();
  for (const day of ['2026-09-01', '2026-10-25', '2026-11-15', '2026-12-20']) assert.equal(currentSemester(calendar, day).name, 'Fall');
  assert.equal(currentSemester(calendar, '2026-12-21'), null);
  assert.equal(currentSemester([], '2026-12-01'), null);
});

test('invalid and overlapping session dates are rejected', () => {
  const invalid = sampleCalendar();
  invalid[0].sessions[0].start = '2026-02-30';
  assert.throws(() => validateCalendar(invalid), /real dates/);
  const overlap = sampleCalendar();
  overlap[0].sessions[1].start = overlap[0].sessions[0].end;
  assert.throws(() => validateCalendar(overlap), /after/);
  assert.throws(() => currentSemester([], '2026-02-30'), /real/);
});

test('semesters cannot overlap or be duplicated', () => {
  const calendar = sampleCalendar();
  const duplicate = { ...calendar[0], id: 'other-id' };
  assert.throws(() => validateCalendar([...calendar, duplicate]), /already/);
  const spring = { ...calendar[0], id: 'other-season', name: 'Spring', sessions: calendar[0].sessions.map((item, index) => ({ ...item, term: 'Spring-' + (index + 1) })) };
  assert.throws(() => validateCalendar([...calendar, spring]), /overlap/);
});

test('malformed backups cannot inject unknown clients or invalid financial values', () => {
  assert.throws(() => validateCourses([course({ student: 'Unknown' })]), /unknown client/);
  assert.throws(() => validateCourses([course({ paymentAmount: -1 })]), /amounts/);
  assert.throws(() => validateCourses([course({ id: '<script>' })]), /valid ID/);
  assert.throws(() => validateCourses([course({ year: 2026.5 })]), /whole numbers/);
});


test('official calendar opens the correct current semester and uses final-submission dates', () => {
  assert.equal(DEFAULT_CALENDAR.length, 3);
  assert.equal(currentSemester(DEFAULT_CALENDAR, '2026-12-01').id, 'fall-2026');
  assert.equal(currentSemester(DEFAULT_CALENDAR, '2027-01-11').id, 'spring-2027');
  assert.equal(currentSemester(DEFAULT_CALENDAR, '2027-07-06').id, 'summer-2027');
  assert.equal(DEFAULT_CALENDAR[0].sessions[0].end, '2026-10-23');
  assert.equal(DEFAULT_CALENDAR[0].sessions[1].end, '2026-12-18');
  assert.equal(currentSemester(DEFAULT_CALENDAR, '2026-12-19'), null);
});

test('switching semesters includes both sessions and keeps years and unknown dates separate', () => {
  const courses = [
    course({ year: 2026, term: 'Fall-1' }),
    course({ year: 2026, term: 'Fall-2' }),
    course({ year: 2027, term: 'Fall-1' }),
    course({ year: null, term: 'Fall-1' }),
    course({ year: 2027, term: 'Spring-1' })
  ];
  assert.equal(coursesForSemester(courses, DEFAULT_CALENDAR[0]).length, 2);
  assert.equal(coursesForSemester(courses, DEFAULT_CALENDAR[1]).length, 1);
});

test('legacy clients keep unknown defaults and no invented degree or course rate', () => {
  const [client] = validateClients([{ name: 'Existing', color: 'teal' }]);
  assert.deepEqual(client, { name: 'Existing', color: 'teal', terms: [], year: null, rate: null, degree: '' });
  assert.ok(DEFAULT_CLIENTS.every(item => item.terms.length === 0 && item.year === null && item.rate === null && item.degree === ''));
  assert.deepEqual(courseDefaultsForClient(client), { term: '', year: null, paymentAmount: null });
});

test('client settings support all six terms, both degree levels and canonical legacy labels', () => {
  for (const term of TERMS) {
    for (const degree of DEGREES) {
      const [client] = validateClients([{ name: 'New', color: 'teal', terms: [term], year: 2027, rate: 135, degree }]);
      assert.deepEqual(client.terms, [term]);
      assert.equal(client.degree, degree);
      assert.deepEqual(courseDefaultsForClient(client), { term, year: 2027, paymentAmount: 135 });
    }
  }
  const [client] = validateClients([{ name: 'New', color: 'teal', term: ' fall 2 ', year: 2026, rate: 120.005, degree: 'Master' }]);
  assert.deepEqual(client.terms, ['Fall-2']);
  assert.equal(client.rate, 120.01);
});

test('clients support multiple terms with canonical labels, deduplication and stable ordering', () => {
  const input = { name: 'New', color: 'teal', terms: [' fall 2 ', 'Spring 1', 'Fall-1', 'spring-1', 'Summer 2'] };
  const before = structuredClone(input);
  const [client] = validateClients([input]);
  assert.deepEqual(client.terms, ['Spring-1', 'Summer-2', 'Fall-1', 'Fall-2']);
  assert.equal(Object.hasOwn(client, 'term'), false);
  assert.deepEqual(input, before);
  client.terms.push('Summer-1');
  assert.deepEqual(input, before);
  assert.deepEqual(validateClients([{ name: 'All terms', color: 'purple', terms: [...TERMS].reverse() }])[0].terms, TERMS);
});

test('legacy single client terms migrate without assigning unknown terms or discarding invalid values', () => {
  const base = { name: 'Legacy', color: 'teal' };
  assert.deepEqual(validateClients([{ ...base, term: ' fall 2 ' }])[0].terms, ['Fall-2']);
  assert.deepEqual(validateClients([{ ...base, term: '' }])[0].terms, []);
  assert.deepEqual(validateClients([{ ...base, term: null }])[0].terms, []);
  assert.deepEqual(validateClients([{ ...base, terms: [], term: 'Fall-1' }])[0].terms, []);
  for (const term of ['Winter-1', 'Fall-3', ['Fall-1'], 2]) assert.throws(() => validateClients([{ ...base, term }]), /term/);
});

test('new course defaults prefer the current selected client term then fall back predictably', () => {
  const client = { name: 'New', color: 'teal', terms: ['Fall-2', 'Spring-2', 'Fall-1'], year: 2027, rate: 135 };
  assert.deepEqual(courseDefaultsForClient(client, 'Fall-2'), { term: 'Fall-2', year: 2027, paymentAmount: 135 });
  assert.equal(courseDefaultsForClient(client, 'fall 1').term, 'Fall-1');
  assert.equal(courseDefaultsForClient(client, 'Summer-1').term, 'Spring-2');
  assert.equal(courseDefaultsForClient(client).term, 'Spring-2');
  assert.equal(courseDefaultsForClient({ ...client, terms: [] }, 'Fall-2').term, '');
  assert.equal(courseDefaultsForClient({ name: 'Legacy', color: 'teal', term: 'Fall 2' }, 'Fall-2').term, 'Fall-2');
});

test('client default settings reject invalid terms, years, rates and degree values', () => {
  const base = { name: 'New', color: 'teal' };
  for (const term of ['Fall-3', 'Winter-1', 2]) assert.throws(() => validateClients([{ ...base, term }]), /term/);
  for (const terms of [null, 'Fall-1', 2, {}, [''], ['Fall-3'], ['Winter-1'], [null], [2], ['Fall-1', 'Unknown']]) assert.throws(() => validateClients([{ ...base, terms }]), /term/);
  for (const year of [1999, 2101, 2026.5, '2027', NaN, Infinity]) assert.throws(() => validateClients([{ ...base, year }]), /years/);
  for (const rate of [-1, '120', NaN, Infinity, 100000001]) assert.throws(() => validateClients([{ ...base, rate }]), /rates/);
  for (const degree of ['PhD', 'Masters', 2]) assert.throws(() => validateClients([{ ...base, degree }]), /Bachelor or Master/);
  assert.equal(validateClients([{ ...base, rate: 0 }])[0].rate, 0);
});

test('new course defaults are snapshots and rate changes leave course overrides intact', () => {
  const [client] = validateClients([{ name: 'ARMOND', color: 'teal', term: 'Fall-1', year: 2026, rate: 120, degree: 'Bachelor' }]);
  const firstDefaults = courseDefaultsForClient(client);
  const first = course({ id: 'first', ...firstDefaults });
  const overridden = course({ id: 'override', ...courseDefaultsForClient(client), paymentAmount: 135 });
  client.rate = 150;
  client.terms = ['Spring-1', 'Spring-2'];
  client.year = 2027;
  const stored = validateCourses([first, overridden], [client]);
  assert.equal(stored[0].paymentAmount, 120);
  assert.equal(stored[1].paymentAmount, 135);
  assert.equal(stored[0].term, 'Fall-1');
  assert.equal(stored[0].year, 2026);
  assert.deepEqual(courseDefaultsForClient(client), { term: 'Spring-1', year: 2027, paymentAmount: 150 });
  firstDefaults.paymentAmount = 999;
  assert.equal(client.rate, 150);
  assert.equal(stored[0].paymentAmount, 120);
});

test('deleting a client removes only their courses and preserves all other values', () => {
  const clients = validateClients(DEFAULT_CLIENTS);
  const courses = initialCourses().map(item => item.student === 'STEVE' ? { ...item, paymentAmount: 135, year: 2027 } : item);
  const before = structuredClone({ clients, courses });
  const remaining = removeClientData(clients, courses, ' armond ');
  assert.deepEqual(remaining.clients.map(item => item.name), ['STEVE', 'MAC', 'THEO']);
  assert.equal(remaining.courses.length, 24);
  assert.deepEqual(remaining.courses, courses.filter(item => item.student !== 'ARMOND'));
  assert.ok(remaining.courses.filter(item => item.student === 'STEVE').every(item => item.paymentAmount === 135 && item.year === 2027));
  assert.deepEqual({ clients, courses }, before);
  remaining.clients[0].rate = 999;
  remaining.courses[0].paymentAmount = 999;
  assert.deepEqual({ clients, courses }, before);
});

test('deleting an empty client preserves courses and deleting the last client leaves an empty tracker', () => {
  const courses = initialCourses();
  const remaining = removeClientData(DEFAULT_CLIENTS, courses, 'THEO');
  assert.equal(remaining.clients.length, 3);
  assert.deepEqual(remaining.courses, courses);
  const last = removeClientData([{ name: 'ARMOND', color: 'teal' }], [course({})], 'ARMOND');
  assert.deepEqual(last, { clients: [], courses: [] });
  assert.deepEqual(validateClients([]), []);
  assert.deepEqual(validateCourses([], []), []);
  assert.throws(() => validateCourses([course({})], []), /unknown client/);
  assert.throws(() => removeClientData(DEFAULT_CLIENTS, courses, 'Missing'), /does not exist/);
});

test('multiple client terms and defaults survive validated JSON backup round trips', () => {
  const clients = validateClients([{ name: 'New', color: 'purple', terms: ['Summer-2', 'Fall-1', 'Fall-2'], year: 2027, rate: 120.5, degree: 'Master' }]);
  assert.deepEqual(validateClients(JSON.parse(JSON.stringify(clients))), clients);
  assert.deepEqual(validateClients(JSON.parse(JSON.stringify([]))), []);
});

test('undoing client deletion preserves later edits to remaining clients and courses', () => {
  const clients = validateClients([
    { name: 'ARMOND', color: 'teal', rate: 120, degree: 'Bachelor', term: 'Fall-1', year: 2026 },
    { name: 'STEVE', color: 'indigo', rate: 135, degree: 'Master', term: 'Fall-2', year: 2026 }
  ]);
  const courses = [course({ id: 'armond-course', paymentAmount: 120 }), course({ id: 'steve-course', student: 'STEVE', paymentAmount: 135 })];
  const deletedClient = structuredClone(clients[0]);
  const deletedCourses = structuredClone(courses.filter(item => item.student === 'ARMOND'));
  const live = removeClientData(clients, courses, 'ARMOND');
  live.clients[0].rate = 150;
  live.clients[0].terms = ['Spring-1', 'Spring-2'];
  live.clients[0].year = 2027;
  live.courses[0].paymentAmount = 145;
  live.courses[0].status = 'Completed';
  live.courses[0].grade = 'A';
  const before = structuredClone(live);
  const restored = restoreClientData(live.clients, live.courses, deletedClient, deletedCourses);
  assert.deepEqual(restored.clients.find(item => item.name === 'STEVE'), live.clients[0]);
  assert.deepEqual(restored.courses.find(item => item.id === 'steve-course'), live.courses[0]);
  assert.deepEqual(restored.clients.find(item => item.name === 'ARMOND'), deletedClient);
  assert.deepEqual(restored.courses.find(item => item.id === 'armond-course'), deletedCourses[0]);
  assert.deepEqual(live, before);
  restored.courses[0].paymentAmount = 999;
  restored.clients[0].rate = 999;
  assert.deepEqual(live, before);
});

test('undo restores the last client and their courses into an empty tracker', () => {
  const [client] = validateClients([{ name: 'ARMOND', color: 'teal', rate: 120, term: 'Summer-1', year: 2027, degree: 'Bachelor' }]);
  const courses = validateCourses([course({ id: 'last-course', paymentAmount: 95 })], [client]);
  const empty = removeClientData([client], courses, client.name);
  assert.deepEqual(restoreClientData(empty.clients, empty.courses, client, courses), { clients: [client], courses });
  assert.deepEqual(restoreClientData([], [], client, []), { clients: [client], courses: [] });
});

test('undo refuses client-name and course-ID conflicts without replacing current data', () => {
  const [deleted] = validateClients([{ name: 'ARMOND', color: 'teal' }]);
  const [replacement] = validateClients([{ name: 'armond', color: 'purple', rate: 200 }]);
  assert.throws(() => restoreClientData([replacement], [], deleted, []), /name already exists/);
  assert.equal(replacement.rate, 200);
  const [other] = validateClients([{ name: 'STEVE', color: 'indigo' }]);
  const current = [course({ id: 'reused-id', student: 'STEVE', paymentAmount: 150, status: 'Completed' })];
  const before = structuredClone(current);
  assert.throws(() => restoreClientData([other], current, deleted, [course({ id: 'reused-id' })]), /restored ID already exists/);
  assert.deepEqual(current, before);
});

test('undo validates current ownership and restores only the deleted client courses', () => {
  const [client] = validateClients([{ name: 'ARMOND', color: 'teal' }]);
  assert.throws(() => restoreClientData([], [], client, [course({ student: 'STEVE' })]), /unknown client/);
  assert.throws(() => restoreClientData([], [course({})], client, []), /unknown client/);
});
