import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_CLIENTS, DEFAULT_CALENDAR, coursesForSemester, DEFAULT_FILTERS, initialCourses, metrics, filterCourses, validateClients, validateCourses, validateCalendar, currentSemester } from '../model.js';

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
