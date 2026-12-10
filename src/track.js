'use strict';

const { MAX_EMAIL_ITEMS, MAX_DETAIL_FETCHES } = require('./config');
const { CATEGORIES } = require('./categories');
const { collectListings } = require('./feeds');
const { extractText } = require('./fetcher');
const { load, save, prune } = require('./store');
const { sendDigest } = require('./email');
const { cleanState, applicationDeadline, examDate, hasPassed } = require('./cleaner');

const CATEGORY_ORDER = CATEGORIES.map((c) => c.id);

// Read a new listing's detail page once for its deadline / exam date, so closed
// or already-held entries never reach the site or the inbox.
async function enrich(items) {
  // Only items missing the date that decides their lifecycle need a page read.
  const queue = items.filter((it) => (it.admitCard ? !it.examDate : !it.closesOn)).slice(0, MAX_DETAIL_FETCHES);
  let next = 0;
  const worker = async () => {
    while (next < queue.length) {
      const it = queue[next++];
      const text = await extractText(it.url);
      if (text.startsWith('__FETCH_ERROR__')) continue;
      const body = text.slice(0, 15000);
      if (!it.closesOn && !it.admitCard) {
        const d = applicationDeadline(body);
        if (d) it.closesOn = d.toISOString();
      }
      const e = examDate(body);
      if (e) it.examDate = e.toISOString();
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));
}

const isDead = (it) => (!it.admitCard && it.closesOn && hasPassed(it.closesOn)) || (it.examDate && hasPassed(it.examDate));

// Merge this run's listings into state. Returns the number of new records.
async function merge(state, listings, baseline) {
  const nowIso = new Date().toISOString();
  const fresh = [];
  const retry = [];
  for (const it of listings) {
    const prev = state.records[it.key];
    if (prev) {
      prev.lastSeen = nowIso;
      prev.title = it.title;
      prev.url = it.url;
      prev.category = it.category;
      if (it.posts) prev.posts = it.posts;
      if (it.closesOn) prev.closesOn = it.closesOn;
      // Undated and recent: an earlier detail read probably failed, try again.
      if (!prev.closesOn && !prev.examDate && !prev.admitCard && Date.now() - new Date(prev.firstSeen) < 7 * 86400000) {
        retry.push({ rec: prev, key: it.key });
      }
    } else {
      fresh.push(it);
    }
  }

  await enrich([...fresh, ...retry.map((r) => r.rec)]);
  for (const { rec, key } of retry) if (isDead(rec)) delete state.records[key];

  let added = 0;
  for (const it of fresh) {
    if (isDead(it)) continue;
    const { key, site, ...rest } = it;
    // Baseline: a first run on empty state records what is already open without emailing it.
    state.records[key] = { ...rest, origin: site, emailed: baseline, firstSeen: nowIso, lastSeen: nowIso };
    added++;
  }
  return added;
}

function sortByCategory(a, b) {
  return CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category);
}

// Email everything not yet sent (new this run, or left over from a failed send).
async function emailPending(state) {
  const pending = Object.values(state.records)
    .filter((r) => !r.emailed)
    .sort((a, b) => new Date(b.firstSeen) - new Date(a.firstSeen))
    .slice(0, MAX_EMAIL_ITEMS);
  if (!pending.length) return 0;
  try {
    await sendDigest([...pending].sort(sortByCategory));
    for (const r of pending) r.emailed = true;
    return pending.length;
  } catch (err) {
    console.warn(`  ! email failed, will retry next run: ${err.message}`);
    return 0;
  }
}

async function main() {
  const state = load();
  const baseline = Object.keys(state.records).length === 0;

  const listings = await collectListings();
  console.log(`Found ${listings.length} open notification(s) across all feeds.`);

  const added = await merge(state, listings, baseline);
  cleanState(state);
  prune(state);
  const sent = baseline ? 0 : await emailPending(state);

  save(state);
  console.log(`Done. ${Object.keys(state.records).length} active, ${added} new${baseline ? ' (baseline, not emailed)' : ''}, ${sent} emailed.`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { main, merge, emailPending, enrich };
