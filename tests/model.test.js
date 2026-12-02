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

import { validatePayments, paymentSnapshot, migrateLegacyPayments } from '../model.js';

const financeClients = () => validateClients([
  { name: 'Client A', color: 'teal', rate: 120 },
  { name: 'Client B', color: 'purple', rate: 135 }
]);
const feeCourse = (id, overrides = {}) => course({ id, course: 'CLASS ' + id, student: 'Client A', status: 'Completed', paymentAmount: 120, ...overrides });
const receipt = (id, amount, overrides = {}) => ({ id, client: 'Client A', amount, date: null, note: '', courseId: null, ...overrides });

test('client rates stay unknown until entered and validate monetary input', () => {
  assert.ok(DEFAULT_CLIENTS.every(client => client.rate === null));
  assert.equal(validateClients([{ name: 'New', color: 'teal' }])[0].rate, null);
  assert.equal(validateClients([{ name: 'New', color: 'teal', rate: 120.005 }])[0].rate, 120.01);
  for (const rate of [-1, '120', NaN, Infinity, 100000001]) {
    assert.throws(() => validateClients([{ name: 'New', color: 'teal', rate }]));
  }
});

test('partial receipts carry the balance forward to subsequent completed classes', () => {
  const courses = ['a', 'b', 'c'].map(id => feeCourse(id));
  const payments = [receipt('first', 300)];
  const result = paymentSnapshot(courses, financeClients(), payments);
  assert.equal(result.totals.earned, 360);
  assert.equal(result.totals.received, 300);
  assert.equal(result.totals.outstanding, 60);
  assert.deepEqual(courses.map(item => result.byCourse[item.id].received), [120, 120, 60]);
  assert.deepEqual(courses.map(item => result.byCourse[item.id].status), ['Paid', 'Paid', 'Partial']);
  assert.equal(paymentSnapshot([...courses, feeCourse('d')], financeClients(), payments).totals.outstanding, 180);
});

test('course fees remain snapshots while unknown completed fees stay visible', () => {
  const clients = financeClients();
  const courses = [feeCourse('a'), feeCourse('b', { student: 'Client B', paymentAmount: 135 }), feeCourse('unknown', { paymentAmount: null })];
  const result = paymentSnapshot(courses, clients, []);
  assert.equal(result.totals.earned, 255);
  assert.equal(result.totals.unpricedCompletedCourses, 1);
  assert.equal(result.byCourse.unknown.status, 'Unpriced');
  assert.equal(paymentSnapshot(courses, clients.map(client => ({ ...client, rate: 999 })), []).totals.earned, 255);
});

test('one client credit never cancels another client debt', () => {
  const result = paymentSnapshot([feeCourse('a'), feeCourse('b', { student: 'Client B', paymentAmount: 135 })], financeClients(), [receipt('over', 200)]);
  assert.equal(result.byClient[0].credit, 80);
  assert.equal(result.byClient[1].outstanding, 135);
  assert.equal(result.totals.balance, 55);
  assert.equal(result.totals.outstanding, 135);
  assert.equal(result.totals.credit, 80);
});

test('advance receipts become available when work is completed', () => {
  const clients = financeClients();
  const payments = [receipt('advance', 180)];
  const planned = feeCourse('a', { status: 'In Progress' });
  assert.equal(paymentSnapshot([planned], clients, payments).totals.credit, 180);
  const first = paymentSnapshot([feeCourse('a')], clients, payments);
  assert.equal(first.totals.credit, 60);
  assert.equal(first.byCourse.a.status, 'Paid');
  const next = paymentSnapshot([feeCourse('a'), feeCourse('b')], clients, payments);
  assert.equal(next.totals.outstanding, 60);
  assert.equal(next.byCourse.b.received, 60);
});

test('client payment and legacy flags do not manufacture ledger receipts', () => {
  const courses = [
    feeCourse('paid', { paymentStatus: 'Paid', paidToFahad: 'Paid' }),
    feeCourse('advance', { paymentStatus: 'Paid in advance' }),
    feeCourse('unpaid', { paymentStatus: 'Unpaid' })
  ];
  const empty = paymentSnapshot(courses, financeClients(), []);
  assert.equal(empty.totals.clientPaidCourses, 2);
  assert.equal(empty.totals.received, 0);
  assert.equal(empty.totals.outstanding, 360);
  const result = paymentSnapshot(courses, financeClients(), [receipt('target', 120, { courseId: 'unpaid' })]);
  assert.equal(result.byCourse.unpaid.status, 'Paid');
  assert.equal(result.byCourse.paid.status, 'Unpaid');
});

test('a targeted receipt allocates to that course before the client carry-forward', () => {
  const courses = ['a', 'b', 'c'].map(id => feeCourse(id));
  const before = structuredClone(courses);
  const result = paymentSnapshot(courses, financeClients(), [receipt('target', 180, { courseId: 'c' })]);
  assert.deepEqual(courses.map(item => result.byCourse[item.id].received), [60, 0, 120]);
  assert.deepEqual(courses.map(item => result.byCourse[item.id].remaining), [60, 120, 0]);
  assert.deepEqual(courses, before);
});

test('cent arithmetic settles small decimal amounts exactly', () => {
  const result = paymentSnapshot([feeCourse('decimal', { paymentAmount: 0.3 })], financeClients(), [receipt('one', 0.1), receipt('two', 0.2)]);
  assert.equal(result.totals.balance, 0);
  assert.equal(result.byCourse.decimal.remaining, 0);
  assert.equal(result.byCourse.decimal.status, 'Paid');
});

test('receipt validation canonicalizes ownership, money, notes and real dates', () => {
  const courses = [feeCourse('a'), feeCourse('b', { student: 'Client B' })];
  const [result] = validatePayments([receipt('valid', 12.345, { client: ' client a ', date: '2028-02-29', note: ' note ', courseId: 'a' })], financeClients(), courses);
  assert.equal(result.client, 'Client A');
  assert.equal(result.amount, 12.35);
  assert.equal(result.note, 'note');
  assert.equal(result.date, '2028-02-29');
  assert.throws(() => validatePayments([receipt('wrong', 12, { courseId: 'b' })], financeClients(), courses));
});

test('receipt validation rejects malformed amounts, dates, IDs and duplicates', () => {
  const clients = financeClients();
  const courses = [feeCourse('a')];
  for (const amount of [0, -1, '12', NaN, Infinity, 100000001, 0.001]) {
    assert.throws(() => validatePayments([receipt('bad', amount)], clients, courses));
  }
  for (const change of [{ id: '<script>' }, { client: 'Unknown' }, { date: '2027-02-29' }, { date: 'today' }, { note: 'x'.repeat(301) }, { note: 3 }, { courseId: 'missing' }]) {
    assert.throws(() => validatePayments([receipt('bad', 12, change)], clients, courses));
  }
  assert.throws(() => validatePayments([receipt('same', 12), receipt('same', 12)], clients, courses));
  assert.throws(() => validatePayments(Array.from({ length: 10001 }, (_, i) => receipt('p' + i, 1)), clients, courses));
});

test('legacy migration preserves unknown amounts and original unknown payment dates', () => {
  const courses = [
    feeCourse('paid', { paidToFahad: 'Paid' }),
    feeCourse('unknown', { paidToFahad: 'Paid', paymentAmount: null }),
    feeCourse('client-only', { paymentStatus: 'Paid' }),
    feeCourse('free', { paidToFahad: 'Paid', paymentAmount: 0 })
  ];
  const before = structuredClone(courses);
  const result = migrateLegacyPayments(courses, financeClients());
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'legacy-paid');
  assert.equal(result[0].amount, 120);
  assert.equal(result[0].date, null);
  assert.equal(result[0].courseId, 'paid');
  assert.deepEqual(courses, before);
});

test('legacy migration is deterministic and does not duplicate imported receipts', () => {
  const courses = [feeCourse('x'.repeat(100), { course: 'LONG ID TEST', paidToFahad: 'Paid' })];
  const first = migrateLegacyPayments(courses, financeClients());
  assert.equal(first[0].id.length, 107);
  assert.deepEqual(migrateLegacyPayments(courses, financeClients(), first), first);
  assert.deepEqual(migrateLegacyPayments(courses, financeClients()), first);
});

test('a completed free course is settled without a zero-dollar receipt', () => {
  const result = paymentSnapshot([feeCourse('free', { paymentAmount: 0 })], financeClients(), []);
  assert.equal(result.byCourse.free.status, 'Paid');
  assert.equal(result.totals.earned, 0);
  assert.equal(result.totals.received, 0);
});
