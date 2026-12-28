import { DEFAULT_CALENDAR, validateClients, validateCourses, validateCalendar, COLORS } from './model.js';

export const STORAGE_KEY = 'course-status-payments:v1';
export const emptyWorkspace = () => ({
  version: 3,
  calendarSeedVersion: 2,
  imports: [],
  clients: [],
  courses: [],
  calendar: structuredClone(DEFAULT_CALENDAR),
});

function upgradeCalendar(parsed) {
  if (parsed.version === 1 || (!parsed.calendarSeedVersion && !parsed.calendar?.length))
    return structuredClone(DEFAULT_CALENDAR);
  const calendar = validateCalendar(parsed.calendar);
  if (parsed.calendarSeedVersion >= 2) return calendar;
  for (const official of DEFAULT_CALENDAR) {
    const saved = calendar.find((term) => term.name === official.name && term.year === official.year);
    if (saved) {
      saved.sessions = saved.sessions.map((s, i) =>
        s.start === official.sessions[i].start && s.end === official.sessions[i].end
          ? { ...official.sessions[i], ...s }
          : s
      );
    } else if (
      official.sessions[0].start < '2026-08-31' &&
      !calendar.some(
        (term) =>
          term.sessions[0].start <= official.sessions[1].end &&
          term.sessions[1].end >= official.sessions[0].start
      )
    ) {
      calendar.push(structuredClone(official));
    }
  }
  return validateCalendar(calendar);
}

export function readWorkspace(parsed) {
  if (![1, 2, 3].includes(parsed?.version)) throw new Error('Choose a Course Ledger backup or records file.');
  const oldNames = () =>
    [...new Set(parsed.courses.map((row) => row.student))].map((name, i) => ({
      name,
      color: COLORS[i % COLORS.length],
    }));
  const clients = validateClients(parsed.version === 1 && !parsed.clients ? oldNames() : parsed.clients);
  const imports = parsed.version === 3 ? (parsed.imports ?? []) : ['reference-v1'];
  if (!Array.isArray(imports) || imports.some((id) => typeof id !== 'string' || !/^[\w-]{1,100}$/.test(id)))
    throw new Error('Invalid record import history.');
  return {
    version: 3,
    calendarSeedVersion: 2,
    imports: [...new Set(imports)],
    clients,
    courses: validateCourses(parsed.courses, clients),
    calendar: upgradeCalendar(parsed),
  };
}

export function courseKey(code) {
  return code
    .trim()
    .toUpperCase()
    .replace(/([A-Z])[\s\-–—]*(?=\d)/g, '$1')
    .replace(/\s+/g, ' ');
}

export function courseGroups(courses) {
  const groups = new Map();
  for (const row of courses) {
    const key = courseKey(row.course);
    if (!groups.has(key))
      groups.set(key, {
        key,
        code: row.course.toUpperCase(),
        title: '',
        completed: 0,
        clients: new Set(),
        rows: [],
      });
    const group = groups.get(key);
    group.title ||= row.title;
    group.rows.push(row);
    group.clients.add(row.student);
    if (row.status === 'Completed') group.completed++;
  }
  return [...groups.values()].sort(
    (a, b) => b.completed - a.completed || b.rows.length - a.rows.length || a.key.localeCompare(b.key)
  );
}

export function sessionAgenda(calendar, today) {
  const sessions = calendar
    .flatMap((semester) =>
      semester.sessions.map((session) => ({
        ...session,
        semester: semester.id,
        year: semester.year,
        season: semester.name,
      }))
    )
    .sort((a, b) => a.start.localeCompare(b.start));
  const events = sessions.flatMap((s) =>
    [
      { label: 'Session begins', date: s.start },
      ...(s.milestones ?? []),
      { label: s.endLabel || 'Session ends', date: s.end },
    ].map((event) => ({ ...event, term: s.term, year: s.year, semester: s.semester }))
  );
  return {
    current: sessions.find((s) => s.start <= today && today <= s.end),
    next: sessions.find((s) => s.start > today),
    previous: sessions.filter((s) => s.end < today).at(-1),
    events: events.filter((event) => event.date >= today).sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export function withStatusHistory(previous, updated, at = new Date().toISOString()) {
  const history = previous?.history ?? [];
  if ((previous?.status ?? '') === updated.status) return history.length ? { ...updated, history } : updated;
  return { ...updated, history: [...history, { at, status: updated.status }] };
}

// Preserve edits and distinct attempts. A repeated package is identified by its stable batch ID.
export function mergePackage(workspace, file) {
  if (file?.type !== 'tracker-records' || file.version !== 1 || !Array.isArray(file.batches))
    throw new Error('Choose a Course Ledger records file.');
  const merged = readWorkspace(workspace);
  for (const batch of file.batches) {
    if (!batch || typeof batch.id !== 'string' || !/^[\w-]{1,100}$/.test(batch.id))
      throw new Error('Invalid record batch.');
    if (merged.imports.includes(batch.id)) continue;
    const clients = validateClients(batch.clients);
    const incoming = validateCourses(batch.courses, clients);
    for (const client of clients) {
      const existing = merged.clients.find((item) => item.name.toLowerCase() === client.name.toLowerCase());
      if (!existing) merged.clients.push(client);
      else {
        existing.degree ||= client.degree;
        if (!existing.terms.length) existing.terms = client.terms;
        existing.year ??= client.year;
        existing.rate ??= client.rate;
      }
    }
    const matched = new Set();
    const prior = [...merged.courses];
    for (const row of incoming) {
      const name = merged.clients.find((c) => c.name.toLowerCase() === row.student.toLowerCase()).name;
      const byId = prior.find((c) => c.id === row.id);
      const candidates = prior.filter(
        (c) =>
          !matched.has(c.id) &&
          c.student === name &&
          courseKey(c.course) === courseKey(row.course) &&
          c.year === row.year &&
          c.term === row.term
      );
      const existing = byId ?? (candidates.length === 1 ? candidates[0] : null);
      if (existing) {
        matched.add(existing.id);
        for (const field of ['title', 'instructor', 'grade', 'status']) existing[field] ||= row[field];
      } else merged.courses.push({ ...row, student: name });
    }
    merged.imports.push(batch.id);
  }
  return readWorkspace(merged);
}

// An explicit migration overlays matching saved IDs and retains other cloud records.
export function mergeBrowserWorkspace(cloud, browser) {
  const merged = readWorkspace(cloud);
  const source = readWorkspace(browser);
  const clients = new Map(merged.clients.map((client) => [client.name.toLowerCase(), client]));
  for (const client of source.clients) clients.set(client.name.toLowerCase(), client);
  const courses = new Map(merged.courses.map((row) => [row.id, row]));
  for (const row of source.courses) courses.set(row.id, row);
  const calendar = new Map(merged.calendar.map((term) => [term.name + term.year, term]));
  for (const term of source.calendar) calendar.set(term.name + term.year, term);
  return readWorkspace({
    ...merged,
    clients: [...clients.values()],
    courses: [...courses.values()],
    calendar: [...calendar.values()],
    imports: [...new Set([...merged.imports, ...source.imports])],
  });
}
