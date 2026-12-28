import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  emptyWorkspace,
  readWorkspace,
  mergePackage,
  mergeBrowserWorkspace,
  courseGroups,
  sessionAgenda,
  withStatusHistory,
} from '../workspace.js';
import { coursesForSemester, metrics } from '../model.js';
const client = (name) => ({ name, color: 'teal' });
const row = (id, student, course, status = '') => ({
  id,
  student,
  course,
  status,
  title: '',
  instructor: '',
  credits: 3,
  term: 'Fall',
  year: 2026,
  grade: '',
  paymentAmount: null,
  paymentStatus: '',
  paidToFahad: '',
});

test('official sessions use inclusive boundaries, gaps, and the last known date', () => {
  const { calendar } = emptyWorkspace();
  assert.equal(calendar.length, 9);
  assert.equal(calendar[0].sessions[0].start, '2024-09-03');
  assert.equal(calendar[0].sessions[0].endLabel, 'Classes end');
  for (const [date, now, after] of [
    ['2024-09-02', undefined, 'Fall-1'],
    ['2026-10-23', 'Fall-1', 'Fall-2'],
    ['2026-10-24', undefined, 'Fall-2'],
    ['2026-10-26', 'Fall-2', 'Spring-1'],
    ['2026-12-27', undefined, 'Spring-1'],
    ['2027-08-28', undefined, undefined],
  ]) {
    const result = sessionAgenda(calendar, date);
    assert.equal(result.current?.term, now);
    assert.equal(result.next?.term, after);
    assert.ok(result.events.every((e) => e.date >= date));
  }
  assert.ok(
    sessionAgenda(calendar, '2026-12-27').events.some(
      (e) => e.date === '2027-02-26' && e.label === 'Drafts due'
    )
  );
});
test('old calendar upgrades keep custom dates and intentional deletions on later loads', () => {
  const old = emptyWorkspace().calendar.filter((sem) => sem.year === 2027);
  old[0].sessions[0] = { term: 'Spring-1', start: '2027-01-12', end: '2027-03-05' };
  const upgraded = readWorkspace({
    version: 2,
    calendarSeedVersion: 1,
    courses: [],
    clients: [],
    calendar: old,
  });
  assert.equal(upgraded.calendar.length, 8);
  assert.equal(upgraded.calendar.find((s) => s.id === 'spring-2027').sessions[0].start, '2027-01-12');
  assert.equal(readWorkspace({ ...upgraded, calendar: [] }).calendar.length, 0);
});
test('record packages preserve same-code attempts, semester-only assignments, and source grades', () => {
  const a = row('a', 'One', 'BUS 123', 'Completed');
  a.grade = 'A+';
  const b = { ...a, id: 'b' },
    c = row('c', 'Two', 'bus-123', 'Planned');
  const file = {
    type: 'tracker-records',
    version: 1,
    batches: [{ id: 'batch', clients: [client('One'), client('Two')], courses: [a, b, c] }],
  };
  const data = mergePackage(emptyWorkspace(), file);
  const [group] = courseGroups(data.courses);
  assert.equal(group.rows.length, 3);
  assert.equal(group.completed, 2);
  assert.equal(group.clients.size, 2);
  assert.equal(metrics(data.courses).graded, 0);
  assert.equal(
    coursesForSemester(
      data.courses,
      data.calendar.find((s) => s.id === 'fall-2026')
    ).length,
    3
  );
  assert.ok(!data.courses.some((r) => r.term === 'Fall-1'));
  data.courses.pop();
  data.clients[0].archived = true;
  assert.deepEqual(mergePackage(data, file), data);
});
test('dated status history survives edits, backup round trips and explicit browser migration', () => {
  const base = row('one', 'Former client', 'HIS 100', 'Draft');
  const update = withStatusHistory(base, { ...base, status: 'Completed' }, '2026-12-02T06:00:00.000Z');
  assert.deepEqual(withStatusHistory(update, { ...update, grade: 'A' }).history, update.history);
  const data = readWorkspace({
    ...emptyWorkspace(),
    clients: [{ ...client('Former client'), archived: true }],
    courses: [update],
  });
  const local = readWorkspace({ ...data, courses: [{ ...update, paymentAmount: 150 }] });
  const merged = mergeBrowserWorkspace({ ...data, courses: [update, { ...base, id: 'two' }] }, local);
  assert.equal(merged.courses.length, 2);
  assert.equal(merged.courses[0].paymentAmount, 150);
  assert.equal(merged.clients[0].archived, true);
  assert.deepEqual(merged.courses[0].history, update.history);
  assert.equal(courseGroups(merged.courses)[0].completed, 1);
});
test('version-one records keep their original owners and unknown years', () => {
  const data = readWorkspace({
    version: 1,
    courses: [{ ...row('old', 'Former client', 'BUS200'), year: null, term: '' }],
  });
  assert.equal(data.clients[0].name, 'Former client');
  assert.equal(data.courses[0].year, null);
  assert.equal(data.calendar.length, 9);
});
