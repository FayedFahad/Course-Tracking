export const $ = (selector) => document.querySelector(selector);
export const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]
  );
export const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
export const money = (value) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(
    value
  );
export const countLabel = (number, noun) => `${number} ${noun}${number === 1 ? '' : 's'}`;
export const dateText = (iso, opts = { month: 'short', day: 'numeric' }) =>
  new Intl.DateTimeFormat('en-US', { ...opts, timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));
export function todayISO(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  return ['year', 'month', 'day'].map((key) => parts.find((p) => p.type === key).value).join('-');
}
export const termLabel = (term) =>
  term.includes('-') ? term.replace('-', ' · Session ') : term || 'Session unassigned';
export const periodLabel = (row) =>
  [row.term ? termLabel(row.term) : '', row.year].filter(Boolean).join(', ') || 'Semester unassigned';
export const options = (list, current = '', placeholder = 'Not set') =>
  `<option value="">${esc(placeholder)}</option>` +
  list
    .map(
      (value) => `<option value="${esc(value)}"${value === current ? ' selected' : ''}>${esc(value)}</option>`
    )
    .join('');
export const initials = (name) =>
  [
    ...name
      .trim()
      .split(/\s+/)
      .map((p) => p[0])
      .slice(0, 2),
  ]
    .join('')
    .toUpperCase();
