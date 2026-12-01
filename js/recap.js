// recap.js: "Year in books": a page with the whole year (#/recap/2026) and a
// full-screen swipe-through version, story style, that ends with confetti.
// The numbers come from yearRecap() in stats.js.
import { store, yearlyGoal } from './store.js';
import { yearRecap, recapYears } from './stats.js';
import { esc, icon, coverHtml, starsHtml, fmtRating, fmtDate, plural, toLocal } from './ui.js';
import { runConfetti, stopConfetti } from './celebrate.js';

const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1));
const monthName = (m, style = 'long') => MONTHS[m].toLocaleDateString(undefined, { month: style });
const hours = (secs) => {
  const h = secs / 3600;
  return h >= 10 ? Math.round(h).toLocaleString() : h >= 1 ? h.toFixed(1).replace(/\.0$/, '') : Math.round(secs / 60);
};
const hoursUnit = (secs) => (secs / 3600 >= 1 ? (Math.round(secs / 360) === 10 ? 'hour' : 'hours') : 'minutes');
const goalLine = (n, goal) => {
  if (!goal) return '';
  if (n >= goal) return n > goal ? `You beat your goal of ${goal} by ${n - goal}.` : `You hit your goal of ${goal} exactly.`;
  return `That's ${Math.round((n / goal) * 100)}% of your goal of ${goal}.`;
};

/** Which year the Home card shows: this year all December, last year all January. */
export function recapCardYear(now = new Date()) {
  if (now.getMonth() === 11) return now.getFullYear();
  if (now.getMonth() === 0) return now.getFullYear() - 1;
  return null;
}

/** The Home card (December and January), or '' when there's nothing to show. */
export function recapHomeCard() {
  const year = recapCardYear();
  if (year == null || (store.data.settings.recapHidden || []).includes(year)) return '';
  const r = yearRecap(year);
  if (!r.books) return '';
  const covers = r.finishes.slice(-5).reverse();
  return `<div class="recap-card">
    <button class="recap-card-main" data-act="play-recap" data-year="${year}">
      <div class="rc-covers">${covers.map((f) => coverHtml(f.book, 'xs')).join('')}</div>
      <div class="rc-text"><div class="eyebrow">Your year in books</div>
        <b>${year} in books</b>
        <span>${plural(r.books, 'book')}${r.seconds >= 3600 ? ` · ${hours(r.seconds)} ${hoursUnit(r.seconds)}` : ''}${r.daysRead ? ` · ${plural(r.daysRead, 'day')} reading` : ''}</span>
        <span class="rc-play">${icon('play')}Watch your recap</span></div>
    </button>
    <button class="rc-hide" data-act="hide-recap-card" data-year="${year}" aria-label="Hide this card">${icon('close')}</button>
  </div>`;
}

// ======================================================================
// The recap page
// ======================================================================
export function viewRecap(yearArg) {
  const years = recapYears();
  const now = new Date();
  const year = Number(yearArg) || years[0] || now.getFullYear();
  const r = yearRecap(year);
  const goal = year === now.getFullYear() ? yearlyGoal() : store.data.goals.yearlyBooks;
  const so = year === now.getFullYear() && now.getMonth() < 11 ? ' so far' : '';
  const maxBar = Math.max(1, ...r.perMonth);
  const highlight = (label, f, extra) => (f ? `<a class="rc-hl" href="#/book/${f.book.id}" data-nav>${coverHtml(f.book, 'sm')}
      <div class="info"><div class="k">${label}</div><div class="t">${esc(f.book.title)}</div><div class="muted small">${extra}</div></div></a>` : '');

  const head = `<div class="page-head"><a class="icon-btn" href="#/stats" data-nav aria-label="Back to Stats">${icon('left')}</a><h1>${year} in books</h1></div>
    ${years.length > 1 ? `<div class="year-chips">${years.map((y) => `<a class="chip ${y === year ? 'on' : ''}" href="#/recap/${y}" data-nav>${y}</a>`).join('')}</div>` : ''}`;

  if (!r.books && !r.seconds && !r.pages) {
    return `${head}<div class="empty"><b>Nothing logged in ${year}</b>Finish a book or log some reading and your year in books builds itself here.</div>`;
  }

  return `${head}
  <div class="recap-hero">
    <div class="rh-num">${r.books}</div>
    <div class="rh-label">${r.books === 1 ? 'book' : 'books'} finished${so}</div>
    <div class="rh-goal">${goalLine(r.books, goal)}</div>
    ${r.books ? `<button class="btn primary" data-act="play-recap" data-year="${year}">${icon('play')}Watch your recap</button>` : ''}
  </div>

  <div class="stat-grid">
    <div class="stat"><div class="k">Time reading</div><div class="v">${hours(r.seconds)}<small>${hoursUnit(r.seconds)}</small></div>${r.sessions ? `<div class="d">${plural(r.sessions, 'session')}</div>` : ''}</div>
    <div class="stat"><div class="k">Pages read</div><div class="v">${r.pages.toLocaleString()}</div>${r.pagesInBooks ? `<div class="d">${r.pagesInBooks.toLocaleString()} in finished books</div>` : ''}</div>
    <div class="stat"><div class="k">Days reading</div><div class="v">${r.daysRead}</div></div>
    <div class="stat"><div class="k">Longest streak</div><div class="v">${r.longestStreak}<small>${r.longestStreak === 1 ? 'day' : 'days'}</small></div></div>
    ${r.avgRating ? `<div class="stat"><div class="k">Average rating</div><div class="v">${fmtRating(Math.round(r.avgRating * 4) / 4)}<small>stars</small></div></div>` : ''}
    ${r.genres[0] ? `<div class="stat"><div class="k">Top genre</div><div class="v rc-word">${esc(r.genres[0].name)}</div><div class="d">${plural(r.genres[0].count, 'book')}</div></div>` : ''}
  </div>

  ${r.topRated || r.longest || r.fastest || r.shortest ? `<h2 class="section">Highlights</h2>
  <div class="stack">
    ${r.topRatedAll.map((f) => highlight(r.topRatedAll.length > 1 ? `Highest rated · tied` : 'Highest rated', f, `${starsHtml(f.rating, { size: 'sm' })} ${fmtRating(f.rating)}`)).join('')}
    ${highlight('Longest book', r.longest, r.longest ? `${r.longest.book.pages.toLocaleString()} pages` : '')}
    ${highlight('Fastest finish', r.fastest, r.fastest ? `${plural(r.fastest.days, 'day')}, ${fmtDate(r.fastest.startedAt)} – ${fmtDate(r.fastest.finishedAt)}` : '')}
    ${highlight('Shortest book', r.shortest, r.shortest ? `${r.shortest.book.pages.toLocaleString()} pages` : '')}
  </div>` : ''}

  ${r.genres.length || (r.authors[0] && r.authors[0].count > 1) ? `<h2 class="section">What you read</h2>
  <div class="card stack">
    ${r.genres.length ? `<div><div class="eyebrow">Genres</div><div class="rc-bars">${r.genres.slice(0, 5).map((g) => `<div class="rc-bar"><span>${esc(g.name)}</span><i style="width:${Math.max(8, (g.count / r.genres[0].count) * 100)}%"></i><b class="num">${g.count}</b></div>`).join('')}</div></div>` : ''}
    ${r.authors[0] && r.authors[0].count > 1 ? `<div><div class="eyebrow">Most-read author</div><b>${esc(r.authors[0].name)}</b> <span class="muted">· ${plural(r.authors[0].count, 'book')}</span></div>` : ''}
  </div>` : ''}

  <h2 class="section">Month by month</h2>
  <div class="card">
    ${r.busiestMonth >= 0 ? `<div class="muted small" style="margin-bottom:10px">Biggest month: <b style="color:var(--text)">${esc(monthName(r.busiestMonth))}</b> with ${plural(r.perMonth[r.busiestMonth], 'book')}</div>` : ''}
    <div class="bars" role="img" aria-label="Books finished each month in ${year}">${r.perMonth.map((n, i) => `<div class="b" title="${esc(monthName(i))}: ${plural(n, 'book')}">${n ? `<em>${n}</em>` : ''}<i class="${n ? '' : 'zero'}" style="height:${n ? Math.max(6, (n / maxBar) * 100) : 3}%"></i></div>`).join('')}</div>
    <div class="bars-x">${MONTHS.map((d, i) => `<span class="${i === r.busiestMonth ? 'cur' : ''}">${esc(monthName(i, 'narrow'))}</span>`).join('')}</div>
  </div>

  ${r.books ? `<h2 class="section">Every book, in order</h2>
  <div class="rc-wall">${r.finishes.map((f, i) => `<a href="#/book/${f.book.id}" data-nav class="rc-wall-item" title="${esc(f.book.title)}, finished ${esc(fmtDate(f.finishedAt))}">${coverHtml(f.book, 'md')}<span class="rc-n"><b class="num">${i + 1}</b> ${esc(fmtDate(f.finishedAt, { month: 'short', day: 'numeric' }))}${f.reread ? ' · <em>Re-read</em>' : ''}</span></a>`).join('')}</div>` : ''}
  `;
}

// ======================================================================
// The swipe-through recap (full screen)
// ======================================================================
function buildSlides(r, goal, name) {
  const slides = [];
  const covers = (n) => r.finishes.slice(0, n).map((f) => coverHtml(f.book, 'sm')).join('');
  slides.push({
    cls: 'intro',
    html: `<div class="st-eyebrow">${name ? `${esc(name)}'s` : 'Your'} year in books</div>
      <div class="st-big">${r.year}</div>
      <div class="st-cover-fan">${covers(7)}</div>
      <div class="st-sub">Tap to see how it went</div>`,
  });
  slides.push({
    cls: 'books',
    html: `<div class="st-eyebrow">You finished</div>
      <div class="st-big">${r.books}</div><div class="st-label">${r.books === 1 ? 'book' : 'books'}</div>
      <div class="st-sub">${goalLine(r.books, goal)}</div>`,
  });
  if (r.seconds >= 60 || r.pages) {
    slides.push({
      cls: 'time',
      html: `<div class="st-eyebrow">You spent</div>
        <div class="st-big">${hours(r.seconds)}</div><div class="st-label">${hoursUnit(r.seconds)} reading</div>
        <div class="st-rows">
          ${r.pages ? `<div><b class="num">${r.pages.toLocaleString()}</b><span>pages</span></div>` : ''}
          ${r.daysRead ? `<div><b class="num">${r.daysRead}</b><span>days reading</span></div>` : ''}
          ${r.sessions ? `<div><b class="num">${r.sessions}</b><span>sessions</span></div>` : ''}
        </div>`,
    });
  }
  if (r.longestStreak >= 2) {
    slides.push({
      cls: 'streak',
      html: `<div class="st-icon">${icon('flame')}</div>
        <div class="st-eyebrow">Your longest streak</div>
        <div class="st-big">${r.longestStreak}</div><div class="st-label">days in a row</div>`,
    });
  }
  if (r.books > 1) {
    slides.push({
      cls: 'wall',
      html: `<div class="st-eyebrow">Every book, in order</div>
        <div class="st-wall ${r.books > 24 ? 'many' : ''}">${r.finishes.map((f, i) => `<div style="--i:${i}">${coverHtml(f.book, 'sm')}</div>`).join('')}</div>`,
    });
  }
  if (r.topRatedAll.length > 1) {
    const all = r.topRatedAll;
    const shown = all.slice(0, 6);
    slides.push({
      cls: 'fav',
      html: `<div class="st-eyebrow">Your highest rated</div>
        <div class="st-stars">${starsHtml(all[0].rating, { size: 'md' })}</div>
        <div class="st-sub">${all.length} books share your top rating of ${fmtRating(all[0].rating)} ${all[0].rating === 1 ? 'star' : 'stars'}</div>
        <div class="st-ties ${shown.length > 4 ? 'many' : ''}">${shown.map((f) => `<div>${coverHtml(f.book, 'sm')}<span>${esc(f.book.title)}</span></div>`).join('')}</div>
        ${all.length > shown.length ? `<div class="st-sub">and ${all.length - shown.length} more</div>` : ''}`,
    });
  } else if (r.topRated) {
    const f = r.topRated;
    slides.push({
      cls: 'fav',
      html: `<div class="st-eyebrow">Your highest rated</div>
        <div class="st-cover">${coverHtml(f.book, 'lg')}</div>
        <div class="st-title">${esc(f.book.title)}</div>
        <div class="st-sub">${esc(f.book.authors || '')}</div>
        <div class="st-stars">${starsHtml(f.rating, { size: 'md' })}</div>`,
    });
  }
  if (r.genres.length) {
    slides.push({
      cls: 'genres',
      html: `<div class="st-eyebrow">You kept coming back to</div>
        <div class="st-title big">${esc(r.genres[0].name)}</div>
        <div class="st-genres">${r.genres.slice(0, 4).map((g) => `<div><span>${esc(g.name)}</span><i style="width:${Math.max(10, (g.count / r.genres[0].count) * 100)}%"></i><b class="num">${g.count}</b></div>`).join('')}</div>
        ${r.authors[0] && r.authors[0].count > 1 ? `<div class="st-sub">Most-read author: <b>${esc(r.authors[0].name)}</b> (${r.authors[0].count})</div>` : ''}`,
    });
  }
  const records = [
    r.longest ? `<div><span>Longest</span><b>${esc(r.longest.book.title)}</b><em class="num">${r.longest.book.pages.toLocaleString()} pages</em></div>` : '',
    r.fastest ? `<div><span>Fastest finish</span><b>${esc(r.fastest.book.title)}</b><em>${plural(r.fastest.days, 'day')}</em></div>` : '',
    r.shortest ? `<div><span>Shortest</span><b>${esc(r.shortest.book.title)}</b><em class="num">${r.shortest.book.pages.toLocaleString()} pages</em></div>` : '',
  ].filter(Boolean);
  if (records.length) slides.push({ cls: 'records', html: `<div class="st-eyebrow">Record books</div><div class="st-records">${records.join('')}</div>` });
  if (r.busiestMonth >= 0 && r.books > 1) {
    const max = Math.max(1, ...r.perMonth);
    slides.push({
      cls: 'month',
      html: `<div class="st-eyebrow">Your biggest month</div>
        <div class="st-title big">${esc(monthName(r.busiestMonth))}</div>
        <div class="st-sub">${plural(r.perMonth[r.busiestMonth], 'book')} finished</div>
        <div class="st-months">${r.perMonth.map((n, i) => `<div class="${i === r.busiestMonth ? 'on' : ''}"><i style="height:${n ? Math.max(8, (n / max) * 100) : 3}%"></i><span>${esc(monthName(i, 'narrow'))}</span></div>`).join('')}</div>`,
    });
  }
  slides.push({
    cls: 'finale',
    confetti: true,
    html: `<div class="st-eyebrow">That's a wrap</div>
      <div class="st-title big">What a year${name ? `, ${esc(name)}` : ''}.</div>
      <div class="st-sub">${plural(r.books, 'book')}${r.seconds >= 3600 ? `, ${hours(r.seconds)} ${hoursUnit(r.seconds)}` : ''}${r.longestStreak >= 2 ? `, a ${r.longestStreak}-day streak` : ''}.</div>
      <div class="st-actions">
        <button class="btn primary" data-story="page">See the full recap</button>
        <button class="btn ghost" data-story="close">Done</button>
      </div>`,
  });
  return slides;
}

let story = null;
const SLIDE_MS = 6500;

export function playRecap(year, { onOpenPage } = {}) {
  if (story) return;
  const now = new Date();
  const r = yearRecap(year);
  if (!r.books) return;
  const goal = year === now.getFullYear() ? yearlyGoal() : store.data.goals.yearlyBooks;
  const slides = buildSlides(r, goal, store.data.settings.name);
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const el = document.createElement('div');
  el.className = 'story';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', `${year} in books`);
  el.innerHTML = `<canvas class="confetti" aria-hidden="true"></canvas>
    <div class="story-bars">${slides.map(() => '<span><i></i></span>').join('')}</div>
    <button class="story-close" data-story="close" aria-label="Close recap">${icon('close')}</button>
    <div class="story-stage">${slides.map((s, i) => `<section class="story-slide s-${s.cls}" data-i="${i}" aria-hidden="true"><div class="story-inner">${s.html}</div></section>`).join('')}</div>
    <div class="story-hint" aria-hidden="true">Tap the right side for next, the left for back</div>`;
  document.body.appendChild(el);
  story = { el, i: -1, timer: 0, start: 0, left: SLIDE_MS, paused: false, slides, onOpenPage, year };
  requestAnimationFrame(() => el.classList.add('show'));
  show(0);

  function show(i) {
    if (!story) return;
    if (i < 0) i = 0;
    if (i >= slides.length) { close(); return; }
    story.i = i;
    el.querySelectorAll('.story-slide').forEach((s, n) => { s.classList.toggle('on', n === i); s.setAttribute('aria-hidden', n !== i); });
    el.querySelectorAll('.story-bars span').forEach((b, n) => { b.classList.toggle('done', n < i); b.classList.toggle('now', n === i); });
    const bar = el.querySelectorAll('.story-bars span i')[i];
    bar.style.transition = 'none'; bar.style.width = '0%';
    stopConfetti();
    if (slides[i].confetti && !reduce) runConfetti(el.querySelector('.confetti'));
    clearTimeout(story.timer);
    if (i < slides.length - 1) {
      story.left = SLIDE_MS;
      requestAnimationFrame(() => run(bar));
    } else { bar.style.width = '100%'; }
  }
  function run(bar) {
    if (!story || story.paused) return;
    story.start = performance.now();
    const done = 1 - story.left / SLIDE_MS;
    bar.style.transition = 'none'; bar.style.width = `${done * 100}%`;
    requestAnimationFrame(() => { bar.style.transition = `width ${story.left}ms linear`; bar.style.width = '100%'; });
    story.timer = setTimeout(() => show(story.i + 1), story.left);
  }
  function pause() {
    if (!story || story.paused || story.i >= slides.length - 1) return;
    story.paused = true;
    clearTimeout(story.timer);
    story.left = Math.max(300, story.left - (performance.now() - story.start));
    const bar = el.querySelectorAll('.story-bars span i')[story.i];
    const w = getComputedStyle(bar).width;
    bar.style.transition = 'none'; bar.style.width = w;
  }
  function resume() {
    if (!story || !story.paused) return;
    story.paused = false;
    run(el.querySelectorAll('.story-bars span i')[story.i]);
  }
  function close() {
    if (!story) return;
    clearTimeout(story.timer);
    stopConfetti();
    document.removeEventListener('keydown', onKey);
    story = null;
    el.classList.remove('show');
    setTimeout(() => el.remove(), 300);
  }

  // tap right = next, tap left third = back, hold = pause, swipe down = close
  let down = null;
  el.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    down = { ...toLocal(e.clientX, e.clientY), t: performance.now() };
    pause();
  });
  el.addEventListener('pointerup', (e) => {
    if (!down || e.target.closest('button')) { down = null; return; }
    const p = toLocal(e.clientX, e.clientY);
    const held = performance.now() - down.t;
    const dy = p.y - down.y; const dx = p.x - down.x;
    const start = down;
    down = null;
    if (dy > 90 && Math.abs(dy) > Math.abs(dx)) { close(); return; }
    if (held > 350) { resume(); return; }
    story.paused = false;
    const w = el.clientWidth;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { show(story.i + (dx < 0 ? 1 : -1)); return; }
    show(story.i + (start.x < w / 3 ? -1 : 1));
  });
  el.addEventListener('pointercancel', () => { down = null; resume(); });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-story]');
    if (!b) return;
    if (b.dataset.story === 'close') close();
    if (b.dataset.story === 'page') { close(); if (onOpenPage) onOpenPage(year); }
  });
  function onKey(e) {
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); show(story.i + 1); }
    if (e.key === 'ArrowLeft') show(story.i - 1);
  }
  document.addEventListener('keydown', onKey);
}
