// stats.js: turns your reading log into streaks, daily totals and speed.
import { store, dateKey, parseKey, todayKey } from './store.js';

/** Map of 'YYYY-MM-DD' -> { seconds, pages, books: Map(bookId -> {seconds, pages}) } */
export function byDay(logs = store.data.logs) {
  const days = new Map();
  logs.forEach((l) => {
    if (!l.date) return;
    let d = days.get(l.date);
    if (!d) { d = { seconds: 0, pages: 0, books: new Map() }; days.set(l.date, d); }
    d.seconds += l.seconds || 0;
    d.pages += l.pages || 0;
    const b = d.books.get(l.bookId) || { seconds: 0, pages: 0, entries: 0 };
    b.seconds += l.seconds || 0;
    b.pages += l.pages || 0;
    b.entries += 1;
    d.books.set(l.bookId, b);
  });
  return days;
}

const addDays = (date, n) => { const d = new Date(date); d.setDate(d.getDate() + n); return d; };

export function streaks(days = byDay()) {
  const active = (k) => days.has(k);
  // current: counts back from today; if you haven't read yet today, yesterday still keeps it alive
  let cursor = new Date();
  if (!active(dateKey(cursor))) cursor = addDays(cursor, -1);
  let current = 0;
  while (active(dateKey(cursor))) { current += 1; cursor = addDays(cursor, -1); }

  const keys = [...days.keys()].sort();
  let longest = 0;
  let run = 0;
  let prev = null;
  keys.forEach((k) => {
    const d = parseKey(k);
    if (prev && dateKey(addDays(prev, 1)) === k) run += 1; else run = 1;
    longest = Math.max(longest, run);
    prev = d;
  });
  return { current, longest, readToday: active(todayKey()) };
}

/** Average speed across timed entries that also moved pages forward. */
export function speed(logs = store.data.logs) {
  let secs = 0; let pages = 0; let sessions = 0; let sessionSecs = 0;
  logs.forEach((l) => {
    if (l.type === 'session' && l.seconds > 0) { sessions += 1; sessionSecs += l.seconds; }
    if (l.seconds >= 60 && l.pages > 0) { secs += l.seconds; pages += l.pages; }
  });
  const pagesPerHour = secs > 0 ? pages / (secs / 3600) : null;
  return {
    pagesPerHour,
    minutesPerPage: pages > 0 ? (secs / 60) / pages : null,
    avgSessionMin: sessions ? sessionSecs / sessions / 60 : null,
    sessions,
  };
}

export function bookTotals(bookId) {
  const logs = store.data.logs.filter((l) => l.bookId === bookId);
  const seconds = logs.reduce((a, l) => a + (l.seconds || 0), 0);
  const sp = speed(logs);
  return { seconds, logs, pagesPerHour: sp.pagesPerHour };
}

export function minutesOn(key) {
  return store.data.logs.filter((l) => l.date === key).reduce((a, l) => a + (l.seconds || 0), 0) / 60;
}

/** Books finished in a year (and month). A book read twice in that time counts twice. */
export function finishedIn(year, month /* 0-11 or null */) {
  const inRange = (key) => {
    if (!key) return false;
    const d = parseKey(key);
    return d.getFullYear() === year && (month == null || d.getMonth() === month);
  };
  const out = [];
  store.data.books.forEach((b) => {
    (b.reads || []).forEach((r) => { if (r.status === 'finished' && inRange(r.finishedAt)) out.push(b); });
    if (b.status === 'finished' && inRange(b.finishedAt)) out.push(b);
  });
  return out;
}

export function yearTotals(year) {
  const prefix = `${year}-`;
  let seconds = 0; let pages = 0;
  store.data.logs.forEach((l) => { if (l.date && l.date.startsWith(prefix)) { seconds += l.seconds || 0; pages += l.pages || 0; } });
  const finished = finishedIn(year, null);
  const rated = finished.filter((b) => b.rating > 0);
  return {
    seconds, pages, finished: finished.length,
    avgRating: rated.length ? rated.reduce((a, b) => a + b.rating, 0) / rated.length : null,
    perMonth: Array.from({ length: 12 }, (_, m) => finishedIn(year, m).length),
  };
}

/** Heat level 0–4 for a day, scaled against your daily minute goal (or pages when no time was logged). */
export function heatLevel(day, goalMin) {
  if (!day) return 0;
  const min = day.seconds / 60;
  const goal = Math.max(5, goalMin || 30);
  let ratio = min > 0 ? min / goal : Math.min(1, day.pages / 30) * 0.75;
  if (ratio <= 0) return 1;
  if (ratio < 0.34) return 1;
  if (ratio < 0.67) return 2;
  if (ratio < 1) return 3;
  return 4;
}

// ---------- Year in books ----------
/** Years you have any finished books or logged reading in, newest first. */
export function recapYears() {
  const years = new Set();
  store.data.logs.forEach((l) => { if (l.date) years.add(Number(l.date.slice(0, 4))); });
  store.data.books.forEach((b) => {
    if (b.status === 'finished' && b.finishedAt) years.add(Number(b.finishedAt.slice(0, 4)));
    (b.reads || []).forEach((r) => { if (r.status === 'finished' && r.finishedAt) years.add(Number(r.finishedAt.slice(0, 4))); });
  });
  return [...years].filter((y) => y > 1900).sort((a, b) => b - a);
}

/** Everything the Year in books recap shows for one year. */
export function yearRecap(year) {
  const prefix = `${year}-`;
  const inYear = (k) => !!k && k.startsWith(prefix);

  // each time you finished a book this year (a re-read counts again)
  const finishes = [];
  store.data.books.forEach((b) => {
    (b.reads || []).forEach((r, i) => {
      if (r.status === 'finished' && inYear(r.finishedAt)) finishes.push({ book: b, startedAt: r.startedAt, finishedAt: r.finishedAt, rating: r.rating || b.rating, reread: i > 0 });
    });
    if (b.status === 'finished' && inYear(b.finishedAt)) finishes.push({ book: b, startedAt: b.startedAt, finishedAt: b.finishedAt, rating: b.rating, reread: (b.reads || []).some((r) => r.status === 'finished') });
  });
  finishes.sort((a, b) => a.finishedAt.localeCompare(b.finishedAt));

  const logs = store.data.logs.filter((l) => inYear(l.date));
  const days = byDay(logs);
  let seconds = 0; let pages = 0; let sessions = 0;
  logs.forEach((l) => { seconds += l.seconds || 0; pages += l.pages || 0; if (l.type === 'session' && l.seconds > 0) sessions += 1; });

  // longest run of reading days inside the year
  let longestStreak = 0; let run = 0; let prev = null;
  [...days.keys()].sort().forEach((k) => {
    const d = parseKey(k);
    if (prev && dateKey(addDays(prev, 1)) === k) run += 1; else run = 1;
    longestStreak = Math.max(longestStreak, run);
    prev = d;
  });

  const rated = finishes.filter((f) => f.rating > 0);
  const byRating = rated.slice().sort((a, b) => b.rating - a.rating || b.finishedAt.localeCompare(a.finishedAt));
  // every book that shares the top rating (a book read twice shows once)
  const topRatedAll = [];
  if (byRating.length) {
    const best = byRating[0].rating;
    rated.filter((f) => f.rating === best).forEach((f) => { if (!topRatedAll.some((x) => x.book.id === f.book.id)) topRatedAll.push(f); });
  }
  const withPages = finishes.filter((f) => f.book.pages > 0);
  const longest = withPages.slice().sort((a, b) => b.book.pages - a.book.pages)[0] || null;
  const shortest = withPages.length > 1 ? withPages.slice().sort((a, b) => a.book.pages - b.book.pages)[0] : null;
  const spans = finishes.filter((f) => f.startedAt && f.finishedAt && f.startedAt <= f.finishedAt)
    .map((f) => ({ ...f, days: Math.round((parseKey(f.finishedAt) - parseKey(f.startedAt)) / 86400000) + 1 }));
  const fastest = spans.slice().sort((a, b) => a.days - b.days || b.book.pages - a.book.pages)[0] || null;

  const tally = (list) => {
    const m = new Map();
    list.forEach((x) => { if (x) m.set(x, (m.get(x) || 0) + 1); });
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name, count]) => ({ name, count }));
  };
  const genres = tally(finishes.flatMap((f) => f.book.genres || []));
  const authors = tally(finishes.map((f) => String(f.book.authors || '').split(',')[0].trim()));

  const perMonth = Array.from({ length: 12 }, (_, m) => finishes.filter((f) => Number(f.finishedAt.slice(5, 7)) === m + 1).length);
  const minutesPerMonth = Array.from({ length: 12 }, () => 0);
  logs.forEach((l) => { minutesPerMonth[Number(l.date.slice(5, 7)) - 1] += (l.seconds || 0) / 60; });
  let busiest = -1;
  perMonth.forEach((n, m) => {
    if (n === 0) return;
    if (busiest === -1 || n > perMonth[busiest] || (n === perMonth[busiest] && minutesPerMonth[m] > minutesPerMonth[busiest])) busiest = m;
  });

  return {
    year,
    finishes,
    books: finishes.length,
    pagesInBooks: withPages.reduce((n, f) => n + f.book.pages, 0),
    pages, seconds, sessions,
    daysRead: days.size,
    longestStreak,
    avgRating: rated.length ? rated.reduce((n, f) => n + f.rating, 0) / rated.length : null,
    topRated: byRating[0] || null,
    topRatedAll,
    longest, shortest, fastest,
    genres, authors,
    perMonth, minutesPerMonth,
    busiestMonth: busiest,
  };
}
