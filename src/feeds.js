'use strict';

const cheerio = require('cheerio');
const { FEEDS, ADMIT_MAX_AGE_DAYS } = require('./config');
const { httpGet } = require('./fetcher');
const { categorize, matchExam, isUpdatePost, parseQuals, qualsFor, NOISE, SIGNAL, ADMIT } = require('./categories');
const { dueDate, applicationDeadline, hasPassed } = require('./cleaner');

const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

function absUrl(href, base) {
  if (!href || href.startsWith('#') || href.startsWith('javascript:')) return null;
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

// govtjobsalert cards: <a.gja-hc><h3>title</h3><span.gja-hc-w>Label · quals · N Posts</span>...
function extractCards($, base) {
  const out = [];
  $('a.gja-hc').each((_, el) => {
    const $a = $(el);
    const url = absUrl($a.attr('href'), base);
    const $h = $a.find('h3').first().clone();
    $h.find('b').remove();
    const title = clean($h.text());
    if (!url || title.length < 8) return;
    const meta = clean($a.find('.gja-hc-w').first().text());
    const posts = meta.match(/([\d,]+)\s*Posts?/i);
    out.push({
      title,
      url,
      label: clean(meta.split('\u00b7')[0]),
      quals: parseQuals(meta),
      posts: posts ? Number(posts[1].replace(/,/g, '')) : null,
      dueText: clean($a.find('.gja-hc-due').text()),
      whenText: clean($a.find('.gja-hc-when').text()),
      fullTitle: clean($a.attr('title')),
      isAdmit: /admit/i.test($a.find('.gja-hc-type').text()),
    });
  });
  return out;
}

// Generic anchors; the same URL appears many times, keep its fullest title.
function extractLinks($, base, feed) {
  const byUrl = new Map();
  $('a[href]').each((_, el) => {
    const title = clean($(el).text());
    const url = absUrl($(el).attr('href'), base);
    if (!url || title.length < 12 || title.length > 160) return;
    if (feed.pathIncludes && !new URL(url).pathname.includes(feed.pathIncludes)) return;
    const prev = byUrl.get(url);
    if (!prev || title.length > prev.title.length) byUrl.set(url, { title, url, label: '', posts: null, dueText: '', whenText: '', fullTitle: '', isAdmit: false });
  });
  return [...byUrl.values()];
}

const ROMAN = { i: '1', ii: '2' };

// Exams held twice a year ("AFCAT 1/2027", "CDS II 2026"): read which edition.
function editionOf(title) {
  const m = String(title).match(/\b(?:cds|afcat|nda(?:\s*&\s*na)?)[\s\-\u2013(]*(0?[12]|i{1,2})\b/i);
  if (!m) return '';
  const t = m[1].toLowerCase().replace(/^0/, '');
  return ROMAN[t] || t;
}

const yearOf = (title) => (String(title).match(/\b(20\d{2})\b/) || [])[1] || '';

// Raw listing -> item, or null when it is noise / not an actionable notice.
function toItem(raw, feed, now) {
  const title = raw.title;
  if (NOISE.test(title)) return null;
  const exam = matchExam(title);
  if (feed.kind === 'links' && (!SIGNAL.test(title) || (feed.catalogOnly && !exam))) return null;

  const admit = raw.isAdmit || ADMIT.test(title);
  if (!admit && isUpdatePost(title)) return null;
  // Admit cards matter only for major exams; every small recruitment has one.
  if (admit && !exam) return null;

  if (admit) {
    const updated = dueDate(raw.whenText, now);
    if (updated && now.getTime() - updated.getTime() > ADMIT_MAX_AGE_DAYS * 86400000) return null;
  } else {
    const due = dueDate(raw.dueText, now) || applicationDeadline(raw.fullTitle, now);
    if (due && hasPassed(due, now)) return null;
    raw.due = due;
  }

  return {
    site: feed.site,
    title,
    url: raw.url,
    category: exam && exam.cat ? exam.cat : categorize(`${title} ${raw.fullTitle}`, raw.label),
    admitCard: admit,
    posts: raw.posts,
    quals: qualsFor(exam, raw.quals, `${title} ${raw.fullTitle}`),
    closesOn: raw.due ? raw.due.toISOString() : null,
    examDate: null,
    exam,
    edition: exam && exam.ed ? editionOf(title) : '',
    year: yearOf(title),
  };
}

// One entry per real-world notification: known exams collapse across sites and
// URLs; everything else is keyed by its URL.
function dedupe(items) {
  const eds = new Map();
  for (const it of items) {
    if (it.exam && it.exam.ed && it.edition) {
      const k = `${it.exam.id}|${it.year}|${it.admitCard}`;
      if (!eds.has(k)) eds.set(k, new Set());
      eds.get(k).add(it.edition);
    }
  }
  const byKey = new Map();
  for (const it of items) {
    if (it.exam && it.exam.ed && !it.edition) {
      const set = eds.get(`${it.exam.id}|${it.year}|${it.admitCard}`);
      if (set && set.size === 1) it.edition = [...set][0];
    }
    const key = it.exam
      ? `${it.exam.id}|${it.year}|${it.edition}|${it.admitCard ? 'admit' : 'notice'}`
      : `url|${it.url.replace(/[?#].*$/, '').replace(/\/$/, '')}`;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, { ...it, key });
    } else {
      // Structured cards carry deadlines/post counts; keep those over bare links.
      if (!prev.closesOn && it.closesOn) prev.closesOn = it.closesOn;
      if (!prev.posts && it.posts) prev.posts = it.posts;
      if (!prev.quals.length && it.quals.length) prev.quals = it.quals;
      if (prev.site !== 'govtjobsalert' && it.site === 'govtjobsalert') {
        prev.title = it.title;
        prev.url = it.url;
        prev.site = it.site;
      }
    }
  }
  const out = [...byKey.values()];

  // A newer cycle of the same exam retires every older one (CDS 2 2026 -> CDS 1 2027).
  const rank = (it) => Number(it.year) * 10 + Number(it.edition || 0);
  const newest = new Map();
  for (const it of out) {
    if (it.exam && it.exam.ed && it.year) newest.set(it.exam.id, Math.max(newest.get(it.exam.id) || 0, rank(it)));
  }
  return out
    .filter((it) => !(it.exam && it.exam.ed && it.year && rank(it) < newest.get(it.exam.id)))
    .map(({ exam, edition, year, ...rest }) => ({ ...rest, exam: exam ? exam.id : null }));
}

async function fetchPage(feed, url) {
  const $ = cheerio.load(await httpGet(url));
  const base = new URL(url);
  return feed.kind === 'cards' ? extractCards($, base) : extractLinks($, base, feed);
}

// Collect every open notification from every feed page. Never throws: a dead
// page is logged and skipped.
async function collectListings(now = new Date()) {
  const jobs = FEEDS.flatMap((feed) => feed.urls.map((url) => ({ feed, url })));
  const settled = await Promise.allSettled(jobs.map((j) => fetchPage(j.feed, j.url)));

  const items = [];
  settled.forEach((res, i) => {
    const { feed, url } = jobs[i];
    if (res.status === 'rejected') {
      console.warn(`  ! ${url} failed: ${res.reason && res.reason.message}`);
      return;
    }
    for (const raw of res.value) {
      const item = toItem(raw, feed, now);
      if (item) items.push(item);
    }
  });
  return dedupe(items);
}

module.exports = { collectListings, extractCards, extractLinks, toItem, dedupe, editionOf };
