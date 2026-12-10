'use strict';

const listEl = document.getElementById('list');
const filtersEl = document.getElementById('filters');
const qualsEl = document.getElementById('quals');
const updatedEl = document.getElementById('updated');
const searchEl = document.getElementById('q');
const sortEl = document.getElementById('sort');

const REFRESH_MS = 10 * 60 * 1000;

// Mirrors src/categories.js (display order = chip order). `icon` is an SVG path
// drawn with currentColor; `color` tints the icon and the card edge.
const CATS = [
  { id: 'defence', label: 'Defence', color: '#4b5320', icon: 'M12 3l7 2.5v5.5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V5.5zM12 8.500l1.100 2.300 2.500.3-1.800 1.700.5 2.500-2.300-1.200-2.300 1.200.5-2.500-1.800-1.700 2.500-.3z' },
  { id: 'upsc', label: 'UPSC', color: '#6a1b1b', icon: 'M3 10l9-6 9 6zM5.500 10v8M9.500 10v8M14.500 10v8M18.500 10v8M3 20.500h18' },
  { id: 'ssc', label: 'SSC', color: '#7a4b00', icon: 'M7 3h7l4 4v14H7zM14 3v4h4M9.500 12h6M9.500 15.500h6' },
  { id: 'railway', label: 'Railways', color: '#1b3a6b', icon: 'M8 3h8a2 2 0 012 2v9a3 3 0 01-3 3H9a3 3 0 01-3-3V5a2 2 0 012-2zM6 10.500h12M9 21l2-4M15 21l-2-4M9 14h.01M15 14h.01' },
  { id: 'banking', label: 'Banking', color: '#0b6b4f', icon: 'M12 3a9 9 0 100 18 9 9 0 000-18zM8.500 8h7M8.500 11h7M8.500 8c4.500 0 4.500 5.500 0 5.500l5 3.500' },
  { id: 'psu', label: 'PSU & Engineering', color: '#5a3a82', icon: 'M3 21V10l6 4v-4l6 4V6h3v15zM7 17h.01M12 17h.01' },
  { id: 'police', label: 'Police', color: '#1d4f91', icon: 'M12 3l2.400 5 5.600.7-4.100 3.800 1 5.500L12 15.300 7.100 18l1-5.500L4 8.700 9.600 8z' },
  { id: 'teaching', label: 'Teaching', color: '#8a4b12', icon: 'M2 9l10-5 10 5-10 5zM6 11.500v4.500c0 1.500 3 3 6 3s6-1.500 6-3v-4.500M22 9v6' },
  { id: 'medical', label: 'Medical', color: '#a31d3a', icon: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z' },
  { id: 'state', label: 'State Govt', color: '#2f6f6f', icon: 'M12 21s7-6.200 7-11a7 7 0 10-14 0c0 4.800 7 11 7 11zM12 12.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z' },
  { id: 'central', label: 'Central Govt', color: '#444', icon: 'M5 21V4M5 4h12l-2.500 4L17 12H5' },
];
const CAT = Object.fromEntries(CATS.map((c) => [c.id, c]));

// Education levels (see QUALS in src/categories.js).
const QUALS = [
  { id: '10th', label: '10th Pass' },
  { id: '12th', label: '12th Pass' },
  { id: 'iti', label: 'ITI' },
  { id: 'diploma', label: 'Diploma' },
  { id: 'graduate', label: 'Graduate' },
  { id: 'pg', label: 'Post Graduate' },
  { id: 'none', label: 'Not stated' },
];
const hasQual = (r, id) => (id === 'none' ? !(r.quals || []).length : (r.quals || []).includes(id));

// Real service logos for defence entries that name the service.
const FORCE_LOGO = [
  [/\bair\s*force\b|\bafcat\b|\biaf\b/i, 'images/Airforce.png'],
  [/\bnavy\b|\bnaval\b/i, 'images/Navy.png'],
  [/\barmy\b|\btgc\b/i, 'images/army.png'],
];

let records = [];
let filter = 'ALL';
let qual = 'ALL';
let query = '';
let sort = 'major';

const DAY = 86400000;
const utcDay = (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
const dayOf = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d) ? null : utcDay(d);
};

// Safety net: the tracker prunes closed entries, but never show one that slipped through.
function isExpired(r) {
  const today = utcDay(new Date());
  const closes = dayOf(r.closesOn);
  const exam = dayOf(r.examDate);
  if (exam !== null && exam < today) return true;
  return !r.admitCard && closes !== null && closes < today;
}

function iconFor(r) {
  const c = CAT[r.category] || CAT.central;
  if (r.category === 'defence') {
    const logo = FORCE_LOGO.find(([re]) => re.test(r.title));
    if (logo) return `<img class="ficon" src="${logo[1]}" alt="" aria-hidden="true" />`;
  }
  return `<svg class="ficon" viewBox="0 0 24 24" aria-hidden="true" style="color:${c.color}"><path d="${c.icon}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function fmtDate(v) {
  const d = new Date(v);
  return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function closingText(r) {
  const closes = dayOf(r.closesOn);
  if (r.admitCard || closes === null) return '';
  const left = Math.round((closes - utcDay(new Date())) / DAY);
  if (left <= 0) return '<span class="due urgent">closes today</span>';
  if (left <= 3) return `<span class="due urgent">closes in ${left} day${left === 1 ? '' : 's'}</span>`;
  return `<span class="due">last date ${esc(fmtDate(r.closesOn))}</span>`;
}

function safeUrl(u) {
  return /^https?:\/\//i.test(u || '') ? u : '#';
}

const inCategory = (r) => (filter === 'ADMIT' ? !!r.admitCard : filter === 'ALL' || r.category === filter);
const inQual = (r) => qual === 'ALL' || hasQual(r, qual);

function visible() {
  const q = query.trim().toLowerCase();
  const rows = records
    .filter((r) => !isExpired(r))
    .filter(inCategory)
    .filter(inQual)
    .filter((r) => !q || `${r.title} ${(CAT[r.category] || {}).label || ''} ${r.exam || ''}`.toLowerCase().includes(q));

  const first = (a, b) => new Date(b.firstSeen) - new Date(a.firstSeen);
  const closing = (r) => (r.closesOn && !r.admitCard ? dayOf(r.closesOn) : Infinity);
  if (sort === 'major') {
    // Named exams (CDS, AFCAT, SSC, RRB, IBPS ...) lead; within each group, soonest deadline first.
    return rows.sort((a, b) => !!b.exam - !!a.exam || closing(a) - closing(b) || first(a, b));
  }
  if (sort === 'closing') {
    return rows.sort((a, b) => (closing(a) === closing(b) ? first(a, b) : closing(a) - closing(b)));
  }
  return rows.sort(first);
}

function chipHtml(attr, c, active) {
  return `<button type="button" ${attr}="${esc(c.id)}" class="${active ? 'active' : ''}">${esc(c.label)} <span class="n">${c.n}</span></button>`;
}

// Each row's counts respect the other row's selection, so a chip never promises
// results that the active filter would hide.
function renderFilters() {
  const live = records.filter((r) => !isExpired(r));

  const byQual = live.filter(inQual);
  const chips = [{ id: 'ALL', label: 'All', n: byQual.length }];
  for (const c of CATS) {
    const n = byQual.filter((r) => r.category === c.id).length;
    if (n) chips.push({ id: c.id, label: c.label, n });
  }
  const admits = byQual.filter((r) => r.admitCard).length;
  if (admits) chips.push({ id: 'ADMIT', label: 'Admit Cards', n: admits });
  if (!chips.some((c) => c.id === filter)) filter = 'ALL';
  filtersEl.innerHTML = chips.map((c) => chipHtml('data-f', c, c.id === filter)).join('');

  const byCat = live.filter(inCategory);
  const qchips = [{ id: 'ALL', label: 'Any', n: byCat.length }];
  for (const c of QUALS) {
    const n = byCat.filter((r) => hasQual(r, c.id)).length;
    if (n) qchips.push({ id: c.id, label: c.label, n });
  }
  if (!qchips.some((c) => c.id === qual)) qual = 'ALL';
  qualsEl.innerHTML = qchips.map((c) => chipHtml('data-q', c, c.id === qual)).join('');
}

function render() {
  renderFilters();
  const rows = visible();
  if (!rows.length) {
    listEl.innerHTML = '<p class="empty">no notifications match.</p>';
    return;
  }
  listEl.innerHTML = rows
    .map((r) => {
      const c = CAT[r.category] || CAT.central;
      const bits = [
        `<span class="tag cat" style="border-color:${c.color};color:${c.color}">${esc(c.label)}</span>`,
        r.admitCard ? '<span class="tag admit">ADMIT CARD</span>' : '',
        r.posts ? `<span class="posts">${esc(Number(r.posts).toLocaleString('en-IN'))} posts</span>` : '',
        (r.quals || []).length ? `<span class="quals">${esc(r.quals.map((q) => (QUALS.find((x) => x.id === q) || { label: q }).label).join(', '))}</span>` : '',
        closingText(r),
        r.firstSeen ? `<span class="when">notified ${esc(fmtDate(r.firstSeen))}</span>` : '',
      ].join('');
      return `
      <a class="item${r.admitCard ? ' is-admit' : ''}" style="--accent:${c.color}" href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener">
        <span class="ico">${iconFor(r)}</span>
        <span class="body">
          <span class="title">${esc(r.title)}</span>
          <span class="meta">${bits}</span>
        </span>
      </a>`;
    })
    .join('');
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function load() {
  try {
    const res = await fetch('data/notifications.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    records = Object.values(data.records || {});
    updatedEl.textContent = data.updatedAt ? 'updated ' + fmtDate(data.updatedAt) : '';
    render();
  } catch (err) {
    // Keep showing the last good data on a refresh failure.
    if (!records.length) listEl.innerHTML = '<p class="empty">could not load notifications.</p>';
  }
}

filtersEl.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-f]');
  if (!b) return;
  filter = b.dataset.f;
  render();
});
qualsEl.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-q]');
  if (!b) return;
  qual = b.dataset.q;
  render();
});
searchEl.addEventListener('input', () => {
  query = searchEl.value;
  render();
});
sortEl.addEventListener('change', () => {
  sort = sortEl.value;
  render();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) load();
});

load();
setInterval(load, REFRESH_MS);
