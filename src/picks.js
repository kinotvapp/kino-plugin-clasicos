// The day's and the week's picks, the same as Kino's home rows (Task 3's src/kino-catalog.js): one implementation at merge.
const DAY = 86400000;

export const dayOf = (date) => Math.floor(date.getTime() / DAY);

/** Today's featured film first, then the following ones, wrapping around. */
export function tonight(s, date = new Date()) {
  const f = s.featured || [];
  if (!f.length) return [];
  const at = dayOf(date) % f.length;
  return [...f.slice(at), ...f.slice(0, at)];
}

/** ISO 8601 week as year*100+week (the Thursday decides the year). */
export function isoWeek(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const n = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - n + 3);
  const w = 1 + Math.round((d - Date.UTC(d.getUTCFullYear(), 0, 4)) / (7 * DAY) + (((new Date(Date.UTC(d.getUTCFullYear(), 0, 4)).getUTCDay() + 6) % 7) - 3) / 7);
  return d.getUTCFullYear() * 100 + w;
}

/** The week's three: 2 features and 1 short, seeded by the ISO week. */
export function weekly(s, date = new Date()) {
  const seed = isoWeek(date), f = s.featured || [], sh = s.shorts || [], out = [];
  if (f.length) {
    const i = (seed * 7919) % f.length;
    out.push(f[i]);
    if (f.length > 1) out.push(f[(i + 1 + ((seed * 104729) % (f.length - 1))) % f.length]);
  }
  if (sh.length) out.push(sh[(seed * 31) % sh.length]);
  return out;
}
